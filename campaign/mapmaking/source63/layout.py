"""Local layout evidence. The only supported model is the pinned Apache-2.0 export.

https://huggingface.co/stefanj0/PP-DocLayout-S-ONNX
Install by saving MODEL_URL under model_dir / MODEL. No downloads during inference.
"""
from functools import lru_cache
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image

from .detect import _area, _inside, _overlap
from .match import _inline_style

MODEL = 'layout/pp_doclayout_s.onnx'
MODEL_URL = 'https://huggingface.co/stefanj0/PP-DocLayout-S-ONNX/resolve/7e851b9e5ad66613d7318a3213ab3336ebe0a514/pp_doclayout_s.onnx'
SHA256 = '33688dbee1c23e34b81777e97cb428eb40f24b242c02b5f623484959e830aec8'
_CLASSES = """paragraph_title image text number abstract content figure_title formula
table table_title reference doc_title footnote header algorithm footer seal chart_title
chart formula_number header_image footer_image aside_text""".split()


@lru_cache(maxsize=1)
def _session(path, identity):
    import onnxruntime as ort
    data = path.read_bytes()
    if sha256(data).hexdigest() != SHA256:
        raise ValueError('unexpected layout model digest')
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.log_severity_level = 3
    return ort.InferenceSession(data, options, providers=['CPUExecutionProvider'])


def _regions(page, root):
    path = Path(root) / MODEL
    stat = path.stat()
    session = _session(path, (stat.st_ino, stat.st_ctime_ns, stat.st_size))
    with Image.open(page['image']) as source:
        w, h = source.size
        image = source.convert('RGB').resize((480, 480), Image.Resampling.BILINEAR)
    rgb = np.asarray(image, dtype=np.float32) / 255
    rgb -= [.485, .456, .406]
    rgb /= [.229, .224, .225]
    rows, count = session.run(None, dict(image=rgb.transpose(2, 0, 1)[None],
                                         scale_factor=np.array([[480/h, 480/w]], np.float32)))
    for kind, score, *coords in rows[:int(count.item())]:
        if score < .3:
            continue
        box = [min(limit, max(0, round(float(v)))) for v, limit in zip(coords, (w,h,w,h))]
        if box[0] < box[2] and box[1] < box[3]:
            yield dict(kind=_CLASSES[int(kind)], box=box, confidence=round(float(score), 5))


def _coverage(box, boxes):
    """Fraction covered by the union, including partial lines across panel edges."""
    x,y,r,b = box
    grid = np.zeros((64,64), dtype=bool)
    for left,top,right,bottom in boxes:
        if left >= r or top >= b or right <= x or bottom <= y:
            continue
        i,j = (round((v-x)*64/(r-x)) for v in (left,right))
        k,l = (round((v-y)*64/(b-y)) for v in (top,bottom))
        grid[max(k,0):l, max(i,0):j] = True
    return grid.mean()


def _reconcile(page):
    visual = [a['box'] for a in page['layout'] if a['kind'] in ('image','chart')]
    prose = [a['box'] for a in page['layout'] if a['kind'] in ('text','aside_text','abstract','table')]
    lines = [l['box'] for l in page['lines'] if len(l['text'].strip()) >= 24]
    removed = set()
    for panel in page['panels']:
        box = panel['box']
        # Embedded illustrations and model-confirmed drawings take precedence.
        if (box in page.get('images', []) and _area(box) < .84*page['width']*page['height']
                or _coverage(box, visual) >= .25):
            continue
        density = _coverage(box, lines)
        support = _coverage(box, prose)
        if density >= .52 or (density >= .24 and support >= .55):
            removed.add(panel['id'])
            page['diagnostics'].append(
                f"layout excluded {panel['id']} {box}: line coverage {density:.2f}, text model {support:.2f}")
    if removed:
        page['panels'] = [p for p in page['panels'] if p['id'] not in removed]
        for group in ('labels', 'legends', 'captions'):
            page[group] = [a for a in page.get(group, []) if a['panel'] not in removed]


def _roles(page):
    captions = {tuple(c['box']) for c in page.get('captions', [])}
    repeated = {}
    for line in page['lines']:
        style = _inline_style(line)
        if style:
            repeated.setdefault(style[0],set()).add(style[1])
    running = None
    for line in page['lines']:
        box = line['box']
        kinds = {a['kind'] for a in page['layout'] if _inside(box, a['box'])
                 and _overlap(box, a['box']) >= .5 and a['confidence'] >= .45}
        # A nearby room paragraph is sometimes classified as a figure title.
        # Prefer repeated explicit heading structure across the whole block.
        inferred = next((a for a in page['layout'] if a['kind'] in
                         ('figure_title','table_title','chart_title') and _inside(box,a['box'])
                         and a['confidence'] >= .45), None)
        style = _inline_style(line)
        if tuple(box) in captions:
            line['role'] = 'caption'
        elif inferred and style and len(repeated[style[0]])>=2:
            running = inferred['box']
            line['role'] = 'heading'
            page['diagnostics'].append(f'repeated heading in inferred caption at {box}')
        elif inferred:
            line['role'] = 'prose' if running == inferred['box'] else 'caption'
        elif 'table' in kinds:
            line['role'] = 'table'
        elif len(line['text']) <= 12 and any(_inside(box, a['box']) and
                _area(box) <= 2*_area(a['box']) for a in page.get('labels', [])):
            line['role'] = 'marker'
        elif kinds & {'paragraph_title','doc_title'} or line.get('boldPrefix'):
            line['role'] = 'heading'
        elif kinds & {'text','aside_text','abstract'} or len(line['text']) >= 24:
            line['role'] = 'prose'


def apply(page, model_dir):
    """Annotate in source pixels, keeping panel IDs stable for downstream readers."""
    diagnostics = page.setdefault('diagnostics', [])
    page['layout'] = []
    if page.get('image'):
        try:
            page['layout'] = list(_regions(page, model_dir))
        except Exception as exc:  # ORT has backend-specific load and execution errors.
            diagnostics.append(f'layout fallback: line geometry only ({type(exc).__name__})')
        else:
            diagnostics.append(f"layout PP-DocLayout-S CPU {SHA256}: {len(page['layout'])} regions")
        _reconcile(page)
    else:
        diagnostics.append('layout fallback: no raster')
    _roles(page)
    return page['layout']
