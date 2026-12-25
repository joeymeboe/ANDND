"""Inspect only retained cardinal neighbors, in working pixel coordinates."""
import cv2
import numpy as np


def _cut(bits, pitch):
    """Require a connected cut across the travel strip after removing rulings."""
    width = max(3, round(.055 * pitch))
    solid = cv2.erode(bits.astype(np.uint8), np.ones((1, width), np.uint8),
                      borderType=cv2.BORDER_CONSTANT, borderValue=0)
    if not solid.any():
        return False
    # Bridge small printing defects along a wall, never across its thickness.
    solid = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, np.ones((3, 1), np.uint8))
    _, labels = cv2.connectedComponents(solid)
    return bool(set(labels[0]).intersection(labels[-1]) - {0})


def _contrast(strip):
    """Require a band distinct from the floor on both sides, in either polarity."""
    n = max(1, strip.shape[1] // 7)
    left = np.median(strip[:, :n], axis=(0, 1))
    right = np.median(strip[:, -n:], axis=(0, 1))
    return ((np.abs(strip - left).mean(axis=2) >= 48) &
            (np.abs(strip - right).mean(axis=2) >= 48))


def inspect(rgb, grid, mask, barriers, rows):
    """Block sustained void, supplied wall or independent image cuts. Log conflicts."""
    h, w = rgb.shape[:2]
    nr, nc = grid['rows'], grid['cols']
    x, y, dx, dy = (float(grid[k]) for k in ('x', 'y', 'dx', 'dy'))
    if (mask.shape != (h, w) or (barriers is not None and barriers.shape != (h, w))
            or len(rows) != nr or any(len(row) != nc or set(row) - set('.#') for row in rows)
            or not np.isfinite([x, y, dx, dy]).all() or min(dx, dy) < 5):
        raise ValueError('Invalid crossing lattice or mask')
    walls, cuts = [], []
    checked = conflicts = clipped = 0
    for r, row in enumerate(rows):
        for c, cell in enumerate(row):
            if cell != '.':
                continue
            for dr, dc in ((0, 1), (1, 0)):
                if r+dr >= nr or c+dc >= nc or rows[r+dr][c+dc] != '.':
                    continue
                checked += 1
                edge = [[r, c], [r+dr, c+dc]]
                # Center-to-center length and the middle 68% of the shared side.
                cx, cy = x+(c+.5+.5*dc)*dx, y+(r+.5+.5*dr)*dy
                rx, ry = (.5 if dc else .34)*dx, (.5 if dr else .34)*dy
                x0, x1 = round(cx-rx), round(cx+rx)
                y0, y1 = round(cy-ry), round(cy+ry)
                if x0 < 0 or y0 < 0 or x1 > w or y1 > h:
                    clipped += 1
                    walls.append(edge)
                    cuts.append(dict(edge=edge, reasons=['outside']))
                    continue

                def strip(a):
                    patch = a[y0:y1, x0:x1]
                    return patch.swapaxes(0, 1) if dr else patch

                pitch = dx if dc else dy
                reasons = []
                if _cut(~strip(mask).astype(bool), pitch):
                    reasons.append('void')
                if barriers is not None and _cut(strip(barriers), pitch):
                    reasons.append('barrier')
                visual = _cut(_contrast(strip(rgb)), pitch)
                conflicts += int(visual != bool(reasons))
                if visual:
                    reasons.append('rgb')
                if reasons:
                    walls.append(edge)
                    cuts.append(dict(edge=edge, reasons=reasons))
    holds = ['Travel probes extend beyond the image'] if clipped else []
    return dict(walls=walls, holds=holds, evidence=dict(
        checked=checked, outside=clipped, disagreements=conflicts, cuts=cuts))
