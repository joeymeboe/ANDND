"""Offline axis-aligned lattice inference from page pixels and explicit legends."""
import re

import campaign.mapmaking.source63  # Register the project's offline runtime.
import cv2
import numpy as np


def _profile(rgb, boundaries):
    # Average along a stroke before checking both sides. A plain edge gives
    # only one contrast, and ink of either polarity can form a grid.
    smoothed = cv2.blur(rgb, (1, 13))
    if boundaries:
        # A filled tile has no central stroke. Compare the last pixel of
        # the previous tile and first pixel of the new one, retaining hue.
        step = cv2.absdiff(smoothed[:, 1:], smoothed[:, :-1]).max(axis=2)
        return np.r_[0., np.sqrt(np.minimum(step, 50).astype(np.float32)).mean(axis=0, dtype=float)]
    response = np.zeros(rgb.shape[:2], np.float32)
    for radius in (1, 2, 3, 4):
        center = smoothed[:, radius:-radius]
        a = cv2.subtract(center, smoothed[:, :-2*radius])
        b = cv2.subtract(center, smoothed[:, 2*radius:])
        light = cv2.min(a, b)
        dark = cv2.min(cv2.subtract(smoothed[:, :-2*radius], center),
                       cv2.subtract(smoothed[:, 2*radius:], center))
        strength = cv2.max(light, dark).max(axis=2)
        # Favor a thin stroke over the false peak in the gap between
        # two broad strokes on a fine grid.
        weighted = np.minimum(strength, 30) / np.float32(radius ** .5)
        np.maximum(response[:, radius:-radius], weighted, out=response[:, radius:-radius])
    # Limit the leverage of scattered heavy walls over long faint lines.
    return np.sqrt(response).mean(axis=0, dtype=float)


def _axis(rgb, boundaries=False, samples=None):
    signal = _profile(rgb, boundaries)
    n = len(signal)
    base = np.median(signal)
    noise = np.median(abs(signal - base))
    cutoff = base + max(.035, 3.5 * noise)
    if cutoff >= signal.max() and signal.max() - base > 1.5:
        cutoff = (signal.max() + base) / 2
    maxima = cv2.dilate(signal[None], np.ones((1, 7), np.uint8))[0]
    indexes = np.flatnonzero((signal == maxima) & (signal > cutoff))
    runs = np.split(indexes, np.flatnonzero(np.diff(indexes) > 1) + 1)
    peaks = np.array([group.mean() for group in runs if len(group)])
    weights = signal[np.rint(peaks).astype(int)] - base
    info = {'peaks': len(peaks), 'source': 'boundaries' if boundaries else 'strokes'}
    if samples is not None:
        samples.append(peaks)
    if len(peaks) < 4:
        return None, info

    # Generate spacings from observed strokes, including skipped lines.
    # Fit the phase and period together, allowing fractional raster pitch.
    if boundaries and len(peaks) >= 8 and np.mean(np.diff(peaks) < 6) > .8:
        info['hold'] = 'tile boundaries too close to distinguish aliases'
        return None, info
    use = np.sort(np.argsort(weights)[-90:])
    points = peaks[use]
    weights = np.sqrt(np.minimum(weights[use], 3 * np.median(weights[use])))
    i, j = np.triu_indices(len(points), 1)
    delta = points[j] - points[i]
    hypotheses = []
    for skip in (1, 2, 3):
        spacing = delta / skip
        ok = (spacing >= 8) & (spacing <= n / 3)
        hypotheses.extend(zip(points[i[ok]], spacing[ok]))
    if not hypotheses:
        return None, info
    origin, pitch = np.array(hypotheses).T[:, :, None]
    for _ in range(3):
        cells = np.rint((points - origin) / pitch)
        error = abs(points - origin - cells * pitch)
        match = error <= np.clip(.055 * pitch, 1.25, 3)
        w = weights * match
        def mean(x):
            return (w * x).sum(axis=1, keepdims=True) / w.sum(axis=1, keepdims=True)
        centered = cells - mean(cells)
        pitch = mean(centered * points) / mean(centered ** 2)
        origin = mean(points) - mean(cells) * pitch

    # Reward independent hits and penalize both half-pitch gaps and
    # double-pitch omissions. Ignore unused margins when measuring coverage.
    span = np.ptp(np.where(match, cells, 0), axis=1) + 1
    hits = match.sum(axis=1)
    density = hits / span
    residual = abs(points - origin - cells * pitch)
    score = (w / (1 + (residual / 1.5)**2)).sum(axis=1) * np.sqrt(density)
    eligible = (hits >= 4) & (density >= .48) & (hits >= np.minimum(9, .45 * len(points)))
    if not eligible.any():
        return None, info
    k = np.argmax(score * eligible)
    d = float(pitch[k, 0])
    start = float((origin[k, 0] + 2) % d - 2)
    count = int((n + 2 - start) // d)
    info.update(hits=int(hits[k]), coverage=round(float(density[k]), 3),
                rms_px=round(float(np.sqrt(np.mean(residual[k, match[k]] ** 2))), 3),
                first_hit=float(points[match[k]][0]), last_hit=float(points[match[k]][-1]))
    return (round(start, 5), round(d, 5), count), info


_UNIT = r"(?:feet\b|foot\b|ft\b\.?|['′])"
_CELL = r"(?:one\s+|1\s+|each\s+)?(?:square|cell|sq\.?)\b"
_SCALE = r"(\d+(?:\.\d+)?)\s*[- ]?\s*" + _UNIT
_NORTH = {'up': 0, 'top': 0, '↑': 0, 'right': 90, '→': 90,
          'bottom': 180, 'down': 180, '↓': 180, 'left': 270, '←': 270}


def _exact_tiles(samples, sizes):
    # Unruled tile sheets can have long runs without any color change.
    # The largest shared divisor of observed gaps preserves sparse walls
    # even when the two axes independently favor different multiples.
    if any(len(p) < 4 or not np.all(p == np.rint(p)) for p in samples):
        return None
    gaps = np.concatenate([np.diff(p) for p in samples]).astype(int)
    pitch = int(np.gcd.reduce(gaps))
    if pitch < 6 or np.count_nonzero(gaps == pitch) < 3:
        return None
    axes = []
    for p, size in zip(samples, sizes):
        start = (int(p[0]) + 2) % pitch - 2
        count = (size + 2 - start) // pitch
        coverage = len(p) / (1 + (p[-1] - p[0]) / pitch)
        evidence = dict(source='boundaries', hits=len(p), peaks=len(p), rms_px=0.,
                        first_hit=int(p[0]), last_hit=int(p[-1]), coverage=round(float(coverage), 3))
        axes.append(((start, pitch, count), evidence))
    return axes


def _legend(lines, result):
    observations = {key: [] for key in ('rotation', 'feet', 'height', 'elevationFeet')}
    for index, line in enumerate(lines):
        text = line['text'].lower().replace('−', '-')
        def add(key, value):
            observations[key].append(dict(line=index, box=line.get('box'), value=value))
        for pattern in (_CELL + r'\s*(?:=|:|is|represents|equals)\s*' + _SCALE,
                        _SCALE + r'\s*(?:/|per|=|-)?\s*' + _CELL):
            for value in re.findall(pattern, text):
                if float(value) > 0:
                    add('feet', float(value))
        for value in re.findall(r'\b(?:elevation|elev\.?|altitude|height)\s*[:=]?\s*([+-]?\d+)\s*' + _UNIT, text):
            add('elevationFeet', int(value))
        for value in re.findall(r'\b(?:level|floor|story|storey)\s*[:#=]?\s*([+-]?\d+)\b', text):
            add('height', int(value))
        direction = r'(up\b|top\b|right\b|bottom\b|down\b|left\b|[↑→↓←])'
        for pattern in (r'\b(?:north|n)\b\s*(?:is|:|=|-)?\s*' + direction,
                        direction + r'\s*(?:is|:|=)?\s*(?:north|n)\b'):
            for key in re.findall(pattern, text):
                add('rotation', (-_NORTH[key]) % 360)
    result['evidence']['legend'] = observations
    for key, values in observations.items():
        unique = {v['value'] for v in values}
        result[key] = unique.pop() if len(unique) == 1 else None
        if result[key] is None:
            result['holds'].append(key + (' conflicting' if values else ' unknown'))


def _flat_panel(rgb):
    """Recover exact tiles despite a separate title, key or noisy marginalia.

    Measure runs on the dominant contiguous background panel alone. Unlike
    the exact divisor test, a few stray pixels cannot veto a common period.
    Require independent support on both axes and report any excluded bands.
    """
    h,w=rgb.shape[:2]
    sample=rgb[::max(1,h//200),::max(1,w//200)].reshape(-1,3)
    palette,counts=np.unique(sample,axis=0,return_counts=True)
    if counts.max()<.3*len(sample):
        return
    bg=tuple(map(int,palette[counts.argmax()]))
    mask=cv2.inRange(rgb,bg,bg)
    _,_,stats,_=cv2.connectedComponentsWithStats(mask,connectivity=4)
    x,y,width,height,area=map(int,stats[1+stats[1:,4].argmax()])
    if area<.25*w*h or width<.8*w or height<.8*h:
        return
    panel=rgb[y:y+height,x:x+width]
    # Every transition votes for the lattice rather than just the strongest
    # few strokes. Candidate periods come from actual color-run lengths.
    axes=[]
    hist=np.zeros(max(w,h)+1,dtype=int)
    for image in (panel,panel.transpose(1,0,2)):
        edges=cv2.absdiff(image[:,1:],image[:,:-1]).max(axis=2)>6
        if edges.mean()>.2:
            return
        row,col=np.nonzero(edges)
        if not len(col):
            return
        lengths=np.diff(col)[np.diff(row)==0]
        hist+=np.bincount(lengths,minlength=len(hist))
        axes.append(np.bincount(col+1,minlength=image.shape[1]))
    for d in sorted(np.flatnonzero(hist>=6),key=lambda k:(-hist[k],-k))[:20]:
        d=int(d)
        if d<6 or 4*d>min(height,width):
            continue
        fit=[]
        for axis in axes:
            phases=np.bincount(np.arange(len(axis))%d,weights=axis)
            offset=int(phases.argmax())
            hits=int(np.count_nonzero(axis[offset::d]))
            fraction=float(phases[offset]/axis.sum())
            if hits<4 or fraction<.85:
                break
            fit.append((offset,hits,round(fraction,4)))
        if len(fit)==2:
            (u,_,_),(v,_,_)=fit
            grid=dict(x=x+u,y=y+v,cols=(width-u)//d,rows=(height-v)//d,dx=d,dy=d)
            return grid,dict(box=[x,y,x+width,y+height],phaseSupport=fit,pitch=d)


def _bounded_axis(axis, evidence, extent):
    """Recover edge cells if independent printed strokes fit both image ends."""
    start, pitch, count = axis
    if evidence.get('source') != 'strokes':
        return axis
    cells = round(extent/pitch)
    phase = start-round(start/pitch)*pitch
    tolerance = min(.04*pitch, max(2., 4*evidence.get('rms_px', 0.)))
    if (cells > count and abs(phase) <= tolerance and
            abs(phase + cells*pitch - extent) <= tolerance):
        evidence['fullBleedFit'] = dict(measured=list(axis), tolerance=tolerance)
        return 0, extent/cells, cells
    return axis


def calibrate(rgb, lines=()):
    """Return pixel boundaries, clockwise correction to north up, story and feet."""
    result = dict(grid=None, holds=[], evidence={})
    _legend(lines, result)
    if min(rgb.shape[:2]) >= 24:
        panel=_flat_panel(rgb)
        if panel:
            result['grid'],result['evidence']['panel']=panel
            if panel[1]['box']!=[0,0,rgb.shape[1],rgb.shape[0]]:
                result['holds'].append('outlying page bands excluded from geometry, see panel box')
            return result
        x, result['evidence']['x'] = _axis(rgb)
        y, result['evidence']['y'] = _axis(rgb.transpose(1, 0, 2))
        # A narrow filled tile can itself resemble a thick line. Check
        # exact boundary support before accepting disparate stroke pitches.
        if not (x and y) or abs(x[1]-y[1]) > .25 * min(x[1], y[1]):
            # Restrict the weaker boundary-only inference to square tiles.
            samples = []
            bx, ex = _axis(rgb, True, samples)
            by, ey = _axis(rgb.transpose(1, 0, 2), True, samples)
            exact = _exact_tiles(samples, rgb.shape[1::-1])
            if exact:
                (bx, ex), (by, ey) = exact
                result['evidence']['jointBoundaryPitch'] = bx[1]
            result['evidence']['boundary_test'] = [ex, ey]
            if (exact or not (x and y)) and bx and by and abs(bx[1] - by[1]) <= max(.5, .025 * bx[1]):
                x, y = bx, by
                result['evidence'].update(x=ex, y=ey)
        if x and y:
            x = _bounded_axis(x, result['evidence']['x'], rgb.shape[1])
            y = _bounded_axis(y, result['evidence']['y'], rgb.shape[0])
            result['grid'] = dict(x=x[0], y=y[0], dx=x[1], dy=y[1], cols=x[2], rows=y[2])
            return result
    result['holds'].append('grid requires repeated lines or tile boundaries on both axes')
    return result
