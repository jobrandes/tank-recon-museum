"""
Sprint 18: Replaces the shredded/crumpled AI-generated `farmhouse.glb` (19,340 tris, 4.0 MB)
with a crisp, clean, low-poly hand-modeled August 1944 Normandy Stone Farmhouse Field HQ.

Uses existing credited Poly Haven CC0 PBR textures:
  - game/public/assets/textures/stone/    (fieldstone walls)
  - game/public/assets/textures/planks/   (timber beams, door, shutters, eaves)
  - game/public/assets/textures/concrete/ (foundation plinth & chimney cap)

Front facade faces `-Y` in Blender (`+Z` in Three.js Y-up), matching `farmhouseDoor`
at (-12.8, 0, -70.6) relative to farmhouse origin (-14, -76).

Run headlessly:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/blender/build_farmhouse_hq.py
"""
from __future__ import annotations

from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path("/Users/jobrandes/Documents/Blender Test")
TEX_ROOT = ROOT / "game" / "public" / "assets" / "textures"
OUT_GLB = ROOT / "game" / "public" / "assets" / "models" / "farmhouse.glb"


def make_pbr_mat(name: str, folder: str, tint=(1.0, 1.0, 1.0), rough=0.88, uv_scale=1.0) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Specular IOR Level"].default_value = 0.28
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
    nt.links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    diff_path = TEX_ROOT / folder / "diff.jpg"
    if diff_path.exists():
        img = bpy.data.images.load(str(diff_path), check_existing=True)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        if tint != (1.0, 1.0, 1.0):
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 1.0
            mix.inputs["B"].default_value = (tint[0], tint[1], tint[2], 1.0)
            nt.links.new(tex.outputs["Color"], mix.inputs["A"])
            nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        else:
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (tint[0], tint[1], tint[2], 1.0)

    rough_path = TEX_ROOT / folder / "rough.jpg"
    if rough_path.exists():
        img = bpy.data.images.load(str(rough_path), check_existing=True)
        img.colorspace_settings.name = "Non-Color"
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Roughness"])

    nor_path = TEX_ROOT / folder / "nor_gl.jpg"
    if nor_path.exists():
        img = bpy.data.images.load(str(nor_path), check_existing=True)
        img.colorspace_settings.name = "Non-Color"
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 0.75
        nt.links.new(tex.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def make_slate_roof_mat(name: str) -> bpy.types.Material:
    """Generates a weathered Normandy dark-slate shingle texture (color, roughness, normal)
    procedurally with NumPy so the roof and doorway awning have realistic tile courses,
    subtle lichen/moss breakup, and non-uniform matte-to-satin sheen."""
    import numpy as np

    w, h = 512, 512
    rng = np.random.default_rng(194408)

    # Tile grid: 16 staggered rows x 8 columns
    rows, cols = 16, 8
    row_h = h // rows
    col_w = w // cols

    col_arr = np.zeros((h, w, 3), dtype=np.float32)
    rgh_arr = np.full((h, w), 0.78, dtype=np.float32)
    hgt_arr = np.zeros((h, w), dtype=np.float32)

    for r in range(rows):
        y0 = r * row_h
        y1 = (r + 1) * row_h
        x_shift = (col_w // 2) if (r % 2 == 1) else 0
        for c in range(-1, cols + 1):
            x0 = c * col_w + x_shift
            x1 = x0 + col_w
            cx0, cx1 = max(0, x0), min(w, x1)
            if cx0 >= cx1:
                continue

            # Subtle per-slate hue/value shift (dark charcoal slate to cool weathered blue-gray)
            base_v = 0.085 + rng.uniform(-0.025, 0.045)
            blue_shift = rng.uniform(0.0, 0.026)
            moss = rng.uniform(0.0, 0.018) if rng.random() > 0.62 else 0.0
            tile_col = np.array([base_v + moss * 0.4, base_v + 0.008 + moss, base_v + 0.022 + blue_shift], dtype=np.float32)

            # Slight gradient top-to-bottom within each overlapping course (darker under upper lip)
            yy = np.linspace(0.0, 1.0, row_h, dtype=np.float32)[:, None]
            shade = 0.78 + 0.28 * yy
            # Dark shadow strip along bottom edge of each overlapping slate
            shade[-3:, :] *= 0.42
            shade[:2, :] *= 0.62

            patch = tile_col[None, None, :] * shade[:, :, None]
            col_arr[y0:y1, cx0:cx1] = patch

            # Per-tile roughness breakup (0.58 damp slate edge .. 0.96 dusty/mossy slate)
            tile_rgh = 0.68 + rng.uniform(-0.10, 0.22) + (moss * 6.0)
            rgh_arr[y0:y1, cx0:cx1] = np.clip(tile_rgh - 0.06 * yy, 0.52, 0.96)

            # Height profile: sloped overlapping wedge
            tile_h = 0.35 + 0.55 * yy + rng.uniform(-0.05, 0.05)
            tile_h[-2:, :] = 0.05
            hgt_arr[y0:y1, cx0:cx1] = np.clip(tile_h, 0.0, 1.0)

            # Vertical joint seam between adjacent slates
            if 0 <= x0 < w:
                col_arr[y0:y1, x0:min(w, x0 + 2)] *= 0.38
                rgh_arr[y0:y1, x0:min(w, x0 + 2)] = 0.96
                hgt_arr[y0:y1, x0:min(w, x0 + 2)] = 0.06

    # Fine surface weathering grain & subtle vertical rainwater streaks
    grain = rng.normal(0.0, 0.012, (h, w, 1)).astype(np.float32)
    streak = np.sin(np.linspace(0, 10 * np.pi, w, dtype=np.float32))[None, :] * 0.012
    streak += np.cos(np.linspace(0, 23 * np.pi, w, dtype=np.float32))[None, :] * 0.008
    col_arr = np.clip(col_arr + grain + streak[:, :, None], 0.02, 0.38)
    rgh_arr = np.clip(rgh_arr + rng.normal(0.0, 0.04, (h, w)).astype(np.float32), 0.48, 0.98)

    # Derive OpenGL tangent-space normal map from height field
    dx = np.roll(hgt_arr, -1, axis=1) - np.roll(hgt_arr, 1, axis=1)
    dy = np.roll(hgt_arr, -1, axis=0) - np.roll(hgt_arr, 1, axis=0)
    nx = -dx * 2.4
    ny = dy * 2.4
    nz = np.ones_like(hgt_arr)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    nor_arr = np.stack([(nx * inv_len) * 0.5 + 0.5, (ny * inv_len) * 0.5 + 0.5, (nz * inv_len) * 0.5 + 0.5], axis=-1)

    def make_blender_img(img_name: str, rgb: np.ndarray, is_color: bool) -> bpy.types.Image:
        img = bpy.data.images.new(img_name, width=w, height=h, alpha=False)
        rgba = np.ones((h, w, 4), dtype=np.float32)
        rgba[:, :, :3] = np.clip(rgb, 0.0, 1.0)
        img.pixels.foreach_set(rgba.ravel())
        img.update()
        tmp_path = f"/tmp/{img_name}.png"
        img.filepath_raw = tmp_path
        img.file_format = "PNG"
        img.save()
        bpy.data.images.remove(img)
        loaded = bpy.data.images.load(tmp_path, check_existing=False)
        loaded.name = img_name
        loaded.colorspace_settings.name = "sRGB" if is_color else "Non-Color"
        return loaded

    img_col = make_blender_img("HQ_SlateDiff", col_arr, True)
    img_rgh = make_blender_img("HQ_SlateRough", np.repeat(rgh_arr[:, :, None], 3, axis=-1), False)
    img_nor = make_blender_img("HQ_SlateNor", nor_arr, False)

    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Specular IOR Level"].default_value = 0.24
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.15, 1.15, 1.15)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])

    t_col = nt.nodes.new("ShaderNodeTexImage")
    t_col.image = img_col
    nt.links.new(mp.outputs["Vector"], t_col.inputs["Vector"])
    nt.links.new(t_col.outputs["Color"], bsdf.inputs["Base Color"])

    t_rgh = nt.nodes.new("ShaderNodeTexImage")
    t_rgh.image = img_rgh
    nt.links.new(mp.outputs["Vector"], t_rgh.inputs["Vector"])
    nt.links.new(t_rgh.outputs["Color"], bsdf.inputs["Roughness"])

    t_nor = nt.nodes.new("ShaderNodeTexImage")
    t_nor.image = img_nor
    nt.links.new(mp.outputs["Vector"], t_nor.inputs["Vector"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = 0.85
    nt.links.new(t_nor.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_vestibule_mat(name: str) -> bpy.types.Material:
    """Generates a warm, readable sRGB fake-interior vestibule depth texture (dim stone wall
    edges, warm dark oak floorboards receding inward, subtle command table & hanging lantern
    silhouette, and amber tungsten glow) so opening the HQ doors clearly invites you inside."""
    import numpy as np

    w, h = 256, 384
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / (w - 1)          # 0 = left, 1 = right
    v = 1.0 - yy / (h - 1)    # Blender image V=0 bottom, V=1 top

    rgb = np.zeros((h, w, 3), dtype=np.float32)

    # Bright warm sRGB interior gradient so it stays inviting even against overcast daylight
    glow_r2 = ((u - 0.5) * 1.35) ** 2 + ((v - 0.56) * 1.05) ** 2
    glow = np.exp(-glow_r2 * 3.1)
    wide_glow = np.exp(-(((u - 0.5) * 0.95) ** 2 + ((v - 0.48) * 1.0) ** 2) * 1.55)

    # Warm back plaster/stone room depth (sRGB readable tones, NOT near-zero linear!)
    rgb[:, :, 0] = 0.20 + wide_glow * 0.34 + glow * 0.44
    rgb[:, :, 1] = 0.15 + wide_glow * 0.24 + glow * 0.32
    rgb[:, :, 2] = 0.10 + wide_glow * 0.12 + glow * 0.16

    # Hanging overhead tungsten lamp shade + warm bulb glow near top-center
    bulb_r2 = ((u - 0.5) * 3.4) ** 2 + ((v - 0.77) * 4.5) ** 2
    bulb = np.exp(-bulb_r2 * 6.0)
    rgb[:, :, 0] = np.clip(rgb[:, :, 0] + bulb * 0.55, 0.0, 1.0)
    rgb[:, :, 1] = np.clip(rgb[:, :, 1] + bulb * 0.46, 0.0, 1.0)
    rgb[:, :, 2] = np.clip(rgb[:, :, 2] + bulb * 0.28, 0.0, 1.0)
    shade_mask = (v > 0.79) & (v < 0.85) & (np.abs(u - 0.5) < (0.04 + (0.85 - v) * 1.6))
    rgb[shade_mask] = np.array([0.14, 0.16, 0.13], dtype=np.float32)

    # Dark oak floorboards receding toward vanishing point (0.5, 0.46)
    floor_mask = v < 0.32
    denom = np.maximum(0.48 - v, 0.05)
    persp_u = (u - 0.5) / denom
    plank_seam = np.abs(np.sin(persp_u * np.pi * 2.6))
    plank_tone = 0.68 + 0.32 * np.clip(plank_seam * 3.2, 0.0, 1.0)
    floor_lit = (0.32 + np.exp(-((u - 0.5) * 1.7) ** 2) * (0.28 + 0.22 * (v / 0.32))) * plank_tone
    rgb[floor_mask, 0] = floor_lit[floor_mask] * 0.96
    rgb[floor_mask, 1] = floor_lit[floor_mask] * 0.68
    rgb[floor_mask, 2] = floor_lit[floor_mask] * 0.42

    # Subtle silhouette of the command table inside the center depth
    table_top = (v > 0.30) & (v < 0.38) & (np.abs(u - 0.5) < 0.26)
    rgb[table_top] *= np.array([0.62, 0.55, 0.46], dtype=np.float32)
    table_legs = (v > 0.21) & (v < 0.31) & ((np.abs(u - 0.28) < 0.025) | (np.abs(u - 0.72) < 0.025))
    rgb[table_legs] *= 0.45

    # Dim textured stone wall jambs framing left & right doorway edges
    edge = np.minimum(u, 1.0 - u)
    wall_mask = edge < 0.20
    stone_var = 0.76 + 0.24 * np.sin(v * 34.0 + np.floor(edge * 24.0) * 1.8) * np.cos(u * 52.0)
    wall_fade = np.clip(1.0 - edge / 0.20, 0.0, 1.0) ** 1.15
    rgb[wall_mask, 0] = rgb[wall_mask, 0] * (1.0 - wall_fade[wall_mask]) + 0.30 * stone_var[wall_mask] * wall_fade[wall_mask]
    rgb[wall_mask, 1] = rgb[wall_mask, 1] * (1.0 - wall_fade[wall_mask]) + 0.26 * stone_var[wall_mask] * wall_fade[wall_mask]
    rgb[wall_mask, 2] = rgb[wall_mask, 2] * (1.0 - wall_fade[wall_mask]) + 0.21 * stone_var[wall_mask] * wall_fade[wall_mask]

    # Subtle dark timber ceiling beam across top of opening
    ceil_mask = v > 0.86
    ceil_fade = np.clip((v - 0.86) / 0.14, 0.0, 1.0)
    rgb[ceil_mask] *= (1.0 - 0.62 * ceil_fade[ceil_mask, None])

    # Gentle edge shadow framing the doorway
    vig = np.clip(1.0 - 0.42 * np.exp(-edge * 18.0), 0.52, 1.0)
    rgb *= vig[:, :, None]
    rgb = np.clip(rgb, 0.06, 0.98)

    img = bpy.data.images.new(name + "_Img", width=w, height=h, alpha=False)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = rgb
    img.pixels.foreach_set(rgba.ravel())
    img.update()
    tmp_path = f"/tmp/{name}_Img.png"
    img.filepath_raw = tmp_path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    loaded = bpy.data.images.load(tmp_path, check_existing=False)
    loaded.name = name + "_Img"
    loaded.colorspace_settings.name = "sRGB"
    img = loaded

    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.95
    bsdf.inputs["Specular IOR Level"].default_value = 0.05
    bsdf.inputs["Emission Strength"].default_value = 1.15
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    return mat


def make_solid_mat(name: str, color: tuple[float, float, float], rough=0.85, metallic=0.0, emission=None, em_strength=0.0) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and em_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = em_strength
    return mat


def apply_cube_uv(obj: bpy.types.Object, cube_size: float = 3.0) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=cube_size, correct_aspect=True, clip_to_bounds=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")


def add_box(name: str, size: tuple[float, float, float], loc: tuple[float, float, float], mat: bpy.types.Material, uv_size=3.0) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    apply_cube_uv(obj, uv_size)
    return obj


def add_gable_prism(name: str, width: float, depth: float, z_base: float, z_peak: float, mat: bpy.types.Material, uv_size=3.2) -> bpy.types.Object:
    hw = width * 0.5
    hd = depth * 0.5
    verts = [
        (-hw, -hd, z_base), (hw, -hd, z_base), (hw, hd, z_base), (-hw, hd, z_base),
        (-hw, 0.0, z_peak), (hw, 0.0, z_peak),
    ]
    faces = [
        (0, 1, 5, 4),  # Front roof slope
        (2, 3, 4, 5),  # Back roof slope
        (0, 4, 3),     # West gable
        (1, 2, 5),     # East gable
        (3, 2, 1, 0),  # Bottom cap
    ]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    apply_cube_uv(obj, uv_size)
    return obj


def add_roof_slab(name: str, width: float, slope_len: float, thickness: float, loc: tuple[float, float, float], rot_x: float, mat: bpy.types.Material) -> bpy.types.Object:
    obj = add_box(name, (width, slope_len, thickness), loc, mat, uv_size=2.6)
    obj.rotation_euler.x = rot_x
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    return obj


def add_window(
    tag: str,
    x: float,
    y: float,
    z: float,
    facing: str,
    mat_timber: bpy.types.Material,
    mat_shutter: bpy.types.Material,
    mat_glass: bpy.types.Material,
    mat_sill: bpy.types.Material,
    w: float = 1.05,
    h: float = 1.35,
) -> list[bpy.types.Object]:
    objs = []
    frame_d = 0.14
    if facing in ("-Y", "+Y"):
        sy = -1.0 if facing == "-Y" else 1.0
        # Stone sill
        objs.append(add_box(f"{tag}_sill", (w + 0.24, 0.24, 0.12), (x, y + sy * 0.08, z - h * 0.5 - 0.04), mat_sill, 1.5))
        # Lintel
        objs.append(add_box(f"{tag}_lintel", (w + 0.26, 0.22, 0.16), (x, y + sy * 0.06, z + h * 0.5 + 0.06), mat_timber, 1.5))
        # Dark recessed pane (slightly warm interior glow)
        objs.append(add_box(f"{tag}_glass", (w - 0.10, 0.06, h - 0.10), (x, y + sy * 0.015, z), mat_glass, 1.0))
        # Outer frame stiles & mullions
        objs.append(add_box(f"{tag}_frL", (0.09, frame_d, h), (x - w * 0.5 + 0.045, y + sy * 0.04, z), mat_timber, 1.2))
        objs.append(add_box(f"{tag}_frR", (0.09, frame_d, h), (x + w * 0.5 - 0.045, y + sy * 0.04, z), mat_timber, 1.2))
        objs.append(add_box(f"{tag}_frT", (w, frame_d, 0.09), (x, y + sy * 0.04, z + h * 0.5 - 0.045), mat_timber, 1.2))
        objs.append(add_box(f"{tag}_frB", (w, frame_d, 0.09), (x, y + sy * 0.04, z - h * 0.5 + 0.045), mat_timber, 1.2))
        objs.append(add_box(f"{tag}_mulV", (0.05, 0.08, h - 0.1), (x, y + sy * 0.045, z), mat_timber, 1.0))
        objs.append(add_box(f"{tag}_mulH", (w - 0.1, 0.08, 0.05), (x, y + sy * 0.045, z + 0.06), mat_timber, 1.0))
        # Open wooden shutters flanking window
        sh_w = w * 0.44
        objs.append(add_box(f"{tag}_shL", (sh_w, 0.06, h - 0.04), (x - w * 0.5 - sh_w * 0.5 - 0.03, y + sy * 0.075, z), mat_shutter, 1.2))
        objs.append(add_box(f"{tag}_shR", (sh_w, 0.06, h - 0.04), (x + w * 0.5 + sh_w * 0.5 + 0.03, y + sy * 0.075, z), mat_shutter, 1.2))
    else:
        sx = -1.0 if facing == "-X" else 1.0
        objs.append(add_box(f"{tag}_sill", (0.24, w + 0.24, 0.12), (x + sx * 0.08, y, z - h * 0.5 - 0.04), mat_sill, 1.5))
        objs.append(add_box(f"{tag}_lintel", (0.22, w + 0.26, 0.16), (x + sx * 0.06, y, z + h * 0.5 + 0.06), mat_timber, 1.5))
        objs.append(add_box(f"{tag}_glass", (0.06, w - 0.10, h - 0.10), (x + sx * 0.015, y, z), mat_glass, 1.0))
        objs.append(add_box(f"{tag}_frL", (frame_d, 0.09, h), (x + sx * 0.04, y - w * 0.5 + 0.045, z), mat_timber, 1.2))
        objs.append(add_box(f"{tag}_frR", (frame_d, 0.09, h), (x + sx * 0.04, y + w * 0.5 - 0.045, z), mat_timber, 1.2))
        objs.append(add_box(f"{tag}_frT", (frame_d, w, 0.09), (x + sx * 0.04, y, z + h * 0.5 - 0.045), mat_timber, 1.2))
        objs.append(add_box(f"{tag}_frB", (frame_d, w, 0.09), (x + sx * 0.04, y, z - h * 0.5 + 0.045), mat_timber, 1.2))
        objs.append(add_box(f"{tag}_mulV", (0.08, 0.05, h - 0.1), (x + sx * 0.045, y, z), mat_timber, 1.0))
        objs.append(add_box(f"{tag}_mulH", (0.08, w - 0.1, 0.05), (x + sx * 0.045, y, z + 0.06), mat_timber, 1.0))
        sh_w = w * 0.44
        objs.append(add_box(f"{tag}_shL", (0.06, sh_w, h - 0.04), (x + sx * 0.075, y - w * 0.5 - sh_w * 0.5 - 0.03, z), mat_shutter, 1.2))
        objs.append(add_box(f"{tag}_shR", (0.06, sh_w, h - 0.04), (x + sx * 0.075, y + w * 0.5 + sh_w * 0.5 + 0.03, z), mat_shutter, 1.2))
    return objs


def main() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # Materials reusing already-credited Poly Haven CC0 textures + crisp Normandy accents
    mat_stone = make_pbr_mat("HQ_Fieldstone", "stone", tint=(0.68, 0.65, 0.58), rough=0.92, uv_scale=1.0)
    mat_plinth = make_pbr_mat("HQ_StonePlinth", "concrete", tint=(0.40, 0.39, 0.36), rough=0.95, uv_scale=1.1)
    mat_timber = make_pbr_mat("HQ_Timber", "planks", tint=(0.34, 0.25, 0.18), rough=0.88, uv_scale=1.0)
    mat_door = make_pbr_mat("HQ_OakDoor", "planks", tint=(0.42, 0.30, 0.19), rough=0.82, uv_scale=1.3)
    mat_shutter = make_solid_mat("HQ_Shutters", (0.19, 0.27, 0.20), rough=0.82)
    mat_slate = make_slate_roof_mat("HQ_SlateRoof")
    mat_ridge = make_solid_mat("HQ_RoofRidge", (0.075, 0.082, 0.095), rough=0.88)
    mat_iron = make_solid_mat("HQ_WroughtIron", (0.048, 0.048, 0.046), rough=0.48, metallic=0.82)
    mat_seam = make_solid_mat("HQ_DoorSeam", (0.07, 0.048, 0.032), rough=0.95)
    mat_vestibule = make_vestibule_mat("HQ_Vestibule")
    mat_glass_warm = make_solid_mat("HQ_WarmWindow", (0.28, 0.22, 0.14), rough=0.22, emission=(1.0, 0.72, 0.36), em_strength=0.95)
    mat_glass_dark = make_solid_mat("HQ_DarkWindow", (0.09, 0.11, 0.13), rough=0.25)

    W = 11.2
    D = 7.4
    WALL_H = 5.4
    RIDGE_Z = 8.45
    hw = W * 0.5
    hd = D * 0.5

    parts: list[bpy.types.Object] = []

    # 1. Deep stone foundation plinth seated firmly into sloped hillside (Z = -0.75..+0.55)
    parts.append(add_box("FoundationPlinth", (W + 0.36, D + 0.36, 1.30), (0, 0, -0.10), mat_plinth, 3.2))

    # 2. Main fieldstone body & pitched gable walls
    parts.append(add_box("MainWalls", (W, D, WALL_H), (0, 0, WALL_H * 0.5), mat_stone, 3.4))
    parts.append(add_gable_prism("Gables", W, D, WALL_H, RIDGE_Z, mat_stone, 3.4))

    # 3. Straight corner stone quoins / heavy vertical timber posts & horizontal belt beam
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(add_box(f"CornerPost_{sx}_{sy}", (0.28, 0.28, WALL_H + 0.04), (sx * (hw - 0.04), sy * (hd - 0.04), WALL_H * 0.5), mat_timber, 2.0))
    for sy in (-1, 1):
        parts.append(add_box(f"BeltBeam_{sy}", (W + 0.14, 0.20, 0.20), (0, sy * (hd + 0.02), 2.95), mat_timber, 2.4))
        parts.append(add_box(f"EaveBeam_{sy}", (W + 0.24, 0.22, 0.22), (0, sy * (hd + 0.04), WALL_H - 0.08), mat_timber, 2.4))
    for sx in (-1, 1):
        parts.append(add_box(f"GableBeam_{sx}", (0.20, D + 0.14, 0.20), (sx * (hw + 0.02), 0, 2.95), mat_timber, 2.4))
        parts.append(add_box(f"GableTie_{sx}", (0.20, D + 0.14, 0.20), (sx * (hw + 0.02), 0, WALL_H - 0.08), mat_timber, 2.4))

    # 4. Crisp overhanging dark slate roof slopes + ridge cap + fascia trim
    import math
    rise = RIDGE_Z - WALL_H
    run = hd
    slope_angle = math.atan2(rise, run)
    overhang_y = 0.52
    overhang_x = 0.42
    slope_len = math.hypot(rise, run) + overhang_y
    mid_y = (run + overhang_y * 0.45) * 0.5
    mid_z = RIDGE_Z - (mid_y * rise / run) + 0.08

    parts.append(add_roof_slab("RoofFront", W + overhang_x * 2, slope_len, 0.20, (0, -mid_y, mid_z), slope_angle, mat_slate))
    parts.append(add_roof_slab("RoofBack", W + overhang_x * 2, slope_len, 0.20, (0, mid_y, mid_z), -slope_angle, mat_slate))
    parts.append(add_box("RoofRidge", (W + overhang_x * 2 + 0.06, 0.28, 0.22), (0, 0, RIDGE_Z + 0.16), mat_ridge, 1.5))

    # 5. Tall fieldstone chimney on West ridge end with cap
    parts.append(add_box("ChimneyStack", (0.95, 0.95, 3.3), (-hw + 1.45, 0.35, RIDGE_Z - 0.25), mat_stone, 2.4))
    parts.append(add_box("ChimneyCap", (1.16, 1.16, 0.20), (-hw + 1.45, 0.35, RIDGE_Z + 1.45), mat_plinth, 1.6))

    # 6. Solid oak front HQ doorway on `-Y` facade (matches `farmhouseDoor` in Three.js)
    # Stone entry steps seated to Z=-0.35
    parts.append(add_box("FrontStepLower", (2.55, 1.15, 0.45), (0, -hd - 0.55, -0.10), mat_plinth, 2.0))
    parts.append(add_box("FrontStepUpper", (2.15, 0.72, 0.26), (0, -hd - 0.35, 0.16), mat_plinth, 2.0))
    # Heavy stone doorframe + timber lintel + oak double door
    parts.append(add_box("DoorFrameL", (0.22, 0.28, 2.42), (-0.96, -hd - 0.06, 1.38), mat_plinth, 1.6))
    parts.append(add_box("DoorFrameR", (0.22, 0.28, 2.42), (0.96, -hd - 0.06, 1.38), mat_plinth, 1.6))
    parts.append(add_box("DoorLintel", (2.30, 0.32, 0.24), (0, -hd - 0.08, 2.66), mat_timber, 1.8))
    # Fake-interior depth card behind the double oak doors (pushed cleanly proud of MainWalls to avoid z-fight)
    vest_w, vest_h = 1.72, 2.28
    vest_y = -hd - 0.022
    vest_z0, vest_z1 = 1.38 - vest_h * 0.5, 1.38 + vest_h * 0.5
    v_verts = [
        (-vest_w * 0.5, vest_y, vest_z0),
        (vest_w * 0.5, vest_y, vest_z0),
        (vest_w * 0.5, vest_y, vest_z1),
        (-vest_w * 0.5, vest_y, vest_z1),
    ]
    v_mesh = bpy.data.meshes.new("DoorAlcoveBacking")
    v_mesh.from_pydata(v_verts, [], [(0, 1, 2, 3)])
    v_mesh.update()
    uv_layer = v_mesh.uv_layers.new(name="UVMap")
    for li, uv in enumerate(((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))):
        uv_layer.data[li].uv = uv
    vest_obj = bpy.data.objects.new("DoorAlcoveBacking", v_mesh)
    bpy.context.scene.collection.objects.link(vest_obj)
    vest_obj.data.materials.append(mat_vestibule)
    parts.append(vest_obj)

    # Build left & right oak door leaves as SEPARATE hinged objects for runtime proximity swing
    def join_as_hinged_leaf(name: str, leaf_parts: list[bpy.types.Object], pivot: tuple[float, float, float]) -> bpy.types.Object:
        bpy.ops.object.select_all(action="DESELECT")
        for lp in leaf_parts:
            lp.select_set(True)
        bpy.context.view_layer.objects.active = leaf_parts[0]
        bpy.ops.object.join()
        leaf = bpy.context.active_object
        leaf.name = name
        leaf.data.name = name
        # Move object origin to outer hinge edge while keeping vertices in place
        bpy.context.scene.cursor.location = Vector(pivot)
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
        bpy.context.scene.cursor.location = Vector((0.0, 0.0, 0.0))
        return leaf

    # Left door leaf (viewer's left in Three.js = -X, hinge at x = -0.85)
    left_parts: list[bpy.types.Object] = [
        add_box("DoorLeafL", (0.85, 0.10, 2.26), (-0.43, -hd - 0.055, 1.38), mat_door, 1.5),
        add_box("DoorCenterSeamL", (0.025, 0.12, 2.26), (-0.012, -hd - 0.06, 1.38), mat_seam, 1.0),
    ]
    for px in (-0.64, -0.42, -0.21):
        left_parts.append(add_box(f"DoorPlankL_{px:.2f}", (0.022, 0.112, 2.22), (px, -hd - 0.058, 1.38), mat_seam, 1.0))
    for hz in (0.48, 2.22):
        left_parts.append(add_box(f"DoorRailL_{hz:.2f}", (0.83, 0.115, 0.08), (-0.43, -hd - 0.06, hz), mat_timber, 1.4))
    for hz in (0.68, 2.02):
        left_parts.append(add_box(f"DoorStrapL_{hz:.2f}", (0.58, 0.032, 0.068), (-0.56, -hd - 0.12, hz), mat_iron, 1.0))
        left_parts.append(add_box(f"DoorHingePinL_{hz:.2f}", (0.055, 0.06, 0.115), (-0.84, -hd - 0.125, hz), mat_iron, 1.0))
    left_parts.append(add_box("DoorEscutcheonL", (0.085, 0.028, 0.30), (-0.145, -hd - 0.115, 1.24), mat_iron, 1.0))
    left_parts.append(add_box("DoorHandleGripL", (0.032, 0.075, 0.18), (-0.145, -hd - 0.155, 1.24), mat_iron, 1.0))
    door_left = join_as_hinged_leaf("HQDoorLeft", left_parts, (-0.85, -hd - 0.055, 1.38))

    # Right door leaf (viewer's right in Three.js = +X, hinge at x = +0.85)
    right_parts: list[bpy.types.Object] = [
        add_box("DoorLeafR", (0.85, 0.10, 2.26), (0.43, -hd - 0.055, 1.38), mat_door, 1.5),
        add_box("DoorCenterSeamR", (0.025, 0.12, 2.26), (0.012, -hd - 0.06, 1.38), mat_seam, 1.0),
    ]
    for px in (0.21, 0.42, 0.64):
        right_parts.append(add_box(f"DoorPlankR_{px:.2f}", (0.022, 0.112, 2.22), (px, -hd - 0.058, 1.38), mat_seam, 1.0))
    for hz in (0.48, 2.22):
        right_parts.append(add_box(f"DoorRailR_{hz:.2f}", (0.83, 0.115, 0.08), (0.43, -hd - 0.06, hz), mat_timber, 1.4))
    for hz in (0.68, 2.02):
        right_parts.append(add_box(f"DoorStrapR_{hz:.2f}", (0.58, 0.032, 0.068), (0.56, -hd - 0.12, hz), mat_iron, 1.0))
        right_parts.append(add_box(f"DoorHingePinR_{hz:.2f}", (0.055, 0.06, 0.115), (0.84, -hd - 0.125, hz), mat_iron, 1.0))
    right_parts.append(add_box("DoorEscutcheonR", (0.085, 0.028, 0.30), (0.145, -hd - 0.115, 1.24), mat_iron, 1.0))
    right_parts.append(add_box("DoorHandleGripR", (0.032, 0.075, 0.18), (0.145, -hd - 0.155, 1.24), mat_iron, 1.0))
    door_right = join_as_hinged_leaf("HQDoorRight", right_parts, (0.85, -hd - 0.055, 1.38))
    # Timber porch canopy over HQ entrance
    porch_ang = math.radians(22)
    parts.append(add_roof_slab("DoorAwning", 2.85, 1.25, 0.12, (0, -hd - 0.56, 2.98), porch_ang, mat_slate))
    for sx in (-1.22, 1.22):
        parts.append(add_box(f"AwningBracket_{sx}", (0.12, 0.86, 0.12), (sx, -hd - 0.42, 2.72), mat_timber, 1.0))

    # 7. Crisp recessed windows with frames & open shutters on all 4 walls
    # Front (-Y): 2 ground-floor warm HQ windows + 3 upper windows
    for wx, warm in ((-3.5, True), (3.5, True)):
        parts.extend(add_window(f"WinF_G_{wx}", wx, -hd, 1.65, "-Y", mat_timber, mat_shutter, mat_glass_warm if warm else mat_glass_dark, mat_plinth))
    for wx, warm in ((-3.5, False), (0.0, True), (3.5, False)):
        parts.extend(add_window(f"WinF_U_{wx}", wx, -hd, 4.18, "-Y", mat_timber, mat_shutter, mat_glass_warm if warm else mat_glass_dark, mat_plinth, 0.96, 1.22))

    # Back (+Y)
    for wx in (-3.2, 0.0, 3.2):
        parts.extend(add_window(f"WinB_G_{wx}", wx, hd, 1.65, "+Y", mat_timber, mat_shutter, mat_glass_dark, mat_plinth))
    for wx in (-3.2, 3.2):
        parts.extend(add_window(f"WinB_U_{wx}", wx, hd, 4.18, "+Y", mat_timber, mat_shutter, mat_glass_dark, mat_plinth, 0.96, 1.22))

    # Sides (-X and +X)
    for sx, facing in ((-hw, "-X"), (hw, "+X")):
        parts.extend(add_window(f"WinS_G_{facing}", sx, -0.1, 1.65, facing, mat_timber, mat_shutter, mat_glass_warm if facing == "+X" else mat_glass_dark, mat_plinth))
        parts.extend(add_window(f"WinS_U_{facing}", sx, -0.1, 4.18, facing, mat_timber, mat_shutter, mat_glass_dark, mat_plinth, 0.92, 1.18))

    # Join into a single multi-material mesh so Three.js renders in ~9 draw calls instead of 184
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = "FarmhouseHQ"
    joined.data.name = "FarmhouseHQ"

    total_tris = len(joined.data.polygons)
    total_verts = len(joined.data.vertices)
    print(f"[FARMHOUSE HQ] joined_mats={len(joined.material_slots)} verts={total_verts} polys={total_tris}")

    # Parent hinged doors to FarmhouseHQ? Better: keep them siblings at root level inside GLTF scene
    # so Three.js loads them with exact outer-edge hinge origins and clean `getObjectByName("HQDoorLeft" / "HQDoorRight")`.
    export_objs = [joined, door_left, door_right]
    OUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for eo in export_objs:
        eo.select_set(True)
    bpy.context.view_layer.objects.active = joined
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
        export_image_quality=80,
    )
    print(f"[EXPORTED] {OUT_GLB} ({OUT_GLB.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
