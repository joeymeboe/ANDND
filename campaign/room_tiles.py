"""Partition a measured square plan without changing positions or move costs.

This is an authoring register. A tile boundary is invisible, creates no doorway,
and never supplies evidence of an actual room, passage, or walkable square.
"""
from collections.abc import Sequence
from .source_geometry import Frame
from .source_review import require


def spans(count: int):
    """Balance the final two windows so there is no 1- or 2-cell fringe."""
    require(type(count) is int and 3 <= count <= 512, 'unsupported panel extent')
    start = 0
    while start < count:
        remaining = count - start
        length = remaining if remaining <= 16 else min(16, remaining - 3)
        yield (start, start + length)
        start += length


def register(frame: Frame, reference: Sequence, expected: tuple, level: str, rows=None):
    """Calibrate first. Leave all occupancy and seam claims empty until surveyed."""
    require(isinstance(expected, tuple) and len(expected) == 2, 'missing extent')
    width, height = expected
    xs, ys = list(spans(width)), list(spans(height))
    require(frame.feet == 5, 'require a five-foot grid or a separate conversion')
    fit = frame.verify(reference, expected, level)
    if rows is not None:
        require(isinstance(rows, (list, tuple)) and len(rows) == height and
                all(isinstance(s, str) and len(s) == width and set(s) <= set('.#lf~') for s in rows),
                'incomplete terrain')
    parts = []
    for j, (r0, r1) in enumerate(ys):
        for i, (q0, q1) in enumerate(xs):
            part = dict(tile=[i, j], first=[q0, r0], end=[q1, r1],
                        source_origin=frame.pixel(q0, r0), scale=frame.crop(q0, r0, q1, r1))
            if rows is not None:
                part['rows'] = [s[q0:q1] for s in rows[r0:r1]]
            parts.append(part)
    result = dict(format='andnd.tile-index.1', frame=fit, parts=parts, surveyed=rows is not None, seams=[])
    if rows is None:
        return result

    def free(q, r):
        return 0 <= q < width and 0 <= r < height and rows[r][q] in '.~'

    def connect(q, r, dq, dr):
        u, v = q+dq, r+dr
        if not (free(q, r) and free(u, v)):
            return
        if dq and dr and not (free(q, v) and free(u, r)):
            return
        # Store ordinary global neighbor edges once in each direction.
        # Effects, occupied allies, and turn budgets are runtime decisions.
        result['seams'].append(dict(start=[q, r], end=[u, v],
                                    baseFeet=10 if rows[v][u] == '~' else 5))

    for cut, _ in xs[1:]:
        for r in range(height):
            for dy in (-1, 0, 1):
                connect(cut-1, r, 1, dy)
                connect(cut, r, -1, dy)
    xcuts = {x for x, _ in xs[1:]}
    for cut, _ in ys[1:]:
        for q in range(width):
            for dx in (-1, 0, 1):
                # A diagonal across a four-tile junction already belongs
                # to the column pass. Never charge its destination twice.
                if dx and max(q, q+dx) in xcuts:
                    continue
                connect(q, cut-1, dx, 1)
                connect(q, cut, dx, -1)
    return result
