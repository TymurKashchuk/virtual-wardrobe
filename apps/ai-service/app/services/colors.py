import numpy as np
from PIL import Image

PALETTE_HEX: list[tuple[str, str]] = [
    ("black", "#000000"),
    ("white", "#FFFFFF"),
    ("grey", "#808080"),
    ("beige", "#F5F5DC"),
    ("brown", "#8B4513"),
    ("red", "#E53935"),
    ("burgundy", "#800020"),
    ("pink", "#FF69B4"),
    ("orange", "#FF9800"),
    ("yellow", "#FDD835"),
    ("green", "#4CAF50"),
    ("cyan", "#00BCD4"),
    ("blue", "#1E88E5"),
    ("purple", "#8E24AA"),
]

MIN_CLUSTER_SHARE = 0.10
MAX_SAMPLE_PIXELS = 4000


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


PALETTE_CODES: list[str] = [code for code, _ in PALETTE_HEX]
PALETTE_LAB: np.ndarray = rgb_to_lab(
    np.array([hex_to_rgb(hex_val) for _, hex_val in PALETTE_HEX], dtype=np.float64)
)


def nearest_palette_code(lab_point: np.ndarray) -> str:
    distances = np.linalg.norm(PALETTE_LAB - lab_point, axis=1)
    return PALETTE_CODES[int(np.argmin(distances))]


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
    opaque_rgb = rgba[:, :, :3][rgba[:, :, 3] > 200]

    if opaque_rgb.shape[0] == 0:
        return None, []

    if opaque_rgb.shape[0] > MAX_SAMPLE_PIXELS:
        step = max(1, opaque_rgb.shape[0] // MAX_SAMPLE_PIXELS)
        opaque_rgb = opaque_rgb[::step]

    lab_pixels = rgb_to_lab(opaque_rgb)
    centroids, counts = kmeans_lab(lab_pixels, k=4)
    total = int(counts.sum())
    if total == 0:
        return None, []

    order = np.argsort(counts)[::-1]
    selected_codes: list[str] = []

    for idx in order:
        share = counts[idx] / total
        if len(selected_codes) > 0 and share < MIN_CLUSTER_SHARE:
            continue
        code = nearest_palette_code(centroids[idx])
        if code not in selected_codes:
            selected_codes.append(code)
        if len(selected_codes) == 3:
            break

    if not selected_codes:
        return None, []

    return selected_codes[0], selected_codes[1:3]
