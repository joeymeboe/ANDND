"""Enclosed paper at several clearances, independent of map registration."""
import campaign.mapmaking.atlas63
import cv2
import numpy as np


def _disk(radius):
    size = 2 * radius + 1
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))


def _interiors(clearance, radius, unit):
    # Flood from all four edges. At larger radii a doorway to the page
    # no longer leaks, while smaller radii retain narrow closed passages.
    n, labels, stats, _ = cv2.connectedComponentsWithStats(
        (clearance > radius).astype(np.uint8), connectivity=8)
    outside = np.unique(np.concatenate((labels[0], labels[-1], labels[:, 0], labels[:, -1])))
    areas = stats[:, cv2.CC_STAT_AREA]
    keep = areas >= max(8, (unit * 1.4) ** 2)
    keep[0] = False
    keep[outside] = False
    # Do not treat the gaps between hatch strokes as little rooms.
    if radius < unit:
        deep = np.zeros(n, bool)
        deep[labels[clearance > unit]] = True
        keep &= deep
    core = keep[labels]
    if radius and core.any():
        core = cv2.distanceTransform((~core).astype(np.uint8), cv2.DIST_L2, 5) <= radius
    return core, int(keep.sum())


def propose(rgb):
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    span = max(gray.shape)
    paper = float((gray >= 210).mean())
    colored = float((np.ptp(rgb, axis=2) > 24).mean())
    if paper < .32 or colored > .07 or min(gray.shape) < 32:
        return None
    ink = (gray < 145).astype(np.uint8)
    ink_share = float(ink.mean())
    if ink_share < .002 or ink_share > .58:
        return None

    # A single ruling has little local coverage. Retain broad strokes and
    # tangled texture, without turning their entire neighborhood into rock.
    unit = max(4, round(span / 165))
    window = 2 * unit + 1
    density = cv2.blur(ink.astype(np.float32), (window, window))
    width = 2 * max(1, round(unit / 6)) + 1
    thick = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((width, width), np.uint8))
    solid = thick | (ink & (density > .28))
    solid = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, _disk(max(1, unit // 3)))
    # Isolated crossings and specks should not punch holes through the floor.
    _, labels, stats, _ = cv2.connectedComponentsWithStats(solid)
    structural = stats[:, cv2.CC_STAT_AREA] >= unit ** 2
    structural[0] = False
    barriers = structural[labels]
    if barriers.mean() < .001:
        return None

    clearance = cv2.distanceTransform((~barriers).astype(np.uint8), cv2.DIST_L2, 5)
    mask = np.zeros_like(barriers)
    hypotheses = []
    for r in sorted({0, unit // 2, unit, 2 * unit, 3 * unit, 4 * unit, 6 * unit}):
        floor, count = _interiors(clearance, r, unit)
        floor &= ~barriers
        added = int((floor & ~mask).sum())
        hypotheses.append(dict(radius=r, regions=count, pixels=int(floor.sum()), added=added))
        mask |= floor
    # Wider seals can cut a narrower neck in two. Flood the remaining
    # paper again with recovered rooms closed to isolate those channels.
    residual = cv2.distanceTransform((~(mask | barriers)).astype(np.uint8), cv2.DIST_L2, 5)
    channels, _ = _interiors(residual, 0, unit)
    channel_area = int(channels.sum())
    mask |= channels
    area = int(mask.sum())
    if area < max(9 * unit ** 2, gray.size * .002) or area > gray.size * .94:
        return None
    # A proposal relying entirely on a wide entrance seal is less certain.
    supported = sum(h['added'] for h in hypotheses if h['radius'] <= unit) / area
    evidence = dict(paper=paper, chromatic=colored, ink=ink_share,
                    structural=float(barriers.mean()), floor=area,
                    hypotheses=hypotheses, channels=channel_area, narrowSealShare=supported)
    return dict(mask=mask, barriers=barriers, quality=.5 + .4 * supported, evidence=evidence)
