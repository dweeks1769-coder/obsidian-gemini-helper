"""Packs dump.json (mesh, skeleton and sampled moves read out of the Rocketbox FBX files with three.js FBXLoader)
and the three color and normal pictures into one small dutch.glb. Usage: make_dutch.py <work folder> <out.glb>"""
import io, json, struct, sys
import numpy as np
from PIL import Image

work, out = sys.argv[1:3]
d = json.load(open(f"{work}/dump.json"))
CM = 0.01
rest, skel = d["rest"], d["skel"]
keep = sorted({0, *skel})                # bone 0 is the root; it moves him but holds no skin
back = {old: new for new, old in enumerate(keep)}
joint_of = [back[i] for i in skel]       # skin index -> kept bone


def matrix(p, q):
    x, y, z, w = q
    m = np.eye(4)
    m[:3, :3] = [[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]
    m[:3, 3] = p
    return m


def times(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz], -1)


flip = np.array([-1, -1, -1, 1.0])
bind = np.array(d["info"]["bind"]).reshape(4, 4).T
pos = np.array(d["position"]).reshape(-1, 3) @ bind[:3, :3].T * CM
nor = np.array(d["normal"]).reshape(-1, 3) @ bind[:3, :3].T
nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
uv = np.array(d["uv"]).reshape(-1, 2); uv[:, 1] = 1 - uv[:, 1]
ji = np.array(d["skinIndex"], int).reshape(-1, 4); jw = np.array(d["skinWeight"]).reshape(-1, 4)
jw /= jw.sum(1, keepdims=True)
w8 = np.floor(jw * 255 + 0.5).astype(int)
w8[np.arange(len(w8)), w8.argmax(1)] += 255 - w8.sum(1)
j8 = np.array([joint_of[i] for i in ji.ravel()]).reshape(-1, 4); j8[w8 == 0] = 0

inverses, worst = [], 0
for i in keep:
    want = np.linalg.inv(matrix(rest[i]["wp"], rest[i]["wq"]))
    have = np.array(d["inv"][skel.index(i)]).reshape(4, 4).T if i in skel else want
    worst = max(worst, np.abs(want - have).max())
    have = have.copy(); have[:3, 3] *= CM
    inverses.append(have.T)
print("bind pose vs rest pose, biggest difference:", round(worst, 4), "(cm)")

blob, views, accessors = bytearray(), [], []


def view(data, target=None):
    while len(blob) % 4: blob.append(0)
    v = {"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)}
    if target: v["target"] = target
    blob.extend(data); views.append(v)
    return len(views) - 1


def accessor(a, kind, code, normalized=False, target=None, limits=False):
    a = np.ascontiguousarray(a)
    x = {"bufferView": view(a.tobytes(), target), "componentType": code, "count": len(a), "type": kind}
    if normalized: x["normalized"] = True
    if limits:
        b = a.reshape(len(a), -1); x["min"], x["max"] = b.min(0).tolist(), b.max(0).tolist()
    accessors.append(x)
    return len(accessors) - 1


attributes = {
    "POSITION": accessor(pos.astype("<f4"), "VEC3", 5126, target=34962, limits=True),
    "NORMAL": accessor(nor.astype("<f4"), "VEC3", 5126, target=34962),
    "TEXCOORD_0": accessor(np.round(np.clip(uv, 0, 1) * 65535).astype("<u2"), "VEC2", 5123, True, 34962),
    "JOINTS_0": accessor(j8.astype("u1"), "VEC4", 5121, target=34962),
    "WEIGHTS_0": accessor(w8.astype("u1"), "VEC4", 5121, True, 34962),
}
images, textures, materials, primitives = [], [], [], []
SIZES = {"body": ((1024, 1024), (512, 512), 0.85), "head": ((768, 768), (384, 384), 0.7), "equipment": ((512, 256), (512, 256), 0.6)}
for name, tris in zip(["body", "head", "equipment"], d["parts"]):
    big, small, rough = SIZES[name]
    for kind, size, quality in (("color", big, 82), ("normal", small, 86)):
        f = io.BytesIO()
        Image.open(f"{work}/raw/m171_{name}_{kind}.tga").convert("RGB").resize(size, Image.LANCZOS).save(f, "JPEG", quality=quality, optimize=True)
        images.append({"name": f"{name}_{kind}", "mimeType": "image/jpeg", "bufferView": view(f.getvalue())})
        textures.append({"source": len(images) - 1, "sampler": 0})
    n = len(textures)
    materials.append({"name": name, "pbrMetallicRoughness": {"baseColorTexture": {"index": n - 2}, "metallicFactor": 0, "roughnessFactor": rough}, "normalTexture": {"index": n - 1}})
    primitives.append({"attributes": attributes, "indices": accessor(np.array(tris, "<u2"), "SCALAR", 5123, target=34963), "material": len(materials) - 1})

nodes = [{"name": rest[i]["name"], "translation": [v * CM for v in rest[i]["lp"]], "rotation": rest[i]["lq"]} for i in keep]
for i in keep:
    if rest[i]["parent"] >= 0: nodes[back[rest[i]["parent"]]].setdefault("children", []).append(back[i])
root = next(back[i] for i in keep if rest[i]["parent"] < 0)
nodes += [{"name": "Body", "mesh": 0, "skin": 0}, {"name": "Dutch", "children": [root, len(keep)]}]

animations = []
for name, clip in d["clips"].items():
    frames = clip["frames"]; length = clip["duration"]
    if name == "talk": frames = frames[:151]; length = 10.0
    wq = np.array([[f["q"][i] for i in keep] for f in frames]); p = np.array([f["p"][keep[root]] for f in frames]) * CM
    t = np.linspace(0, length, len(frames))
    lq = np.empty_like(wq)
    for n, i in enumerate(keep):
        parent = rest[i]["parent"]
        lq[:, n] = wq[:, n] if parent < 0 else times(wq[:, back[parent]] * flip, wq[:, n])
    for k in range(1, len(lq)): lq[k][(lq[k] * lq[k-1]).sum(-1) < 0] *= -1
    going = p[-1] - p[0]
    extra = {}
    if name == "walk":                    # walk on the spot; the game moves him
        stride = float(np.hypot(going[0], going[2])); extra = {"extras": {"stride": round(stride, 4)}}
        p[:, [0, 2]] -= np.outer(t / length, going[[0, 2]])
    ease = 12 if name == "talk" else 3    # the end melts into the start, so it loops
    for k in range(ease):
        m = (k + 1) / ease; m = m * m * (3 - 2 * m); at = len(frames) - ease + k
        first = np.where((lq[at] * lq[0]).sum(-1, keepdims=True) < 0, -lq[0], lq[0])
        lq[at] = lq[at] * (1 - m) + first * m; p[at] = p[at] * (1 - m) + p[0] * m
    lq /= np.linalg.norm(lq, axis=-1, keepdims=True)
    time = accessor(t.astype("<f4"), "SCALAR", 5126, limits=True)
    ends = accessor(t[[0, -1]].astype("<f4"), "SCALAR", 5126, limits=True)
    channels, samplers = [], []

    def add(inp, outp, node, path):
        samplers.append({"input": inp, "output": outp, "interpolation": "LINEAR"}); channels.append({"sampler": len(samplers) - 1, "target": {"node": node, "path": path}})

    for n in range(len(keep)):
        q = lq[:, n]; still = np.abs(q - q[0]).max() < 5e-4
        v = np.round((q[[0, -1]] if still else q) * 32767).astype("<i2")
        add(ends if still else time, accessor(v, "VEC4", 5122, True), n, "rotation")
    add(time, accessor(p.astype("<f4"), "VEC3", 5126), root, "translation")
    animations.append({"name": name, "channels": channels, "samplers": samplers, **extra})
    print(name, round(length, 2), "seconds,", len(frames), "poses", extra)

ibm = accessor(np.array(inverses).astype("<f4").reshape(-1, 16), "MAT4", 5126)
while len(blob) % 4: blob.append(0)
gltf = {"asset": {"version": "2.0", "generator": "make_dutch.py", "copyright": "Copyright (c) 2020 Microsoft, MIT License. Microsoft Rocketbox Security_Male_01"},
        "scene": 0, "scenes": [{"nodes": [len(nodes) - 1]}], "nodes": nodes, "meshes": [{"name": "Dutch", "primitives": primitives}],
        "skins": [{"joints": list(range(len(keep))), "inverseBindMatrices": ibm, "skeleton": root}], "materials": materials, "textures": textures, "images": images,
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}], "animations": animations, "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
text = json.dumps(gltf, separators=(",", ":")).encode(); text += b" " * (-len(text) % 4)
with open(out, "wb") as f:
    f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)) + struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
print("json", len(text), "pictures", sum(views[i["bufferView"]]["byteLength"] for i in images), "total", 28 + len(text) + len(blob), "bytes,", sum(len(p) for p in d["parts"]) // 3, "triangles,", len(pos), "corners")
