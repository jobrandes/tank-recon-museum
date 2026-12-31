"""
Sprint 16: Replaces the shard-pile `scanned_boulder.glb` (26,611 tris, 5.0 MB,
disconnected UV shards) with a clean, solid, manifold, smooth-shaded low-poly
Normandy field boulder mesh using the already-credited Poly Haven CC0
`rock_boulder_cracked` PBR textures (game/public/assets/textures/rock/).

Run headlessly:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/blender/build_boulder.py
"""
from __future__ import annotations

import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector, noise

ROOT = Path("/Users/jobrandes/Documents/Blender Test")
TEX_DIR = ROOT / "game" / "public" / "assets" / "textures" / "rock"
OUT_GLB = ROOT / "game" / "public" / "assets" / "models" / "scanned_boulder.glb"

TARGET_WIDTH = 1.54   # X (matches original scanned_boulder 1.527 m)
TARGET_DEPTH = 2.18   # Y (matches original scanned_boulder 2.200 m)
TARGET_HEIGHT = 1.21  # Z (matches original scanned_boulder 1.209 m)


def build_boulder_mesh() -> bpy.types.Object:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.0, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = "NormandyBoulder"
    mesh = obj.data

    # Sculpt organic Normandy field boulder lobes, subtle strata planes, and a firm flat underside
    seed_offset = Vector((1.7, -2.3, 0.9))
    for v in mesh.vertices:
        p = v.co.copy()
        n_dir = p.normalized()

        # Broad natural rock silhouette lobes
        lobe = noise.noise(n_dir * 1.45 + seed_offset) * 0.22
        ridge = (1.0 - abs(noise.noise(n_dir * 2.85 + seed_offset * 1.7))) * 0.11
        detail = noise.noise(n_dir * 5.2 - seed_offset * 0.6) * 0.045
        disp = 1.0 + lobe + ridge + detail

        x = n_dir.x * disp * 0.80
        y = n_dir.y * disp * 1.12
        z = n_dir.z * disp * 0.66

        # Slight asymmetrical bevel planes reminiscent of weathered limestone/granite
        if x > 0.45 and z > 0.2:
            x -= (x - 0.45) * 0.22
        if y < -0.6 and z > 0.15:
            z -= (-0.6 - y) * 0.16

        # Gently flatten the bottom so it seats solidly into meadow slopes without floating
        if z < -0.22:
            z = -0.22 + (z + 0.22) * 0.24

        v.co = Vector((x, y, z))

    # Normalize to exact target dimensions and seat base cleanly at Z = -0.04
    xs = [v.co.x for v in mesh.vertices]
    ys = [v.co.y for v in mesh.vertices]
    zs = [v.co.z for v in mesh.vertices]
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    sx = TARGET_WIDTH / max(0.01, max(xs) - min(xs))
    sy = TARGET_DEPTH / max(0.01, max(ys) - min(ys))
    sz = TARGET_HEIGHT / max(0.01, max(zs) - min(zs))
    min_z_scaled = min(zs) * sz
    for v in mesh.vertices:
        v.co.x = (v.co.x - cx) * sx
        v.co.y = (v.co.y - cy) * sy
        v.co.z = v.co.z * sz - min_z_scaled - 0.04

    # Smooth-shade every polygon for clean close-up & mid-distance specular/normal falloff
    for p in mesh.polygons:
        p.use_smooth = True

    mesh.update()

    # Clean, continuous cube-projected UVs (no shard-like disconnected triangles)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=1.8, correct_aspect=True, clip_to_bounds=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Apply light rock-noise vertex tangents via recalculate normals
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    return obj


def make_rock_material() -> bpy.types.Material:
    mat = bpy.data.materials.new("NormandyBoulderMat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.88
    bsdf.inputs["Specular IOR Level"].default_value = 0.35
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Base color from Poly Haven CC0 rock_boulder_cracked
    diff_path = TEX_DIR / "diff.jpg"
    if diff_path.exists():
        img = bpy.data.images.load(str(diff_path), check_existing=True)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (0.34, 0.33, 0.30, 1.0)

    # Roughness map
    rough_path = TEX_DIR / "rough.jpg"
    if rough_path.exists():
        img = bpy.data.images.load(str(rough_path), check_existing=True)
        img.colorspace_settings.name = "Non-Color"
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Roughness"])

    # OpenGL Normal map
    nor_path = TEX_DIR / "nor_gl.jpg"
    if nor_path.exists():
        img = bpy.data.images.load(str(nor_path), check_existing=True)
        img.colorspace_settings.name = "Non-Color"
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 0.85
        nt.links.new(tex.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def main() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    obj = build_boulder_mesh()
    mat = make_rock_material()
    obj.data.materials.append(mat)

    verts = len(obj.data.vertices)
    tris = len(obj.data.polygons)
    bb = [obj.matrix_world @ v.co for v in obj.data.vertices]
    xs = [p.x for p in bb]
    ys = [p.y for p in bb]
    zs = [p.z for p in bb]
    print(f"[BOULDER] verts={verts} tris={tris}")
    print(f"[BOULDER] bounds X=[{min(xs):.3f}, {max(xs):.3f}] Y=[{min(ys):.3f}, {max(ys):.3f}] Z=[{min(zs):.3f}, {max(zs):.3f}]")

    OUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=78,
    )
    print(f"[EXPORTED] {OUT_GLB} ({OUT_GLB.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
