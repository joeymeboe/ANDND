"""Local source extraction. PDF, raster and virtual note boxes share a top-left origin."""
import atexit
import ctypes as c
from functools import lru_cache
from hashlib import sha256
from math import hypot
import os
from pathlib import Path
import re
from statistics import median
from threading import Lock

from PIL import Image, ImageOps, ImageSequence
import pypdfium2 as pdf
import pypdfium2.raw as raw


_lock = Lock()


@lru_cache(maxsize=1)
def _engine():
    os.environ.setdefault('OMP_THREAD_LIMIT', '1')
    root = Path('/run/host/usr')
    c.CDLL(str(root / 'lib64/libleptonica.so.6'), mode=c.RTLD_GLOBAL)
    api = c.CDLL(str(root / 'lib64/libtesseract.so.5.5'))
    p, i, s = c.c_void_p, c.c_int, c.c_char_p
    for name, ret, args in [
        ('Create', p, []), ('Delete', None, [p]), ('Init3', i, [p,s,s]),
        ('SetVariable', i, [p,s,s]), ('SetImage', None, [p,s,i,i,i,i]),
        ('SetPageSegMode', None, [p,i]), ('SetSourceResolution', None, [p,i]),
        ('GetTsvText', p, [p,i]), ('Clear', None, [p]),
        ('ClearAdaptiveClassifier', None, [p])
    ]:
        fn = getattr(api, 'TessBaseAPI' + name)
        fn.restype, fn.argtypes = ret, args
    api.TessDeleteText.argtypes = [p]
    api.TessDeleteText.restype = None
    handle = api.TessBaseAPICreate()
    if not handle:
        raise RuntimeError('No local OCR engine')
    atexit.register(api.TessBaseAPIDelete, handle)
    data = os.fsencode(root / 'share/tesseract/tessdata')
    if api.TessBaseAPIInit3(handle, data, b'eng'):
        raise RuntimeError('Cannot initialize English OCR')
    api.TessBaseAPISetVariable(handle, b'debug_file', b'/dev/null')
    return api, handle


def _rgb(image):
    if 'A' in image.getbands() or 'transparency' in image.info:
        rgba = image.convert('RGBA')
        image = Image.new('RGB', image.size, 'white')
        image.paste(rgba, mask=rgba.getchannel('A'))
    return image.convert('RGB')


def _recognize(image, psm, whitelist):
    if psm not in (3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13):
        raise ValueError('Unsupported text segmentation')
    gray = _rgb(image).convert('L')
    w, h = gray.size
    if gray.getextrema() in ((0, 0), (255, 255)):
        return [], []
    pixels = gray.tobytes()
    with _lock:
        api, handle = _engine()
        api.TessBaseAPIClearAdaptiveClassifier(handle)
        if not api.TessBaseAPISetVariable(handle, b'tessedit_char_whitelist',
                                          (whitelist or '').encode()):
            raise RuntimeError('Cannot set OCR character filter')
        api.TessBaseAPISetPageSegMode(handle, psm)
        api.TessBaseAPISetImage(handle, pixels, w, h, 1, w)
        api.TessBaseAPISetSourceResolution(handle, 180)
        result = api.TessBaseAPIGetTsvText(handle, 0)
        try:
            if not result:
                raise RuntimeError('OCR returned no TSV')
            rows = c.string_at(result).decode().splitlines()
        finally:
            if result:
                api.TessDeleteText(result)
            api.TessBaseAPIClear(handle)
    groups = {}
    for row in rows:
        fields = row.split('\t', 11)
        if fields[0] != '5' or not fields[11].strip():
            continue
        x, y, dx, dy = map(int, fields[6:10])
        box = [max(0, x), max(0, y), min(w, x+dx), min(h, y+dy)]
        if box[2] > box[0] and box[3] > box[1]:
            groups.setdefault(tuple(fields[1:5]), []).append(dict(
                text=fields[11].strip(), box=box, method='ocr',
                confidence=max(0., min(1., float(fields[10])/100))))
    words, lines = [], []
    for group in groups.values():
        words.extend(group)
        _lines(group, lines)
    return words, lines


def ocr(image, psm=11, whitelist=None):
    """Recognize a PIL image in its own coordinate space."""
    return _recognize(image, psm, whitelist)[0]


def _union(items):
    left, top, right, bottom = zip(*(item['box'] for item in items))
    return [min(left), min(top), max(right), max(bottom)]


def _lines(group, lines):
    # Even one PDF text stream can interleave two columns at the same height.
    run = []
    def flush():
        if run:
            line = dict(text=' '.join(w['text'] for w in run), box=_union(run),
                        method=run[0]['method'])
            if 'size' in run[0]:
                line['size'] = median(w['size'] for w in run)
                line['bold'] = sum(w['bold'] for w in run)*2 >= len(run)
                # A run-in heading can end well before the end of the line.
                stop = next((i for i,w in enumerate(run) if not w['bold']), len(run))
                line['boldPrefix'] = ' '.join(w['text'] for w in run[:stop])
                line['endsBold'] = run[-1]['bold']
            lines.append(line)
            run.clear()

    for word in group:
        if run:
            l, t, r, b = run[-1]['box']
            x, y, _, z = word['box']
            if x < l or x-r > 1.4*max(b-t, z-y) or min(b,z) <= max(t,y):
                flush()
        run.append(word)
    flush()


_HEAVY = re.compile(rb'bold|black|heavy|demi|(?:^|[-+, ])(?:bd|sb|blk)(?:it|mt|$)', re.I)


def _bold(text, i, buffer):
    if raw.FPDFText_GetFontWeight(text, i) >= 600:
        return True
    # Embedded subsets can report regular weight even for explicitly bold faces.
    flags = c.c_int()
    n = raw.FPDFText_GetFontInfo(text, i, buffer, len(buffer), c.byref(flags))
    if n > len(buffer):
        buffer = c.create_string_buffer(n)
        n = raw.FPDFText_GetFontInfo(text, i, buffer, n, c.byref(flags))
    return bool(flags.value & (1 << 18) or (n and _HEAVY.search(buffer.value)))


def _strokes(obj, count, convert, width, height):
    fill, stroke = c.c_int(), c.c_int()
    if not raw.FPDFPath_GetDrawMode(obj, fill, stroke) or not stroke.value:
        return
    matrix = obj.get_matrix()
    parent = obj.container
    while parent:
        matrix = matrix.multiply(parent.get_matrix())
        parent = parent.container
    x, y = c.c_float(), c.c_float()
    start = previous = None
    for i in range(count):
        cmd = raw.FPDFPath_GetPathSegment(obj, i)
        if not cmd or not raw.FPDFPathSegment_GetPoint(cmd, x, y):
            return
        kind = raw.FPDFPathSegment_GetType(cmd)
        point = convert(*matrix.on_point(x.value, y.value))
        if not (0 <= point[0] <= width and 0 <= point[1] <= height):
            point = None
        if kind == raw.FPDF_SEGMENT_MOVETO:
            start = point
        elif kind == raw.FPDF_SEGMENT_LINETO and previous and point and previous != point:
            yield [*previous, *point]
        # A cubic's last coordinate becomes the origin of any following straight edge.
        previous = point
        if raw.FPDFPathSegment_GetClose(cmd):
            if start and point and start != point:
                yield [*point, *start]
            previous = start


def _native(page, bitmap, scale):
    convert = bitmap.get_posconv(page).to_bitmap
    def bounds(rect):
        x, y, r, b = rect
        (l, r), (t, b) = map(sorted, zip(convert(x, y), convert(r, b)))
        l, t, r, b = max(0,l), max(0,t), min(bitmap.width,r), min(bitmap.height,b)
        if r > l and b > t:
            return [l, t, r, b]

    images, segments = [], []
    # Skip elaborate paths and cap path work independently of image discovery.
    paths_left, commands_left = 8192, 32768
    for obj in page.get_objects(filter=[raw.FPDF_PAGEOBJ_IMAGE, raw.FPDF_PAGEOBJ_PATH],
                                max_depth=16):
        if obj.type == raw.FPDF_PAGEOBJ_PATH:
            if paths_left and commands_left and len(segments) < 4096:
                paths_left -= 1
                count = raw.FPDFPath_CountSegments(obj)
                if 2 <= count <= min(512, commands_left):
                    commands_left -= count
                    for edge in _strokes(obj, count, convert, bitmap.width, bitmap.height):
                        segments.append(edge)
                        if len(segments) == 4096:
                            break
            continue
        rect = obj.get_bounds()
        parent = obj.container
        while parent:
            rect = parent.get_matrix().on_rect(*rect)
            parent = parent.container
        box = bounds(rect)
        if box and box not in images:
            images.append(box)

    words, lines, group, letters = [], [], [], []
    font = c.create_string_buffer(256)
    def finish_word():
        if letters:
            word = dict(text=''.join(a['text'] for a in letters), box=_union(letters),
                        bold=sum(a['bold'] for a in letters)*2 >= len(letters),
                        confidence=1., method='native')
            group.append(dict(word, size=median(a['size'] for a in letters)))
            words.append(word)
            letters.clear()

    text = page.get_textpage()
    matrix = raw.FS_MATRIX()
    try:
        for i in range(text.count_chars()):
            ch = chr(raw.FPDFText_GetUnicode(text, i))
            if ch.isspace() or not ch.isprintable() or ch == '\ufffd':
                finish_word()
                if ch in '\r\n':
                    _lines(group, lines)
                    group.clear()
                continue
            box = bounds(text.get_charbox(i))
            if not box:
                continue
            # Some typesetters set a one-unit font, then scale the text matrix.
            # Word spacing must be measured with the displayed size.
            size = raw.FPDFText_GetFontSize(text, i)*scale
            if raw.FPDFText_GetMatrix(text, i, c.byref(matrix)):
                size *= hypot(matrix.c, matrix.d) or 1
            size = round(size, 2)
            if letters:
                l, t, r, b = letters[-1]['box']
                if box[0]-r > size*.5 or box[0] < l-size*.5 or abs(box[3]-b) > size:
                    finish_word()
            letters.append(dict(text=ch, box=box, size=size, bold=_bold(text, i, font)))
        finish_word()
        _lines(group, lines)
    finally:
        text.close()
    return words, lines, images, segments


def _notes(path, doc):
    words, lines, width = [], [], 1
    rows = path.read_text(encoding='utf-8-sig').expandtabs().splitlines()
    for i, row in enumerate(rows):
        width = max(width, len(row)*10)
        group = [dict(text=m.group(), box=[10*m.start(), i*20, 10*m.end(), i*20+18],
                      method='notes', confidence=1.) for m in re.finditer(r'\S+', row)]
        words.extend(group)
        if group:
            lines.append(dict(text=row.strip(), box=_union(group), method='notes'))
    return dict(doc=doc, page=1, width=width, height=max(1, len(rows)*20),
                image=None, words=words, lines=lines, images=[], segments=[])


def _broken_text(words):
    # Embedded fonts without a usable Unicode mapping can produce entire
    # paragraphs of punctuation with plausible text coordinates. Pure numerical
    # plans and brief map keys are insufficient evidence for replacing a layer.
    tokens = [w['text'] for w in words if len(w['text']) >= 3]
    return (len(tokens) >= 40 and
            sum(any(c.isalpha() for c in t) for t in tokens) < .38*len(tokens) and
            sum(any(not c.isalnum() for c in t) for t in tokens) > .48*len(tokens))


def extract(path, doc, work):
    """Return ordered pages. Propagate read errors instead of emitting a partial input."""
    path, work = Path(path), Path(work)
    if path.suffix.lower() in {'.txt', '.md', '.markdown', '.text', '.rst'}:
        return [_notes(path, doc)]
    work.mkdir(parents=True, exist_ok=True)
    prefix = sha256(doc.encode()).hexdigest()
    pages = []

    def append(image, words, lines, images, segments):
        number = len(pages)+1
        target = work / f'{prefix}-{number}.png'
        image.save(target, compress_level=2)
        fallback = None
        if not words:
            fallback = 'no native text; scan labels unlinked'
        elif _broken_text(words):
            fallback = 'suspect native text encoding; labels withheld'
            words, lines = [], []
        pages.append(dict(doc=doc, page=number, width=image.width, height=image.height,
                          image=str(target), words=words, lines=lines, images=images,
                          segments=segments, textRecovery=fallback))

    if path.suffix.lower() == '.pdf':
        with pdf.PdfDocument(path) as source:
            for page in source:
                try:
                    scale = min(2.5, 4096/max(page.get_size()))
                    bitmap = page.render(scale=scale)
                    try:
                        append(bitmap.to_pil(), *_native(page, bitmap, scale))
                    finally:
                        bitmap.close()
                finally:
                    page.close()
    else:
        with Image.open(path) as source:
            for frame in ImageSequence.Iterator(source):
                image = _rgb(ImageOps.exif_transpose(frame))
                append(image, [], [], [[0, 0, *image.size]], [])
    return pages
