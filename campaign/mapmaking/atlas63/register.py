"""Relative sheet registration. Correspondences do not grant travel."""
import re

import numpy as np


def _rotate(point, shape, angle):
    i, j = point
    h, w = shape
    return ((i, j), (j, h-1-i), (h-1-i, w-1-j), (w-1-j, i))[angle//90]


def _matches(a, b, offset):
    """Two strongest translations. Zero padding rules out periodic wrap."""
    size = tuple(x+y-1 for x, y in zip(a.shape, b.shape))
    product = np.fft.rfft2(a, size) * np.fft.rfft2(b[::-1, ::-1], size)
    hits = np.rint(np.fft.irfft2(product, s=size, axes=(0, 1))).astype(int)
    if offset is not None:
        i, j = np.add(offset, b.shape) - 1
        if 0 <= i < size[0] and 0 <= j < size[1]:
            yield int(hits[i, j]), offset
        return
    for _ in range(2):
        i, j = np.unravel_index(hits.argmax(), size)
        yield int(hits[i, j]), (int(i+1-b.shape[0]), int(j+1-b.shape[1]))
        hits[i, j] = 0


def _fit(a, b, masks, marks, rotations):
    ra = rotations[a]
    left = np.rot90(masks[a], -ra//90)
    common = sorted(marks[a].keys() & marks[b].keys())
    angles = [rotations[b]] if b in rotations else range(0, 360, 90)
    feasible = {}
    for angle in angles:
        offsets = set()
        for name in common:
            u = _rotate(marks[a][name], masks[a].shape, ra)
            v = _rotate(marks[b][name], masks[b].shape, angle)
            offsets.add((u[0]-v[0], u[1]-v[1]))
        if len(offsets) <= 1:
            feasible[angle] = next(iter(offsets), None)
    info = dict(pair=[a, b], shared=common)
    if not feasible:
        return dict(info, hold='conflicting shared marks')
    if common and len(feasible) == 1:
        angle, offset = next(iter(feasible.items()))
        return dict(info, method='marks', rotation=angle, offset=list(offset))

    total = int(left.sum() + masks[b].sum())
    choices = []
    for angle, required in feasible.items():
        right = np.rot90(masks[b], -angle//90)
        for hits, offset in _matches(left, right, required):
            choices.append((hits, angle, offset))
    choices.sort(reverse=True)
    if not choices:
        return dict(info, hold='no overlapping translations')
    hits, angle, offset = choices[0]
    second = choices[1][0] if len(choices) > 1 else 0
    info.update(hits=hits, dice=round(2*hits/max(total, 1), 4), runnerUp=second)
    if hits < 8 or 2*hits < .84*total:
        return dict(info, hold='insufficient footprint overlap')
    if hits-second < max(2, .04*hits):
        return dict(info, hold='ambiguous footprint')
    right = np.rot90(masks[b], -angle//90)
    i, j = offset
    r, c = np.nonzero(right)
    keep = (r+i >= 0) & (r+i < left.shape[0]) & (c+j >= 0) & (c+j < left.shape[1])
    r, c = r[keep], c[keep]
    shared = left[r+i, c+j]
    r, c = r[shared], c[shared]
    if not np.ptp(r) or not np.ptp(c):
        return dict(info, hold='only linear support')
    # Emit a reproducible witness in the unrotated source coordinate system.
    y, x = int(r[0]), int(c[0])
    points = [list(_rotate((y+i, x+j), left.shape, (-ra) % 360)),
              list(_rotate((y, x), right.shape, (-angle) % 360))]
    return dict(info, method='footprint', rotation=angle, offset=list(offset), points=points)


def align(sheets):
    """Connect the strongest supported pairs, preserving source coordinates."""
    masks = {s['id']: np.array([list(row) for row in s['rows']]) == '.' for s in sheets}
    marks = {s['id']: {k: list(p) for k, p in s.get('marks', {}).items()
                       if not re.search(r'stair|ladder|landing', k, re.I)} for s in sheets}
    rotations = {s['id']: s['rotation'] for s in sheets if s.get('rotation') is not None}
    evidence = dict(relativeOnly=not rotations, links=[], rejected=[])
    holds = []
    result = dict(marks=marks, rotations=rotations, evidence=evidence, holds=holds)
    if not masks:
        holds.append('no sheets')
        return result
    root = next(iter(rotations), next(iter(masks)))
    rotations.setdefault(root, 0)
    connected = {root: (0, 0)}
    names = set().union(*(set(m) for m in marks.values()))
    candidates = []
    while len(connected) < len(masks):
        for b in masks.keys() - connected.keys():
            fit = _fit(root, b, masks, marks, rotations)
            if 'hold' in fit:
                evidence['rejected'].append(fit)
            else:
                candidates.append(fit)
        candidates = [f for f in candidates if f['pair'][1] not in connected]
        if not candidates:
            holds.extend('unregistered sheet ' + key for key in sorted(masks.keys() - connected.keys()))
            break
        best = max(candidates, key=lambda f: (f['method'] == 'marks', len(f['shared']),
                                              f.get('dice', 0), f['pair']))
        a, root = best['pair']
        rotations[root] = best['rotation']
        connected[root] = tuple(x+y for x, y in zip(connected[a], best['offset']))
        if not best['shared']:
            name = 'atlas63-fit-' + str(len(connected))
            while name in names:
                name += '-x'
            names.add(name)
            marks[a][name], marks[root][name] = best['points']
            best['mark'] = name
        evidence['links'].append(best)

    # Explicit marks on indirect links must also agree in the common frame.
    seen = {}
    for key, origin in connected.items():
        for name, cell in marks[key].items():
            local = _rotate(cell, masks[key].shape, rotations[key])
            point = tuple(x+y for x, y in zip(origin, local))
            if seen.setdefault(name, point) != point:
                holds.append('conflicting landmark ' + name)
    evidence['rejected'].sort(key=lambda f: f['pair'])
    return result
