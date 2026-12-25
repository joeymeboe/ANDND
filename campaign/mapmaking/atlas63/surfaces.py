"""Offline surface observations. Never fill holes or join separated regions."""
from collections import Counter
import campaign.mapmaking.source63  # Load the project's offline runtime path.
import cv2
import numpy as np


def _edges(gray, xs, ys, dx, dy):
    """Measure vertical rulings, comparing each line with both flanks.

    Transpose the raster for horizontal rulings. A stroke must persist down
    most of the edge, so a crossing, label or partial symbol isn't a wall.
    """
    span = max(1, round(dx * .14))
    offsets = np.arange(-span, span + 1)
    xx = np.rint(xs[:, None] + offsets).astype(int)
    flank = max(span + 1, round(dx * .22))
    left = np.rint(xs - flank).astype(int)
    right = np.rint(xs + flank).astype(int)
    valid = (left >= 0) & (right < gray.shape[1])
    cols = np.column_stack((left, xx, right)).clip(0, gray.shape[1]-1)
    result = []
    for y in ys:
        rows = np.arange(round(y+.16*dy), round(y+.84*dy)).clip(0, gray.shape[0]-1)
        strip = gray[rows[:, None, None], cols].astype(np.int16)
        middle = strip[:, :, 1:-1]
        # A material change alone does not qualify as a ruling.
        shadow = np.minimum(strip[:, :, :1], strip[:, :, -1:]) - middle
        light = middle - np.maximum(strip[:, :, :1], strip[:, :, -1:])
        contrast = np.maximum(shadow, light)
        sustained = np.sort(contrast, axis=0)[len(rows)//4].clip(0)
        peak = sustained.max(axis=1)
        width = (sustained >= np.maximum(8, peak[:, None]*.5)).sum(axis=1)
        result.append(np.column_stack((peak*valid, width*valid)))
    return np.array(result)


def _neighbors(vertical, horizontal):
    return np.stack((vertical[:, :-1], vertical[:, 1:],
                     horizontal[:-1], horizontal[1:]), axis=-1)


def analyze(rgb, grid):
    """Return walkable cells, measured barriers and source uncertainty."""
    nr, nc = int(grid['rows']), int(grid['cols'])
    dx, dy = float(grid['dx']), float(grid['dy'])
    if min(nr, nc) < 1 or min(dx, dy) < 5:
        return dict(rows=['#'*nc]*nr, walls=[], uncertain=[[r,c] for r in range(nr)
                    for c in range(nc)], evidence={}, holds=['Empty or undersampled lattice'])
    xs = float(grid['x']) + np.arange(nc+1)*dx
    ys = float(grid['y']) + np.arange(nr+1)*dy
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    h, w = gray.shape
    valid = ((ys[:-1,None] >= -.08*dy) & (ys[1:,None] <= h+.08*dy)
             & (xs[:-1] >= -.08*dx) & (xs[1:] <= w+.08*dx))
    v = _edges(gray, xs, ys[:-1], dx, dy)
    u = _edges(gray.T, ys, xs[:-1], dy, dx).transpose(1,0,2)
    peaks = _neighbors(v[:,:,0], u[:,:,0])
    widths = _neighbors(v[:,:,1], u[:,:,1])
    marked = peaks >= 8
    # Estimate the common ruling from thinner strokes. Inked grid lines
    # can have the same contrast as walls, but much less width.
    typical = float(np.percentile(widths[marked], 30)) if marked.any() else 1.
    thin = marked & (widths <= typical)
    contrast = float(np.median(peaks[thin])) if thin.any() else 0.
    solid = ((peaks >= max(39, contrast*.8)) & (widths >= typical+1)
             | (peaks >= max(65, contrast*1.65, contrast+37)))
    grid_count = (marked & ~solid).sum(axis=-1)
    boundary_count = solid.sum(axis=-1)
    # Robust central coverage ignores narrow scratches and isolated marks.
    sample = np.linspace(.19, .81, 11)
    px = (xs[:-1,None]+dx*sample).ravel().astype(int).clip(0,w-1)
    py = (ys[:-1,None]+dy*sample).ravel().astype(int).clip(0,h-1)
    cells = gray[np.ix_(py,px)].reshape(nr,11,nc,11).transpose(0,2,1,3)
    tone = np.median(cells, axis=(2,3))
    repeated = (grid_count >= 2) & valid
    reference = float(np.percentile(tone[repeated], 75)) if repeated.any() else 0.
    dark = (cells < max(24, reference*.54)).mean(axis=(2,3))
    blocked = dark >= .58
    supported = repeated | ((grid_count >= 1) & (boundary_count >= 1)) | (boundary_count >= 3)
    floor = supported & valid & ~blocked
    holds = []
    mode = 'rulings'
    rim_rgb = None
    tile_floor, rim_rgb, ambiguous, wall_rgb = _tiles(rgb, py, px, valid)
    if tile_floor is not None and (repeated.sum() < 2 or
            (floor & tile_floor).sum() < tile_floor.sum()*.5):
        mode = 'tile rim' if wall_rgb is None else 'tile wall'
        floor = tile_floor
    elif repeated.sum() < 2:
        floor[:] = False
        holds.append('Insufficient repeated grid strokes to identify floor')
    # A gridded margin can be the same paper as the rooms. Exclude it
    # only with an actual separating enclosure and a dominant rim region.
    _, ids = cv2.connectedComponents(_expanded(floor, solid), connectivity=4)
    labels = ids[::2,::2]
    border = np.concatenate((labels[0], labels[-1], labels[1:-1,0], labels[1:-1,-1]))
    margin = np.zeros_like(floor)
    if len(border) and (border > 0).any():
        outside, count = Counter(border[border>0]).most_common(1)[0]
        enclosed = set(np.unique(labels)) - set(border) - {0}
        if count >= len(border)*.8 and any((labels == n).sum() >= 3 for n in enclosed):
            margin = labels == outside
            floor[margin] = False
    uncertain = (~valid | ((grid_count == 1) & ~blocked)
                 | ((dark > .28) & supported & (dark < .78)) | margin)
    if mode.startswith('tile'):
        uncertain = ambiguous
    if not floor.any():
        uncertain |= valid
        holds.append('No supported walkable cells')
    walls = []
    for dr, dc, side in ((0,1,1),(1,0,3)):
        closed = solid[:nr-dr,:nc-dc,side] & floor[:nr-dr,:nc-dc] & floor[dr:,dc:]
        walls.extend([[ [r,c], [r+dr,c+dc] ] for r,c in np.argwhere(closed).tolist()])
    return dict(rows=[''.join(row) for row in np.where(floor,'.','#')], walls=walls,
                uncertain=np.argwhere(uncertain).tolist(), holds=holds,
                evidence=dict(mode=mode, rimRGB=rim_rgb, wallRGB=wall_rgb if mode.startswith("tile") else None, rulingWidth=typical, rulingContrast=contrast,
                              floorReference=reference, gridVotes=grid_count.tolist(),
                              wallVotes=boundary_count.tolist(), darkCoveragePct=np.rint(dark*100).astype(int).tolist(),
                              excludedMargin=int(margin.sum())))


def _expanded(floor, solid):
    """Rasterize measured edge cuts for component labeling."""
    nr, nc = floor.shape
    mask = np.zeros((nr*2-1,nc*2-1), np.uint8)
    mask[::2,::2] = floor
    mask[::2,1::2] = floor[:,:-1] & floor[:,1:] & ~solid[:,:-1,1]
    mask[1::2,::2] = floor[:-1] & floor[1:] & ~solid[:-1,:,3]
    return mask


def _tiles(rgb, py, px, valid):
    """Infer a repeated tile fill bounded by a contrasting outer material.

    Require both a strong rim vote and a connected patch of repeated fill.
    Each fill needs its own connected run touching the rim material.
    No brightness ordering is assumed here.
    """
    nr, nc = valid.shape
    rim = np.zeros_like(valid)
    rim[[0,-1],:] = True
    rim[:,[0,-1]] = True
    rim &= valid
    if not rim.any() or min(nr,nc) < 3:
        return None, None, None, None
    # Five samples per axis keep color work bounded on large drawings.
    patches = rgb[np.ix_(py.reshape(-1,11)[:,1::2].ravel(),
                         px.reshape(-1,11)[:,1::2].ravel())]
    patches = patches.reshape(nr,5,nc,5,3).transpose(0,2,1,3,4).astype(np.int16)
    centers = np.median(patches,axis=(2,3)).astype(np.int16)
    outer = np.median(centers[rim],axis=0).astype(np.int16)
    distance = np.abs(centers-outer).max(axis=-1)
    # A digital palette can encode different materials one RGB value apart.
    # Require exactly flat interiors and a small repeated set before using
    # identity. Keep tolerance for scanned, textured and antialiased artwork.
    variation = np.abs(patches-centers[:,:,None,None,:]).max(axis=-1)
    exact=((variation.max(axis=(2,3))[valid] == 0).mean() >= .98 and
           len(np.unique(centers[valid],axis=0)) <= min(64,valid.sum()//3))
    background=distance==0 if exact else distance<24
    if background[rim].mean() < .72:
        return None, None, None, None
    candidate = valid & (~background if exact else distance > 36)
    if candidate.sum() < 3:
        return None, outer.tolist(), None, None
    tolerance=0 if exact else 26
    coverage = (variation <= tolerance).mean(axis=(2,3))
    stable = candidate & (coverage >= .56)
    # Measure each local color run separately. A loose mark or a body
    # wholly inside an otherwise supported room cannot create travel.
    cuts = np.zeros((nr,nc,4),bool)
    cuts[:,:-1,1] = np.abs(np.diff(centers,axis=1)).max(axis=-1) > tolerance
    cuts[:-1,:,3] = np.abs(np.diff(centers,axis=0)).max(axis=-1) > tolerance
    _, ids = cv2.connectedComponents(_expanded(stable,cuts), connectivity=4)
    labels = ids[::2,::2]
    sizes = np.bincount(labels.ravel())
    cross = cv2.getStructuringElement(cv2.MORPH_CROSS,(3,3))
    beside = cv2.dilate((background & valid).astype(np.uint8),cross) > 0
    # Some tile sets use a separate, thin enclosing wall between the
    # exterior and every interior. Demand a consistent outer face and a
    # substantial adjoining inner face before reversing the classification.
    face = candidate & beside
    if face.sum() >= 8:
        wall_color = np.median(centers[face],axis=0).astype(np.int16)
        wall = candidate & (np.abs(centers-wall_color).max(axis=-1) <= (0 if exact else 24))
        inside = stable & ~wall & ~beside
        near_inside = cv2.dilate(inside.astype(np.uint8),np.ones((3,3),np.uint8)) > 0
        if (wall[face].mean() >= .85 and inside.sum() >= 4 and
                near_inside[face].mean() >= .65 and not wall[rim].any()):
            # Interior accents can be thresholds. Retain them only within
            # measured interior runs, and report them for passage review.
            inside_sizes = np.bincount(labels[inside],minlength=len(sizes))
            body = inside & (inside_sizes[labels] >= 3)
            # A threshold may split a narrow connector into singleton
            # colors. Require the entire run to lie between supported ends.
            accent = np.zeros_like(body)
            for axis in (0,1):
                short = inside & ~body & ~rim
                for length in (1,2,3):
                    run = np.roll(body,1,axis) & np.roll(body,-length,axis)
                    for offset in range(length):
                        run &= np.roll(short,-offset,axis)
                    for offset in range(length):
                        accent |= np.roll(run,offset,axis)
            floor = body | accent
            if body.any():
                ambiguous = (~valid | accent | (candidate & ~wall & ~floor)
                             | ((coverage > .15) & (coverage < .72)))
                return floor, outer.tolist(), ambiguous, wall_color.tolist()
    supported = sizes >= 3
    supported[0] = False
    supported[labels[rim]] = False
    contacts = np.bincount(labels[beside],minlength=len(sizes))
    floor = (supported & (contacts >= 2))[labels]
    if not floor.any():
        return None, outer.tolist(), None, None
    ambiguous = ~valid | (~background & ~floor) | ((coverage > .15) & (coverage < .72))
    return floor, outer.tolist(), ambiguous, None
