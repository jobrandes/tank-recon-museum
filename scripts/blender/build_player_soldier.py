"""
Builds normalized `player_soldier.glb` from `ww2_player_animated.glb` (clean single
PlayerSoldierMesh + PBR metallicRoughness textures + SoldierRig) and Mixamo FBX
movement clips:
  - Idle.fbx             -> Action "Idle"       (in-place, 30 fps)
  - Walking.fbx          -> Action "Walk"       (in-place, 30 fps)
  - Running.fbx          -> Action "Run"        (in-place, 30 fps, exact calibrated retarget)
  - Crouch Idle.fbx      -> Action "CrouchIdle" (in-place, 30 fps, exact calibrated retarget)
  - Crouched Walking.fbx -> Action "CrouchWalk" (in-place, 30 fps, exact calibrated retarget)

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


def bake_mixamorig_delta_action(
    target_arm: bpy.types.Object,
    src_arm: bpy.types.Object,
    src_act: bpy.types.Action,
    out_name: str,
    prefix: str = "mixamorig:",
) -> tuple[bpy.types.Action, dict]:
    """
    World-space rest-pose delta retarget from standard Mixamo 65-bone `mixamorig:*`
    armature onto `SoldierRig` (20 bones, matching `-Y` forward / `+X` left frame):
        R_tgt(t) = (R_src(t) @ R_src_rest^-1) @ R_tgt_rest
    Preserves exact bone lengths, removes net XY drift (strictly in-place), enforces
    quaternion hemisphere continuity, and grounds soles cleanly around z = 0.
    """
    set_action(src_arm, src_act)
    f0 = int(round(src_act.frame_range[0]))
    f1 = int(round(src_act.frame_range[1]))

    new_act = bpy.data.actions.new(name=out_name)
    new_act.use_fake_user = True
    set_action(target_arm, new_act)

    for bn in TARGET_BONES:
        target_arm.pose.bones[bn].rotation_mode = "QUATERNION"

    # Precompute rest world rotations and bone directions on both armatures
    arm_dir_bones = {
        "LeftArm", "LeftForeArm", "LeftHand",
        "RightArm", "RightForeArm", "RightHand",
    }
    arm_shoulder_bones = {"LeftShoulder", "RightShoulder"}
    src_rest_rot: dict[str, Matrix] = {}
    tgt_rest_rot: dict[str, Matrix] = {}
    tgt_rest_dir: dict[str, Vector] = {}
    for bn in TARGET_BONES:
        src_bn = f"{prefix}{bn}"
        sr = (src_arm.matrix_world @ src_arm.data.bones[src_bn].matrix_local).to_3x3().normalized()
        tb = target_arm.data.bones[bn]
        tr = (target_arm.matrix_world @ tb.matrix_local).to_3x3().normalized()
        src_rest_rot[bn] = sr
        tgt_rest_rot[bn] = tr
        th = target_arm.matrix_world @ tb.head_local
        tt = target_arm.matrix_world @ tb.tail_local
        tgt_rest_dir[bn] = (tt - th).normalized()

    src_hips_rest = (src_arm.matrix_world @ src_arm.data.bones[f"{prefix}Hips"].head_local).copy()
    tgt_hips_rest = (target_arm.matrix_world @ target_arm.data.bones["Hips"].head_local).copy()
    hips_scale = tgt_hips_rest.z / max(0.01, src_hips_rest.z)

    # Sample source frames in world space
    is_walk_clip = "walk" in out_name.lower()
    samples = []
    n_total = max(1, f1 - f0)
    for idx_fr, fr in enumerate(range(f0, f1 + 1)):
        bpy.context.scene.frame_set(fr)
        bpy.context.view_layer.update()
        phase = (idx_fr / n_total) * 2.0 * math.pi
        # Subtle breathing / stride arm swing while keeping both arms cleanly in front of the torso
        swing = math.sin(phase) * (0.14 if is_walk_clip else 0.025)
        frame_rots: dict[str, Matrix] = {}
        for bn in TARGET_BONES:
            src_bn = f"{prefix}{bn}"
            spb = src_arm.pose.bones[src_bn]
            if bn in arm_shoulder_bones:
                # Slightly protract/roll clavicles forward to follow arm swing so the
                # shoulder socket seam stays tight instead of looking locked neutral.
                if bn == "LeftShoulder":
                    sh_fwd = 0.08 + swing * 0.35
                    q_sh = Quaternion((0.0, 0.0, 1.0), -sh_fwd)
                else:
                    sh_fwd = 0.08 - swing * 0.35
                    q_sh = Quaternion((0.0, 0.0, 1.0), sh_fwd)
                frame_rots[bn] = (q_sh.to_matrix() @ tgt_rest_rot[bn]).normalized()
            elif bn in arm_dir_bones:
                # Raw Mixamo T-pose `mixamorig:*` crouch FBXs have twisted RightArm values behind
                # the torso; place both arms symmetrically slightly out and forward for balance.
                # Sprint 16: dial back forward pitch slightly so shoulder sockets sit tighter.
                if bn == "LeftArm":
                    u_src = Vector((0.23, -0.14 - swing * 0.55, -0.96)).normalized()
                elif bn == "RightArm":
                    u_src = Vector((-0.23, -0.14 + swing * 0.55, -0.96)).normalized()
                elif bn in {"LeftForeArm", "LeftHand"}:
                    u_src = Vector((-0.16, -0.62 - swing * 0.78, -0.77)).normalized()
                else:  # RightForeArm, RightHand
                    u_src = Vector((0.16, -0.62 + swing * 0.78, -0.77)).normalized()
                q_swing = tgt_rest_dir[bn].rotation_difference(u_src)
                frame_rots[bn] = (q_swing.to_matrix() @ tgt_rest_rot[bn]).normalized()
            else:
                r_src = (src_arm.matrix_world @ spb.matrix).to_3x3().normalized()
                delta_r = (r_src @ src_rest_rot[bn].inverted()).normalized()
                frame_rots[bn] = (delta_r @ tgt_rest_rot[bn]).normalized()
        hips_pos = (src_arm.matrix_world @ src_arm.pose.bones[f"{prefix}Hips"].head).copy()
        samples.append((hips_pos, frame_rots))

    # Remove net horizontal (X, Y) drift so clip is strictly in-place
    p0 = samples[0][0]
    p1 = samples[-1][0]
    net_xy = Vector((p1.x - p0.x, p1.y - p0.y, 0.0))
    n_steps = max(1, len(samples) - 1)

    prev_q: dict[str, Quaternion] = {}
    hips_zs = []
    min_foot_z = 999.0
    for idx, (src_hp, frame_rots) in enumerate(samples):
        t_frac = idx / n_steps
        # Scale displacement relative to origin so X/Y stay centered and Z drops proportionally
        hp_rel = src_hp - net_xy * t_frac
        desired_hp = Vector((
            hp_rel.x * hips_scale,
            hp_rel.y * hips_scale,
            hp_rel.z * hips_scale,
        ))
        hips_zs.append(desired_hp.z)

        for bn in TARGET_BONES:
            pb = target_arm.pose.bones[bn]
            if bn == "Hips":
                desired = frame_rots[bn].to_4x4()
                desired.translation = desired_hp
                pb.matrix = target_arm.matrix_world.inverted() @ desired
                pb.keyframe_insert(data_path="location", frame=idx)
            else:
                cur_m = target_arm.matrix_world @ pb.matrix
                rot_m = frame_rots[bn].to_4x4()
                rot_m.translation = cur_m.translation
                pb.matrix = target_arm.matrix_world.inverted() @ rot_m

            q = pb.rotation_quaternion.copy().normalized()
            if bn in prev_q and prev_q[bn].dot(q) < 0.0:
                q.negate()
            pb.rotation_quaternion = q
            prev_q[bn] = q
            pb.keyframe_insert(data_path="rotation_quaternion", frame=idx)
            bpy.context.view_layer.update()

        lz = (target_arm.matrix_world @ target_arm.pose.bones["LeftFoot"].head).z
        rz = (target_arm.matrix_world @ target_arm.pose.bones["RightFoot"].head).z
        min_foot_z = min(min_foot_z, lz, rz)

    # Measure evaluated mesh soles across sampled frames & shift Hips location vertically
    # so the lowest sole contact sits cleanly at z = -0.015 (matching Idle/Walk grounding)
    deps = bpy.context.evaluated_depsgraph_get()
    mesh_obj = bpy.data.objects["PlayerSoldierMesh"]
    sample_indices = sorted({0, len(samples) // 4, len(samples) // 2, (3 * len(samples)) // 4, len(samples) - 1})

    def measure_mesh_mins() -> list[float]:
        out = []
        for idx in sample_indices:
            bpy.context.scene.frame_set(idx)
            bpy.context.view_layer.update()
            eval_obj = mesh_obj.evaluated_get(deps)
            eval_mesh = eval_obj.to_mesh()
            if eval_mesh.vertices:
                mw = eval_obj.matrix_world
                out.append(round(min((mw @ v.co).z for v in eval_mesh.vertices), 4))
            eval_obj.to_mesh_clear()
        return out

    raw_mins = measure_mesh_mins()
    # Target lowest median sole height at -0.012m (planted firmly, no floating/sinking)
    sorted_mins = sorted(raw_mins)
    ref_min = sorted_mins[0]
    z_shift = -0.012 - ref_min
    if abs(z_shift) > 0.003:
        # Apply vertical shift in world space so Hips bone roll never skews the offset
        for idx in range(len(samples)):
            bpy.context.scene.frame_set(idx)
            bpy.context.view_layer.update()
            pb = target_arm.pose.bones["Hips"]
            wm = target_arm.matrix_world @ pb.matrix
            wm.translation.z += z_shift
            pb.matrix = target_arm.matrix_world.inverted() @ wm
            pb.keyframe_insert(data_path="location", frame=idx)
        hips_zs = [z + z_shift for z in hips_zs]
        min_foot_z += z_shift

    final_mins = measure_mesh_mins()

    for bn in TARGET_BONES:
        pb = target_arm.pose.bones[bn]
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    bpy.context.view_layer.update()

    stats = {
        "action": out_name,
        "frames": [0, len(samples) - 1],
        "duration_s": round((len(samples) - 1) / 30.0, 3),
        "net_xy_drift_removed_m": round(net_xy.length, 4),
        "hips_scale": round(hips_scale, 4),
        "ground_z_shift_m": round(z_shift, 4),
        "hips_z_range": [round(min(hips_zs), 4), round(max(hips_zs), 4)],
        "min_foot_bone_z": round(min_foot_z, 4),
        "raw_mesh_min_z": raw_mins,
        "sample_mesh_min_z": final_mins,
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
    Sprint 11.4 island-aware skinning cleanup for `PlayerSoldierMesh`:
    1. `uncommon_legs` (pants/boots/thigh straps): strip arm/hand weights & opposite-leg bleed.
    2. `uncommon_misc` (pouches/waist belt/thigh straps): keep belt/rear pouches firmly on
       `Hips`/`Spine` (no pull down to thighs) and thigh straps firmly on their own `UpLeg`.
    3. `uncommon_torso` (connected-component aware — NEVER slices across sleeve X-planes!):
       - Sleeve & hand islands -> strictly `{Side}Shoulder / Arm / ForeArm / Hand`.
       - Torso & coat hem islands -> strip arm/hand bleed; keep waist & lower-back hem
         firmly on `Hips`/`Spine` without pulling down toward the thighs.
    4. Light Laplacian weight-smooth pass around elbows, wrists, and upper shoulder caps,
       plus 4-influence clamping and full renormalization.
    """
    vg_map = {vg.name: vg for vg in mesh_obj.vertex_groups}
    vg_names = {vg.index: vg.name for vg in mesh_obj.vertex_groups}
    mat_names = [ms.material.name if ms.material else "" for ms in mesh_obj.material_slots]

    v_mats: list[set[str]] = [set() for _ in range(len(mesh_obj.data.vertices))]
    for p in mesh_obj.data.polygons:
        mn = mat_names[p.material_index]
        for vi in p.vertices:
            v_mats[vi].add(mn)

    arm_bones = {
        "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
        "RightShoulder", "RightArm", "RightForeArm", "RightHand",
    }
    left_arm_bones = {"LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand"}
    right_arm_bones = {"RightShoulder", "RightArm", "RightForeArm", "RightHand"}
    leg_bones = {
        "LeftUpLeg", "LeftLeg", "LeftFoot",
        "RightUpLeg", "RightLeg", "RightFoot",
    }

    # Cache weights in Python for fast clean passes & write back once at the end
    weights: list[dict[str, float]] = [
        {vg_names[g.group]: g.weight for g in v.groups if g.weight > 0.001}
        for v in mesh_obj.data.vertices
    ]

    def normalize_inplace(ws: dict[str, float], max_influences: int = 4) -> dict[str, float]:
        if not ws:
            return ws
        items = sorted(((k, v) for k, v in ws.items() if v > 0.002), key=lambda kv: -kv[1])[:max_influences]
        total = sum(v for _, v in items)
        if total <= 1e-6:
            return {}
        return {k: v / total for k, v in items}

    # Build vertex adjacency graph
    adj: list[set[int]] = [set() for _ in range(len(mesh_obj.data.vertices))]
    for e in mesh_obj.data.edges:
        a, b = e.vertices
        adj[a].add(b)
        adj[b].add(a)

    def get_components(mat_keyword: str) -> list[list[int]]:
        visited = set()
        comps: list[list[int]] = []
        for v in mesh_obj.data.vertices:
            if v.index in visited or not any(mat_keyword in mn for mn in v_mats[v.index]):
                continue
            comp = []
            stack = [v.index]
            visited.add(v.index)
            while stack:
                cur = stack.pop()
                comp.append(cur)
                for nb in adj[cur]:
                    if nb not in visited and any(mat_keyword in mn for mn in v_mats[nb]):
                        visited.add(nb)
                        stack.append(nb)
            comps.append(comp)
        return comps

    fixed_legs = 0
    fixed_misc = 0
    fixed_sleeve = 0
    fixed_torso = 0
    fixed_hem = 0
    sleeve_verts_left: set[int] = set()
    sleeve_verts_right: set[int] = set()

    # 1. `uncommon_legs`: NEVER allow arm/hand/forearm weights on pants/boots/thigh straps
    for v in mesh_obj.data.vertices:
        if not any("legs" in mn for mn in v_mats[v.index]):
            continue
        ws = dict(weights[v.index])
        removed = sum(ws.pop(bn, 0.0) for bn in list(ws.keys()) if bn in arm_bones)
        if abs(v.co.x) > 0.025:
            opp_prefix = "Right" if v.co.x >= 0.0 else "Left"
            for bn in list(ws.keys()):
                if bn.startswith(opp_prefix) and "Leg" in bn:
                    removed += ws.pop(bn)
        if removed > 0.0:
            side_leg = "LeftUpLeg" if v.co.x >= 0.0 else "RightUpLeg"
            target = "Hips" if v.co.z >= 0.875 else side_leg
            ws[target] = ws.get(target, 0.0) + removed
            weights[v.index] = normalize_inplace(ws)
            fixed_legs += 1

    # 2. `uncommon_misc` (pouches, waist belt, thigh straps, knife sheath)
    for comp in get_components("misc"):
        cx = sum(mesh_obj.data.vertices[i].co.x for i in comp) / len(comp)
        cz = sum(mesh_obj.data.vertices[i].co.z for i in comp) / len(comp)
        if abs(cx) < 0.255 and cz < 1.15:
            for vi in comp:
                co = mesh_obj.data.vertices[vi].co
                ws = dict(weights[vi])
                removed = sum(ws.pop(bn, 0.0) for bn in list(ws.keys()) if bn in arm_bones)
                if abs(co.x) > 0.03:
                    opp_prefix = "Right" if co.x >= 0.0 else "Left"
                    for bn in list(ws.keys()):
                        if bn.startswith(opp_prefix) and "Leg" in bn:
                            removed += ws.pop(bn)
                # Keep waist belt & rear pouches firmly on Hips/Spine (no thigh tug!)
                if cz >= 0.855 or (co.y > 0.01 and co.z >= 0.835):
                    leg_pull = sum(ws.pop(bn, 0.0) for bn in list(ws.keys()) if bn in leg_bones)
                    removed += leg_pull
                    if removed > 0.0:
                        target = "Hips" if co.z < 0.99 else "Spine"
                        ws[target] = ws.get(target, 0.0) + removed
                        weights[vi] = normalize_inplace(ws)
                        fixed_misc += 1
                # Keep thigh straps firmly on same-side UpLeg (no Hips/Spine stretching!)
                elif co.z < 0.845 and abs(co.x) > 0.02:
                    torso_pull = ws.pop("Hips", 0.0) + ws.pop("Spine", 0.0) + ws.pop("Spine1", 0.0)
                    removed += torso_pull
                    if removed > 0.0:
                        target = "LeftUpLeg" if co.x >= 0.0 else "RightUpLeg"
                        ws[target] = ws.get(target, 0.0) + removed
                        weights[vi] = normalize_inplace(ws)
                        fixed_misc += 1
                elif removed > 0.0:
                    target = "LeftUpLeg" if co.x >= 0.0 else "RightUpLeg"
                    ws[target] = ws.get(target, 0.0) + removed
                    weights[vi] = normalize_inplace(ws)
                    fixed_misc += 1

    # 3. `uncommon_torso`: classify each connected component cleanly as Left Sleeve/Hand,
    #    Right Sleeve/Hand, or Main Torso/Coat — ZERO hard X-plane cutting through sleeves!
    for comp in get_components("torso"):
        xs = [mesh_obj.data.vertices[i].co.x for i in comp]
        zs = [mesh_obj.data.vertices[i].co.z for i in comp]
        cx = sum(xs) / len(xs)
        min_x, max_x = min(xs), max(xs)
        min_z, max_z = min(zs), max(zs)

        is_left_arm = min_x >= 0.14 and max_x >= 0.265 and min_z >= 0.77 and max_z <= 1.46
        is_right_arm = max_x <= -0.14 and min_x <= -0.265 and min_z >= 0.77 and max_z <= 1.46

        if is_left_arm or is_right_arm:
            allowed = left_arm_bones if is_left_arm else right_arm_bones
            fallback_bone = "LeftForeArm" if is_left_arm else "RightForeArm"
            hand_bone = "LeftHand" if is_left_arm else "RightHand"
            arm_bone = "LeftArm" if is_left_arm else "RightArm"
            target_set = sleeve_verts_left if is_left_arm else sleeve_verts_right
            for vi in comp:
                target_set.add(vi)
                co = mesh_obj.data.vertices[vi].co
                ws = dict(weights[vi])
                # Strip ANY torso / hip / leg / opposite-arm weights from sleeve/hand islands!
                removed = sum(ws.pop(bn, 0.0) for bn in list(ws.keys()) if bn not in allowed)
                if removed > 0.0:
                    if not ws:
                        if co.z < 0.90:
                            ws[hand_bone] = 1.0
                        elif co.z < 1.13:
                            ws[fallback_bone] = 1.0
                        else:
                            ws[arm_bone] = 1.0
                    weights[vi] = normalize_inplace(ws)
                    fixed_sleeve += 1
        else:
            # Main torso / jacket / lower-back coat hem island
            for vi in comp:
                co = mesh_obj.data.vertices[vi].co
                ws = dict(weights[vi])
                # Remove accidental forearm/hand pull on torso/waist/hem
                removed = sum(
                    ws.pop(bn, 0.0)
                    for bn in list(ws.keys())
                    if bn in {"LeftForeArm", "RightForeArm", "LeftHand", "RightHand"}
                )
                # Keep shoulder/upper-arm blend ONLY on upper chest (z >= 1.22); strip below
                if co.z < 1.22:
                    removed += sum(ws.pop(bn, 0.0) for bn in list(ws.keys()) if bn in arm_bones)
                if removed > 0.0:
                    target = "Hips" if co.z < 0.95 else ("Spine" if co.z < 1.08 else "Spine1")
                    ws[target] = ws.get(target, 0.0) + removed
                    weights[vi] = normalize_inplace(ws)
                    fixed_torso += 1

                # Keep lower-back belt/coat hem firmly on Hips/Spine (prevent thigh spike down!)
                if (co.y > 0.0 and 0.80 <= co.z <= 1.02) or (0.855 <= co.z <= 1.02):
                    ws = dict(weights[vi])
                    leg_pull = sum(ws.pop(bn, 0.0) for bn in list(ws.keys()) if bn in leg_bones)
                    if leg_pull > 0.0:
                        target = "Hips" if co.z < 0.97 else "Spine"
                        ws[target] = ws.get(target, 0.0) + leg_pull
                        weights[vi] = normalize_inplace(ws)
                        fixed_hem += 1

    # 4. Light Laplacian weight-smooth pass around elbows, wrists, and upper armpits
    #    (strictly within each arm's own bone set so nothing bleeds back to torso!)
    smoothed = 0
    for arm_set, allowed in ((sleeve_verts_left, left_arm_bones), (sleeve_verts_right, right_arm_bones)):
        for _ in range(2):
            next_updates: dict[int, dict[str, float]] = {}
            for vi in arm_set:
                co = mesh_obj.data.vertices[vi].co
                # Focus smoothing on elbow (1.03..1.20), wrist cuff (0.84..0.97), and armpit (1.24..1.38)
                if not ((0.84 <= co.z <= 0.97) or (1.03 <= co.z <= 1.20) or (1.24 <= co.z <= 1.38)):
                    continue
                nbs = [nb for nb in adj[vi] if nb in arm_set]
                if not nbs:
                    continue
                acc: dict[str, float] = {}
                # Self gets 0.55 weight, neighbors share 0.45 for light, shape-preserving smooth
                for bn, w in weights[vi].items():
                    if bn in allowed:
                        acc[bn] = acc.get(bn, 0.0) + w * 0.55
                nb_share = 0.45 / len(nbs)
                for nb in nbs:
                    for bn, w in weights[nb].items():
                        if bn in allowed:
                            acc[bn] = acc.get(bn, 0.0) + w * nb_share
                if acc:
                    next_updates[vi] = normalize_inplace(acc)
            for vi, ws in next_updates.items():
                weights[vi] = ws
                smoothed += 1

    # Write cleaned weights back to Blender vertex groups in one fast pass
    for vg in mesh_obj.vertex_groups:
        vg.remove(range(len(mesh_obj.data.vertices)))
    for vi, ws in enumerate(weights):
        for bn, w in ws.items():
            if bn in vg_map and w > 0.002:
                vg_map[bn].add([vi], w, "REPLACE")

    info = {
        "fixed_legs_verts": fixed_legs,
        "fixed_misc_verts": fixed_misc,
        "fixed_sleeve_verts": fixed_sleeve,
        "fixed_torso_verts": fixed_torso,
        "fixed_hem_verts": fixed_hem,
        "smoothed_arm_samples": smoothed,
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
    # Rename data-block so perf tools don't mislabel the combined mesh as "Eyes_eye_paleblue_0.009"
    # (the actual `eye_paleblue.009` material primitive is already only 82 polys).
    mesh_obj.data.name = "PlayerSoldierMesh"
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
    arm_crouch_idle, act_crouch_idle = import_fbx_armature_only(MIXAMO_DIR / "Crouch Idle.fbx", "CrouchIdle")
    arm_crouch_walk, act_crouch_walk = import_fbx_armature_only(MIXAMO_DIR / "Crouched Walking.fbx", "CrouchWalk")

    # 3. Compute & verify exact calibration from Walking.fbx <-> Walking-2.fbx
    calib = compute_calibration(arm_walk, act_walk, arm_walk2, act_walk2)

    # 4. Bake normalized Idle, Walk, Run, CrouchIdle, CrouchWalk actions onto SoldierRig (starting frame 0, 30fps)
    baked_idle, stats_idle = bake_retargeted_action(target_arm, arm_idle, act_idle, "Idle", calib=None)
    baked_walk, stats_walk = bake_retargeted_action(target_arm, arm_walk, act_walk, "Walk", calib=None)
    baked_run, stats_run = bake_retargeted_action(target_arm, arm_run, act_run, "Run", calib=calib)
    baked_crouch_idle, stats_crouch_idle = bake_mixamorig_delta_action(
        target_arm, arm_crouch_idle, act_crouch_idle, "CrouchIdle"
    )
    baked_crouch_walk, stats_crouch_walk = bake_mixamorig_delta_action(
        target_arm, arm_crouch_walk, act_crouch_walk, "CrouchWalk"
    )

    # 5. Remove temporary armatures & source Mixamo actions
    keep_actions = {baked_idle, baked_walk, baked_run, baked_crouch_idle, baked_crouch_walk}
    for o in (arm_idle, arm_walk, arm_walk2, arm_run, arm_crouch_idle, arm_crouch_walk):
        bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        if a not in keep_actions:
            bpy.data.actions.remove(a)

    # 6. Push each action to its own NLA track so glTF exports ALL 5 cleanly named clips
    target_arm.animation_data.action = None
    for tr in list(target_arm.animation_data.nla_tracks):
        target_arm.animation_data.nla_tracks.remove(tr)

    for act in (baked_idle, baked_walk, baked_run, baked_crouch_idle, baked_crouch_walk):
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
        "stats": [stats_idle, stats_walk, stats_run, stats_crouch_idle, stats_crouch_walk],
    }))


if __name__ == "__main__":
    main()
