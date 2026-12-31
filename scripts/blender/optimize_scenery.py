"""
Batch optimizer & metric normalizer for Sprint 2 scanned Poly Haven & WWII GLB assets.
Packs compact, real-world scaled, Z=0 ground-snapped .glb files for 60 FPS WebGL.
"""
from __future__ import annotations

import json
import os
import random
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ROOT = Path("/Users/jobrandes/Documents/Blender Test")


def _deselect_all() -> None:
    for o in list(bpy.context.selected_objects):
        o.select_set(False)


def _world_bbox(objs: list[bpy.types.Object]) -> tuple[Vector, Vector]:
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in objs if o.type == "MESH" for c in o.bound_box]
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))


def _resize_images_for_objs(objs: list[bpy.types.Object], max_dim: int = 1024) -> None:
    seen = set()
    for o in objs:
        if o.type != "MESH" or not o.data:
            continue
        for s in o.material_slots:
            if not s.material or not s.material.use_nodes:
                continue
            for n in s.material.node_tree.nodes:
                if n.type == "TEX_IMAGE" and n.image and n.image.name not in seen:
                    seen.add(n.image.name)
                    w, h = n.image.size
                    if max(w, h) > max_dim and w > 0 and h > 0:
                        scale = max_dim / max(w, h)
                        n.image.scale(max(1, int(w * scale)), max(1, int(h * scale)))


def _normalize_and_bake(objs: list[bpy.types.Object], target_span: float, center_z: bool = False) -> None:
    meshes = [o for o in objs if o.type == "MESH"]
    bmin, bmax = _world_bbox(meshes)
    size = bmax - bmin
    horiz_span = max(size.x, size.y)
    s = target_span / horiz_span if horiz_span > 1e-5 else 1.0

    parent = bpy.data.objects.new("_norm_root", None)
    bpy.context.scene.collection.objects.link(parent)
    top = [o for o in objs if o.parent not in set(objs)]
    for o in top:
        mw = o.matrix_world.copy()
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
        o.matrix_world = mw

    parent.scale = (s, s, s)
    bpy.context.view_layer.update()

    bmin, bmax = _world_bbox(meshes)
    cx = (bmin.x + bmax.x) * 0.5
    cy = (bmin.y + bmax.y) * 0.5
    cz = (bmin.z + bmax.z) * 0.5 if center_z else bmin.z
    parent.location = (-cx, -cy, -cz)
    bpy.context.view_layer.update()

    # Unparent keeping baked world transform & apply transforms onto meshes
    _deselect_all()
    for m in meshes:
        mw = m.matrix_world.copy()
        m.parent = None
        m.matrix_world = mw
        m.select_set(True)
    if meshes:
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    for o in list(objs):
        try:
            if o.type != "MESH":
                bpy.data.objects.remove(o, do_unlink=True)
        except ReferenceError:
            pass
    bpy.data.objects.remove(parent, do_unlink=True)


def _decimate_mesh(obj: bpy.types.Object, ratio: float) -> None:
    if ratio >= 0.999:
        return
    _deselect_all()
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new("OptDec", "DECIMATE")
    mod.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=mod.name)


def _thin_leaf_polygons(obj: bpy.types.Object, leaf_mat_substr: str, keep_ratio: float, enlarge: float = 1.65) -> None:
    """Randomly cull excess leaf polygons on million-poly scanned trees while scaling kept leaves slightly so canopy stays lush."""
    leaf_slots = {
        idx for idx, s in enumerate(obj.material_slots)
        if s.material and leaf_mat_substr in s.material.name.lower()
    }
    if not leaf_slots:
        return

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()

    rng = random.Random(42)
    to_delete = []
    to_scale = []
    for f in bm.faces:
        if f.material_index in leaf_slots:
            if rng.random() > keep_ratio:
                to_delete.append(f)
            else:
                to_scale.append(f)

    # Slightly enlarge surviving leaf cards around their own centers so canopy volume stays full
    scaled_verts = set()
    for f in to_scale:
        center = f.calc_center_median()
        for v in f.verts:
            if v not in scaled_verts:
                scaled_verts.add(v)
                v.co = center + (v.co - center) * enlarge

    if to_delete:
        bmesh.ops.delete(bm, geom=to_delete, context="FACES")

    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def _export_selected_glb(objs: list[bpy.types.Object], out_path: Path) -> dict:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    _deselect_all()
    meshes = [o for o in objs if o.name in bpy.data.objects and o.type == "MESH"]
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    tris = sum(sum(max(0, len(p.vertices) - 2) for p in m.data.polygons) for m in meshes)
    mb = round(out_path.stat().st_size / (1024 * 1024), 2)
    for m in meshes:
        bpy.data.objects.remove(m, do_unlink=True)
    return {"file": str(out_path.relative_to(ROOT)), "tris": tris, "mb": mb}


def process_single(
    src_rel: str,
    out_rel: str,
    target_span: float,
    decimate_ratio: float = 1.0,
    keep_name_filter: str | None = None,
    center_z: bool = False,
    max_tex: int = 1024,
    leaf_thin: tuple[str, float, float] | None = None,
) -> dict:
    src = ROOT / src_rel
    out = ROOT / out_rel
    before = {o.name for o in bpy.data.objects}
    bpy.ops.import_scene.gltf(filepath=str(src))
    imported_names = {o.name for o in bpy.data.objects} - before

    if keep_name_filter:
        for name in list(imported_names):
            o = bpy.data.objects.get(name)
            if o and o.type == "MESH" and keep_name_filter not in o.name:
                bpy.data.objects.remove(o, do_unlink=True)
                imported_names.discard(name)

    meshes = [bpy.data.objects[n] for n in imported_names if n in bpy.data.objects and bpy.data.objects[n].type == "MESH"]
    if len(meshes) > 1:
        _deselect_all()
        for m in meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.join()
        meshes = [bpy.context.view_layer.objects.active]

    if leaf_thin and meshes:
        _deselect_all()
        meshes[0].select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        before_sep = {o.name for o in bpy.data.objects}
        bpy.ops.mesh.separate(type="MATERIAL")
        part_names = ({o.name for o in bpy.data.objects} - before_sep) | {meshes[0].name}
        parts = [bpy.data.objects[n] for n in part_names if n in bpy.data.objects]
        for p in parts:
            is_leaf = any(s.material and leaf_thin[0] in s.material.name.lower() for s in p.material_slots)
            if is_leaf:
                _thin_leaf_polygons(p, leaf_thin[0], leaf_thin[1], leaf_thin[2])
            else:
                _decimate_mesh(p, decimate_ratio)
        _deselect_all()
        for p in parts:
            p.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        bpy.ops.object.join()
        meshes = [bpy.context.view_layer.objects.active]
    else:
        for m in meshes:
            _decimate_mesh(m, decimate_ratio)

    live_imported = [bpy.data.objects[n] for n in imported_names if n in bpy.data.objects]
    for m in meshes:
        if m not in live_imported:
            live_imported.append(m)

    _resize_images_for_objs(meshes, max_dim=max_tex)
    _normalize_and_bake(live_imported, target_span=target_span, center_z=center_z)
    return _export_selected_glb(meshes, out)


def run_all() -> list[dict]:
    results = []
    # 1. Scanned Boulder (66k -> ~1.8k tris)
    results.append(process_single(
        "game/public/assets/models/boulder_01/boulder_01_1k.gltf",
        "game/public/assets/models/scanned_boulder.glb",
        target_span=2.2,
        decimate_ratio=0.028,
        max_tex=1024,
    ))
    # 2. Scanned Grass Cluster (tall_a_LOD0 = 290 tris!)
    results.append(process_single(
        "game/public/assets/models/grass_medium_01/grass_medium_01_1k.gltf",
        "game/public/assets/models/scanned_grass.glb",
        target_span=0.95,
        decimate_ratio=1.0,
        keep_name_filter="tall_a_LOD0",
        max_tex=1024,
    ))
    # 3. Scanned Shrub (156k -> ~2.2k tris)
    results.append(process_single(
        "game/public/assets/models/shrub_01/shrub_01_1k.gltf",
        "game/public/assets/models/scanned_shrub.glb",
        target_span=1.8,
        decimate_ratio=0.015,
        max_tex=512,
    ))
    # 4. Scanned Crate (_a parts -> ~3.5k tris)
    results.append(process_single(
        "game/public/assets/models/old_military_crate/old_military_crate_1k.gltf",
        "game/public/assets/models/scanned_crate.glb",
        target_span=1.15,
        decimate_ratio=0.4,
        keep_name_filter="_a",
        max_tex=1024,
    ))
    # 5. Scanned Tree (thin excess leaf quads first, then decimate trunk/branches -> ~4.5k tris!)
    results.append(process_single(
        "assets/raw/trees/island_tree_02/island_tree_02_1k.gltf",
        "game/public/assets/models/scanned_tree.glb",
        target_span=7.5,
        decimate_ratio=0.018,
        max_tex=1024,
        leaf_thin=("leaves", 0.035, 1.85),
    ))
    # 6. WWII Concrete Bunker (normalize 9.8m, 1K tex)
    results.append(process_single(
        "game/public/assets/models/bunker.glb",
        "game/public/assets/models/bunker.glb",
        target_span=9.8,
        decimate_ratio=0.65,
        max_tex=1024,
    ))
    # 7. Stone Farmhouse (normalize 13.5m, 1K tex)
    results.append(process_single(
        "game/public/assets/models/farmhouse.glb",
        "game/public/assets/models/farmhouse.glb",
        target_span=13.5,
        decimate_ratio=0.65,
        max_tex=1024,
    ))
    # 8. Sandbag Barricade (40k -> ~4.5k tris, 3.6m, 1K tex)
    results.append(process_single(
        "game/public/assets/models/sandbag.glb",
        "game/public/assets/models/sandbag.glb",
        target_span=3.6,
        decimate_ratio=0.12,
        max_tex=1024,
    ))
    # 9. P-51 Mustang (40k -> ~16k tris, 11.28m wingspan, centered origin, 1K tex)
    results.append(process_single(
        "game/public/assets/aircraft/p51_mustang.glb",
        "game/public/assets/aircraft/p51_mustang.glb",
        target_span=11.28,
        decimate_ratio=0.42,
        center_z=True,
        max_tex=1024,
    ))
    # 10. WWII Heavy Cargo Truck (498k -> ~22k tris!, 6.8m length, Z=0, 1K tex)
    results.append(process_single(
        "game/public/assets/vehicles/heavy_truck.glb",
        "game/public/assets/vehicles/heavy_truck.glb",
        target_span=6.8,
        decimate_ratio=0.045,
        max_tex=1024,
    ))
    return results
