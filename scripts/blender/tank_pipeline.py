"""
Reusable Blender 5.3.1 lookdev, normalization, rig-pivot, and glTF export pipeline
for historical military tanks.

Safety contract:
- NEVER calls bpy.ops.wm.read_factory_settings() (preserves live Blender MCP add-on).
- Looks up shader nodes by type (e.g. 'BSDF_PRINCIPLED'), never localized node name.
- Blender 5.3.1 safe: uses sky_type='MULTIPLE_SCATTERING' on ShaderNodeTexSky and
  guards sun_disc / sun_elevation / sun_rotation with hasattr().
- Explicitly configures Cycles GPU (METAL on Apple Silicon) with OpenImageDenoise.

Usage (CLI):
  blender --background --python scripts/blender/tank_pipeline.py -- \
    --manifest assets/manifests/m4_sherman.json --render-hero

Usage (via Blender MCP):
  import sys
  sys.path.insert(0, "/Users/jobrandes/Documents/Blender Test/scripts/blender")
  import tank_pipeline
  report = tank_pipeline.run_pipeline(
      "/Users/jobrandes/Documents/Blender Test/assets/manifests/m4_sherman.json",
      project_root="/Users/jobrandes/Documents/Blender Test",
      render_hero=True,
      render_turntable=False,
  )
"""

from __future__ import annotations

import json
import math
import os
import re
import sys
from pathlib import Path
from typing import Any

import bpy
from mathutils import Vector


def _resolve_path(project_root: Path, rel_or_abs: str | None) -> Path | None:
    if not rel_or_abs:
        return None
    p = Path(rel_or_abs)
    return p if p.is_absolute() else (project_root / p).resolve()


def _get_or_create_collection(name: str, parent: bpy.types.Collection | None = None) -> bpy.types.Collection:
    coll = bpy.data.collections.get(name)
    if coll is None:
        coll = bpy.data.collections.new(name)
        target_parent = parent or bpy.context.scene.collection
        target_parent.children.link(coll)
    return coll


def _clear_collection(coll: bpy.types.Collection) -> None:
    for obj in list(coll.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for child in list(coll.children):
        _clear_collection(child)
        bpy.data.collections.remove(child)


def _move_object_to_collection(obj: bpy.types.Object, target: bpy.types.Collection) -> None:
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    target.objects.link(obj)


def _world_bbox(objs: list[bpy.types.Object]) -> tuple[Vector, Vector] | None:
    bpy.context.view_layer.update()
    pts: list[Vector] = []
    for obj in objs:
        if obj.type != "MESH" or obj.data is None or len(obj.data.vertices) == 0:
            continue
        mw = obj.matrix_world
        for corner in obj.bound_box:
            pts.append(mw @ Vector(corner))
    if not pts:
        return None
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))


def _bbox_size(bbox: tuple[Vector, Vector]) -> Vector:
    return bbox[1] - bbox[0]


def _bbox_center(bbox: tuple[Vector, Vector]) -> Vector:
    return (bbox[0] + bbox[1]) * 0.5


def _deselect_all() -> None:
    for obj in bpy.context.selected_objects:
        obj.select_set(False)


def _collect_hierarchy(root: bpy.types.Object) -> list[bpy.types.Object]:
    result = [root]
    for child in root.children:
        result.extend(_collect_hierarchy(child))
    return result


def _safe_set_parent_keep_world(child: bpy.types.Object, parent: bpy.types.Object) -> None:
    bpy.context.view_layer.update()
    mw = child.matrix_world.copy()
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()
    child.matrix_world = mw
    bpy.context.view_layer.update()


def configure_cycles_gpu(samples: int = 64, width: int = 1280, height: int = 720) -> dict[str, Any]:
    """Configure Cycles on Apple Silicon Metal GPU with denoising and AgX."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    info: dict[str, Any] = {"engine": scene.render.engine}

    if hasattr(scene, "cycles"):
        scene.cycles.device = "GPU"
        scene.cycles.samples = samples
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.adaptive_threshold = 0.02
        scene.cycles.use_denoising = True
        try:
            enum_items = [i.identifier for i in scene.cycles.bl_rna.properties["denoiser"].enum_items]
            if "OPENIMAGEDENOISE" in enum_items:
                scene.cycles.denoiser = "OPENIMAGEDENOISE"
            info["denoiser"] = scene.cycles.denoiser
        except Exception as exc:
            info["denoiser_warning"] = str(exc)

    cycles_addon = bpy.context.preferences.addons.get("cycles")
    if cycles_addon is not None:
        cprefs = cycles_addon.preferences
        try:
            device_types = [i.identifier for i in cprefs.bl_rna.properties["compute_device_type"].enum_items]
            if "METAL" in device_types:
                cprefs.compute_device_type = "METAL"
            elif "CUDA" in device_types:
                cprefs.compute_device_type = "CUDA"
            if hasattr(cprefs, "refresh_devices"):
                cprefs.refresh_devices()
            elif hasattr(cprefs, "get_devices"):
                cprefs.get_devices()
            enabled_devices = []
            for dev in cprefs.devices:
                if dev.type == cprefs.compute_device_type:
                    dev.use = True
                    enabled_devices.append(dev.name)
                elif dev.type == "CPU":
                    dev.use = False
            info["compute_device_type"] = cprefs.compute_device_type
            info["enabled_gpu_devices"] = enabled_devices
        except Exception as exc:
            info["cycles_prefs_warning"] = str(exc)

    # Color management: prefer AgX
    try:
        vt_items = [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items]
        if "AgX" in vt_items:
            scene.view_settings.view_transform = "AgX"
        look_items = [i.identifier for i in scene.view_settings.bl_rna.properties["look"].enum_items]
        for candidate in ("AgX - Medium High Contrast", "AgX - Base Contrast", "None"):
            if candidate in look_items:
                scene.view_settings.look = candidate
                break
        scene.view_settings.exposure = 0.0
        info["view_transform"] = scene.view_settings.view_transform
        info["look"] = scene.view_settings.look
    except Exception as exc:
        info["color_mgmt_warning"] = str(exc)

    return info


def import_tank(source_path: Path, collection: bpy.types.Collection) -> list[bpy.types.Object]:
    """Import a .glb/.gltf/.fbx asset cleanly into an isolated collection."""
    if not source_path.exists():
        raise FileNotFoundError(f"Source model not found: {source_path}")

    existing_names = {o.name for o in bpy.data.objects}
    ext = source_path.suffix.lower()

    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=str(source_path))
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=str(source_path))
    elif ext == ".obj":
        if hasattr(bpy.ops.wm, "obj_import"):
            bpy.ops.wm.obj_import(filepath=str(source_path))
        else:
            bpy.ops.import_scene.obj(filepath=str(source_path))
    else:
        raise ValueError(f"Unsupported tank asset format: {ext}")

    imported = [o for o in bpy.data.objects if o.name not in existing_names]
    for obj in imported:
        _move_object_to_collection(obj, collection)
    return imported


def normalize_transform(
    tank_id: str,
    imported_objs: list[bpy.types.Object],
    collection: bpy.types.Collection,
    target_length_m: float,
    forward_axis: str = "-Y",
) -> tuple[bpy.types.Object, dict[str, Any]]:
    """Create ROOT_<id>, orient along forward axis, scale to real-world meters, snap min Z to 0."""
    meshes = [o for o in imported_objs if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("No MESH objects found after import.")

    bbox_before = _world_bbox(meshes)
    if bbox_before is None:
        raise RuntimeError("Could not compute bounding box for imported meshes.")
    size_before = _bbox_size(bbox_before)

    # Create root empty
    root = bpy.data.objects.new(f"ROOT_{tank_id}", None)
    root.empty_display_type = "ARROWS"
    root.empty_display_size = 1.0
    collection.objects.link(root)

    # Parent top-level imported objects to root
    imported_set = set(imported_objs)
    top_level = [o for o in imported_objs if o.parent not in imported_set]
    for obj in top_level:
        _safe_set_parent_keep_world(obj, root)

    # Auto-align longest horizontal axis with desired forward_axis (-Y or +Y)
    rotated_deg = 0.0
    if size_before.x > size_before.y * 1.15:
        rotated_deg = 90.0
        root.rotation_euler = (0.0, 0.0, math.radians(rotated_deg))
        bpy.context.view_layer.update()

    bbox_oriented = _world_bbox(meshes)
    size_oriented = _bbox_size(bbox_oriented)
    current_length = max(size_oriented.x, size_oriented.y)
    scale_factor = target_length_m / current_length if current_length > 1e-6 else 1.0

    root.scale = (scale_factor, scale_factor, scale_factor)
    bpy.context.view_layer.update()

    # Center X/Y around origin and snap bottom (min Z) to Z = 0.0
    bbox_scaled = _world_bbox(meshes)
    center_scaled = _bbox_center(bbox_scaled)
    root.location.x -= center_scaled.x
    root.location.y -= center_scaled.y
    root.location.z -= bbox_scaled[0].z
    bpy.context.view_layer.update()

    bbox_after = _world_bbox(meshes)
    size_after = _bbox_size(bbox_after)

    return root, {
        "bbox_before_size_m": [round(v, 4) for v in size_before],
        "bbox_after_size_m": [round(v, 4) for v in size_after],
        "bbox_after_min_z_m": round(bbox_after[0].z, 5),
        "scale_factor": round(scale_factor, 5),
        "auto_rotated_z_deg": rotated_deg,
        "forward_axis": forward_axis,
    }


def _match_part(name: str, matchers: dict[str, list[str]]) -> str | None:
    lower = name.lower()
    # Check barrel first so "turret_gun_barrel" goes to barrel, then turret, then hull
    for part in ("barrel", "turret", "hull"):
        for pat in matchers.get(part, []):
            if re.search(pat, lower):
                return part
    return None


def verify_or_build_pivots(
    root: bpy.types.Object,
    imported_objs: list[bpy.types.Object],
    collection: bpy.types.Collection,
    matchers: dict[str, list[str]],
    manual_pivots: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Ensure PIVOT_Hull -> PIVOT_Turret -> PIVOT_Barrel hierarchy exists."""
    meshes = [o for o in imported_objs if o.type == "MESH"]
    manual_pivots = manual_pivots or {}

    if len(meshes) == 1:
        # Fused single mesh: don't corrupt geometry, flag for manual separation
        pivot_hull = bpy.data.objects.new("PIVOT_Hull", None)
        pivot_hull.empty_display_type = "PLAIN_AXES"
        collection.objects.link(pivot_hull)
        _safe_set_parent_keep_world(pivot_hull, root)
        _safe_set_parent_keep_world(meshes[0], pivot_hull)
        return {
            "status": "needs_manual_separation",
            "reason": "Source model contains a single fused mesh; turret and barrel cannot be safely auto-separated without manual selection.",
            "mesh_count": 1,
            "pivots": {"hull": pivot_hull.name, "turret": None, "barrel": None},
            "assignments": {"hull": [meshes[0].name], "turret": [], "barrel": []},
        }

    # If the source already has cleanly named pivot empties, report them directly
    existing_pivots = {o.name: o for o in imported_objs if o.type == "EMPTY"}
    if all(n in existing_pivots for n in ("PIVOT_Hull", "PIVOT_Turret", "PIVOT_Barrel")):
        return {
            "status": "existing_pivots_verified",
            "mesh_count": len(meshes),
            "pivots": {
                "hull": "PIVOT_Hull",
                "turret": "PIVOT_Turret",
                "barrel": "PIVOT_Barrel",
            },
        }

    buckets: dict[str, list[bpy.types.Object]] = {"hull": [], "turret": [], "barrel": [], "unmatched": []}
    for m in meshes:
        part = _match_part(m.name, matchers)
        # Also check parent name if mesh name is generic like "Object_4"
        if part is None and m.parent is not None:
            part = _match_part(m.parent.name, matchers)
        if part:
            buckets[part].append(m)
        else:
            buckets["unmatched"].append(m)

    # Create pivots
    hull_pivot = bpy.data.objects.new("PIVOT_Hull", None)
    hull_pivot.empty_display_type = "CUBE"
    hull_pivot.empty_display_size = 0.5
    hull_pivot.location = (0.0, 0.0, 0.0)
    collection.objects.link(hull_pivot)
    _safe_set_parent_keep_world(hull_pivot, root)

    turret_pivot = bpy.data.objects.new("PIVOT_Turret", None)
    turret_pivot.empty_display_type = "CIRCLE"
    turret_pivot.empty_display_size = 1.0
    turret_pos = Vector(manual_pivots["turret_ring_world"]) if manual_pivots.get("turret_ring_world") else None
    if turret_pos is None and buckets["turret"]:
        tb = _world_bbox(buckets["turret"])
        tc = _bbox_center(tb)
        turret_pos = Vector((tc.x, tc.y, tb[0].z))
    elif turret_pos is None:
        all_b = _world_bbox(meshes)
        all_c = _bbox_center(all_b)
        turret_pos = Vector((all_c.x, all_c.y, all_b[0].z + _bbox_size(all_b).z * 0.62))
    turret_pivot.location = turret_pos
    collection.objects.link(turret_pivot)
    _safe_set_parent_keep_world(turret_pivot, hull_pivot)

    barrel_pivot = bpy.data.objects.new("PIVOT_Barrel", None)
    barrel_pivot.empty_display_type = "ARROWS"
    barrel_pivot.empty_display_size = 0.6
    barrel_pos = Vector(manual_pivots["trunnion_world"]) if manual_pivots.get("trunnion_world") else None
    if barrel_pos is None and buckets["barrel"]:
        bb = _world_bbox(buckets["barrel"])
        bc = _bbox_center(bb)
        # Put trunnion at rear edge along whichever Y direction is closer to turret center
        y_rear = bb[0].y if abs(bb[0].y - turret_pos.y) < abs(bb[1].y - turret_pos.y) else bb[1].y
        barrel_pos = Vector((bc.x, y_rear, bc.z))
    elif barrel_pos is None:
        barrel_pos = turret_pos + Vector((0.0, -0.8, 0.4))
    barrel_pivot.location = barrel_pos
    collection.objects.link(barrel_pivot)
    _safe_set_parent_keep_world(barrel_pivot, turret_pivot)

    # Parent matched meshes cleanly without moving them
    for m in buckets["hull"] + buckets["unmatched"]:
        _safe_set_parent_keep_world(m, hull_pivot)
    for m in buckets["turret"]:
        _safe_set_parent_keep_world(m, turret_pivot)
    for m in buckets["barrel"]:
        _safe_set_parent_keep_world(m, barrel_pivot)

    status = "pivots_built" if (buckets["turret"] and buckets["barrel"]) else "pivots_partial_needs_review"
    return {
        "status": status,
        "mesh_count": len(meshes),
        "pivots": {
            "hull": hull_pivot.name,
            "turret": turret_pivot.name,
            "barrel": barrel_pivot.name,
        },
        "pivot_world_locations": {
            "turret": [round(v, 4) for v in turret_pivot.matrix_world.translation],
            "barrel": [round(v, 4) for v in barrel_pivot.matrix_world.translation],
        },
        "assignments": {
            k: [o.name for o in v] for k, v in buckets.items()
        },
    }


def audit_materials(objs: list[bpy.types.Object]) -> dict[str, Any]:
    """Audit Principled BSDF materials and verify image color spaces (by node type, never name)."""
    seen_mats = set()
    issues: list[str] = []
    fixed_colorspaces: list[str] = []

    for obj in objs:
        if obj.type != "MESH" or not obj.data:
            continue
        for slot in obj.material_slots:
            mat = slot.material
            if mat is None or mat.name in seen_mats or not mat.use_nodes or mat.node_tree is None:
                continue
            seen_mats.add(mat.name)
            bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf is None:
                issues.append(f"{mat.name}: missing BSDF_PRINCIPLED node")
                continue

            for sock_name, expected_cs in (
                ("Base Color", "sRGB"),
                ("Metallic", "Non-Color"),
                ("Roughness", "Non-Color"),
                ("Normal", "Non-Color"),
            ):
                sock = bsdf.inputs.get(sock_name)
                if sock and sock.is_linked:
                    src = sock.links[0].from_node
                    if src.type == "TEX_IMAGE" and src.image is not None:
                        img = src.image
                        if expected_cs == "Non-Color" and img.colorspace_settings.name == "sRGB":
                            img.colorspace_settings.name = "Non-Color"
                            fixed_colorspaces.append(f"{mat.name}.{sock_name} -> Non-Color")
                        if not img.packed_file and img.filepath:
                            resolved = bpy.path.abspath(img.filepath)
                            if not os.path.exists(resolved):
                                issues.append(f"{mat.name}: missing image '{img.filepath}'")

    return {
        "material_count": len(seen_mats),
        "fixed_colorspaces": fixed_colorspaces,
        "issues": issues,
    }


def setup_world_lighting(lighting_cfg: dict[str, Any], project_root: Path) -> dict[str, Any]:
    """Configure HDRI world or Blender 5.3.1 MULTIPLE_SCATTERING physical sky."""
    scene = bpy.context.scene
    world = scene.world or bpy.data.worlds.new("LookdevWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    out.location = (400, 0)
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.location = (180, 0)
    bg.inputs["Strength"].default_value = float(lighting_cfg.get("strength", 1.0))
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    hdri_path = _resolve_path(project_root, lighting_cfg.get("hdri_path"))
    if hdri_path is not None and hdri_path.exists():
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        env.location = (-160, 0)
        env.image = bpy.data.images.load(str(hdri_path), check_existing=True)
        nt.links.new(env.outputs["Color"], bg.inputs["Color"])
        return {"mode": "hdri", "hdri_path": str(hdri_path)}

    # Physical sky fallback (Blender 5.3.1 safe: MULTIPLE_SCATTERING instead of NISHITA)
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.location = (-160, 0)
    available_types = [i.identifier for i in sky.bl_rna.properties["sky_type"].enum_items]
    preferred_type = lighting_cfg.get("sky_type", "MULTIPLE_SCATTERING")
    if preferred_type in available_types:
        sky.sky_type = preferred_type
    elif "MULTIPLE_SCATTERING" in available_types:
        sky.sky_type = "MULTIPLE_SCATTERING"
    elif "NISHITA" in available_types:
        sky.sky_type = "NISHITA"

    if hasattr(sky, "sun_disc"):
        sky.sun_disc = True
    if hasattr(sky, "sun_elevation"):
        sky.sun_elevation = math.radians(float(lighting_cfg.get("sun_elevation_deg", 24.0)))
    if hasattr(sky, "sun_rotation"):
        sky.sun_rotation = math.radians(float(lighting_cfg.get("sun_rotation_deg", 135.0)))

    bg.inputs["Strength"].default_value = float(lighting_cfg.get("strength", 0.35))
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    return {"mode": "physical_sky", "sky_type": sky.sky_type}


def build_diorama_pad(
    collection: bpy.types.Collection,
    diorama_cfg: dict[str, Any],
    project_root: Path,
) -> bpy.types.Object:
    """Create a realistic dirt/gravel ground pad disk with subtle rim bevel and PBR maps."""
    radius = float(diorama_cfg.get("radius_m", 7.5))
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=radius, depth=0.35, location=(0.0, 0.0, -0.175))
    pad = bpy.context.active_object
    pad.name = "DIORAMA_Pad"
    _move_object_to_collection(pad, collection)
    bpy.ops.object.shade_smooth()

    mat = bpy.data.materials.new("MAT_Diorama_GravelDirt")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.88

    albedo = _resolve_path(project_root, diorama_cfg.get("albedo_texture"))
    rough = _resolve_path(project_root, diorama_cfg.get("roughness_texture"))
    normal = _resolve_path(project_root, diorama_cfg.get("normal_texture"))

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-750, 0)
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.location = (-560, 0)
    mapping.inputs["Scale"].default_value = (4.5, 4.5, 4.5)
    nt.links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])

    if albedo and albedo.exists():
        img_node = nt.nodes.new("ShaderNodeTexImage")
        img_node.location = (-320, 220)
        img_node.image = bpy.data.images.load(str(albedo), check_existing=True)
        img_node.image.colorspace_settings.name = "sRGB"
        nt.links.new(mapping.outputs["Vector"], img_node.inputs["Vector"])
        nt.links.new(img_node.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        # Clean procedural gravel-dirt fallback shader for lookdev previews only
        noise_big = nt.nodes.new("ShaderNodeTexNoise")
        noise_big.location = (-380, 240)
        noise_big.inputs["Scale"].default_value = 8.0
        noise_big.inputs["Detail"].default_value = 10.0
        nt.links.new(mapping.outputs["Vector"], noise_big.inputs["Vector"])
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.location = (-180, 240)
        ramp.color_ramp.elements[0].color = (0.14, 0.11, 0.08, 1.0)
        ramp.color_ramp.elements[1].color = (0.29, 0.24, 0.18, 1.0)
        nt.links.new(noise_big.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    if rough and rough.exists():
        r_node = nt.nodes.new("ShaderNodeTexImage")
        r_node.location = (-320, -20)
        r_node.image = bpy.data.images.load(str(rough), check_existing=True)
        r_node.image.colorspace_settings.name = "Non-Color"
        nt.links.new(mapping.outputs["Vector"], r_node.inputs["Vector"])
        nt.links.new(r_node.outputs["Color"], bsdf.inputs["Roughness"])

    if normal and normal.exists():
        n_node = nt.nodes.new("ShaderNodeTexImage")
        n_node.location = (-320, -280)
        n_node.image = bpy.data.images.load(str(normal), check_existing=True)
        n_node.image.colorspace_settings.name = "Non-Color"
        n_map = nt.nodes.new("ShaderNodeNormalMap")
        n_map.location = (-80, -280)
        n_map.inputs["Strength"].default_value = 1.0
        nt.links.new(mapping.outputs["Vector"], n_node.inputs["Vector"])
        nt.links.new(n_node.outputs["Color"], n_map.inputs["Color"])
        nt.links.new(n_map.outputs["Normal"], bsdf.inputs["Normal"])

    pad.data.materials.append(mat)
    return pad


def setup_turntable_camera(
    collection: bpy.types.Collection,
    target_bbox: tuple[Vector, Vector],
    tt_cfg: dict[str, Any],
) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Place a 50mm hero/turntable camera aimed at the tank's bounding sphere center."""
    center = _bbox_center(target_bbox)
    size = _bbox_size(target_bbox)
    radius = size.length * 0.5
    lens_mm = float(tt_cfg.get("camera_lens_mm", 50.0))
    elevation_rad = math.radians(float(tt_cfg.get("elevation_deg", 16.0)))

    pivot = bpy.data.objects.new("CAM_TurntablePivot", None)
    pivot.location = center
    collection.objects.link(pivot)
    bpy.context.view_layer.update()

    cam_data = bpy.data.cameras.new("CAM_Hero")
    cam_data.lens = lens_mm
    cam_data.clip_start = 0.05
    cam_data.clip_end = 200.0
    cam_obj = bpy.data.objects.new("CAM_Hero", cam_data)
    collection.objects.link(cam_obj)

    # Frame cleanly with comfortable margin; parent directly with local offset
    fov = 2.0 * math.atan((cam_data.sensor_width * 0.5) / lens_mm)
    dist = max(6.0, (radius / math.sin(fov * 0.5)) * 1.15)
    cam_obj.parent = pivot
    cam_obj.location = Vector((
        dist * math.cos(elevation_rad) * 0.72,
        -dist * math.cos(elevation_rad) * 0.72,
        dist * math.sin(elevation_rad),
    ))
    bpy.context.view_layer.update()

    track = cam_obj.constraints.new(type="TRACK_TO")
    track.target = pivot
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"

    # Linear 360 turntable animation
    frames = int(tt_cfg.get("frames", 72))
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = frames
    scene.frame_set(1)
    pivot.rotation_euler = (0.0, 0.0, 0.0)
    pivot.keyframe_insert(data_path="rotation_euler", index=2, frame=1)
    pivot.rotation_euler = (0.0, 0.0, math.radians(360.0))
    pivot.keyframe_insert(data_path="rotation_euler", index=2, frame=frames + 1)

    if pivot.animation_data and pivot.animation_data.action:
        action = pivot.animation_data.action
        fcurves = getattr(action, "fcurves", None)
        if fcurves is not None:
            for fc in fcurves:
                for kp in fc.keyframe_points:
                    kp.interpolation = "LINEAR"

    scene.camera = cam_obj
    return cam_obj, pivot


def export_game_glb(
    root: bpy.types.Object,
    output_glb: Path,
    output_meta: Path,
    manifest: dict[str, Any],
    stats: dict[str, Any],
) -> dict[str, Any]:
    """Export only ROOT_<id> and its descendants to a clean, game-ready .glb + .meta.json."""
    output_glb.parent.mkdir(parents=True, exist_ok=True)
    output_meta.parent.mkdir(parents=True, exist_ok=True)

    _deselect_all()
    hierarchy = _collect_hierarchy(root)
    for obj in hierarchy:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root

    export_cfg = manifest.get("export", {})
    bpy.ops.export_scene.gltf(
        filepath=str(output_glb),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=bool(export_cfg.get("draco_compression", False)),
    )

    meshes = [o for o in hierarchy if o.type == "MESH"]
    tri_count = sum(
        sum(max(0, len(p.vertices) - 2) for p in o.data.polygons)
        for o in meshes if o.data
    )
    file_size_mb = round(output_glb.stat().st_size / (1024 * 1024), 2) if output_glb.exists() else 0.0

    meta = {
        "id": manifest["id"],
        "display_name": manifest.get("display_name", manifest["id"]),
        "era": manifest.get("era", ""),
        "glb_path": str(output_glb.name),
        "dimensions_m": stats.get("normalize", {}).get("bbox_after_size_m"),
        "triangle_count": tri_count,
        "mesh_count": len(meshes),
        "file_size_mb": file_size_mb,
        "pivots": stats.get("pivots", {}).get("pivots", {}),
        "pivot_status": stats.get("pivots", {}).get("status"),
        "elevation_deg": manifest.get("elevation_deg", {"min": -10, "max": 25}),
        "history": manifest.get("history", {}),
    }
    output_meta.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def run_pipeline(
    manifest_path: str | Path,
    project_root: str | Path | None = None,
    render_hero: bool = True,
    render_turntable: bool = False,
    save_blend: bool = True,
) -> dict[str, Any]:
    manifest_file = Path(manifest_path).resolve()
    root_dir = Path(project_root).resolve() if project_root else manifest_file.parents[2]
    manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
    tank_id = manifest["id"]

    # Clean old default Cube/Light/Camera safely without read_factory_settings()
    for default_name in ("Cube", "Light", "Camera"):
        obj = bpy.data.objects.get(default_name)
        if obj is not None:
            bpy.data.objects.remove(obj, do_unlink=True)

    tank_coll = _get_or_create_collection(f"Tank_{tank_id}")
    lookdev_coll = _get_or_create_collection(f"Lookdev_{tank_id}")
    _clear_collection(tank_coll)
    _clear_collection(lookdev_coll)

    report: dict[str, Any] = {"id": tank_id, "blender_version": bpy.app.version_string}

    source_path = _resolve_path(root_dir, manifest["source_file"])
    imported = import_tank(source_path, tank_coll)
    report["imported_count"] = len(imported)

    root, norm_info = normalize_transform(
        tank_id=tank_id,
        imported_objs=imported,
        collection=tank_coll,
        target_length_m=float(manifest["target_length_m"]),
        forward_axis=manifest.get("forward_axis", "-Y"),
    )
    report["normalize"] = norm_info

    pivot_info = verify_or_build_pivots(
        root=root,
        imported_objs=imported,
        collection=tank_coll,
        matchers=manifest.get("pivot_matchers", {}),
        manual_pivots=manifest.get("manual_pivots"),
    )
    report["pivots"] = pivot_info

    mat_info = audit_materials(imported)
    report["materials"] = mat_info

    tt_cfg = manifest.get("turntable", {})
    res = tt_cfg.get("resolution", [1280, 720])
    report["cycles"] = configure_cycles_gpu(
        samples=int(tt_cfg.get("samples", 64)),
        width=int(res[0]),
        height=int(res[1]),
    )
    report["lighting"] = setup_world_lighting(manifest.get("lighting", {}), root_dir)

    build_diorama_pad(lookdev_coll, manifest.get("diorama", {}), root_dir)
    meshes = [o for o in imported if o.type == "MESH"]
    tank_bbox = _world_bbox(meshes)
    setup_turntable_camera(lookdev_coll, tank_bbox, tt_cfg)

    render_dir = root_dir / "renders" / tank_id
    render_dir.mkdir(parents=True, exist_ok=True)
    if render_hero:
        hero_path = render_dir / "hero_3q.png"
        bpy.context.scene.frame_set(1)
        bpy.context.scene.render.filepath = str(hero_path)
        bpy.ops.render.render(write_still=True)
        report["hero_render"] = str(hero_path)

    if render_turntable:
        tt_dir = render_dir / "turntable"
        tt_dir.mkdir(parents=True, exist_ok=True)
        bpy.context.scene.render.filepath = str(tt_dir / "frame_")
        bpy.ops.render.render(animation=True)
        report["turntable_dir"] = str(tt_dir)

    export_cfg = manifest.get("export", {})
    output_glb = _resolve_path(root_dir, export_cfg["output_glb"])
    output_meta = _resolve_path(root_dir, export_cfg["output_meta"])
    report["export"] = export_game_glb(root, output_glb, output_meta, manifest, report)

    if save_blend:
        blend_path = root_dir / "assets" / "blender" / "tanks" / f"{tank_id}_lookdev.blend"
        blend_path.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
        report["blend_file"] = str(blend_path)

    return report


def _parse_cli_args() -> dict[str, Any]:
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        return {}
    opts: dict[str, Any] = {"render_hero": False, "render_turntable": False}
    i = 0
    while i < len(argv):
        tok = argv[i]
        if tok == "--manifest" and i + 1 < len(argv):
            opts["manifest"] = argv[i + 1]
            i += 2
        elif tok == "--render-hero":
            opts["render_hero"] = True
            i += 1
        elif tok == "--render-turntable":
            opts["render_turntable"] = True
            i += 1
        else:
            i += 1
    return opts


if __name__ == "__main__":
    cli = _parse_cli_args()
    if cli.get("manifest"):
        out = run_pipeline(
            cli["manifest"],
            render_hero=cli["render_hero"],
            render_turntable=cli["render_turntable"],
        )
        print(json.dumps(out, indent=2))
