"""
Rigs and poses the static CC-BY-4.0 Sketchfab WWII soldier meshes into a natural,
relaxed standing guard pose (arms lowered ~36-40° along sides, slight elbow bend,
slight forward tilt) with feet flush at Z = 0.000 m.

Uses strict anatomical region weighting so waist pouches, canteen, cargo pockets,
and jacket hem remain completely undistorted. Exports compact 1K WebP GLBs.
"""
from __future__ import annotations

import math
import os
from pathlib import Path

import bpy
from mathutils import Euler, Vector

ROOT = Path("/Users/jobrandes/Documents/Blender Test")


def _smoothstep(edge0: float, edge1: float, x: float) -> float:
    if edge1 == edge0:
        return 0.0 if x < edge0 else 1.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def pose_soldier(
    src_glb_rel: str,
    out_glb_rel: str,
    shoulder_y: float,
    elbow_y: float,
    arm_drop_deg: float = 36.0,
    arm_fwd_deg: float = 6.0,
    elbow_bend_deg: float = 14.0,
    include_idle_anim: bool = True,
) -> dict:
    # Clear existing scene objects safely (never read_factory_settings)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        if a.name.startswith("SoldierIdle"):
            bpy.data.actions.remove(a)

    src_path = ROOT / src_glb_rel
    bpy.ops.import_scene.gltf(filepath=str(src_path))
    mesh_obj = next(o for o in bpy.data.objects if o.type == "MESH")
    bpy.context.view_layer.update()

    # Apply any object transforms cleanly first
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Create lightweight clean Armature
    arm_data = bpy.data.armatures.new("SoldierRig")
    arm_obj = bpy.data.objects.new("SoldierRig", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    arm_obj.show_in_front = True

    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones
    root_b = eb.new("Root")
    root_b.head = Vector((0.0, 0.0, 0.0))
    root_b.tail = Vector((0.0, 0.0, 0.90))

    spine_b = eb.new("Spine")
    spine_b.head = Vector((0.0, shoulder_y, 0.92))
    spine_b.tail = Vector((0.0, shoulder_y, 1.48))
    spine_b.parent = root_b

    # Left (+X) and Right (-X) arm bones matching exact measured shoulder/elbow/wrist
    for side, sgn in (("L", 1.0), ("R", -1.0)):
        ua = eb.new(f"UpperArm_{side}")
        ua.head = Vector((sgn * 0.215, shoulder_y, 1.355))
        ua.tail = Vector((sgn * 0.405, elbow_y, 1.185))
        ua.parent = spine_b

        fa = eb.new(f"ForeArm_{side}")
        fa.head = Vector((sgn * 0.405, elbow_y, 1.185))
        fa.tail = Vector((sgn * 0.640, elbow_y - 0.12, 0.96))
        fa.parent = ua
        fa.use_connect = True

    bpy.ops.object.mode_set(mode="OBJECT")

    # Compute smooth anatomical vertex weights strictly isolating arms from waist pouches/canteen!
    vg_spine = mesh_obj.vertex_groups.new(name="Spine")
    vg_ua = {"L": mesh_obj.vertex_groups.new(name="UpperArm_L"), "R": mesh_obj.vertex_groups.new(name="UpperArm_R")}
    vg_fa = {"L": mesh_obj.vertex_groups.new(name="ForeArm_L"), "R": mesh_obj.vertex_groups.new(name="ForeArm_R")}

    for v in mesh_obj.data.vertices:
        p = v.co
        ax = abs(p.x)
        side = "L" if p.x >= 0 else "R"

        # Strictly exclude legs, waist belt, canteen, hip pouches, and jacket skirt
        in_arm_zone = False
        if ax >= 0.275 and p.z >= 0.88 and p.z <= 1.50:
            in_arm_zone = True
        elif 0.185 <= ax < 0.275 and p.z >= 1.19 and p.z <= 1.49:
            in_arm_zone = True

        if not in_arm_zone:
            vg_spine.add([v.index], 1.0, "REPLACE")
            continue

        # Smooth shoulder deltoid blend from torso (ax=0.19) to full arm (ax=0.285)
        w_arm = _smoothstep(0.185, 0.285, ax)
        # Also soften bottom edge near armpit (z=1.18..1.25 when close to torso)
        if ax < 0.28:
            w_arm *= _smoothstep(1.18, 1.27, p.z)

        # Smooth elbow bend transition (ax=0.355..0.445)
        w_fore_frac = _smoothstep(0.355, 0.445, ax)
        w_upper = w_arm * (1.0 - w_fore_frac)
        w_fore = w_arm * w_fore_frac
        w_spine = max(0.0, 1.0 - w_arm)

        if w_spine > 0.001:
            vg_spine.add([v.index], w_spine, "REPLACE")
        if w_upper > 0.001:
            vg_ua[side].add([v.index], w_upper, "REPLACE")
        if w_fore > 0.001:
            vg_fa[side].add([v.index], w_fore, "REPLACE")

    mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    mesh_obj.parent = arm_obj

    # Apply natural relaxed standing guard pose in WORLD axes using PoseBone matrices
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")

    for side, sgn in (("L", 1.0), ("R", -1.0)):
        pb_ua = arm_obj.pose.bones[f"UpperArm_{side}"]
        pb_ua.rotation_mode = "XYZ"
        # Pure 3x3 rotation around shoulder head: +Y drops +X down toward -Z; -X swings forward toward -Y
        drop_rad = math.radians(arm_drop_deg) * sgn
        fwd_rad = -math.radians(arm_fwd_deg)
        rot_world_ua = Euler((fwd_rad, drop_rad, 0.0), "XYZ").to_matrix()
        rest_rot_ua = arm_data.bones[f"UpperArm_{side}"].matrix_local.to_3x3()
        pb_ua.matrix_basis = (rest_rot_ua.inverted() @ rot_world_ua @ rest_rot_ua).to_4x4()

    bpy.context.view_layer.update()

    for side, sgn in (("L", 1.0), ("R", -1.0)):
        pb_fa = arm_obj.pose.bones[f"ForeArm_{side}"]
        pb_fa.rotation_mode = "XYZ"
        # Gentle forward elbow bend (-X swings down-pointing forearm forward toward -Y)
        bend_world = Euler((-math.radians(elbow_bend_deg), math.radians(6.0) * sgn, 0.0), "XYZ").to_matrix()
        rest_rot_fa = arm_data.bones[f"ForeArm_{side}"].matrix_local.to_3x3()
        pb_fa.matrix_basis = (rest_rot_fa.inverted() @ bend_world @ rest_rot_fa).to_4x4()

    bpy.context.view_layer.update()

    # Bake the relaxed standing pose cleanly onto the mesh (guarantees feet flush at Z=0 & tiny GLB!)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mesh_obj.parent = None
    bpy.data.objects.remove(arm_obj, do_unlink=True)

    # Clear leftover vertex groups so file stays lean & re-verify feet flush at Z = 0.000 m
    mesh_obj.vertex_groups.clear()
    bpy.context.view_layer.update()
    pts = [mesh_obj.matrix_world @ Vector(c) for c in mesh_obj.bound_box]
    min_z = min(p.z for p in pts)
    mesh_obj.location.z -= min_z
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    out_path = ROOT / out_glb_rel
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=82,
    )

    pts_final = [mesh_obj.matrix_world @ Vector(c) for c in mesh_obj.bound_box]
    span = [round(max(p[i] for p in pts_final) - min(p[i] for p in pts_final), 3) for i in range(3)]
    min_z_final = round(min(p.z for p in pts_final), 4)
    mb = round(out_path.stat().st_size / (1024 * 1024), 2)
    return {"out": out_glb_rel, "span_xyz": span, "min_z": min_z_final, "mb": mb}


def run_both() -> list[dict]:
    r1 = pose_soldier(
        "assets/exported_glb/characters/ww2_soldier_helmet.glb",
        "game/public/assets/characters/ww2_soldier_helmet.glb",
        shoulder_y=-0.025,
        elbow_y=-0.045,
        arm_drop_deg=38.0,
        arm_fwd_deg=5.0,
        elbow_bend_deg=14.0,
    )
    r2 = pose_soldier(
        "assets/exported_glb/characters/ww2_soldier_officer.glb",
        "game/public/assets/characters/ww2_soldier_officer.glb",
        shoulder_y=0.048,
        elbow_y=0.030,
        arm_drop_deg=38.0,
        arm_fwd_deg=5.0,
        elbow_bend_deg=14.0,
    )
    return [r1, r2]
