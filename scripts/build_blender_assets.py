"""
Blender 5.3 CLI Procedural 3D Asset Pipeline for 《數學×活魚大作戰》
Run with:
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/build_blender_assets.py
Generates 10 stylized low-poly PBR .glb models into public/models/
and also flood-fill removes the white background of the official Shimen Elementary School logo
into public/assets/smes-logo.png.
"""

import math
import os
import sys
from collections import deque
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Euler

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_DIR = os.path.join(ROOT_DIR, "public", "models")
ASSETS_DIR = os.path.join(ROOT_DIR, "public", "assets")
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(ASSETS_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, roughness=0.42, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and emission_strength > 0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    return mat


def set_smooth(obj):
    if obj.type != "MESH" or not obj.data.polygons:
        return
    for p in obj.data.polygons:
        p.use_smooth = True


def add_sphere(name, loc, scale, mat, seg=20, ring=14, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=ring, radius=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def add_cylinder(name, loc, scale, mat, verts=20, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=1.0, depth=2.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def add_cone(name, loc, scale, mat, verts=18, rot=(0, 0, 0), radius2=0.0):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=1.0, radius2=radius2, depth=2.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def add_box(name, loc, scale, mat, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=2.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    if bevel > 0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def add_torus(name, loc, major_r, minor_r, mat, rot=(0, 0, 0), major_seg=28, minor_seg=12):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def export_glb(filename):
    out_path = os.path.join(MODELS_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[GLB OK] {filename} ({size_kb:.1f} KB)")


def build_fish(filename, body_color, accent_color, fin_color, plump=False, golden=False, item_glow=False):
    clear_scene()
    m_body = make_mat(
        "Body",
        body_color,
        roughness=0.22 if golden else 0.32,
        metallic=0.72 if golden else 0.05,
        emission=body_color if (golden or item_glow) else None,
        emission_strength=0.45 if golden else (0.55 if item_glow else 0.0),
    )
    m_accent = make_mat("Accent", accent_color, roughness=0.30, metallic=0.15 if golden else 0.0)
    m_fin = make_mat(
        "Fin",
        fin_color,
        roughness=0.35,
        emission=fin_color if (golden or item_glow) else None,
        emission_strength=0.25 if (golden or item_glow) else 0.0,
    )
    m_white = make_mat("EyeWhite", (0.98, 0.98, 0.98), roughness=0.15)
    m_pupil = make_mat("Pupil", (0.04, 0.04, 0.06), roughness=0.08)

    # Fish faces +Z in Blender -> +Z or -Z; we align head toward +X in Blender so Three.js easily aligns forward
    # Let's build facing +Z (wait: Blender export_yup=True maps Blender +Y -> Three -Z, Blender +Z -> Three +Y, Blender +X -> Three +X).
    # So build Fish upright along +Z (up), nose pointing +X, left/right along Y!
    body_scale = (0.68, 0.38 if plump else 0.28, 0.44 if plump else 0.34)
    add_sphere("FishBody", (0.0, 0.0, 0.0), body_scale, m_body, seg=24, ring=16)

    # Color spot/belly accent
    add_sphere("FishBelly", (0.05, 0.0, -0.14), (0.52, body_scale[1] * 0.85, 0.24), m_accent, seg=18, ring=12)
    add_sphere("FishCrown", (0.28, 0.0, 0.14), (0.26, body_scale[1] * 0.72, 0.18), m_accent, seg=16, ring=12)

    # Eyes (both sides along +/-Y)
    for side in (-1, 1):
        add_sphere(f"EyeW_{side}", (0.44, side * (body_scale[1] * 0.68), 0.08), (0.11, 0.09, 0.11), m_white, seg=14, ring=10)
        add_sphere(f"EyeP_{side}", (0.50, side * (body_scale[1] * 0.78), 0.09), (0.06, 0.055, 0.06), m_pupil, seg=12, ring=8)

    # Cute mouth
    add_sphere("Mouth", (0.64, 0.0, -0.03), (0.09, 0.10, 0.07), m_fin, seg=12, ring=8)

    # Dorsal fin (top)
    if not plump:
        add_cone("DorsalFin", (-0.05, 0.0, 0.42), (0.34, 0.04, 0.24), m_fin, verts=12, rot=(0, -0.35, 0))
    else:
        add_sphere("RanchuWen", (0.52, 0.0, 0.14), (0.22, 0.26, 0.20), m_accent, seg=16, ring=12)

    # Tail fins (twin flowing lobes at -X)
    for side in (-1, 1):
        add_cone(
            f"TailLobe_{side}",
            (-0.82, side * 0.14, 0.04 if side > 0 else -0.04),
            (0.42, 0.05, 0.28),
            m_fin,
            verts=12,
            rot=(side * 0.35, math.radians(-80), side * 0.25),
        )
        # Side pectoral fins
        add_sphere(
            f"PecFin_{side}",
            (0.12, side * (body_scale[1] + 0.08), -0.10),
            (0.20, 0.14, 0.04),
            m_fin,
            seg=12,
            ring=8,
            rot=(side * 0.4, 0.0, -side * 0.45),
        )

    # Golden halo or item ring
    if golden or item_glow:
        ring_color = (1.0, 0.85, 0.20) if golden else (0.25, 0.92, 1.0)
        m_ring = make_mat("AuraRing", ring_color, roughness=0.15, metallic=0.6, emission=ring_color, emission_strength=1.4)
        add_torus("AuraTorus", (0.0, 0.0, 0.0), 0.85, 0.045, m_ring, rot=(math.radians(78), 0, 0))

    export_glb(filename)


def build_poi_net():
    clear_scene()
    m_wood = make_mat("WoodHandle", (0.62, 0.35, 0.16), roughness=0.55)
    m_rim = make_mat("RimPlastic", (0.95, 0.26, 0.22), roughness=0.28)
    m_paper = make_mat("WashiPaper", (0.98, 0.97, 0.92), roughness=0.75, alpha=0.88)

    # Hoop in XY plane (Z is up in Blender -> Y is up in Three.js)
    add_torus("PoiRim", (0.0, 0.0, 0.0), 0.72, 0.06, m_rim, rot=(0, 0, 0), major_seg=36, minor_seg=14)
    # Thin paper membrane
    add_cylinder("PoiPaper", (0.0, 0.0, 0.0), (0.69, 0.69, 0.012), m_paper, verts=32)
    # Handle extending toward +Y (in Blender +Y maps to Three -Z, or +X; let's extend along +Y so handle sticks back toward player)
    add_cylinder("PoiHandle", (0.0, -1.25, 0.04), (0.075, 0.075, 0.60), m_wood, verts=16, rot=(math.radians(86), 0, 0))
    add_sphere("PoiTip", (0.0, -1.84, 0.08), (0.095, 0.095, 0.095), m_rim, seg=14, ring=10)

    export_glb("poi_net.glb")


def build_lantern_stall():
    clear_scene()
    m_wood = make_mat("StallWood", (0.36, 0.19, 0.10), roughness=0.65)
    m_roof = make_mat("StallRoof", (0.72, 0.12, 0.12), roughness=0.45)
    m_gold = make_mat("GoldTrim", (0.95, 0.75, 0.20), roughness=0.25, metallic=0.65)
    m_lantern = make_mat("RedLantern", (0.98, 0.22, 0.12), roughness=0.30, emission=(1.0, 0.35, 0.12), emission_strength=1.8)
    m_lantern_y = make_mat("GoldLantern", (1.0, 0.76, 0.18), roughness=0.30, emission=(1.0, 0.72, 0.18), emission_strength=1.6)
    m_cap = make_mat("DarkCap", (0.08, 0.06, 0.06), roughness=0.5)

    # Two side pillars + top crossbeam
    for sx in (-4.4, 4.4):
        add_cylinder(f"Pillar_{sx}", (sx, 0.0, 1.8), (0.15, 0.15, 1.8), m_wood, verts=14)
        add_box(f"Base_{sx}", (sx, 0.0, 0.15), (0.28, 0.28, 0.15), m_cap)

    add_box("TopBeam", (0.0, 0.0, 3.55), (4.85, 0.16, 0.16), m_wood, bevel=0.03)
    add_box("LowerBeam", (0.0, 0.0, 3.12), (4.55, 0.10, 0.09), m_roof)
    add_box("CenterSignboard", (0.0, 0.0, 3.34), (1.45, 0.12, 0.32), m_gold, bevel=0.03)

    # Hanging lanterns along the beam
    lantern_xs = [-3.6, -2.5, -1.65, 1.65, 2.5, 3.6]
    for idx, lx in enumerate(lantern_xs):
        mat = m_lantern if idx % 2 == 0 else m_lantern_y
        add_cylinder(f"Cord_{idx}", (lx, 0.0, 3.00), (0.02, 0.02, 0.22), m_cap, verts=8)
        add_sphere(f"Lantern_{idx}", (lx, 0.0, 2.55), (0.30, 0.30, 0.38), mat, seg=18, ring=12)
        add_cylinder(f"LCapT_{idx}", (lx, 0.0, 2.91), (0.14, 0.14, 0.04), m_cap, verts=12)
        add_cylinder(f"LCapB_{idx}", (lx, 0.0, 2.19), (0.14, 0.14, 0.04), m_cap, verts=12)
        add_cylinder(f"Tassel_{idx}", (lx, 0.0, 1.98), (0.035, 0.035, 0.18), m_gold, verts=8)

    export_glb("lantern_stall.glb")


def build_chibi_base(skin_color, outfit_color, accent_color, hair_color, pants_color, shoe_color, is_robot=False):
    m_skin = make_mat("Skin", skin_color, roughness=0.45 if not is_robot else 0.18, metallic=0.35 if is_robot else 0.0)
    m_outfit = make_mat("Outfit", outfit_color, roughness=0.42 if not is_robot else 0.20, metallic=0.45 if is_robot else 0.0)
    m_accent = make_mat("Accent", accent_color, roughness=0.32, metallic=0.35)
    m_hair = make_mat("Hair", hair_color, roughness=0.48)
    m_pants = make_mat("Pants", pants_color, roughness=0.55)
    m_shoe = make_mat("Shoe", shoe_color, roughness=0.4)
    m_eye = make_mat("Eye", (0.05, 0.05, 0.08), roughness=0.1)
    m_blush = make_mat("Blush", (0.98, 0.56, 0.56), roughness=0.6)

    # Legs & Shoes (standing at Z=0, facing -Y in Blender so facing +Z in Three.js!)
    # Check Blender glTF export_yup=True: Blender (x, y, z) -> Three.js (x, z, -y).
    # So facing -Y in Blender means facing +Z (front camera) in Three.js!
    for sx in (-0.18, 0.18):
        add_cylinder(f"Leg_{sx}", (sx, 0.0, 0.30), (0.11, 0.11, 0.24), m_pants, verts=14)
        add_sphere(f"Shoe_{sx}", (sx, -0.06, 0.10), (0.13, 0.19, 0.10), m_shoe, seg=14, ring=10)

    # Torso (chibi cute proportion)
    add_cone("Torso", (0.0, 0.0, 0.78), (0.42, 0.34, 0.36), m_outfit, verts=18, radius2=0.66)
    # Waist sash / belt
    add_torus("Belt", (0.0, 0.0, 0.62), 0.33, 0.065, m_accent, major_seg=22, minor_seg=10)

    # Arms
    for sx in (-1, 1):
        add_cylinder(
            f"Arm_{sx}",
            (sx * 0.44, -0.02, 0.80),
            (0.10, 0.10, 0.24),
            m_outfit,
            verts=14,
            rot=(0.15, sx * 0.45, 0),
        )
        add_sphere(f"Hand_{sx}", (sx * 0.56, -0.06, 0.62), (0.10, 0.10, 0.10), m_skin, seg=12, ring=10)

    # Big cute chibi Head
    add_sphere("Head", (0.0, 0.0, 1.48), (0.46, 0.44, 0.44), m_skin, seg=24, ring=16)

    # Face (facing -Y -> Three.js +Z)
    if not is_robot:
        for sx in (-0.16, 0.16):
            add_sphere(f"Eye_{sx}", (sx, -0.40, 1.50), (0.062, 0.04, 0.075), m_eye, seg=12, ring=10)
            add_sphere(f"Blush_{sx}", (sx * 1.45, -0.37, 1.40), (0.07, 0.03, 0.045), m_blush, seg=10, ring=8)
        # Hair dome
        add_sphere("HairCap", (0.0, 0.05, 1.58), (0.48, 0.46, 0.41), m_hair, seg=22, ring=14)
    else:
        # Glowing cyan visor screen + eyes
        m_visor = make_mat("Visor", (0.05, 0.10, 0.22), roughness=0.12, metallic=0.6)
        m_glow = make_mat("CyanEye", (0.12, 0.92, 1.0), roughness=0.1, emission=(0.12, 0.92, 1.0), emission_strength=2.2)
        add_sphere("Visor", (0.0, -0.30, 1.48), (0.36, 0.22, 0.20), m_visor, seg=18, ring=12)
        for sx in (-0.14, 0.14):
            add_sphere(f"LedEye_{sx}", (sx, -0.48, 1.50), (0.065, 0.03, 0.085), m_glow, seg=12, ring=10)

    return m_outfit, m_accent, m_hair


def build_characters():
    # 1. 小鱻魚隊長 (Fish Captain)
    clear_scene()
    m_outfit, m_accent, _ = build_chibi_base(
        skin_color=(0.99, 0.84, 0.72),
        outfit_color=(0.06, 0.62, 0.92),
        accent_color=(0.98, 0.76, 0.16),
        hair_color=(0.12, 0.10, 0.10),
        pants_color=(0.10, 0.22, 0.44),
        shoe_color=(0.96, 0.36, 0.22),
    )
    # Goldfish headband & mini fish mascot on head
    m_fish_red = make_mat("HeadFish", (0.98, 0.30, 0.18), roughness=0.28)
    add_torus("Headband", (0.0, 0.0, 1.72), 0.44, 0.05, m_accent, rot=(0.25, 0, 0))
    add_sphere("HeadFishBody", (0.0, -0.18, 1.98), (0.16, 0.22, 0.15), m_fish_red, seg=16, ring=12)
    add_cone("HeadFishTail", (0.0, 0.06, 2.02), (0.14, 0.06, 0.14), m_accent, rot=(math.radians(70), 0, 0))
    export_glb("char_fish_captain.glb")

    # 2. 夜市阿公 (Night Market Grandpa)
    clear_scene()
    build_chibi_base(
        skin_color=(0.95, 0.78, 0.64),
        outfit_color=(0.96, 0.48, 0.14),
        accent_color=(0.96, 0.92, 0.82),
        hair_color=(0.86, 0.86, 0.88),
        pants_color=(0.26, 0.22, 0.20),
        shoe_color=(0.52, 0.30, 0.14),
    )
    # Woven straw hat + cute white mustache
    m_straw = make_mat("StrawHat", (0.90, 0.74, 0.36), roughness=0.72)
    m_ribbon = make_mat("HatRibbon", (0.82, 0.16, 0.14), roughness=0.45)
    m_beard = make_mat("Mustache", (0.92, 0.92, 0.94), roughness=0.6)
    add_cylinder("HatBrim", (0.0, 0.02, 1.84), (0.72, 0.72, 0.04), m_straw, verts=24, rot=(-0.10, 0, 0))
    add_sphere("HatCrown", (0.0, 0.03, 1.94), (0.42, 0.42, 0.24), m_straw, seg=20, ring=12)
    add_torus("HatBand", (0.0, 0.03, 1.88), 0.41, 0.045, m_ribbon, rot=(-0.10, 0, 0))
    for sx in (-0.10, 0.10):
        add_sphere(f"Stache_{sx}", (sx, -0.43, 1.36), (0.11, 0.06, 0.055), m_beard, seg=12, ring=8)
    export_glb("char_grandpa.glb")

    # 3. 神算小狐 (Math Fox)
    clear_scene()
    build_chibi_base(
        skin_color=(0.99, 0.86, 0.78),
        outfit_color=(0.86, 0.14, 0.18),
        accent_color=(0.98, 0.78, 0.20),
        hair_color=(0.14, 0.12, 0.18),
        pants_color=(0.12, 0.12, 0.16),
        shoe_color=(0.88, 0.18, 0.18),
    )
    # Tilted white & red fox mask on side of head + golden abacus charm
    m_mask_w = make_mat("FoxMaskW", (0.98, 0.97, 0.95), roughness=0.25)
    m_mask_r = make_mat("FoxMaskR", (0.90, 0.12, 0.14), roughness=0.3)
    m_gold = make_mat("AbacusGold", (0.98, 0.78, 0.18), roughness=0.22, metallic=0.7)
    add_sphere("FoxMask", (0.34, -0.18, 1.82), (0.24, 0.12, 0.22), m_mask_w, seg=16, ring=12, rot=(0.2, 0.45, -0.5))
    for dx in (-0.09, 0.09):
        add_cone(f"FoxEar_{dx}", (0.36 + dx, -0.14, 2.08), (0.08, 0.06, 0.16), m_mask_r, rot=(0.1, 0.35, -0.4))
    add_box("AbacusCharm", (-0.36, -0.16, 0.62), (0.14, 0.04, 0.10), m_gold, bevel=0.015)
    export_glb("char_math_fox.glb")

    # 4. AI 招財機甲貓 (Robo Cat)
    clear_scene()
    build_chibi_base(
        skin_color=(0.95, 0.97, 1.0),
        outfit_color=(0.28, 0.34, 0.92),
        accent_color=(1.0, 0.80, 0.18),
        hair_color=(0.22, 0.28, 0.86),
        pants_color=(0.16, 0.20, 0.45),
        shoe_color=(0.98, 0.78, 0.18),
        is_robot=True,
    )
    m_armor = make_mat("CatArmor", (0.96, 0.97, 1.0), roughness=0.18, metallic=0.4)
    m_ear_in = make_mat("EarPink", (0.14, 0.90, 1.0), roughness=0.2, emission=(0.14, 0.90, 1.0), emission_strength=1.5)
    m_bell = make_mat("GoldBell", (1.0, 0.80, 0.15), roughness=0.18, metallic=0.85)
    for sx in (-1, 1):
        add_cone(f"CatEar_{sx}", (sx * 0.28, 0.0, 1.98), (0.15, 0.12, 0.20), m_armor, rot=(0.0, sx * 0.22, 0))
        add_cone(f"CatEarIn_{sx}", (sx * 0.28, -0.05, 1.96), (0.08, 0.06, 0.12), m_ear_in, rot=(0.0, sx * 0.22, 0))
    add_sphere("LuckyBell", (0.0, -0.34, 1.05), (0.11, 0.11, 0.11), m_bell, seg=14, ring=10)
    export_glb("char_robo_cat.glb")


def process_school_logo():
    src = r"D:\00資訊組2020\石門logo\logo.png"
    dst = os.path.join(ASSETS_DIR, "smes-logo.png")
    if not os.path.exists(src):
        print("[LOGO WARN] Official logo not found, skipping flood-fill.")
        return

    img = bpy.data.images.load(src)
    w, h = img.size[0], img.size[1]
    px = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))

    # Downscale to 256x256 for crisp web usage (logo is 1971x1941)
    target = 256
    ys = np.linspace(0, h - 1, target).astype(int)
    xs = np.linspace(0, w - 1, target).astype(int)
    small = px[np.ix_(ys, xs)].copy()

    # Four-corner flood-fill remove outer white background while preserving inner whites
    visited = np.zeros((target, target), dtype=bool)
    rgb = small[:, :, :3]
    is_bg = (rgb[:, :, 0] > 0.82) & (rgb[:, :, 1] > 0.82) & (rgb[:, :, 2] > 0.82)
    q = deque()
    for cy, cx in [(0, 0), (0, target - 1), (target - 1, 0), (target - 1, target - 1)]:
        if is_bg[cy, cx] and not visited[cy, cx]:
            visited[cy, cx] = True
            q.append((cy, cx))

    while q:
        y, x = q.popleft()
        small[y, x, 3] = 0.0
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < target and 0 <= nx < target and not visited[ny, nx] and is_bg[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    out_img = bpy.data.images.new("SmesLogoOut", width=target, height=target, alpha=True)
    out_img.pixels = small.flatten().tolist()
    out_img.filepath_raw = dst
    out_img.file_format = "PNG"
    out_img.save()
    print(f"[LOGO OK] {dst} ({os.path.getsize(dst) / 1024:.1f} KB)")


def main():
    print("=== Building Blender 3D Assets for Math Fish ===")
    build_fish("fish_ryukin.glb", (0.98, 0.24, 0.14), (0.98, 0.96, 0.92), (1.0, 0.56, 0.24), plump=False)
    build_fish("fish_ranchu.glb", (1.0, 0.54, 0.10), (0.98, 0.96, 0.94), (1.0, 0.78, 0.30), plump=True)
    build_fish("fish_golden_shimen.glb", (1.0, 0.80, 0.14), (1.0, 0.94, 0.55), (1.0, 0.70, 0.10), plump=False, golden=True)
    build_fish("fish_item.glb", (0.14, 0.78, 0.98), (0.85, 0.97, 1.0), (0.40, 0.95, 1.0), plump=True, item_glow=True)
    build_poi_net()
    build_lantern_stall()
    build_characters()
    process_school_logo()
    print("=== ALL 10 BLENDER GLB ASSETS + LOGO COMPLETE ===")


if __name__ == "__main__":
    main()
