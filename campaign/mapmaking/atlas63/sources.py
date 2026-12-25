"""Offline source observations. All emitted geometry is advisory, never access."""
import base64
from collections import defaultdict
from io import BytesIO
import json
import math
from pathlib import Path

from PIL import Image


def _number(value):
    if type(value) not in (int, float) or not math.isfinite(value):
        raise ValueError("expected a finite coordinate")
    return value


def _point(value):
    return [_number(value[k]) for k in ('x', 'y')]


def load_uvtt(path):
    """Read an embedded Universal VTT drawing. Keep the original map-space frame."""
    data = json.loads(Path(path).read_bytes())
    with Image.open(BytesIO(base64.b64decode(data['image'], validate=True))) as embedded:
        rgba = embedded.convert('RGBA')
        image = Image.new('RGB', embedded.size, 'white')
        image.paste(rgba, mask=rgba.getchannel('A'))
    keys = {'format', 'resolution', 'line_of_sight', 'portals', 'image', 'environment', 'lights'}
    obs = dict(kind='uvtt', size=list(image.size), walls=[], portals=[], holds=[], conflicts=[])
    holds = obs['holds']
    if set(data) - keys:
        holds.append('unsupported Universal VTT fields: ' + ', '.join(sorted(set(data)-keys)))
    if data.get('format') is None or str(data['format']).split('.')[0] not in ('0', '1'):
        holds.append('unknown Universal VTT version')
    try:
        r = data['resolution']
        origin = _point(r['map_origin'])
        size = _point(r['map_size'])
        step = _number(r['pixels_per_grid'])
        obs['transform'] = dict(origin=origin, extent=size, pixelsPerGrid=step)
        if step < 1 or any(n < 1 or int(n) != n or abs(n*step-w) > .51
                            for n, w in zip(size, image.size)):
            raise ValueError('inconsistent extent')
        obs['grid'] = dict(x=0, y=0, dx=step, dy=step, cols=int(size[0]), rows=int(size[1]))
    except (KeyError, TypeError, ValueError, OverflowError):
        obs['conflicts'].append('Universal VTT transform disagrees with embedded image or is incomplete')
        return image, obs

    def local(point):
        xy = [v-o for v, o in zip(_point(point), origin)]
        if any(not 0 <= v <= n for v, n in zip(xy, size)):
            raise ValueError('outside map')
        return xy

    for key in ('line_of_sight', 'portals'):
        rows = data.get(key, [])
        if not isinstance(rows, list):
            holds.append('invalid ' + key)
            continue
        for i, row in enumerate(rows):
            try:
                if key == 'line_of_sight':
                    points = [local(pt) for pt in row]
                    if len(points) < 2:
                        raise ValueError()
                    obs['walls'].extend([[a,b] for a,b in zip(points, points[1:]) if a != b])
                    continue
                a, b = map(local, row['bounds'])
                if a == b:
                    raise ValueError()
                portal = dict(bounds=[a,b], holds=[])
                unknown = set(row) - {'position','rotation','bounds','closed','freestanding','frees_movement'}
                if unknown:
                    portal['holds'].append('unsupported portal fields: ' + ', '.join(sorted(unknown)))
                for field, out in [('closed','closed'), ('frees_movement','freesMovement')]:
                    value = row.get(field)
                    portal[out] = value if type(value) is bool else None
                    if field in row and type(value) is not bool:
                        portal['holds'].append('ambiguous ' + field)
                holds.extend(f'portal {i}: {reason}' for reason in portal['holds'])
                obs['portals'].append(portal)
            except (KeyError, TypeError, ValueError, OverflowError):
                holds.append(f'{key} {i}: malformed or outside authored extent')
    return image, obs


def pdf(path, page_number, size):
    """Read native page paths in the rendered image frame, including nested forms."""
    from ctypes import c_float, c_int
    import pypdfium2 as engine
    import pypdfium2.raw as raw

    obs = dict(kind='pdf', size=list(size), paths=[], holds=[], conflicts=[], curves=0)
    if page_number < 1:
        raise ValueError('expected one-based page number')
    with engine.PdfDocument(path) as doc:
        page = doc[page_number-1]
        x0,y0,x1,y1 = page.get_bbox()
        rotation = page.get_rotation()
        w,h = page.get_size()
        sx,sy = size[0]/w, size[1]/h
        obs['transform'] = dict(box=[x0,y0,x1,y1], rotation=rotation, scale=[sx,sy])
        if abs(sx-sy) > max(1/w,1/h):
            obs['conflicts'].append('PDF page aspect disagrees with drawing')
            return obs

        def pixel(x,y):
            u,v = {0:(x-x0,y1-y), 90:(y-y0,x-x0),
                   180:(x1-x,y-y0), 270:(y1-y,x1-x)}[rotation]
            return [u*sx,v*sy]

        left = 50000
        for obj in page.get_objects(filter=[raw.FPDF_PAGEOBJ_PATH]):
            count = raw.FPDFPath_CountSegments(obj)
            left -= max(1,count)
            if left < 0:
                obs['holds'].append('native path inspection limit reached')
                break
            matrix = obj.get_matrix()
            parent = obj.container
            while parent:
                matrix = matrix.multiply(parent.get_matrix())
                parent = parent.container
            fill,stroke,width = c_int(),c_int(),c_float()
            if not raw.FPDFPath_GetDrawMode(obj,fill,stroke):
                obs['holds'].append('unknown path paint mode')
                continue
            raw.FPDFPageObj_GetStrokeWidth(obj,width)
            lines = []
            start = prev = None
            for i in range(count):
                seg = raw.FPDFPath_GetPathSegment(obj,i)
                x,y = c_float(),c_float()
                if not seg or not raw.FPDFPathSegment_GetPoint(seg,x,y):
                    obs['holds'].append('unreadable path segment')
                    break
                point = pixel(*matrix.on_point(x.value,y.value))
                mode = raw.FPDFPathSegment_GetType(seg)
                if mode == raw.FPDF_SEGMENT_MOVETO:
                    start = point
                elif mode == raw.FPDF_SEGMENT_LINETO and prev is not None:
                    lines.append([prev,point])
                else:
                    obs['curves'] += 1
                prev = point
                if raw.FPDFPathSegment_GetClose(seg) and start is not None:
                    if prev != start:
                        lines.append([prev,start])
                    prev = start
            if lines:
                obs['paths'].append(dict(lines=lines,stroke=bool(stroke.value),
                                         fill=fill.value,width=width.value))
    return obs


def _vectors(obs, g):
    """Keep long aligned strokes as candidates. Merge overlaps before finding gaps."""
    axes = defaultdict(list)
    decoration = 0
    for path in obs['paths']:
        for line in path['lines']:
            a,b = [[(x-g['x'])/g['dx'],(y-g['y'])/g['dy']] for x,y in line]
            axis = int(abs(b[1]-a[1]) > abs(b[0]-a[0]))
            level = round(a[1-axis])
            lo,hi = sorted([a[axis], b[axis]])
            if (not path['stroke'] or path['fill'] or hi-lo < .95 or
                any(abs(pt[1-axis]-level) > .05 or
                    not (-.05 <= pt[0] <= g['cols']+.05 and -.05 <= pt[1] <= g['rows']+.05)
                    for pt in (a,b))):
                decoration += 1
                continue
            axes[axis,level].append((max(0,lo),min(hi,(g['cols'],g['rows'])[axis])))
    walls,gaps = [],[]
    for (axis,level), spans in sorted(axes.items()):
        def segment(lo,hi):
            return [[level,t] if axis else [t,level] for t in (lo,hi)]
        spans.sort()
        start,end = spans[0]
        for lo,hi in spans[1:]:
            if lo > end+.05:
                walls.append(segment(start,end))
                if .5 <= lo-end <= 1.5:
                    gaps.append(segment(end,lo))
                start = lo
            end = max(end,hi)
        walls.append(segment(start,end))
    return dict(walls=walls, gaps=gaps, decorativeSegments=decoration,
                curveSegments=obs['curves'], paths=len(obs['paths']))


def _disagree(a, b):
    # Compare both ends so that small pitch errors cannot accumulate unnoticed.
    for axis,count in (('x','cols'),('y','rows')):
        tolerance = max(1, .05*a['d'+axis])
        if a[count] != b[count] or any(
                abs(a[axis]+k*a['d'+axis]-b[axis]-k*b['d'+axis]) > tolerance
                for k in (0,a[count])):
            return True
    return False


def select(observations, grid, size):
    """Rank registered sources. Retain discrepancies even if a richer frame wins."""
    if not isinstance(observations, (list,tuple)):
        observations = [observations] if observations else []
    result = dict(kind='image', grid=grid, holds=[], conflicts=[], walls=[], portals=[],
                  gaps=[], alternatives=[], movementAuthority=False)
    conflicts = result['conflicts']
    for obs in sorted(observations, key=lambda o: o['kind']!='uvtt'):
        kind = obs['kind']
        result['holds'].extend(obs['holds'])
        alt = dict(kind=kind, transform=obs.get('transform'), grid=obs.get('grid'))
        result['alternatives'].append(alt)
        if obs['conflicts'] or tuple(obs['size']) != tuple(size):
            conflicts.extend(obs['conflicts'] or [kind+' drawing size mismatch'])
            continue
        if kind == 'uvtt':
            if result['grid'] and _disagree(obs['grid'],result['grid']):
                conflicts.append('Universal VTT and prior grid transforms disagree')
            if result['kind'] == 'image':
                result.update(kind=kind,grid=obs['grid'],transform=obs['transform'],
                              walls=obs['walls'],portals=obs['portals'])
        elif kind == 'pdf':
            if not result['grid']:
                result['holds'].append('vector evidence needs an independent grid')
                continue
            vectors = _vectors(obs,result['grid'])
            alt.update(vectors)
            if vectors['walls'] and result['kind'] == 'image':
                result.update(vectors,kind=kind,transform=obs['transform'])
    if observations:
        result['alternatives'].append(dict(kind='image',grid=grid))
    result['holds'].extend(conflicts)
    return result
