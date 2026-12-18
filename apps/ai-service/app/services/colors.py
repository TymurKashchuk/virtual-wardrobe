import numpy as np
from PIL import Image

PALETTE_ANCHORS: list[tuple[str, tuple[str, ...]]] = [
    ("black", ("#000000", "#141414", "#222222")),
    ("white", ("#FFFFFF", "#EDEDEA", "#D6D6D2", "#B8B8B2")),
    ("grey", ("#3D3D3D", "#5E5E5E", "#787878", "#888888")),
    ("beige", ("#F5F5DC", "#E6D8C3", "#D4C3A8", "#C2AE90")),
    ("brown", ("#8B4513", "#6D4C41", "#5D3A1A", "#A0693B")),
    ("red", ("#E53935", "#C62828", "#B01818", "#9A1414")),
    ("burgundy", ("#6B1028", "#580D20", "#7A1C38")),
    ("pink", ("#FF69B4", "#F48FB1", "#E91E63", "#D46A84")),
    ("orange", ("#FF9800", "#EF6C00", "#E65100", "#FF7043")),
    ("yellow", ("#FDD835", "#FBC02D", "#E5B82E", "#FFF176")),
    ("green", ("#4CAF50", "#2E7D32", "#556B2F", "#388E3C")),
    ("cyan", ("#00BCD4", "#4DD0E1", "#26A69A", "#80DEEA")),
    ("blue", ("#1E88E5", "#1565C0", "#1B365D", "#3B5998")),
    ("purple", ("#8E24AA", "#6A1B9A", "#4A148C", "#9575CD")),
]

MIN_CLUSTER_SHARE = 0.12
MAX_SAMPLE_PIXELS = 4000
CHROMATIC_THRESHOLD = 18.0
CHROMATIC_LIGHTNESS_WEIGHT = 0.65


def hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    cleaned = hex_color.lstrip("#")
    return (
        int(cleaned[0:2], 16),
        int(cleaned[2:4], 16),
        int(cleaned[4:6], 16),
    )


def rgb_to_lab(rgb: np.ndarray) -> np.ndarray:
    srgb = np.asarray(rgb, dtype=np.float64) / 255.0
    linear = np.where(
        srgb <= 0.04045,
        srgb / 12.92,
        np.power((srgb + 0.055) / 1.055, 2.4),
    )

    matrix = np.array(
        [
            [0.4124564, 0.3575761, 0.1804375],
            [0.2126729, 0.7151522, 0.0721750],
            [0.0193339, 0.1191920, 0.9503041],
        ],
        dtype=np.float64,
    )
    xyz = linear @ matrix.T

    ref_white = np.array([0.95047, 1.00000, 1.08883], dtype=np.float64)
    scaled = xyz / ref_white

    delta = 6.0 / 29.0
    threshold = delta ** 3
    f_xyz = np.where(
        scaled > threshold,
        np.cbrt(scaled),
        scaled / (3.0 * delta * delta) + 4.0 / 29.0,
    )

    l_val = 116.0 * f_xyz[..., 1] - 16.0
    a_val = 500.0 * (f_xyz[..., 0] - f_xyz[..., 1])
    b_val = 200.0 * (f_xyz[..., 1] - f_xyz[..., 2])
    return np.stack([l_val, a_val, b_val], axis=-1)


ANCHOR_CODES: list[str] = [
    code for code, hex_list in PALETTE_ANCHORS for _ in hex_list
]
ANCHOR_LAB: np.ndarray = rgb_to_lab(
    np.array(
        [hex_to_rgb(hex_val) for _, hex_list in PALETTE_ANCHORS for hex_val in hex_list],
        dtype=np.float64,
    )
)


def nearest_palette_code(lab_point: np.ndarray) -> str:
    chroma = float(np.hypot(lab_point[1], lab_point[2]))
    diff = ANCHOR_LAB - lab_point
    if chroma > CHROMATIC_THRESHOLD:
        diff[:, 0] *= CHROMATIC_LIGHTNESS_WEIGHT
    distances = np.linalg.norm(diff, axis=1)
    return ANCHOR_CODES[int(np.argmin(distances))]


def kmeans_lab(
    points: np.ndarray,
    k: int = 4,
    max_iters: int = 12,
) -> tuple[np.ndarray, np.ndarray]:
    n_points = points.shape[0]
    k = min(k, n_points)

    indices = np.linspace(0, n_points - 1, num=k, dtype=int)
    centroids = points[indices].copy()
    labels = np.zeros(n_points, dtype=int)

    for _ in range(max_iters):
        dists = np.linalg.norm(points[:, None, :] - centroids[None, :, :], axis=2)
        new_labels = np.argmin(dists, axis=1)
        if np.array_equal(new_labels, labels):
            break
        labels = new_labels

        for cluster_idx in range(k):
            members = points[labels == cluster_idx]
            if members.shape[0] > 0:
                centroids[cluster_idx] = members.mean(axis=0)

    counts = np.bincount(labels, minlength=k)
    return centroids, counts


def extract_palette_colors(cutout: Image.Image) -> tuple[str | None, list[str]]:
    rgba = np.asarray(cutout.convert("RGBA"))
    opaque_rgb = rgba[:, :, :3][rgba[:, :, 3] > 230]
    if opaque_rgb.shape[0] == 0:
        opaque_rgb = rgba[:, :, :3][rgba[:, :, 3] > 128]

    if opaque_rgb.shape[0] == 0:
        return None, []

    if opaque_rgb.shape[0] > MAX_SAMPLE_PIXELS:
        step = max(1, opaque_rgb.shape[0] // MAX_SAMPLE_PIXELS)
        opaque_rgb = opaque_rgb[::step]

    lab_pixels = rgb_to_lab(opaque_rgb)
    centroids, counts = kmeans_lab(lab_pixels, k=5)
    total = int(counts.sum())
    if total == 0:
        return None, []

    code_shares: dict[str, float] = {}
    for idx in range(len(centroids)):
        share = float(counts[idx]) / total
        if share <= 0.0:
            continue
        code = nearest_palette_code(centroids[idx])
        code_shares[code] = code_shares.get(code, 0.0) + share

    ranked_codes = sorted(
        code_shares.items(),
        key=lambda item: item[1],
        reverse=True,
    )

    selected_codes: list[str] = []
    for code, share in ranked_codes:
        if len(selected_codes) > 0 and share < MIN_CLUSTER_SHARE:
            continue
        selected_codes.append(code)
        if len(selected_codes) == 3:
            break

    if not selected_codes:
        return None, []

    return selected_codes[0], selected_codes[1:3]
