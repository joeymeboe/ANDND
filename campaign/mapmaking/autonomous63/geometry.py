"""Offline, calibrated raster study. All coordinates are row, column except pixel xy."""
from collections import defaultdict
from .. import atlas63  # load the atlas runtime paths before OpenCV
import cv2
import numpy as np


def rectify(gray, corners, rows, cols):
    """Map source pixel quadrilateral to 32 px squares, retaining the inverse."""
    quad = np.asarray(corners, np.float32)
    if gray.ndim != 2 or gray.dtype != np.uint8:
        raise ValueError('expected uint8 grayscale')
    if min(rows, cols) < 1 or rows*cols > 16384 or max(rows, cols) > 512:
        raise ValueError('unsupported grid extent')
    if (quad.shape != (4, 2) or not np.isfinite(quad).all()
            or not cv2.isContourConvex(quad) or cv2.contourArea(quad, oriented=True) <= 1):
        raise ValueError('expected convex TL TR BR BL corners')
    w, h = cols*32, rows*32
    grid = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    matrix = cv2.getPerspectiveTransform(quad, grid)
    inverse = np.linalg.inv(matrix)
    image, valid = [cv2.warpPerspective(a, matrix, (w, h), flags=cv2.INTER_NEAREST)
                    for a in (gray, np.ones_like(gray))]
    return image, valid, inverse


def classify(strip, ink=80):
    """Tangential 32 x normal 22 patch. Require paired jambs and central clearance."""
    dark = strip < ink
    profile = dark.sum(axis=1)
    if dark.sum(axis=0).max() > 25 or (profile >= 2).sum() > 22:
        return 'wall'
    if (min(np.median(profile[:6]), np.median(profile[-6:])) >= 6
            and np.median(profile[10:22]) <= 2):
        return 'door'
    if (profile[10:22] >= 2).sum() >= 4:
        return 'unknown'
    return 'open'


def components(floor, edges, labels=('open',)):
    """Only supplied cardinal edges may join cells, including singletons."""
    adjacent = defaultdict(set)
    for r, c, y, x, label in edges:
        if label in labels and abs(y-r)+abs(x-c) == 1:
            adjacent[r, c].add((y, x))
            adjacent[y, x].add((r, c))
    pending = set(map(tuple, floor))
    groups = []
    for start in sorted(pending):
        if start not in pending:
            continue
        pending.remove(start)
        group = [start]
        for p in group:
            more = adjacent[p] & pending
            pending -= more
            group.extend(more)
        groups.append([list(p) for p in sorted(group)])
    return sorted(groups, key=lambda group: -len(group))


def analyze(gray, corners, rows, cols, threshold=185, mode='bright'):
    """Propose floor and edges. Door hypotheses never grant confirmed traversal."""
    if mode not in ('grid', 'bright'):
        raise ValueError('unknown floor mode')
    image, valid, inverse = rectify(gray, corners, rows, cols)
    floor, excluded, edges = set(), set(), []
    for r in range(rows):
        for c in range(cols):
            i, j = r*32, c*32
            tile = image[i:i+32, j:j+32]
            if not valid[i:i+32, j:j+32].all():
                excluded.add((r, c))
                continue
            if mode == 'bright':
                keep = np.median(tile[8:24, 8:24]) >= threshold
            else:
                sides = [np.median(view[4:28, :4].min(axis=1))
                         for view in (tile, tile[:, ::-1], tile.T, tile.T[:, ::-1])]
                keep = sum(s < threshold for s in sides) >= 3 and any(78 < s < threshold for s in sides)
            if keep:
                floor.add((r, c))
            for dy, dx in ((0, 1), (1, 0)):
                if r+dy >= rows or c+dx >= cols:
                    continue
                strip = (image[i:i+32, j+21:j+43] if dx else image[i+21:i+43, j:j+32].T)
                label = classify(strip)
                if mode == 'bright' and label == 'open' and (strip[12:20].min(axis=0) < 80).any():
                    label = 'unknown'
                edges.append([r, c, r+dy, c+dx, label])
    edges = [e for e in edges if tuple(e[:2]) in floor and tuple(e[2:4]) in floor]
    return dict(floor=[list(p) for p in sorted(floor)], edges=edges,
                components=components(floor, edges), excluded=[list(p) for p in sorted(excluded)],
                withDoors=components(floor, edges, ('open', 'door')),
                pixelFromRectified=inverse.tolist(), modelCalls=0)


def observe(sheet, image):
    """Supplement atlas evidence only. Never override its source or navigation holds."""
    grid = sheet['calibration'].get('grid')
    if not grid:
        return
    r, c = grid['rows'], grid['cols']
    if min(r, c) < 1 or max(r, c) > 512 or r*c > 16384:
        return
    x, y = grid['x'], grid['y']
    right, bottom = x+c*grid['dx'], y+r*grid['dy']
    corners = [[x, y], [right, y], [right, bottom], [x, bottom]]
    sheet['geometryStudy'] = analyze(np.asarray(image.convert('L')), corners, r, c)
