"""Grid-free painted floor proposal from a robust sample of the outside stone."""
import cv2
import numpy as np


def propose(rgb):
    if rgb.ndim != 3 or rgb.shape[2] != 3 or rgb.dtype != np.uint8:
        return None
    h, w = rgb.shape[:2]
    if min(h, w) < 48:
        return None
    # Suppress narrow print before estimating either color or local roughness.
    smooth = cv2.medianBlur(rgb, 5)
    lab = cv2.cvtColor(smooth, cv2.COLOR_RGB2LAB).astype(np.float32)
    light = lab[:, :, 0]
    if np.mean(np.abs(cv2.Laplacian(light, cv2.CV_32F)) > 0) < .18:
        return None
    radius = max(2, round(max(h, w) / 400))
    window = (2 * radius + 1,) * 2
    mean = cv2.blur(lab, window)
    rough = cv2.blur(np.abs(light - mean[:, :, 0]), window)
    rim = np.ones((h, w), bool)
    pad = min(min(h, w) // 8, 3 * radius)
    rim[pad:-pad, pad:-pad] = False

    def deviation(field, minimum):
        sample = field[rim]
        center = np.median(sample)
        spread = max(minimum, 1.4826 * np.median(np.abs(sample - center)))
        return (field - center) / spread

    # Permit brightness variation in exterior stone. A shift in either opponent
    # color or texture can support a shadow even at the same lightness as stone.
    dl = deviation(mean[:, :, 0], 5.)
    da = deviation(mean[:, :, 1], 1.5)
    db = deviation(mean[:, :, 2], 1.5)
    texture = deviation(rough, 1.)
    score = np.sqrt(dl**2 + da**2 + db**2 + .45 * np.minimum(4, abs(texture))**2)
    strong = score > 4
    if strong.mean() < .005 or strong[rim].mean() > .35:
        return None

    disk = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, window)
    # Flood probable exterior through weak edges. Open each class to avoid
    # treating a line or the edge of a pool of light as an entire room.
    stone = cv2.morphologyEx((score < 2.55).astype('uint8'), cv2.MORPH_OPEN, disk)
    _, ids, stats, _ = cv2.connectedComponentsWithStats(stone, connectivity=4)
    outside = np.zeros(len(stats), bool)
    outside[ids[rim]] = True
    outside[0] = False
    # Preserve substantial enclosed voids with strong stone evidence.
    like = np.bincount(ids[score < 1.8], minlength=len(stats))
    holes = (~outside) & (like > 5 * radius**2)
    holes[0] = False
    blocked = (outside | holes)[ids]
    possible = cv2.morphologyEx((~blocked).astype('uint8'), cv2.MORPH_OPEN, disk)
    count, regions = cv2.connectedComponents(possible, connectivity=4)
    support = np.bincount(regions[strong], minlength=count)
    keep = support > 6 * radius**2
    keep[0] = False
    mask = keep[regions]
    if mask.mean() < .005 or mask.mean() > .96:
        return None
    coverage = float(strong[mask].mean())
    leakage = float(mask[rim].mean())
    return dict(mask=mask, quality=(.5 + .45 * coverage) * (1 - leakage),
                evidence=dict(rimFloor=leakage, strongFraction=coverage,
                              exteriorFraction=float(outside[ids].mean()),
                              enclosedStone=int(holes.sum()), islands=int(keep.sum()),
                              lightOnlyFraction=float((abs(dl) > 4).mean())))
