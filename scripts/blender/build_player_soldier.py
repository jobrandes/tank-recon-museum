"""
Builds normalized `player_soldier.glb` from `ww2_player_animated.glb` (clean single
PlayerSoldierMesh + PBR metallicRoughness textures + SoldierRig) and Mixamo FBX
movement clips:
  - Idle.fbx    -> Action "Idle" (in-place, 30 fps)
  - Walking.fbx -> Action "Walk" (in-place, 30 fps)
  - Running.fbx -> Action "Run"  (in-place, 30 fps, exact calibrated retarget)

Verified against Walking-2.fbx (same "without skin" export format as Running.fbx)
to eliminate any rest-pose/roll mismatch or broken bone twists.

Run headlessly:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/blender/build_player_soldier.py
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

ROOT = Path("/Users/jobrandes/Documents/Blender Test")
MIXAMO_DIR = ROOT / "assets" / "mixamo"
BASE_GLB = ROOT / "game" / "public" / "assets" / "characters" / "ww2_player_animated.glb"
OUT_EXPORT = ROOT / "assets" / "exported_glb" / "characters" / "player_soldier.glb"
OUT_PUBLIC = ROOT / "game" / "public" / "assets" / "characters" / "player_soldier.glb"
PREVIEW_DIR = ROOT / "renders" / "player_soldier_verify"

TARGET_BONES = [
    "Hips",
    "Spine",
    "Spine1",
    "Spine2",
    "Neck",
    "Head",
    "LeftShoulder",
    "LeftArm",
    "LeftForeArm",
    "LeftHand",
    "RightShoulder",
    "RightArm",
    "RightForeArm",
    "RightHand",
    "LeftUpLeg",
    "LeftLeg",
    "LeftFoot",
    "RightUpLeg",
    "RightLeg",
    "RightFoot",
]


def set_action(arm: bpy.types.Object, act: bpy.types.Action) -> None:
    if not arm.animation_data:
        arm.animation_data_create()
    arm.animation_data.action = act
    if hasattr(act, "slots") and act.slots and hasattr(arm.animation_data, "action_slot"):
        # Match armature slot if available, else first slot
        arm_slot = next((s for s in act.slots if getattr(s, "target_id_type", "") == "OBJECT"), act.slots[0])
        arm.animation_data.action_slot = arm_slot


def import_fbx_armature_only(fbx_path: Path, tag: str) -> tuple[bpy.types.Object, bpy.types.Action]:
    before_objs = set(bpy.data.objects)
    before_acts = set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=str(fbx_path))
    new_objs = [o for o in bpy.data.objects if o not in before_objs]
    new_acts = [a for a in bpy.data.actions if a not in before_acts]

    arm = next(o for o in new_objs if o.type == "ARMATURE")
    arm.name = f"TMP_{tag}"

    # Remove imported meshes/empties immediately so no duplicate meshes can leak into scene
    for o in new_objs:
        if o is not arm:
            bpy.data.objects.remove(o, do_unlink=True)

    # Pick the Mixamo Layer0 action belonging to this FBX
    mix_act = next((a for a in new_acts if "mixamo.com|Layer0" in a.name), None)
    if mix_act is None:
        mix_act = next((a for a in new_acts if "mixamo" in a.name.lower()), new_acts[0])

    # Remove all other leftover actions from this FBX
    for a in new_acts:
        if a is not mix_act:
            bpy.data.actions.remove(a)

    set_action(arm, mix_act)
    bpy.context.view_layer.update()
    return arm, mix_act


def get_world_pose_mats(arm: bpy.types.Object) -> dict[str, Matrix]:
    bpy.context.view_layer.update()
    return {bn: (arm.matrix_world @ arm.pose.bones[bn].matrix).copy() for bn in TARGET_BONES if bn in arm.pose.bones}


def compute_calibration(arm_ref: bpy.types.Object, act_ref: bpy.types.Action, arm_noskin: bpy.types.Object, act_noskin: bpy.types.Action) -> dict[str, Matrix]:
    """
    Computes exact per-bone 3x3 calibration matrix C[bone] such that:
        R_ref(t) == R_noskin(t) @ C[bone]
    using Walking.fbx (with skin / exact bind pose) vs Walking-2.fbx (without skin).
    """
    set_action(arm_ref, act_ref)
    set_action(arm_noskin, act_noskin)
    bpy.context.scene.frame_set(1)
    bpy.context.view_layer.update()

    m_ref = get_world_pose_mats(arm_ref)
    m_ns = get_world_pose_mats(arm_noskin)
    calib: dict[str, Matrix] = {}
    for bn in TARGET_BONES:
        r_ref = m_ref[bn].to_3x3().normalized()
        r_ns = m_ns[bn].to_3x3().normalized()
        calib[bn] = r_ns.inverted() @ r_ref

    # Verify calibration error across ALL frames of Walking.fbx vs Walking-2.fbx
    f0 = int(round(act_ref.frame_range[0]))
    f1 = int(round(act_ref.frame_range[1]))
    max_deg = 0.0
    worst_bone = ""
    max_hips_mm = 0.0
    for fr in range(f0, f1 + 1):
        bpy.context.scene.frame_set(fr)
        bpy.context.view_layer.update()
        mr = get_world_pose_mats(arm_ref)
        mn = get_world_pose_mats(arm_noskin)
        hp_err = (mr["Hips"].translation - mn["Hips"].translation).length * 1000.0
        if hp_err > max_hips_mm:
            max_hips_mm = hp_err
        for bn in TARGET_BONES:
            rr = mr[bn].to_3x3().normalized()
            rp = (mn[bn].to_3x3().normalized() @ calib[bn]).normalized()
            q_diff = (rr.inverted() @ rp).to_quaternion()
            angle_deg = math.degrees(2.0 * math.acos(min(1.0, abs(q_diff.w))))
            if angle_deg > max_deg:
                max_deg = angle_deg
                worst_bone = f"{bn}@f{fr}"
    print(f"[CALIB VERIFY] Walking vs Walking-2 across frames {f0}..{f1}: max_rot_err={max_deg:.4f} deg ({worst_bone}), max_hips_err={max_hips_mm:.3f} mm")
    return calib


def bake_retargeted_action(
    target_arm: bpy.types.Object,
    src_arm: bpy.types.Object,
    src_act: bpy.types.Action,
    out_name: str,
    calib: dict[str, Matrix] | None = None,
    trim_end_frame: int | None = None,
) -> tuple[bpy.types.Action, dict]:
    """
    Bakes `src_act` from `src_arm` onto `target_arm` cleanly in world space,
    creating a brand-new Action named `out_name` starting at frame 0 (30 fps).
    """
    set_action(src_arm, src_act)
    f0 = int(round(src_act.frame_range[0]))
    f1 = int(round(src_act.frame_range[1]))
    if trim_end_frame is not None:
        f1 = min(f1, trim_end_frame)

    new_act = bpy.data.actions.new(name=out_name)
    new_act.use_fake_user = True
    set_action(target_arm, new_act)

    # Set quaternion rotation mode on all target bones for smooth glTF SLERP & zero gimbal lock
    for bn in TARGET_BONES:
        pb = target_arm.pose.bones[bn]
        pb.rotation_mode = "QUATERNION"

    # Pre-sample world transforms from source armature frame-by-frame
    samples = []
    for fr in range(f0, f1 + 1):
        bpy.context.scene.frame_set(fr)
        bpy.context.view_layer.update()
        frame_mats = {}
        for bn in TARGET_BONES:
            sm = (src_arm.matrix_world @ src_arm.pose.bones[bn].matrix).copy()
            if calib is not None:
                r = (sm.to_3x3().normalized() @ calib[bn]).normalized()
                m = r.to_4x4()
                m.translation = sm.translation
                frame_mats[bn] = m
            else:
                frame_mats[bn] = sm
        samples.append(frame_mats)

    # Remove any net horizontal (X, Y) drift so clip is strictly in-place, preserving natural sway
    hips_p0 = samples[0]["Hips"].translation
    hips_p1 = samples[-1]["Hips"].translation
    net_xy = Vector((hips_p1.x - hips_p0.x, hips_p1.y - hips_p0.y, 0.0))
    n_steps = max(1, len(samples) - 1)

    # Apply hierarchically from root (Hips) down to leaves & insert keyframes
    prev_q: dict[str, Quaternion] = {}
    min_foot_z = 999.0
    hips_zs = []
    for idx, frame_mats in enumerate(samples):
        out_frame = idx
        t_frac = idx / n_steps
        for bn in TARGET_BONES:
            pb = target_arm.pose.bones[bn]
            desired = frame_mats[bn].copy()
            if bn == "Hips":
                # Subtract linear XY drift only (keep natural sway & vertical bob!)
                desired.translation = desired.translation - net_xy * t_frac
                hips_zs.append(desired.translation.z)
                pb.matrix = target_arm.matrix_world.inverted() @ desired
                pb.keyframe_insert(data_path="location", frame=out_frame)
            else:
                # Set world rotation keeping exact rest bone length (no stretch / twist)
                cur_m = target_arm.matrix_world @ pb.matrix
                rot_m = desired.to_3x3().normalized().to_4x4()
                rot_m.translation = cur_m.translation
                pb.matrix = target_arm.matrix_world.inverted() @ rot_m

            # Enforce hemisphere continuity on quaternions (prevents 360-deg flip glitches!)
            q = pb.rotation_quaternion.copy().normalized()
            if bn in prev_q and prev_q[bn].dot(q) < 0.0:
                q.negate()
            pb.rotation_quaternion = q
            prev_q[bn] = q
            pb.keyframe_insert(data_path="rotation_quaternion", frame=out_frame)
            bpy.context.view_layer.update()

        lz = (target_arm.matrix_world @ target_arm.pose.bones["LeftFoot"].head).z
        rz = (target_arm.matrix_world @ target_arm.pose.bones["RightFoot"].head).z
        min_foot_z = min(min_foot_z, lz, rz)

    # Reset target pose to neutral rest
    for bn in TARGET_BONES:
        pb = target_arm.pose.bones[bn]
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    bpy.context.view_layer.update()

    # Check actual mesh foot ground contact across sampled frames
    mesh_min_zs = []
    deps = bpy.context.evaluated_depsgraph_get()
    mesh_obj = bpy.data.objects["PlayerSoldierMesh"]
    for idx in (0, len(samples) // 4, len(samples) // 2, (3 * len(samples)) // 4, len(samples) - 1):
        bpy.context.scene.frame_set(idx)
        bpy.context.view_layer.update()
        eval_obj = mesh_obj.evaluated_get(deps)
        eval_mesh = eval_obj.to_mesh()
        if eval_mesh.vertices:
            mw = eval_obj.matrix_world
            mz = min((mw @ v.co).z for v in eval_mesh.vertices)
            mesh_min_zs.append(round(mz, 4))
        eval_obj.to_mesh_clear()

    stats = {
        "action": out_name,
        "frames": [0, len(samples) - 1],
        "duration_s": round((len(samples) - 1) / 30.0, 3),
        "net_xy_drift_removed_m": round(net_xy.length, 4),
        "hips_z_range": [round(min(hips_zs), 4), round(max(hips_zs), 4)],
        "min_foot_bone_z": round(min_foot_z, 4),
        "sample_mesh_min_z": mesh_min_zs,
    }
    print(f"[BAKED] {json.dumps(stats)}")
    return new_act, stats


def render_verification_sheet(arm: bpy.types.Object, mesh_obj: bpy.types.Object, actions: list[bpy.types.Action]) -> list[str]:
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.image_settings.file_format = "PNG"

    # Studio lighting
    if not scene.world:
        scene.world = bpy.data.worlds.new("VerifyWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.18, 0.21, 0.25, 1.0)
        bg.inputs[1].default_value = 0.9

    def add_light(name, ltype, loc, rot, energy):
        ld = bpy.data.lights.new(name, ltype)
        ld.energy = energy
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = rot
        scene.collection.objects.link(lo)
        return lo

    l1 = add_light("Key", "SUN", (3, -4, 5), (math.radians(52), 0, math.radians(32)), 3.2)
    l2 = add_light("Fill", "SUN", (-3, 4, 3), (math.radians(60), 0, math.radians(-145)), 1.4)

    cam_d = bpy.data.cameras.new("VerifyCam")
    cam_d.lens = 50
    cam_o = bpy.data.objects.new("VerifyCam", cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    def look_at(cam_obj, loc, target):
        cam_obj.location = loc
        direction = Vector(target) - Vector(loc)
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    # Ground plane
    bpy.ops.mesh.primitive_plane_add(size=4.0, location=(0, 0, 0))
    plane = bpy.context.active_object
    pmat = bpy.data.materials.new("GroundMat")
    pmat.use_nodes = True
    pmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.28, 0.30, 0.26, 1.0)
    plane.data.materials.append(pmat)

    saved = []
    shots = [
        ("Idle", 0, "front", (0.0, -3.1, 0.95)),
        ("Idle", 60, "three_q", (2.1, -2.5, 1.05)),
        ("Walk", 0, "side", (3.0, 0.0, 0.95)),
        ("Walk", 16, "three_q", (2.1, -2.4, 1.0)),
        ("Run", 0, "side", (3.0, 0.0, 0.95)),
        ("Run", 10, "three_q", (2.1, -2.4, 1.0)),
    ]
    act_map = {a.name: a for a in actions}
    for act_name, fr, view, cam_loc in shots:
        set_action(arm, act_map[act_name])
        scene.frame_set(fr)
        bpy.context.view_layer.update()
        look_at(cam_o, cam_loc, (0.0, 0.0, 0.88))
        out_file = PREVIEW_DIR / f"{act_name.lower()}_{view}_f{fr}.png"
        scene.render.filepath = str(out_file)
        bpy.ops.render.render(write_still=True)
        saved.append(str(out_file))

    # Clean up temporary verification objects
    for o in (l1, l2, cam_o, plane):
        bpy.data.objects.remove(o, do_unlink=True)
    return saved


def fix_soldier_weights(mesh_obj: bpy.types.Object) -> dict:
    """
    Fixes accidental arm/hand weight bleeding from auto-rigging onto the soldier's
    pants, thigh straps, hip pouches, and jacket hem (hands rested close to thighs
    in the source bind pose, causing `LeftHand`/`RightHand`/`ForeArm` to pull leg
    straps during Walk and Run).
    """
    vg_map = {vg.name: vg for vg in mesh_obj.vertex_groups}
    vg_names = {vg.index: vg.name for vg in mesh_obj.vertex_groups}
    mat_names = [ms.material.name if ms.material else "" for ms in mesh_obj.material_slots]

    # Map each vertex to the materials touching it
    v_mats: list[set[str]] = [set() for _ in range(len(mesh_obj.data.vertices))]
    for p in mesh_obj.data.polygons:
        mn = mat_names[p.material_index]
        for vi in p.vertices:
            v_mats[vi].add(mn)

    arm_bones = {
        "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
        "RightShoulder", "RightArm", "RightForeArm", "RightHand",
    }
    leg_bones = {
        "LeftUpLeg", "LeftLeg", "LeftFoot",
        "RightUpLeg", "RightLeg", "RightFoot",
    }

    def get_weights(v) -> dict[str, float]:
        return {vg_names[g.group]: g.weight for g in v.groups if g.weight > 0.001}

    def set_weights(vi: int, ws: dict[str, float]) -> None:
        total = sum(ws.values())
        if total <= 1e-6:
            return
        # Clear all groups for this vertex, then assign normalized weights
        for vg in mesh_obj.vertex_groups:
            vg.remove([vi])
        for bn, w in ws.items():
            if w / total > 0.002 and bn in vg_map:
                vg_map[bn].add([vi], w / total, "REPLACE")

    # Build vertex adjacency graph to identify connected gear/strap islands
    adj: list[set[int]] = [set() for _ in range(len(mesh_obj.data.vertices))]
    for e in mesh_obj.data.edges:
        a, b = e.vertices
        adj[a].add(b)
        adj[b].add(a)

    fixed_legs = 0
    fixed_misc = 0
    fixed_torso = 0

    # 1. `uncommon_legs`: NEVER allow arm/hand/forearm weights on pants/boots/thigh straps!
    #    Reassign any stripped arm weight cleanly to Hips (if Z>=0.86) or same-side UpLeg (if Z<0.86).
    for v in mesh_obj.data.vertices:
        mats = v_mats[v.index]
        is_legs = any("legs" in mn for mn in mats)
        if not is_legs:
            continue
        ws = get_weights(v)
        removed = sum(ws.pop(bn, 0.0) for bn in list(ws.keys()) if bn in arm_bones)
        if removed > 0.0:
            side_leg = "LeftUpLeg" if v.co.x >= 0.0 else "RightUpLeg"
            target = "Hips" if v.co.z >= 0.87 else side_leg
            # Also remove opposite-side leg bleed if outside narrow center seam
            if abs(v.co.x) > 0.025:
                opp_prefix = "Right" if v.co.x >= 0.0 else "Left"
                for bn in list(ws.keys()):
                    if bn.startswith(opp_prefix) and "Leg" in bn:
                        removed += ws.pop(bn)
            ws[target] = ws.get(target, 0.0) + removed
            set_weights(v.index, ws)
            fixed_legs += 1

    # 2. `uncommon_misc` (pouches, waist belt, thigh straps, knife sheath):
    #    Find connected islands of `uncommon_misc`; for any island centered on the legs/pelvis/waist
    #    (not sleeve/arm patches), remove arm/hand weights and keep islands rigid on their best bone!
    visited = set()
    for v in mesh_obj.data.vertices:
        if v.index in visited:
            continue
        if not any("misc" in mn for mn in v_mats[v.index]):
            continue
        # BFS connected component within uncommon_misc
        comp = []
        stack = [v.index]
        visited.add(v.index)
        while stack:
            cur = stack.pop()
            comp.append(cur)
            for nb in adj[cur]:
                if nb not in visited and any("misc" in mn for mn in v_mats[nb]):
                    visited.add(nb)
                    stack.append(nb)
        # Check component centroid
        cx = sum(mesh_obj.data.vertices[i].co.x for i in comp) / len(comp)
        cy = sum(mesh_obj.data.vertices[i].co.y for i in comp) / len(comp)
        cz = sum(mesh_obj.data.vertices[i].co.z for i in comp) / len(comp)
        # Thigh / hip / waist gear: strip arm/hand weights cleanly
        if abs(cx) < 0.255 and cz < 1.15:
            # Determine if this is a thigh strap (Z < 0.855) or belt/pouch (Z >= 0.855)
            for vi in comp:
                vx = mesh_obj.data.vertices[vi].co.x
                vz = mesh_obj.data.vertices[vi].co.z
                ws = get_weights(mesh_obj.data.vertices[vi])
                removed = sum(ws.pop(bn, 0.0) for bn in list(ws.keys()) if bn in arm_bones)
                # Strip opposite-side leg bleed if clearly on one thigh
                if abs(vx) > 0.03:
                    opp_prefix = "Right" if vx >= 0.0 else "Left"
                    for bn in list(ws.keys()):
                        if bn.startswith(opp_prefix) and "Leg" in bn:
                            removed += ws.pop(bn)
                if removed > 0.0:
                    if vz < 0.86:
                        target = "LeftUpLeg" if vx >= 0.0 else "RightUpLeg"
                    elif vz < 0.99:
                        target = "Hips"
                    else:
                        target = "Spine"
                    ws[target] = ws.get(target, 0.0) + removed
                    set_weights(vi, ws)
                    fixed_misc += 1

    # 3. `uncommon_torso` (jacket hem / waist pockets touching inner thighs/hips):
    #    Only touch clearly inner torso/hem vertices (absX < 0.255 and Z < 1.05) — NEVER sleeves or hands!
    for v in mesh_obj.data.vertices:
        if not any("torso" in mn for mn in v_mats[v.index]):
            continue
        if abs(v.co.x) < 0.255 and v.co.z < 1.05:
            ws = get_weights(v)
            removed = sum(ws.pop(bn, 0.0) for bn in list(ws.keys()) if bn in arm_bones)
            if removed > 0.0:
                if v.co.z < 0.84:
                    target = "LeftUpLeg" if v.co.x >= 0.0 else "RightUpLeg"
                elif v.co.z < 0.96:
                    target = "Hips"
                else:
                    target = "Spine"
                ws[target] = ws.get(target, 0.0) + removed
                set_weights(v.index, ws)
                fixed_torso += 1

    # 4. Also fix any pure `uncommon_misc` thigh-strap vertices below Z=0.84 with mixed leg+hips split
    #    so straps move flush with the thighs instead of tearing
    fixed_straps = 0
    for v in mesh_obj.data.vertices:
        if not any("misc" in mn for mn in v_mats[v.index]):
            continue
        if v.co.z < 0.845 and abs(v.co.x) > 0.02:
            ws = get_weights(v)
            if "Hips" in ws or "Spine" in ws:
                target = "LeftUpLeg" if v.co.x >= 0.0 else "RightUpLeg"
                extra = ws.pop("Hips", 0.0) + ws.pop("Spine", 0.0) + ws.pop("Spine1", 0.0)
                if extra > 0.0:
                    ws[target] = ws.get(target, 0.0) + extra
                    set_weights(v.index, ws)
                    fixed_straps += 1

    info = {
        "fixed_legs_verts": fixed_legs,
        "fixed_misc_verts": fixed_misc,
        "fixed_torso_verts": fixed_torso,
        "fixed_strap_verts": fixed_straps,
    }
    print(f"[WEIGHTS FIXED] {json.dumps(info)}")
    return info


def main() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    bpy.context.scene.render.fps_base = 1.0

    # 1. Load clean base soldier mesh + PBR materials + SoldierRig from ww2_player_animated.glb
    bpy.ops.import_scene.gltf(filepath=str(BASE_GLB))
    bpy.context.view_layer.update()

    # Remove stray Icosphere or any non-soldier meshes
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.name != "PlayerSoldierMesh":
            bpy.data.objects.remove(o, do_unlink=True)

    # Clear old baked actions
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)

    target_arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    target_arm.name = "SoldierRig"
    mesh_obj = bpy.data.objects["PlayerSoldierMesh"]
    assert target_arm.scale == Vector((1.0, 1.0, 1.0)), f"Unexpected scale {target_arm.scale}"

    # Verify mesh has NO duplicate overlapping meshes
    meshes = [o.name for o in bpy.data.objects if o.type == "MESH"]
    print(f"[BASE] Armature={target_arm.name} ({len(target_arm.data.bones)} bones), Meshes={meshes}")

    # Clean up misplaced hand/forearm weights on thighs, straps, pouches & jacket hem
    fix_soldier_weights(mesh_obj)

    # 2. Import Mixamo FBXs (armature only — zero mesh import pollution!)
    arm_idle, act_idle = import_fbx_armature_only(MIXAMO_DIR / "Idle.fbx", "Idle")
    arm_walk, act_walk = import_fbx_armature_only(MIXAMO_DIR / "Walking.fbx", "Walk")
    arm_walk2, act_walk2 = import_fbx_armature_only(MIXAMO_DIR / "Walking-2.fbx", "Walk2")
    arm_run, act_run = import_fbx_armature_only(MIXAMO_DIR / "Running.fbx", "Run")

    # 3. Compute & verify exact calibration from Walking.fbx <-> Walking-2.fbx
    calib = compute_calibration(arm_walk, act_walk, arm_walk2, act_walk2)

    # 4. Bake normalized Idle, Walk, Run actions onto SoldierRig (starting frame 0, 30fps)
    baked_idle, stats_idle = bake_retargeted_action(target_arm, arm_idle, act_idle, "Idle", calib=None)
    baked_walk, stats_walk = bake_retargeted_action(target_arm, arm_walk, act_walk, "Walk", calib=None)
    baked_run, stats_run = bake_retargeted_action(target_arm, arm_run, act_run, "Run", calib=calib)

    # 5. Remove temporary armatures & source Mixamo actions
    keep_actions = {baked_idle, baked_walk, baked_run}
    for o in (arm_idle, arm_walk, arm_walk2, arm_run):
        bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        if a not in keep_actions:
            bpy.data.actions.remove(a)

    # 6. Push each action to its own NLA track so glTF exports ALL 3 cleanly named clips
    target_arm.animation_data.action = None
    for tr in list(target_arm.animation_data.nla_tracks):
        target_arm.animation_data.nla_tracks.remove(tr)

    for act in (baked_idle, baked_walk, baked_run):
        tr = target_arm.animation_data.nla_tracks.new()
        tr.name = act.name
        strip = tr.strips.new(act.name, int(round(act.frame_range[0])), act)
        strip.name = act.name
        tr.mute = False

    # Reset scene to frame 0 with no active action (so NLA tracks export cleanly)
    bpy.context.scene.frame_set(0)
    bpy.context.view_layer.update()

    # 7. Export clean normalized player_soldier.glb to both asset locations
    OUT_EXPORT.parent.mkdir(parents=True, exist_ok=True)
    OUT_PUBLIC.parent.mkdir(parents=True, exist_ok=True)

    bpy.ops.object.select_all(action="DESELECT")
    target_arm.select_set(True)
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = target_arm

    for out_path in (OUT_EXPORT, OUT_PUBLIC):
        bpy.ops.export_scene.gltf(
            filepath=str(out_path),
            export_format="GLB",
            use_selection=True,
            export_yup=True,
            export_apply=False,
            export_texcoords=True,
            export_normals=True,
            export_materials="EXPORT",
            export_image_format="WEBP",
            export_image_quality=82,
            export_skins=True,
            export_all_influences=False,
            export_animations=True,
            export_animation_mode="NLA_TRACKS",
            export_force_sampling=True,
            export_nla_strips_merged_animation_name="",
            export_optimize_animation_size=True,
            export_reset_pose_bones=True,
        )
        print(f"[EXPORTED] {out_path} ({out_path.stat().st_size / (1024 * 1024):.2f} MB)")

    # 8. Summary for caller (EEVEE skipped in headless CPU-only environments; use verify_player_glb.py with Cycles CPU)
    print("[SUMMARY]", json.dumps({
        "meshes": [o.name for o in bpy.data.objects if o.type == "MESH"],
        "actions": [a.name for a in bpy.data.actions],
        "stats": [stats_idle, stats_walk, stats_run],
    }))


if __name__ == "__main__":
    main()
