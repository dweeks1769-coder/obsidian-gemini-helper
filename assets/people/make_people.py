"""Packs what dump_people.py saved into small GLB files: one for each person, with no moves in it, and one file of
moves for the men and one for the women. Every Rocketbox man has the same bones, and so does every woman, so they share.
Usage: make_people.py <folder of JSON> <folder of TGA pictures> <out folder>"""
import io, json, struct, sys
import numpy as np
from PIL import Image

dumps, raw, out = sys.argv[1:4]
CM = 0.01
NOTICE = "Copyright (c) 2020 Microsoft, MIT License. Microsoft Rocketbox "
# file: (Rocketbox name, {part: (color picture, color size, color quality, normal size, roughness)}). None leaves a part out:
# the older man's loose strands turned into solid patches from a distance, and his hair is painted on underneath anyway.
PEOPLE = {
    "worker": ("Construction_Male_01", {"body": ("m111_body_color", (1024, 1024), 82, (512, 512), .9), "head": ("m111_head_color", (1024, 1024), 82, (512, 512), .7),
               "helmet": ("m111_helmet_color", (512, 256), 82, (256, 128), .5), "tools": ("m111_tools_color", (512, 512), 80, (256, 256), .7), "opacity": ("m111_opacity_color", (256, 128), 0, None, .5)}),
    "medic": ("Medical_Female_01", {"body": ("f152_body_color", (1024, 1024), 82, (512, 512), .9), "head": ("f152_head_color", (1024, 1024), 82, (512, 512), .7), "opacity": ("f152_opacity_color", (512, 512), 0, None, 1)}),
    "soldier": ("Military_Male_01", {"body": ("sm002_body_color_acu", (1024, 1024), 74, (512, 512), .9), "head": ("sm002_head_color", (768, 768), 82, (384, 384), .7),
                "helmet": ("sm002_helmet_color_acu", (384, 384), 78, (192, 192), .8), "equipment": ("sm002_equipment_color_acu", (512, 256), 78, (256, 128), .8), "combat_knife": ("sm002_combat_knife_color", (256, 256), 78, (128, 128), .5)}),
    "older-man": ("Male_Adult_03", {"body": ("m004_body_color", (1024, 1024), 82, (512, 512), .9), "head": ("m004_head_color", (1024, 1024), 82, (512, 512), .7), "opacity": None}),
    "woman": ("Female_Adult_04", {"body": ("f004_body_color", (1024, 1024), 82, (512, 512), .75), "head": ("f004_head_color", (1024, 1024), 82, (512, 512), .7), "opacity": ("f004_opacity_color", (512, 512), 0, None, 1)}),
}


def matrix(p, q):
    x, y, z, w = q
    m = np.eye(4)
    m[:3, :3] = [[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]
    m[:3, 3] = p
    return m


def times(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz], -1)


FLIP = np.array([-1, -1, -1, 1.0])


class Glb:
    def __init__(self): self.blob, self.views, self.accessors = bytearray(), [], []

    def view(self, data, target=None):
        while len(self.blob) % 4: self.blob.append(0)
        v = {"buffer": 0, "byteOffset": len(self.blob), "byteLength": len(data)}
        if target: v["target"] = target
        self.blob.extend(data); self.views.append(v)
        return len(self.views) - 1

    def accessor(self, a, kind, code, normalized=False, target=None, limits=False):
        a = np.ascontiguousarray(a)
        x = {"bufferView": self.view(a.tobytes(), target), "componentType": code, "count": len(a), "type": kind}
        if normalized: x["normalized"] = True
        if limits:
            b = a.reshape(len(a), -1); x["min"], x["max"] = b.min(0).tolist(), b.max(0).tolist()
        self.accessors.append(x)
        return len(self.accessors) - 1

    def save(self, path, source, gltf):
        while len(self.blob) % 4: self.blob.append(0)
        gltf = {"asset": {"version": "2.0", "generator": "make_people.py", "copyright": NOTICE + source}, "scene": 0, **gltf,
                "accessors": self.accessors, "bufferViews": self.views, "buffers": [{"byteLength": len(self.blob)}]}
        text = json.dumps(gltf, separators=(",", ":")).encode(); text += b" " * (-len(text) % 4)
        with open(path, "wb") as f:
            f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(self.blob)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(self.blob), b"BIN\0") + self.blob)
        return 28 + len(text) + len(self.blob)


def bones(rest):
    nodes = [{"name": b["name"], "translation": [v * CM for v in b["lp"]], "rotation": b["lq"]} for b in rest]
    for i, b in enumerate(rest):
        if b["parent"] >= 0: nodes[b["parent"]].setdefault("children", []).append(i)
    return nodes


def person(file, name, parts):
    d = json.load(open(f"{dumps}/{name}.json")); g = Glb()
    rest, skel = d["rest"], d["skel"]
    assert rest[0]["parent"] < 0 and [m["name"].split("_", 1)[1] for m in d["materials"]] == list(parts), d["materials"]
    bind = np.array(d["bind"]).reshape(4, 4).T
    pos = np.array(d["position"]).reshape(-1, 3) @ bind[:3, :3].T * CM
    nor = np.array(d["normal"]).reshape(-1, 3) @ bind[:3, :3].T
    nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
    uv = np.array(d["uv"]).reshape(-1, 2); uv[:, 1] = 1 - uv[:, 1]
    ji = np.array(d["skinIndex"], int).reshape(-1, 4); jw = np.array(d["skinWeight"]).reshape(-1, 4)
    jw /= jw.sum(1, keepdims=True)
    w8 = np.floor(jw * 255 + .5).astype(int); w8[np.arange(len(w8)), w8.argmax(1)] += 255 - w8.sum(1)
    j8 = np.array(skel)[ji]; j8[w8 == 0] = 0
    inverses, worst = [], 0
    for i, b in enumerate(rest):
        want = np.linalg.inv(matrix(b["wp"], b["wq"]))
        have = np.array(d["inv"][skel.index(i)]).reshape(4, 4).T if i in skel else want
        worst = max(worst, np.abs(want - have).max())
        have = have.copy(); have[:3, 3] *= CM; inverses.append(have.T)
    attributes = {"POSITION": g.accessor(pos.astype("<f4"), "VEC3", 5126, target=34962, limits=True),
                  "NORMAL": g.accessor(np.pad(np.round(nor * 127).astype("i1"), ((0, 0), (0, 1))), "VEC3", 5120, True, 34962),
                  "TEXCOORD_0": g.accessor(np.round(np.clip(uv, 0, 1) * 65535).astype("<u2"), "VEC2", 5123, True, 34962),
                  "JOINTS_0": g.accessor(j8.astype("u1"), "VEC4", 5121, target=34962), "WEIGHTS_0": g.accessor(w8.astype("u1"), "VEC4", 5121, True, 34962)}
    g.views[g.accessors[attributes["NORMAL"]]["bufferView"]]["byteStride"] = 4
    images, textures, materials, primitives = [], [], [], []

    def picture(label, im, size, quality):
        f = io.BytesIO()
        if quality: im.convert("RGB").resize(size, Image.LANCZOS).save(f, "JPEG", quality=quality, optimize=True)
        else:                                                                 # hair and mesh: see-through where the picture is empty
            a = np.asarray(im.convert("RGBA"), float) / 255; a = np.dstack([a[..., :3] * a[..., 3:], a[..., 3]])
            a = np.dstack([np.asarray(Image.fromarray(a[..., c].astype("f4"), "F").resize(size, Image.BOX)) for c in range(4)])
            usual = a[..., :3].sum((0, 1)) / a[..., 3].sum()                   # empty spots get the hair color, so no dark edges
            solid = a[..., 3:] > .02
            a = np.dstack([np.where(solid, a[..., :3] / np.maximum(a[..., 3:], .02), usual), a[..., 3]])
            Image.fromarray((np.clip(a, 0, 1) * 255).round().astype("u1"), "RGBA").quantize(256, method=2).save(f, "PNG", optimize=True)
        images.append({"name": label, "mimeType": "image/jpeg" if quality else "image/png", "bufferView": g.view(f.getvalue())})
        textures.append({"source": len(images) - 1, "sampler": 0})
        return {"index": len(textures) - 1}

    drawn = 0
    for (label, how), tris in zip(parts.items(), d["parts"]):
        if not how: continue
        tga, size, quality, small, rough = how; drawn += len(tris) // 3
        m = {"name": label, "pbrMetallicRoughness": {"baseColorTexture": picture(label, Image.open(f"{raw}/{tga}.tga"), size, quality), "metallicFactor": 0, "roughnessFactor": rough}}
        if small: m["normalTexture"] = picture(label + "_normal", Image.open(f"{raw}/{tga.replace('_color_acu', '_normal').replace('_color', '_normal')}.tga"), small, 86)
        else: m |= {"alphaMode": "MASK", "alphaCutoff": .4, "doubleSided": True}
        materials.append(m)
        primitives.append({"attributes": attributes, "indices": g.accessor(np.array(tris, "<u2"), "SCALAR", 5123, target=34963), "material": len(materials) - 1})
    n = len(rest)
    nodes = bones(rest) + [{"name": "Body", "mesh": 0, "skin": 0}, {"name": file, "children": [0, n]}]
    ibm = g.accessor(np.array(inverses).astype("<f4").reshape(-1, 16), "MAT4", 5126)
    size = g.save(f"{out}/{file}.glb", name, {"scenes": [{"nodes": [n + 1]}], "nodes": nodes, "meshes": [{"name": file, "primitives": primitives}],
                  "skins": [{"joints": list(range(n)), "inverseBindMatrices": ibm, "skeleton": 0}], "materials": materials, "textures": textures, "images": images,
                  "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]})
    print(f"{file}: {size:,} bytes, {drawn:,} triangles, {n} bones, {pos[:, 1].max():.2f} m tall, feet at {pos[:, 1].min():.3f}, bind error {worst:.4f} cm")


def moves(file, who, like):
    rest = json.load(open(f"{dumps}/{like}.json"))["rest"]; g = Glb(); animations = []
    for name, move in json.load(open(f"{dumps}/moves_{who}.json")).items():
        wq, p, length = [], [], 0
        for piece in move["pieces"]:
            at = [piece["names"].index(b["name"]) for b in rest]; f = np.array(piece["frames"])
            here = f[:, at[0], 4:] * CM
            if p: here[:, [0, 2]] += p[-1][-1, [0, 2]] - here[0, [0, 2]]      # each piece starts where the last one stopped
            keep = slice(1 if p else 0, None)
            wq.append(f[keep][:, at, :4]); p.append(here[keep]); length += piece["duration"]
        wq, p = np.concatenate(wq), np.concatenate(p)
        t = np.linspace(0, length, len(p)); count = len(t)
        lq = np.empty_like(wq)
        for i, b in enumerate(rest): lq[:, i] = wq[:, i] if b["parent"] < 0 else times(wq[:, b["parent"]] * FLIP, wq[:, i])
        for k in range(1, count): lq[k][(lq[k] * lq[k-1]).sum(-1) < 0] *= -1
        extra, going = {}, p[-1] - p[0]
        goal = lq[0].copy()                                                   # the end melts into the start, so it loops
        if name in ("walk", "run", "limp"): extra["stride"] = round(float(np.hypot(going[0], going[2])), 4)
        if name in ("left", "right"):                                         # these end a quarter turn round from where they began
            r = times(lq[-1, 0], lq[0, 0] * FLIP); yaw = 2 * np.arctan2(r[1], r[3]); yaw = (yaw + np.pi) % (2 * np.pi) - np.pi
            extra["turn"] = round(float(yaw), 4); goal[0] = times(np.array([0, np.sin(yaw / 2), 0, np.cos(yaw / 2)]), lq[0, 0])
        if name == "knock":                                                   # how far in front the knuckles get, for the door
            hand = np.array(move["pieces"][0]["frames"])[:, move["pieces"][0]["names"].index("Bip01_R_Finger11")]
            extra["reach"] = round(float(hand[:, 6].max() * CM), 3)
        if extra: p[:, [0, 2]] -= np.outer(t / length, going[[0, 2]])          # on the spot; the game does the traveling
        ease = 12 if move["pieces"][-1]["whole"] > move["pieces"][-1]["duration"] + .01 else 3
        for k in range(ease):
            m = (k + 1) / ease; m = m * m * (3 - 2 * m); a = count - ease + k
            first = np.where((lq[a] * goal).sum(-1, keepdims=True) < 0, -goal, goal)
            lq[a] = lq[a] * (1 - m) + first * m; p[a] = p[a] * (1 - m) + p[0] * m
        lq /= np.linalg.norm(lq, axis=-1, keepdims=True)
        time = g.accessor(t.astype("<f4"), "SCALAR", 5126, limits=True); ends = g.accessor(t[[0, -1]].astype("<f4"), "SCALAR", 5126, limits=True)
        channels, samplers = [], []

        def add(when, what, bone, path):
            samplers.append({"input": when, "output": what, "interpolation": "LINEAR"}); channels.append({"sampler": len(samplers) - 1, "target": {"node": bone, "path": path}})

        for i in range(len(rest)):
            q = lq[:, i]; still = np.abs(q - q[0]).max() < 5e-4
            add(ends if still else time, g.accessor(np.round((q[[0, -1]] if still else q) * 32767).astype("<i2"), "VEC4", 5122, True), i, "rotation")
        add(time, g.accessor(p.astype("<f4"), "VEC3", 5126), 0, "translation")
        animations.append({"name": name, "channels": channels, "samplers": samplers, **({"extras": extra} if extra else {})})
        print(f"  {name}: {' + '.join(who + '_' + f for f in move['files'])} from {move['start']} s, {length:.2f} s, {count} poses, {extra}")
    size = g.save(f"{out}/{file}.glb", "animations", {"scenes": [{"nodes": [0]}], "nodes": bones(rest), "animations": animations})
    print(f"{file}: {size:,} bytes")


for file, (name, parts) in PEOPLE.items(): person(file, name, parts)
moves("moves-men", "m", "Construction_Male_01")
moves("moves-women", "f", "Medical_Female_01")
