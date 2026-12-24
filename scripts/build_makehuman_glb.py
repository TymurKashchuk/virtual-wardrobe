"""
Converts official CC0 MakeHuman (hm08) base mesh, morph targets (.target),
and clothing meshes (.obj + .mhclo) into web-ready binary glTF 2.0 (.glb) files
with synchronized Morph Targets for Three.js / @react-three/fiber.

Usage:
    python scripts/build_makehuman_glb.py --source <mh_assets_dir> --out apps/web/public/models
"""

from __future__ import annotations

import argparse
import json
import pathlib
import struct
from dataclasses import dataclass

import numpy as np

# MakeHuman coordinates are in decimeters (1 dm = 0.1 m)
MH_TO_METERS = 0.1

# Ordered Morph Target names baked identically into mannequin.glb and every garment .glb
MORPH_TARGET_NAMES = [
    "male",
    "weight_min",
    "weight_max",
    "shoulders_min",
    "shoulders_max",
    "waist_min",
    "waist_max",
    "hips_min",
    "hips_max",
]

# Garments that should receive front-chest planar UV projection (back & sleeves sample solid corner swatch)
FRONT_PRINT_GARMENTS = {"tshirt", "sweater", "hoodie", "shirt", "dress", "jacket", "coat"}

# Outward normal inflation (meters) to guarantee zero body z-fighting and clean outerwear layering
GARMENT_NORMAL_OFFSET: dict[str, float] = {
    "tshirt": 0.0055,
    "sweater": 0.0055,
    "shirt": 0.0045,
    "hoodie": 0.0060,
    "dress": 0.0035,
    "jacket": 0.0095,
    "coat": 0.0110,
    "pants": 0.0012,
    "shorts": 0.0012,
    "skirt": 0.0015,
    "sneakers": 0.0100,
    "shoes": 0.0095,
    "headwear": 0.0030,
    "eyewear": 0.0,
    "bag": 0.0,
}

# Tops get extra smooth hem clearance over pants waistbands & belt loops
TOP_HEM_EXTRA_OFFSET: dict[str, float] = {
    "tshirt": 0.0130,
    "sweater": 0.0130,
    "shirt": 0.0120,
    "hoodie": 0.0140,
    "jacket": 0.0120,
    "coat": 0.0120,
}

# Bottoms slightly tuck their top waistband (top 7cm) to keep belt loops under tops
WAISTBAND_TUCK_GARMENTS = {"pants", "shorts", "skirt"}


@dataclass
class ObjMesh:
    vertices: np.ndarray  # (N, 3) float32
    uvs: np.ndarray  # (M, 2) float32
    tri_v: np.ndarray  # (T, 3) int32
    tri_vt: np.ndarray  # (T, 3) int32 (-1 if missing)


@dataclass
class MhcloBinding:
    x_scale: tuple[int, int, float] | None
    y_scale: tuple[int, int, float] | None
    z_scale: tuple[int, int, float] | None
    # Per cloth vertex: either exact base vertex idx or (v1,v2,v3, w1,w2,w3, ox,oy,oz)
    exact_idx: np.ndarray  # (N,) int32, -1 if weighted
    tri_idx: np.ndarray  # (N, 3) int32
    weights: np.ndarray  # (N, 3) float32
    offsets: np.ndarray  # (N, 3) float32


def parse_obj(path: pathlib.Path, only_group: str | None = None) -> ObjMesh:
    verts: list[tuple[float, float, float]] = []
    uvs: list[tuple[float, float]] = []
    tri_v: list[tuple[int, int, int]] = []
    tri_vt: list[tuple[int, int, int]] = []

    current_group = "default"
    for raw_line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("g "):
            current_group = line[2:].strip()
        elif line.startswith("v "):
            parts = line.split()
            verts.append((float(parts[1]), float(parts[2]), float(parts[3])))
        elif line.startswith("vt "):
            parts = line.split()
            uvs.append((float(parts[1]), float(parts[2])))
        elif line.startswith("f "):
            if only_group is not None and current_group != only_group:
                continue
            tokens = line.split()[1:]
            face_v: list[int] = []
            face_vt: list[int] = []
            for tok in tokens:
                segs = tok.split("/")
                vi = int(segs[0])
                vi = vi - 1 if vi > 0 else len(verts) + vi
                face_v.append(vi)
                if len(segs) > 1 and segs[1]:
                    vti = int(segs[1])
                    vti = vti - 1 if vti > 0 else len(uvs) + vti
                    face_vt.append(vti)
                else:
                    face_vt.append(-1)
            # Fan triangulate polygon (handles tris, quads, ngons)
            for i in range(1, len(face_v) - 1):
                tri_v.append((face_v[0], face_v[i], face_v[i + 1]))
                tri_vt.append((face_vt[0], face_vt[i], face_vt[i + 1]))

    return ObjMesh(
        vertices=np.asarray(verts, dtype=np.float32),
        uvs=np.asarray(uvs, dtype=np.float32) if uvs else np.zeros((0, 2), dtype=np.float32),
        tri_v=np.asarray(tri_v, dtype=np.int32),
        tri_vt=np.asarray(tri_vt, dtype=np.int32),
    )


def parse_target(path: pathlib.Path, num_verts: int) -> np.ndarray:
    delta = np.zeros((num_verts, 3), dtype=np.float32)
    for raw_line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split()
        if len(parts) < 4:
            continue
        idx = int(parts[0])
        if 0 <= idx < num_verts:
            delta[idx, 0] = float(parts[1])
            delta[idx, 1] = float(parts[2])
            delta[idx, 2] = float(parts[3])
    return delta


def parse_mhclo(path: pathlib.Path, num_cloth_verts: int) -> MhcloBinding:
    x_scale = None
    y_scale = None
    z_scale = None
    in_verts = False

    exact_idx = np.full(num_cloth_verts, -1, dtype=np.int32)
    tri_idx = np.zeros((num_cloth_verts, 3), dtype=np.int32)
    weights = np.zeros((num_cloth_verts, 3), dtype=np.float32)
    offsets = np.zeros((num_cloth_verts, 3), dtype=np.float32)

    cur_v = 0
    for raw_line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if not in_verts:
            parts = line.split()
            key = parts[0]
            if key == "x_scale" and len(parts) >= 4:
                x_scale = (int(parts[1]), int(parts[2]), float(parts[3]))
            elif key == "y_scale" and len(parts) >= 4:
                y_scale = (int(parts[1]), int(parts[2]), float(parts[3]))
            elif key == "z_scale" and len(parts) >= 4:
                z_scale = (int(parts[1]), int(parts[2]), float(parts[3]))
            elif key == "verts":
                in_verts = True
        else:
            if line.startswith("delete_verts") or line.startswith("uv_"):
                break
            if cur_v >= num_cloth_verts:
                break
            parts = line.split()
            if len(parts) == 1 and parts[0].lstrip("-").isdigit():
                exact_idx[cur_v] = int(parts[0])
                cur_v += 1
            elif len(parts) >= 9:
                try:
                    tri_idx[cur_v] = (int(parts[0]), int(parts[1]), int(parts[2]))
                    weights[cur_v] = (float(parts[3]), float(parts[4]), float(parts[5]))
                    offsets[cur_v] = (float(parts[6]), float(parts[7]), float(parts[8]))
                    cur_v += 1
                except ValueError:
                    break

    return MhcloBinding(
        x_scale=x_scale,
        y_scale=y_scale,
        z_scale=z_scale,
        exact_idx=exact_idx,
        tri_idx=tri_idx,
        weights=weights,
        offsets=offsets,
    )


def evaluate_mhclo(binding: MhcloBinding, body_verts: np.ndarray) -> np.ndarray:
    sx = 1.0
    sy = 1.0
    sz = 1.0
    if binding.x_scale and binding.x_scale[2] > 1e-6:
        v1, v2, ref = binding.x_scale
        sx = float(np.clip(abs(body_verts[v1, 0] - body_verts[v2, 0]) / ref, 0.5, 2.0))
    if binding.y_scale and binding.y_scale[2] > 1e-6:
        v1, v2, ref = binding.y_scale
        sy = float(np.clip(abs(body_verts[v1, 1] - body_verts[v2, 1]) / ref, 0.5, 2.0))
    if binding.z_scale and binding.z_scale[2] > 1e-6:
        v1, v2, ref = binding.z_scale
        sz = float(np.clip(abs(body_verts[v1, 2] - body_verts[v2, 2]) / ref, 0.5, 2.0))

    scale_vec = np.array([sx, sy, sz], dtype=np.float32)

    p0 = body_verts[binding.tri_idx[:, 0]]
    p1 = body_verts[binding.tri_idx[:, 1]]
    p2 = body_verts[binding.tri_idx[:, 2]]
    out = (
        p0 * binding.weights[:, 0:1]
        + p1 * binding.weights[:, 1:2]
        + p2 * binding.weights[:, 2:3]
        + binding.offsets * scale_vec
    )

    exact_mask = binding.exact_idx >= 0
    if np.any(exact_mask):
        out[exact_mask] = body_verts[binding.exact_idx[exact_mask]]

    return out.astype(np.float32)


def compute_vertex_normals(positions: np.ndarray, indices: np.ndarray) -> np.ndarray:
    normals = np.zeros_like(positions, dtype=np.float32)
    tris = indices.reshape(-1, 3)
    v0 = positions[tris[:, 0]]
    v1 = positions[tris[:, 1]]
    v2 = positions[tris[:, 2]]
    face_normals = np.cross(v1 - v0, v2 - v0)
    np.add.at(normals, tris[:, 0], face_normals)
    np.add.at(normals, tris[:, 1], face_normals)
    np.add.at(normals, tris[:, 2], face_normals)
    lengths = np.linalg.norm(normals, axis=1, keepdims=True)
    lengths = np.where(lengths < 1e-8, 1.0, lengths)
    return (normals / lengths).astype(np.float32)


def build_front_chest_uvs(
    positions: np.ndarray,
    normals: np.ndarray,
    indices: np.ndarray,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """
    Splits triangles into front-torso triangles vs back/sleeve triangles so that:
    - Front torso triangles map smoothly onto UV u=[0.18, 0.82], v=[0.08, 0.92] (zero distortion for chest prints).
    - Back and sleeve triangles map to UV (0.04, 0.04) (pure solid base fabric swatch, zero logo bleed).
    Returns (new_vert_src_idx, new_uvs, new_indices, is_front_mask).
    """
    # Estimate central torso bounds from the mesh
    y_min = float(positions[:, 1].min())
    y_max = float(positions[:, 1].max())
    y_span = max(0.05, y_max - y_min)
    # Torso half-width in meters (~0.165m stays strictly on chest between armpits, excluding sleeves)
    torso_half_x = 0.165

    tris = indices.reshape(-1, 3)
    tri_centers = positions[tris].mean(axis=1)
    tri_normals = normals[tris].mean(axis=1)

    is_front_tri = (
        (tri_normals[:, 2] > 0.22)
        & (np.abs(tri_centers[:, 0]) <= torso_half_x)
        & (tri_centers[:, 1] >= y_min + y_span * 0.04)
        & (tri_centers[:, 1] <= y_max - y_span * 0.03)
    )

    # Duplicate vertices when shared between front and back/sleeve regions
    vert_map: dict[tuple[int, bool], int] = {}
    src_indices: list[int] = []
    uv_list: list[tuple[float, float]] = []
    new_tris: list[tuple[int, int, int]] = []

    for ti, tri in enumerate(tris):
        front = bool(is_front_tri[ti])
        out_tri = []
        for vi in tri:
            key = (int(vi), front)
            mapped = vert_map.get(key)
            if mapped is None:
                mapped = len(src_indices)
                vert_map[key] = mapped
                src_indices.append(int(vi))
                if front:
                    px, py = float(positions[vi, 0]), float(positions[vi, 1])
                    # u: left (-x) -> right (+x) mapped to [0.16, 0.84]
                    u = 0.5 + (px / (torso_half_x * 2.0)) * 0.68
                    # glTF v=0 is TOP of image, v=1 is BOTTOM of image!
                    # Map top of garment (y_max) -> v=0.06, bottom (y_min) -> v=0.94
                    v = 0.06 + ((y_max - py) / y_span) * 0.88
                    uv_list.append((float(np.clip(u, 0.12, 0.88)), float(np.clip(v, 0.04, 0.96))))
                else:
                    # Pure solid fabric corner swatch (never touches print area)
                    uv_list.append((0.03, 0.03))
            out_tri.append(mapped)
        new_tris.append((out_tri[0], out_tri[1], out_tri[2]))

    return (
        np.asarray(src_indices, dtype=np.int32),
        np.asarray(uv_list, dtype=np.float32),
        np.asarray(new_tris, dtype=np.int32).reshape(-1),
        is_front_tri,
    )


def pack_glb(
    name: str,
    positions: np.ndarray,
    normals: np.ndarray,
    uvs: np.ndarray,
    indices: np.ndarray,
    morph_deltas: list[np.ndarray],
    morph_names: list[str],
    out_path: pathlib.Path,
) -> None:
    """Writes a compliant binary glTF 2.0 (.glb) file with Morph Targets."""
    positions = np.ascontiguousarray(positions, dtype=np.float32)
    normals = np.ascontiguousarray(normals, dtype=np.float32)
    uvs = np.ascontiguousarray(uvs, dtype=np.float32)

    use_u16 = len(positions) < 65535
    idx_arr = np.ascontiguousarray(indices, dtype=np.uint16 if use_u16 else np.uint32)
    idx_component_type = 5123 if use_u16 else 5125

    bin_chunks: list[bytes] = []
    buffer_views: list[dict] = []
    accessors: list[dict] = []
    byte_offset = 0

    def add_chunk(raw: bytes, target: int | None = None) -> int:
        nonlocal byte_offset
        pad = (4 - (len(raw) % 4)) % 4
        padded = raw + (b"\x00" * pad)
        bv: dict = {
            "buffer": 0,
            "byteOffset": byte_offset,
            "byteLength": len(raw),
        }
        if target is not None:
            bv["target"] = target
        bv_idx = len(buffer_views)
        buffer_views.append(bv)
        bin_chunks.append(padded)
        byte_offset += len(padded)
        return bv_idx

    # Indices (ELEMENT_ARRAY_BUFFER = 34963)
    idx_bv = add_chunk(idx_arr.tobytes(), 34963)
    idx_acc = len(accessors)
    accessors.append({
        "bufferView": idx_bv,
        "componentType": idx_component_type,
        "count": int(idx_arr.size),
        "type": "SCALAR",
    })

    # POSITION (ARRAY_BUFFER = 34962)
    pos_bv = add_chunk(positions.tobytes(), 34962)
    pos_acc = len(accessors)
    accessors.append({
        "bufferView": pos_bv,
        "componentType": 5126,
        "count": int(len(positions)),
        "type": "VEC3",
        "min": positions.min(axis=0).tolist(),
        "max": positions.max(axis=0).tolist(),
    })

    # NORMAL
    norm_bv = add_chunk(normals.tobytes(), 34962)
    norm_acc = len(accessors)
    accessors.append({
        "bufferView": norm_bv,
        "componentType": 5126,
        "count": int(len(normals)),
        "type": "VEC3",
    })

    # TEXCOORD_0
    uv_bv = add_chunk(uvs.tobytes(), 34962)
    uv_acc = len(accessors)
    accessors.append({
        "bufferView": uv_bv,
        "componentType": 5126,
        "count": int(len(uvs)),
        "type": "VEC2",
    })

    # Morph targets (POSITION deltas)
    targets_json: list[dict] = []
    for delta in morph_deltas:
        d = np.ascontiguousarray(delta, dtype=np.float32)
        d_bv = add_chunk(d.tobytes(), 34962)
        d_acc = len(accessors)
        accessors.append({
            "bufferView": d_bv,
            "componentType": 5126,
            "count": int(len(d)),
            "type": "VEC3",
            "min": d.min(axis=0).tolist(),
            "max": d.max(axis=0).tolist(),
        })
        targets_json.append({"POSITION": d_acc})

    gltf = {
        "asset": {
            "version": "2.0",
            "generator": "VirtualWardrobe MakeHuman-to-GLB Builder (CC0)",
        },
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": name, "mesh": 0}],
        "meshes": [
            {
                "name": name,
                "weights": [0.0] * len(morph_names),
                "extras": {"targetNames": morph_names},
                "primitives": [
                    {
                        "attributes": {
                            "POSITION": pos_acc,
                            "NORMAL": norm_acc,
                            "TEXCOORD_0": uv_acc,
                        },
                        "indices": idx_acc,
                        "targets": targets_json,
                        "mode": 4,
                    }
                ],
            }
        ],
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": byte_offset}],
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_pad = (4 - (len(json_bytes) % 4)) % 4
    json_chunk = json_bytes + (b" " * json_pad)

    bin_blob = b"".join(bin_chunks)
    total_len = 12 + 8 + len(json_chunk) + 8 + len(bin_blob)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("wb") as f:
        # GLB Header: magic, version=2, length
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        # JSON Chunk (0x4E4F534A)
        f.write(struct.pack("<II", len(json_chunk), 0x4E4F534A))
        f.write(json_chunk)
        # BIN Chunk (0x004E4942)
        f.write(struct.pack("<II", len(bin_blob), 0x004E4942))
        f.write(bin_blob)


def compact_body_mesh(
    obj: ObjMesh,
    body_verts_all: np.ndarray,
    morph_deltas_all: list[np.ndarray],
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, list[np.ndarray]]:
    """Extracts only vertices referenced by body triangles (drops helper/joint vertices)."""
    used = np.unique(obj.tri_v)
    remap = np.full(len(body_verts_all), -1, dtype=np.int32)
    remap[used] = np.arange(len(used), dtype=np.int32)

    positions = body_verts_all[used]
    indices = remap[obj.tri_v].reshape(-1)
    normals = compute_vertex_normals(positions, indices)

    # Map one UV per unique vertex (body uses uniform matte mannequin material)
    uvs = np.zeros((len(used), 2), dtype=np.float32)
    if len(obj.uvs) > 0:
        for t in range(len(obj.tri_v)):
            for c in range(3):
                v_old = obj.tri_v[t, c]
                vt_idx = obj.tri_vt[t, c]
                if vt_idx >= 0:
                    uvs[remap[v_old]] = (obj.uvs[vt_idx, 0], 1.0 - obj.uvs[vt_idx, 1])

    morphs = [d[used] for d in morph_deltas_all]
    return positions, normals, uvs, indices, morphs


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", required=True, help="Directory with base.obj, targets/, clothes/")
    parser.add_argument("--out", required=True, help="Output directory (e.g. apps/web/public/models)")
    args = parser.parse_args()

    src_dir = pathlib.Path(args.source)
    out_dir = pathlib.Path(args.out)
    targets_dir = src_dir / "targets"
    clothes_dir = src_dir / "clothes"

    base_obj = parse_obj(src_dir / "base.obj", only_group="body")
    num_base = len(base_obj.vertices)
    v_raw = base_obj.vertices

    def load_t(name: str) -> np.ndarray:
        return parse_target(targets_dir / name, num_base)

    # Universal female & male averages across the 3 MakeHuman ethnicities
    d_female = (
        load_t("macrodetails__caucasian-female-young.target")
        + load_t("macrodetails__african-female-young.target")
        + load_t("macrodetails__asian-female-young.target")
    ) / 3.0
    d_male = (
        load_t("macrodetails__caucasian-male-young.target")
        + load_t("macrodetails__african-male-young.target")
        + load_t("macrodetails__asian-male-young.target")
    ) / 3.0

    # Baseline body (dm) = universal female average
    body_female_dm = v_raw + d_female
    body_male_dm = v_raw + d_male

    # Compute ground plane shift from body vertices only so feet rest cleanly at y=0
    body_used_idx = np.unique(base_obj.tri_v)
    min_y_female_dm = float(body_female_dm[body_used_idx, 1].min())
    min_y_male_dm = float(body_male_dm[body_used_idx, 1].min())

    # Average weight deltas across male/female so one morph works smoothly for both
    d_weight_min = 0.5 * (
        load_t("macrodetails__universal-female-young-averagemuscle-minweight.target")
        + load_t("macrodetails__universal-male-young-averagemuscle-minweight.target")
    )
    d_weight_max = 0.5 * (
        load_t("macrodetails__universal-female-young-averagemuscle-maxweight.target")
        + load_t("macrodetails__universal-male-young-averagemuscle-maxweight.target")
    )

    # Build the 9 morph body states in MakeHuman dm space
    raw_morph_deltas_dm = [
        body_male_dm - body_female_dm,  # 0: male
        d_weight_min,                   # 1: weight_min
        d_weight_max,                   # 2: weight_max
        load_t("measure__measure-shoulder-dist-decr.target"),  # 3: shoulders_min
        load_t("measure__measure-shoulder-dist-incr.target"),  # 4: shoulders_max
        load_t("measure__measure-waist-circ-decr.target"),     # 5: waist_min
        load_t("measure__measure-waist-circ-incr.target"),     # 6: waist_max
        load_t("measure__measure-hips-circ-decr.target"),      # 7: hips_min
        load_t("measure__measure-hips-circ-incr.target"),      # 8: hips_max
    ]

    # Convert baseline & morph deltas to meters with feet grounded at y=0
    def to_meters_positions(verts_dm: np.ndarray) -> np.ndarray:
        out = verts_dm.copy()
        out[:, 1] -= min_y_female_dm
        return (out * MH_TO_METERS).astype(np.float32)

    body_base_m = to_meters_positions(body_female_dm)
    body_morph_deltas_m: list[np.ndarray] = []
    for idx, dm_delta in enumerate(raw_morph_deltas_dm):
        m_delta = (dm_delta * MH_TO_METERS).astype(np.float32)
        if idx == 0:
            # Keep male feet planted at y=0 just like female feet
            m_delta[:, 1] -= (min_y_male_dm - min_y_female_dm) * MH_TO_METERS
        body_morph_deltas_m.append(m_delta)

    # Export mannequin.glb
    m_pos, m_norm, m_uv, m_idx, m_morphs = compact_body_mesh(
        base_obj, body_base_m, body_morph_deltas_m
    )
    mannequin_out = out_dir / "mannequin.glb"
    pack_glb(
        "Mannequin",
        m_pos,
        m_norm,
        m_uv,
        m_idx,
        m_morphs,
        MORPH_TARGET_NAMES,
        mannequin_out,
    )
    print(
        f"[OK] mannequin.glb: {len(m_pos)} verts, {len(m_idx)//3} tris, "
        f"height={m_pos[:,1].max():.3f}m, size={mannequin_out.stat().st_size/1024:.1f} KB"
    )

    # Precompute full body positions (in dm) for each morph state to evaluate .mhclo exactly
    morphed_bodies_dm = [body_female_dm + d for d in raw_morph_deltas_dm]

    garments_out_dir = out_dir / "garments"
    garments_out_dir.mkdir(parents=True, exist_ok=True)

    for garment_dir in sorted(clothes_dir.iterdir()):
        if not garment_dir.is_dir():
            continue
        code = garment_dir.name
        obj_file = garment_dir / f"{code}.obj"
        clo_file = garment_dir / f"{code}.mhclo"
        if not obj_file.exists() or not clo_file.exists():
            continue

        g_obj = parse_obj(obj_file)
        binding = parse_mhclo(clo_file, len(g_obj.vertices))

        # Evaluate cloth on baseline female body + all 9 morphed bodies
        c_base_dm = evaluate_mhclo(binding, body_female_dm)
        c_base_m = to_meters_positions(c_base_dm)

        c_morphs_m: list[np.ndarray] = []
        for idx, mb_dm in enumerate(morphed_bodies_dm):
            c_m_dm = evaluate_mhclo(binding, mb_dm)
            delta_m = ((c_m_dm - c_base_dm) * MH_TO_METERS).astype(np.float32)
            if idx == 0:
                delta_m[:, 1] -= (min_y_male_dm - min_y_female_dm) * MH_TO_METERS
            c_morphs_m.append(delta_m)

        # Trim built-in tall sock tube from MakeHuman system sneakers so they render as clean low-top sneakers
        if code == "sneakers":
            tris_raw = g_obj.tri_v
            tri_max_y = c_base_m[tris_raw, 1].max(axis=1)
            keep_tris = tri_max_y <= 0.115
            if np.any(keep_tris):
                g_obj = ObjMesh(
                    vertices=g_obj.vertices,
                    uvs=g_obj.uvs,
                    tri_v=g_obj.tri_v[keep_tris],
                    tri_vt=g_obj.tri_vt[keep_tris],
                )

        # Compact to vertices referenced by triangles
        used_g = np.unique(g_obj.tri_v)
        remap_g = np.full(len(c_base_m), -1, dtype=np.int32)
        remap_g[used_g] = np.arange(len(used_g), dtype=np.int32)

        g_pos = c_base_m[used_g]
        g_idx = remap_g[g_obj.tri_v].reshape(-1)
        g_morphs = [d[used_g] for d in c_morphs_m]
        g_norm = compute_vertex_normals(g_pos, g_idx)

        # Apply outward push along vertex normals to eliminate skin poke-through & waistband clipping
        push = GARMENT_NORMAL_OFFSET.get(code, 0.002)
        per_vert_push = np.full((len(g_pos), 1), push, dtype=np.float32)

        y_min_g = float(g_pos[:, 1].min())
        y_max_g = float(g_pos[:, 1].max())
        y_span_g = max(0.05, y_max_g - y_min_g)

        # Extra smooth flare at lower hem of tops so jeans belt loops never poke through
        hem_extra = TOP_HEM_EXTRA_OFFSET.get(code, 0.0)
        if hem_extra > 0:
            # Smoothly ramp from 0 at 45% up from hem to hem_extra at bottom hem
            t_hem = np.clip((0.45 - (g_pos[:, 1] - y_min_g) / y_span_g) / 0.45, 0.0, 1.0)
            per_vert_push += (t_hem * t_hem * hem_extra).reshape(-1, 1).astype(np.float32)

        # Gently tuck the top 7cm waistband of pants/shorts/skirt inward
        if code in WAISTBAND_TUCK_GARMENTS:
            t_waist = np.clip((g_pos[:, 1] - (y_max_g - 0.07)) / 0.07, 0.0, 1.0)
            per_vert_push -= (t_waist * 0.0045).reshape(-1, 1).astype(np.float32)

        g_pos = (g_pos + g_norm * per_vert_push).astype(np.float32)

        if code in FRONT_PRINT_GARMENTS:
            src_map, g_uv, g_idx, _ = build_front_chest_uvs(g_pos, g_norm, g_idx)
            g_pos = g_pos[src_map]
            g_norm = g_norm[src_map]
            g_morphs = [d[src_map] for d in g_morphs]
        else:
            g_uv = np.zeros((len(g_pos), 2), dtype=np.float32)
            if len(g_obj.uvs) > 0:
                for t in range(len(g_obj.tri_v)):
                    for c in range(3):
                        v_old = g_obj.tri_v[t, c]
                        vt_idx = g_obj.tri_vt[t, c]
                        if vt_idx >= 0:
                            g_uv[remap_g[v_old]] = (
                                g_obj.uvs[vt_idx, 0],
                                1.0 - g_obj.uvs[vt_idx, 1],
                            )

        g_out = garments_out_dir / f"{code}.glb"
        pack_glb(
            f"Garment_{code}",
            g_pos,
            g_norm,
            g_uv,
            g_idx,
            g_morphs,
            MORPH_TARGET_NAMES,
            g_out,
        )
        print(
            f"[OK] garments/{code}.glb: {len(g_pos)} verts, {len(g_idx)//3} tris, "
            f"y=[{g_pos[:,1].min():.2f}, {g_pos[:,1].max():.2f}]m, "
            f"size={g_out.stat().st_size/1024:.1f} KB"
        )


if __name__ == "__main__":
    main()
