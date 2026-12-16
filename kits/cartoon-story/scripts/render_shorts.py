#!/usr/bin/env python3
"""Render 2.5D cartoon story shots in Blender from a JSON spec.

Round-head flat cartoon characters inside lit 3D sets, with camera moves,
rendered shot by shot to MP4 clips (01.mp4, 02.mp4, ...) ready for assemble.py.

Run with Blender (free, blender.org, 4.2+):
  blender -b -P render_shorts.py -- spec.json [--check] [--res 540x960] [--engine EEVEE|CYCLES|WORKBENCH] [--out DIR]
or with the bpy module (pip install bpy):
  python3 render_shorts.py spec.json [same options]

--check   renders one still per shot (middle frame) + contact_sheet.png, fast. Always do this first.
Output: <out>/clips/NN.mp4, <out>/stills/NN.png, <out>/contact_sheet.png
Needs ffmpeg on PATH to encode clips.
"""
import json, math, os, shutil, subprocess, sys

import bpy
from mathutils import Vector

# ----------------------------------------------------------------- args
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
if not argv:
    sys.exit(__doc__)
SPEC_PATH = os.path.abspath(argv[0])
CHECK = "--check" in argv


def opt(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default


SPEC = json.load(open(SPEC_PATH, encoding="utf-8"))
OUT = os.path.abspath(opt("--out", os.path.join(os.path.dirname(SPEC_PATH), "out")))
RES = opt("--res", "x".join(str(v) for v in SPEC.get("resolution", [1080, 1920])))
RW, RH = (int(v) for v in RES.lower().split("x"))
FPS = int(SPEC.get("fps", 30))
ENGINE = opt("--engine", SPEC.get("engine", "EEVEE")).upper()
SAMPLES = int(opt("--samples", SPEC.get("samples", 32)))


def hexrgb(h, a=1.0):
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, a)


# ----------------------------------------------------------------- materials
_mats = {}


def mat(color, rough=0.85, emit=0.0, metal=0.0):
    key = (color, rough, emit, metal)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f"m_{len(_mats)}")
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = hexrgb(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = hexrgb(color)
        b.inputs["Emission Strength"].default_value = emit
    _mats[key] = m
    return m


def outline_mat():
    if "outline" in _mats:
        return _mats["outline"]
    m = bpy.data.materials.new("outline")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    lp = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMixShader")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (0.01, 0.01, 0.012, 1)
    # black only for camera rays that hit the far (front-facing) side of the shell
    front = nt.nodes.new("ShaderNodeMath"); front.operation = "SUBTRACT"
    front.inputs[0].default_value = 1.0
    nt.links.new(geo.outputs["Backfacing"], front.inputs[1])
    cam = nt.nodes.new("ShaderNodeMath"); cam.operation = "MULTIPLY"
    nt.links.new(front.outputs[0], cam.inputs[0])
    nt.links.new(lp.outputs["Is Camera Ray"], cam.inputs[1])
    noshadow = nt.nodes.new("ShaderNodeMath"); noshadow.operation = "SUBTRACT"
    noshadow.inputs[0].default_value = 1.0
    nt.links.new(lp.outputs["Is Shadow Ray"], noshadow.inputs[1])
    fac = nt.nodes.new("ShaderNodeMath"); fac.operation = "MULTIPLY"
    nt.links.new(cam.outputs[0], fac.inputs[0])
    nt.links.new(noshadow.outputs[0], fac.inputs[1])
    nt.links.new(fac.outputs[0], mix.inputs["Fac"])
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    m.use_backface_culling = False
    _mats["outline"] = m
    return m


def add_outline(obj, thick=0.025):
    if ENGINE == "WORKBENCH":
        return
    obj.data.materials.append(outline_mat())
    mod = obj.modifiers.new("outline", "SOLIDIFY")
    sc_avg = max(1e-3, (abs(obj.scale[0]) + abs(obj.scale[1]) + abs(obj.scale[2])) / 3)
    mod.thickness = thick / sc_avg
    mod.offset = 1
    mod.use_flip_normals = True
    mod.material_offset = len(obj.data.materials) - 1


# ----------------------------------------------------------------- primitives
def link(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj) if obj.name not in bpy.context.scene.collection.objects else None
    if parent:
        obj.parent = parent
    return obj


def prim(kind, color, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), parent=None, outline=0.0, smooth=True, **mk):
    ops = {
        "sphere": lambda: bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16),
        "cube": lambda: bpy.ops.mesh.primitive_cube_add(),
        "cyl": lambda: bpy.ops.mesh.primitive_cylinder_add(vertices=32),
        "cone": lambda: bpy.ops.mesh.primitive_cone_add(vertices=32),
        "plane": lambda: bpy.ops.mesh.primitive_plane_add(),
        "torus": lambda: bpy.ops.mesh.primitive_torus_add(major_radius=1, minor_radius=0.25),
        "ico": lambda: bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2),
    }
    ops[kind]()
    o = bpy.context.active_object
    o.location, o.scale, o.rotation_euler = loc, scale, rot
    if smooth and kind in ("sphere", "cyl", "cone", "torus"):
        bpy.ops.object.shade_smooth()
    o.data.materials.append(mat(color, **mk))
    if outline:
        add_outline(o, outline)
    if parent:
        o.parent = parent
    return o


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    if parent:
        e.parent = parent
    return e


# ----------------------------------------------------------------- characters
FACES = {
    "neutral": dict(brow=(0, 0), mouth="line", eye=1.0),
    "angry": dict(brow=(0.35, -0.35), mouth="line", eye=1.0),
    "sad": dict(brow=(-0.35, 0.35), mouth="frown", eye=1.0),
    "happy": dict(brow=(0, 0), mouth="smile", eye=0.6),
    "shocked": dict(brow=(0, 0), mouth="o", eye=1.6, brow_up=0.08),
    "smug": dict(brow=(0.15, 0.15), mouth="smile", eye=0.45),
    "talk": dict(brow=(0, 0), mouth="o", eye=1.0),
}


def build_blocky(name, c, face="neutral"):
    """Toy-block character: cube head with flat face, box torso, arms and legs."""
    root = empty(f"char_{name}")
    shirt, pants, skin = c.get("shirt", "#2F6FE0"), c.get("pants", "#24324F"), c.get("skin", "#F2C9A0")
    hair = c.get("hair", "#6B3E1E")
    h = float(c.get("height", 1.0))
    for s_ in (-1, 1):
        prim("cube", pants, (0.13 * s_, 0, 0.36 * h), (0.12, 0.13, 0.36 * h), parent=root, outline=0.012, smooth=False)
        prim("cube", c.get("shoes", "#F2F2F2"), (0.13 * s_, -0.02, 0.04), (0.125, 0.15, 0.04), parent=root, smooth=False)
    prim("cube", shirt, (0, 0, 1.0 * h), (0.27, 0.15, 0.3 * h), parent=root, outline=0.014, smooth=False)
    if c.get("logo", True):
        prim("cube", c.get("logo_color", "#FFD84A"), (0, -0.152, 1.05 * h), (0.07, 0.004, 0.07), rot=(0, 0.785, 0), parent=root, smooth=False)
    arms = []
    for s_ in (-1, 1):
        sh = empty(f"shoulder_{name}_{s_}", (0.37 * s_, 0, 1.25 * h), root)
        prim("cube", shirt, (0, 0, -0.14), (0.1, 0.13, 0.14), parent=sh, outline=0.01, smooth=False)
        prim("cube", skin, (0, 0, -0.42), (0.095, 0.12, 0.14), parent=sh, outline=0.01, smooth=False)
        arms.append(sh)
    head = empty(f"head_{name}", (0, 0, 1.6 * h), root)
    prim("cube", skin, (0, 0, 0), (0.27, 0.25, 0.25), parent=head, outline=0.016, smooth=False)
    # hair block + fringe
    prim("cube", hair, (0, 0.02, 0.24), (0.29, 0.27, 0.07), parent=head, outline=0.01, smooth=False)
    prim("cube", hair, (0, 0.2, 0.05), (0.29, 0.07, 0.24), parent=head, smooth=False)
    for k, x in enumerate((-0.18, -0.06, 0.06, 0.18)):
        prim("cube", hair, (x, -0.24, 0.17 - 0.02 * (k % 2)), (0.065, 0.03, 0.06), parent=head, smooth=False)
    f = FACES.get(face, FACES["neutral"])
    ink = "#121214"
    for s_ in (-1, 1):
        prim("cube", "#FFFFFF", (0.1 * s_, -0.252, 0.02), (0.05, 0.004, 0.055 * min(1.3, f["eye"])), parent=head, smooth=False)
        prim("cube", ink, (0.1 * s_, -0.256, 0.01), (0.028, 0.004, 0.04 * min(1.3, f["eye"])), parent=head, smooth=False)
        prim("cube", ink, (0.1 * s_, -0.254, 0.11 + f.get("brow_up", 0)), (0.06, 0.004, 0.012),
             rot=(0, f["brow"][0 if s_ < 0 else 1] * s_ * -1, 0), parent=head, smooth=False)
    m = f["mouth"]
    if m == "o":
        prim("cyl", ink, (0, -0.254, -0.12), (0.04, 0.04, 0.004), rot=(math.radians(90), 0, 0), parent=head)
    elif m in ("smile", "frown"):
        for k in range(5):
            x = -0.08 + k * 0.04
            z = -0.12 - (0.025 if m == "smile" else -0.025) * (1 - abs(k - 2) / 2)
            prim("cube", ink, (x, -0.254, z), (0.022, 0.004, 0.01), parent=head, smooth=False)
    else:
        prim("cube", ink, (0, -0.254, -0.12), (0.06, 0.004, 0.01), parent=head, smooth=False)
    root["arms"] = [a.name for a in arms]
    return root, head


def build_character(name, c, face="neutral"):
    if c.get("style") == "blocky":
        return build_blocky(name, c, face)
    root = empty(f"char_{name}")
    body_col = c.get("body", "#2A3F8F")
    trim = c.get("trim", "#E3B341")
    skin = c.get("head", "#F4F1EA")
    h = float(c.get("height", 1.0))
    # robe body (tapered cylinder) + belt + collar
    body = prim("cyl", body_col, (0, 0, 0.55 * h), (0.32, 0.26, 0.55 * h), parent=root, outline=0.018)
    body.data.vertices.foreach_set("co", [v for vert in body.data.vertices for v in (
        vert.co.x * (1.0 if vert.co.z < 0 else 0.62), vert.co.y * (1.0 if vert.co.z < 0 else 0.62), vert.co.z)])
    body.data.update()
    prim("cyl", trim, (0, 0, 0.62 * h), (0.27, 0.22, 0.035), parent=root)
    prim("cone", c.get("collar", "#FFFFFF"), (0, -0.155, 0.98 * h), (0.09, 0.02, 0.09), rot=(math.radians(90), 0, math.radians(180)), parent=root)
    # arms
    for s in (-1, 1):
        arm = prim("cyl", body_col, (0.3 * s, 0, 0.75 * h), (0.06, 0.06, 0.22), rot=(0, math.radians(18 * s), 0), parent=root, outline=0.012)
        prim("sphere", skin, (0.37 * s, 0, 0.53 * h), (0.06, 0.06, 0.06), parent=root, outline=0.01)
    # head
    head = empty(f"head_{name}", (0, 0, 1.38 * h), root)
    prim("sphere", skin, (0, 0, 0), (0.42, 0.40, 0.40), parent=head, outline=0.022)
    f = FACES.get(face, FACES["neutral"])
    ink = "#121214"
    # eyes
    for s in (-1, 1):
        prim("sphere", ink, (0.13 * s, -0.375, 0.04), (0.04, 0.02, 0.05 * f["eye"]), parent=head, rough=0.4)
        bu = f.get("brow_up", 0)
        prim("cube", ink, (0.14 * s, -0.37, 0.15 + bu), (0.075, 0.012, 0.012),
             rot=(0, f["brow"][0 if s < 0 else 1] * s * -1, 0), parent=head)
    # mouth
    m = f["mouth"]
    if m == "line":
        prim("cube", ink, (0, -0.39, -0.14), (0.07, 0.012, 0.01), parent=head)
    elif m == "o":
        prim("torus", ink, (0, -0.385, -0.15), (0.05, 0.05, 0.05), rot=(math.radians(90), 0, 0), parent=head)
    elif m in ("smile", "frown"):
        t = prim("torus", ink, (0, -0.385, -0.12 if m == "smile" else -0.2), (0.08, 0.08, 0.08), rot=(math.radians(90), 0, 0), parent=head)
        import bmesh
        bm = bmesh.new(); bm.from_mesh(t.data)
        # torus lies in local XY before rotation; local +Y becomes world +Z after the 90 deg X rotation
        kill = [v for v in bm.verts if (v.co.y > 0.05 if m == "smile" else v.co.y < -0.05)]
        bmesh.ops.delete(bm, geom=kill, context="VERTS")
        bm.to_mesh(t.data); bm.free()
    # hats
    hat = c.get("hat", "none")
    if hat == "crown_board":
        prim("cube", "#151515", (0, 0, 0.42), (0.36, 0.22, 0.025), parent=head, outline=0.01)
        prim("cyl", trim, (0, 0, 0.36), (0.16, 0.16, 0.06), parent=head)
        for x in (-0.3, -0.18, 0.18, 0.3):
            prim("sphere", trim, (x, -0.2, 0.33), (0.025, 0.025, 0.025), parent=head, metal=0.8, rough=0.3)
    elif hat == "helmet":
        prim("sphere", "#8E9399", (0, 0, 0.28), (0.43, 0.41, 0.22), parent=head, outline=0.015, metal=0.7, rough=0.35)
        prim("cyl", "#8E9399", (0, 0, 0.21), (0.44, 0.42, 0.025), parent=head, metal=0.7, rough=0.35)
    elif hat == "scholar":
        prim("cyl", "#151515", (0, 0, 0.36), (0.25, 0.25, 0.1), parent=head, outline=0.01)
        prim("sphere", trim, (0, -0.22, 0.38), (0.035, 0.02, 0.035), parent=head, metal=0.8, rough=0.3)
    elif hat == "cap":
        prim("sphere", c.get("hat_color", "#3B5BA9"), (0, 0, 0.18), (0.43, 0.42, 0.3), parent=head, outline=0.012)
        prim("cube", c.get("hat_color", "#3B5BA9"), (0, -0.4, 0.18), (0.22, 0.12, 0.02), parent=head)
    elif hat == "bowler":
        prim("sphere", "#1A1A1A", (0, 0, 0.3), (0.3, 0.3, 0.22), parent=head, outline=0.012)
        prim("cyl", "#1A1A1A", (0, 0, 0.25), (0.42, 0.42, 0.02), parent=head)
    return root, head


# ----------------------------------------------------------------- props & sets
def prop(p):
    t = p["type"]
    at = Vector(p.get("at", (0, 0, 0)))
    s = float(p.get("scale", 1.0))
    col = p.get("color")
    root = empty(f"prop_{t}", at)
    root.rotation_euler = (0, 0, math.radians(p.get("turn", 0)))
    root.scale = (s, s, s)
    if t == "throne":
        r, g = col or "#B3262C", "#E3B341"
        prim("cube", g, (0, 0, 0.35), (0.6, 0.5, 0.35), parent=root, metal=0.6, rough=0.4, outline=0.015)
        prim("cube", r, (0, 0, 0.72), (0.5, 0.42, 0.04), parent=root, outline=0.01)
        prim("cube", r, (0, 0.42, 1.5), (0.5, 0.06, 0.8), parent=root, outline=0.015)
        prim("cube", g, (0, 0.45, 2.35), (0.62, 0.08, 0.12), parent=root, metal=0.6, rough=0.4)
        for x in (-0.62, 0.62):
            prim("cube", g, (x, 0, 0.9), (0.08, 0.5, 0.2), parent=root, metal=0.6, rough=0.4)
    elif t == "vase":
        c = col or "#9A9DA3"
        prim("cyl", c, (0, 0, 0.8), (0.55, 0.55, 0.8), parent=root, metal=0.5, rough=0.45, outline=0.015)
        prim("sphere", c, (0, 0, 1.6), (0.56, 0.56, 0.3), parent=root, metal=0.5, rough=0.45)
        prim("sphere", c, (0, 0, 1.95), (0.12, 0.12, 0.12), parent=root, metal=0.5, rough=0.45)
        n = int(p.get("heads", 8))
        for i in range(n):
            a = 2 * math.pi * i / n
            dx, dy = math.cos(a), math.sin(a)
            prim("sphere", "#E3B341", (0.64 * dx, 0.64 * dy, 1.4), (0.14, 0.14, 0.12), parent=root, metal=0.9, rough=0.25, outline=0.01)
            prim("cone", "#E3B341", (0.82 * dx, 0.82 * dy, 1.36), (0.08, 0.08, 0.16),
                 rot=(0, math.radians(90), a), parent=root, metal=0.9, rough=0.25)
            for side in (-1, 1):
                prim("cone", "#E3B341", (0.62 * dx - 0.06 * side * dy, 0.62 * dy + 0.06 * side * dx, 1.55), (0.03, 0.03, 0.08),
                     parent=root, metal=0.9, rough=0.25)
            prim("sphere", "#8C5A1E", (0.99 * dx, 0.99 * dy, 1.33), (0.055, 0.055, 0.055), parent=root, metal=0.9, rough=0.2)
            prim("sphere", "#6E7F5A", (1.05 * dx, 1.05 * dy, 0.12), (0.14, 0.14, 0.11), parent=root, outline=0.008)
    elif t == "column":
        c = col or "#C9C2B5"
        h = float(p.get("height", 4))
        prim("cyl", c, (0, 0, h / 2), (0.3, 0.3, h / 2), parent=root, outline=0.012)
        prim("cube", c, (0, 0, h), (0.4, 0.4, 0.1), parent=root)
        prim("cube", c, (0, 0, 0.1), (0.4, 0.4, 0.1), parent=root)
    elif t == "candles":
        for i, (x, y) in enumerate(((0, 0), (0.25, 0.1), (-0.22, 0.12))):
            hh = 0.5 + 0.15 * i
            prim("cyl", "#F2E6C9", (x, y, hh / 2), (0.05, 0.05, hh / 2), parent=root)
            prim("sphere", "#FFB347", (x, y, hh + 0.07), (0.035, 0.035, 0.07), parent=root, emit=25)
        L = bpy.data.objects.new("candle_light", bpy.data.lights.new("candle", "POINT"))
        L.data.energy, L.data.color, L.data.shadow_soft_size = 120 * float(p.get("glow", 1)), (1, 0.62, 0.3), 0.3
        bpy.context.scene.collection.objects.link(L)
        L.parent, L.location = root, (0, 0, 0.9)
    elif t == "table":
        c = col or "#7A4E2D"
        prim("cube", c, (0, 0, 0.75), (0.8, 0.5, 0.04), parent=root, outline=0.012)
        for x in (-0.7, 0.7):
            for y in (-0.4, 0.4):
                prim("cube", c, (x, y, 0.37), (0.04, 0.04, 0.37), parent=root)
    elif t == "tree":
        prim("cyl", "#6B4A2E", (0, 0, 0.9), (0.15, 0.15, 0.9), parent=root, outline=0.012)
        for dx, dz, r in ((0, 2.2, 0.9), (0.5, 1.8, 0.6), (-0.5, 1.9, 0.65)):
            prim("ico", col or "#4E8A3E", (dx, 0, dz), (r, r, r), parent=root, outline=0.015, smooth=False)
    elif t == "house":
        c = col or "#E8D9B5"
        prim("cube", c, (0, 0, 1), (1.2, 1, 1), parent=root, outline=0.015)
        prim("cone", p.get("roof", "#8C3B2E"), (0, 0, 2.6), (1.55, 1.35, 0.7), parent=root, outline=0.015)
        prim("cube", "#5A3A22", (0, -1.01, 0.55), (0.25, 0.02, 0.55), parent=root)
    elif t == "wall":
        c = col or "#9A9DA3"
        w, h = p.get("size", (12, 6))
        prim("cube", c, (0, 0, h / 2), (w / 2, 0.15, h / 2), parent=root)
    elif t == "banner":
        prim("cube", col or "#B3262C", (0, 0, 2.2), (0.5, 0.03, 1.2), parent=root, outline=0.01)
        prim("cube", "#E3B341", (0, -0.04, 2.6), (0.18, 0.02, 0.22), parent=root, metal=0.7)
    elif t == "box":
        sx, sy, sz = p.get("size", (1, 1, 1))
        prim("cube", col or "#8A6A4A", (0, 0, sz / 2), (sx / 2, sy / 2, sz / 2), parent=root, outline=0.012)
    elif t == "ball":
        r = float(p.get("radius", 0.12))
        prim("sphere", col or "#B8862B", (0, 0, r), (r, r, r), parent=root, metal=0.9, rough=0.25)
    elif t == "hill":
        prim("sphere", col or "#5E9B4A", (0, 0, -2), (6, 6, 3), parent=root)
    elif t == "sun":
        prim("sphere", col or "#FFD27A", (0, 0, 0), (1.2, 1.2, 1.2), parent=root, emit=8)
    elif t == "building":
        c = col or "#F2C94C"
        w_, d_, h_ = p.get("size", (3, 3, 5))
        prim("cube", c, (0, 0, h_ / 2), (w_ / 2, d_ / 2, h_ / 2), parent=root, outline=0.02, smooth=False)
        prim("cube", p.get("roof", "#D94B4B"), (0, 0, h_ + 0.12), (w_ / 2 + 0.15, d_ / 2 + 0.15, 0.12), parent=root, smooth=False)
        rows, cols_ = max(1, int(h_ // 1.4)), max(1, int(w_ // 1.1))
        for r_ in range(rows):
            for k in range(cols_):
                x = -w_ / 2 + (k + 0.5) * w_ / cols_
                prim("cube", "#BFE3FF", (x, -d_ / 2 - 0.02, 1.0 + r_ * 1.4), (0.28, 0.02, 0.38), parent=root, smooth=False, rough=0.2)
    elif t == "skyscraper":
        c = col or "#9CC7E8"
        w_, h_ = p.get("size", (3, 14))
        prim("cube", c, (0, 0, h_ / 2), (w_ / 2, w_ / 2, h_ / 2), parent=root, smooth=False, rough=0.3, metal=0.2)
        for z in range(1, int(h_), 1):
            prim("cube", "#E8F4FF", (0, -w_ / 2 - 0.01, z), (w_ / 2 - 0.1, 0.01, 0.04), parent=root, smooth=False)
    elif t == "road":
        L = float(p.get("length", 40))
        prim("cube", "#4A4E57", (0, 0, 0.01), (2.2, L / 2, 0.01), parent=root, smooth=False)
        for k in range(int(L // 3)):
            prim("cube", "#F5F5F5", (0, -L / 2 + 1.5 + k * 3, 0.025), (0.08, 0.7, 0.01), parent=root, smooth=False)
        for sx in (-2.8, 2.8):
            prim("cube", "#C9CDD3", (sx, 0, 0.06), (0.6, L / 2, 0.06), parent=root, smooth=False)
    elif t == "lamp":
        prim("cyl", "#2B2F36", (0, 0, 1.6), (0.06, 0.06, 1.6), parent=root)
        prim("cube", "#2B2F36", (0.35, 0, 3.15), (0.4, 0.08, 0.05), parent=root, smooth=False)
        prim("cube", "#FFF2C2", (0.65, 0, 3.07), (0.12, 0.08, 0.04), parent=root, emit=4, smooth=False)
    elif t == "car":
        c = col or "#E5484D"
        prim("cube", c, (0, 0, 0.55), (0.9, 0.45, 0.28), parent=root, outline=0.015, smooth=False)
        prim("cube", c, (-0.1, 0, 0.98), (0.5, 0.42, 0.18), parent=root, outline=0.012, smooth=False)
        prim("cube", "#BFE3FF", (-0.1, -0.425, 0.98), (0.42, 0.01, 0.13), parent=root, smooth=False)
        for x in (-0.55, 0.55):
            for y in (-0.45, 0.45):
                prim("cyl", "#1E1E22", (x, y, 0.25), (0.24, 0.24, 0.08), rot=(math.radians(90), 0, 0), parent=root)
    elif t == "cloud":
        for dx, dz, r in ((0, 0, 1.0), (1.0, -0.2, 0.75), (-1.0, -0.25, 0.7), (0.4, 0.4, 0.7)):
            prim("ico", "#FFFFFF", (dx, 0, dz), (r, r * 0.8, r * 0.8), parent=root, smooth=True, emit=0.3)
    elif t == "mountain":
        prim("cone", col or "#7FA36B", (0, 0, 2.5), (4, 4, 2.5), parent=root, smooth=False)
        prim("cone", "#FFFFFF", (0, 0, 4.25), (1.2, 1.2, 0.75), parent=root, smooth=False)
    elif t == "fence":
        L = float(p.get("length", 4))
        for k in range(int(L / 0.4) + 1):
            prim("cube", "#FFFFFF", (-L / 2 + k * 0.4, 0, 0.35), (0.05, 0.05, 0.35), parent=root, smooth=False)
        prim("cube", "#FFFFFF", (0, 0, 0.5), (L / 2, 0.03, 0.04), parent=root, smooth=False)
    elif t == "pole":
        prim("cyl", col or "#E5484D", (0, 0, 1.4), (0.06, 0.06, 1.4), parent=root, metal=0.3)
        prim("sphere", "#FFD84A", (0, 0, 2.85), (0.09, 0.09, 0.09), parent=root, metal=0.5)
    else:
        print(f"! unknown prop type {t}, skipped")
    return root


WORLD = {
    "interior": dict(sky="#2B2420", sun=None, fill=("#FFD9A8", 300), floor="#6E2A2A", walls="#8C8F96"),
    "day": dict(sky="#8EC5F0", sun=("#FFF4E0", 4.0, (50, 0, 30)), fill=("#BFD8FF", 0), floor="#6FA84F", walls=None),
    "city": dict(sky="#9FD3FF", sun=("#FFF6E5", 4.5, (48, 0, 35)), fill=("#CFE6FF", 0), floor="#7CC35A", walls=None),
    "sunset": dict(sky="#F2A65A", sun=("#FFB46B", 3.5, (78, 0, -20)), fill=("#FFC08A", 0), floor="#7A8F4A", walls=None),
    "night": dict(sky="#1F2B5C", sun=("#9FB8FF", 1.2, (55, 0, 40)), fill=("#6F86D6", 0), floor="#2E3B5E", walls=None),
}


def build_set(sdef):
    preset = WORLD[sdef.get("world", "interior")]
    w = bpy.data.worlds.new("world")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = hexrgb(sdef.get("sky", preset["sky"]))
    bg.inputs["Strength"].default_value = float(sdef.get("sky_strength", 1.0))
    floor = sdef.get("floor", preset["floor"])
    prim("plane", floor, (0, 0, 0), (40, 40, 1), smooth=False)
    walls = sdef.get("walls", preset["walls"])
    if walls:
        prim("cube", walls, (0, 6, 4), (14, 0.2, 4), smooth=False)
        prim("cube", walls, (-9, 0, 4), (0.2, 14, 4), smooth=False)
        prim("cube", walls, (9, 0, 4), (0.2, 14, 4), smooth=False)
        if sdef.get("carpet", True):
            prim("cube", sdef.get("carpet_color", "#2A3F8F"), (0, 1, 0.01), (1.3, 6, 0.01), smooth=False)
    if preset["sun"]:
        col, en, (rx, ry, rz) = preset["sun"]
        S = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        S.data.energy, S.data.color, S.data.angle = en, hexrgb(col)[:3], math.radians(3)
        S.rotation_euler = (math.radians(rx), math.radians(ry), math.radians(rz))
        bpy.context.scene.collection.objects.link(S)
    fc, fe = preset["fill"]
    if fe:
        A = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "AREA"))
        A.data.energy, A.data.color, A.data.size = fe, hexrgb(fc)[:3], 6
        A.location, A.rotation_euler = (0, -4, 6), (math.radians(35), 0, 0)
        bpy.context.scene.collection.objects.link(A)
    for p in sdef.get("props", []):
        prop(p)


# ----------------------------------------------------------------- scene setup
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = RW, RH
    sc.render.fps = FPS
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    if ENGINE == "CYCLES":
        sc.render.engine = "CYCLES"
        sc.cycles.samples = SAMPLES
        sc.cycles.use_denoising = True
        sc.cycles.device = "GPU" if opt("--gpu") else "CPU"
        sc.cycles.max_bounces = 4
        sc.cycles.diffuse_bounces = 2
        sc.cycles.glossy_bounces = 2
        sc.cycles.transmission_bounces = 2
        sc.cycles.transparent_max_bounces = 8
        sc.cycles.use_adaptive_sampling = True
        sc.render.use_persistent_data = True
    elif ENGINE == "WORKBENCH":
        sc.render.engine = "BLENDER_WORKBENCH"
        sc.display.shading.light = "STUDIO"
        sc.display.shading.color_type = "MATERIAL"
        sc.display.shading.show_object_outline = True
    else:
        sc.render.engine = "BLENDER_EEVEE"
        try:
            sc.eevee.taa_render_samples = SAMPLES
        except Exception:
            pass
    return sc


def look_at(obj, target):
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def setup_camera(sc, shot, targets, frames):
    cam_d = shot.get("camera", {})
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = float(cam_d.get("lens", 35))
    if cam_d.get("dof"):
        cam.data.dof.use_dof = True
        cam.data.dof.aperture_fstop = float(cam_d.get("fstop", 2.8))
    tgt = cam_d.get("target", "first")
    if isinstance(tgt, str):
        if tgt in targets:
            tgt = targets[tgt]
        elif targets:
            tgt = list(targets.values())[0]
        else:
            tgt = (0, 0, 1.2)
    tgt = Vector(tgt)
    dist = float(cam_d.get("distance", 4.0))
    hgt = float(cam_d.get("height", 1.4))
    ang = math.radians(float(cam_d.get("angle", 0)))
    kind = cam_d.get("type", "push_in")
    amount = float(cam_d.get("amount", 0.3))

    def pos(t):  # t in 0..1
        e = t * t * (3 - 2 * t)  # ease in-out
        d, a, hh, side = dist, ang, hgt, 0.0
        if kind == "push_in":
            d = dist * (1 - amount * e)
        elif kind == "pull_out":
            d = dist * (1 + amount * e)
        elif kind == "orbit":
            a = ang + math.radians(float(cam_d.get("degrees", 30))) * (e - 0.5)
        elif kind == "crane_up":
            hh = hgt + float(cam_d.get("rise", 1.2)) * e
        elif kind == "pan":
            side = float(cam_d.get("shift", 1.0)) * (e - 0.5)
        x = tgt.x + math.sin(a) * d + math.cos(a) * side
        y = tgt.y - math.cos(a) * d + math.sin(a) * side
        return Vector((x, y, hh)), tgt + Vector((math.cos(a) * side, math.sin(a) * side, 0))

    for f in range(1, frames + 1):
        p, look = pos((f - 1) / max(1, frames - 1))
        cam.location = p
        look_at(cam, look)
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)
    if cam.data.dof.use_dof:
        cam.data.dof.focus_distance = (tgt - pos(0.5)[0]).length


def animate(root, head, actions, frames):
    base = root.location.copy()
    for f in range(1, frames + 1):
        t = (f - 1) / FPS
        loc = base.copy()
        rotz = root.rotation_euler.z
        hz, hx = 0.0, 0.0
        sc_z = 1.0 + 0.012 * math.sin(t * 3.0)  # breathing
        for a in actions:
            kind = a.get("action")
            t0, t1 = float(a.get("from", 0)), float(a.get("to_time", frames / FPS))
            if not (t0 <= t <= t1 + 1e-6):
                if kind == "walk" and t > t1:
                    loc = Vector(a["to"])
                continue
            u = (t - t0) / max(1e-6, t1 - t0)
            if kind == "walk":
                start = Vector(a.get("start", base))
                loc = start.lerp(Vector(a["to"]), u)
                loc.z += abs(math.sin(t * 9)) * 0.06
            elif kind == "jump":
                loc.z += math.sin(math.pi * u) * float(a.get("height", 0.5))
            elif kind == "shake":
                hz = math.sin(t * 22) * math.radians(14)
            elif kind == "nod":
                hx = math.sin(t * 14) * math.radians(10)
            elif kind == "talk":
                sc_z += 0.02 * math.sin(t * 18)
            elif kind == "tremble":
                loc.x += math.sin(t * 60) * 0.015
            elif kind in ("wave", "cheer", "pullup"):
                for an in root.get("arms", []):
                    arm = bpy.data.objects[an]
                    side = 1 if arm.location.x > 0 else -1
                    if kind == "wave":
                        ang = math.radians(150) + math.sin(t * 10) * math.radians(20) if side > 0 else 0
                    elif kind == "cheer":
                        ang = math.radians(160) + math.sin(t * 12 + side) * math.radians(10)
                    else:
                        ang = math.radians(175)
                        loc.z += (math.sin(t * 5) * 0.5 + 0.5) * 0.35
                    arm.rotation_euler = (0, -ang * side, 0)
                    arm.keyframe_insert("rotation_euler", frame=f)
        root.location = loc
        root.scale = (1, 1, sc_z)
        head.rotation_euler = (hx, 0, hz)
        root.keyframe_insert("location", frame=f)
        root.keyframe_insert("scale", frame=f)
        head.keyframe_insert("rotation_euler", frame=f)


def build_shot(i, shot):
    sc = reset_scene()
    sets = SPEC.get("sets", {})
    sdef = sets.get(shot.get("set"), {"world": "interior"})
    build_set(sdef)
    for p in shot.get("props", []):
        prop(p)
    frames = max(2, round(float(shot.get("duration", 2.0)) * FPS))
    sc.frame_start, sc.frame_end = 1, frames
    targets = {}
    chars = SPEC.get("characters", {})
    for c in shot.get("cast", []):
        cdef = chars.get(c["who"], {})
        root, head = build_character(c["who"], cdef, c.get("face", "neutral"))
        root.location = Vector(c.get("at", (0, 0, 0)))
        root.rotation_euler = (0, 0, math.radians(c.get("turn", 0)))
        bpy.context.view_layer.update()
        targets[c["who"]] = head.matrix_world.translation.copy()
        acts = [a for a in shot.get("anim", []) if a.get("who") == c["who"]]
        animate(root, head, acts, frames)
    setup_camera(sc, shot, targets, frames)
    return sc, frames


# ----------------------------------------------------------------- render
def encode(frames_dir, out_mp4):
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-framerate", str(FPS), "-i", os.path.join(frames_dir, "%04d.png"),
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", out_mp4], check=True)


def main():
    shots = SPEC["shots"]
    os.makedirs(OUT, exist_ok=True)
    stills = os.path.join(OUT, "stills")
    clips = os.path.join(OUT, "clips")
    os.makedirs(stills, exist_ok=True)
    os.makedirs(clips, exist_ok=True)
    only = opt("--shot")
    for i, shot in enumerate(shots, 1):
        if only and str(i) != only:
            continue
        sc, frames = build_shot(i, shot)
        name = f"{i:02d}"
        if CHECK:
            sc.frame_set(max(1, frames // 2))
            sc.render.filepath = os.path.join(stills, name + ".png")
            bpy.ops.render.render(write_still=True)
            print(f"still {name}  ({shot.get('set')}, {shot.get('camera', {}).get('type', 'push_in')})")
        else:
            fdir = os.path.join(OUT, "frames", name)
            os.makedirs(fdir, exist_ok=True)
            sc.render.filepath = os.path.join(fdir, "")
            sc.render.image_settings.file_format = "PNG"
            bpy.ops.render.render(animation=True)
            encode(fdir, os.path.join(clips, name + ".mp4"))
            shutil.rmtree(fdir, ignore_errors=True)
            print(f"clip {name}.mp4  {frames} frames")
    if CHECK:
        try:
            from PIL import Image
            ims = [Image.open(os.path.join(stills, f)) for f in sorted(os.listdir(stills)) if f.endswith(".png")]
            if ims:
                w, h = 270, int(270 * ims[0].height / ims[0].width)
                cols = min(6, len(ims))
                rows = math.ceil(len(ims) / cols)
                sheet = Image.new("RGB", (cols * w, rows * h), (20, 20, 20))
                for k, im in enumerate(ims):
                    sheet.paste(im.convert("RGB").resize((w, h)), ((k % cols) * w, (k // cols) * h))
                sheet.save(os.path.join(OUT, "contact_sheet.png"))
                print("contact_sheet.png written")
        except ImportError:
            print("(pip install pillow for contact_sheet.png)")


main()
