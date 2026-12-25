"""Reread only promising panels with gaps. Never synthesize a label from a missing number."""
from collections import defaultdict

from PIL import Image, ImageOps
import pypdfium2 as pdf

from . import detect, match
from .extract import ocr


def _detail(path, page, box):
    x,y,r,b = box
    factor = min(2.,2600 / max(r-x,b-y))
    if factor <= 1.08:
        return None
    if path.suffix.lower() != '.pdf':
        with Image.open(page['image']) as im:
            return im.crop(box).convert('L').resize((round(factor*(r-x)),round(factor*(b-y))),
                                                   Image.Resampling.LANCZOS)
    with pdf.PdfDocument(path) as doc:
        src = doc[page['page']-1]
        w,h = src.get_size()
        sx, sy = w/page['width'], h/page['height']
        crop = (x*sx,h-b*sy,w-r*sx,y*sy)
        bitmap = src.render(scale=factor/sx, crop=tuple(max(0,t) for t in crop))
        try:
            return bitmap.to_pil().convert('L')
        finally:
            bitmap.close()


def retry(page, keys, path):
    """Full strings, including letters and proper names, via fresh high-resolution reads."""
    if not page.get('image') or not keys or not path:
        return
    mask = [l['box'] for l in page['lines'] if l.get('role') in ('caption','prose','table','heading')]
    panels = sorted(page['panels'],key=lambda a:-detect._area(a['box']))
    for panel in panels:
        if len(page['recovery']) >= 3:
            break
        found = [m for m in page['labels'] if m['panel'] == panel['id']]
        if any(l['method']=='leader' for l in found):
            continue
        missing = keys - {match._norm(l['text']) for l in found}
        if not missing or (panel['kind']!='map' and not found):
            continue
        record = dict(panel=panel['id'],missing=len(missing),modes=[],added=[])
        try:
            image = _detail(path,page,panel['box'])
            if image is None:
                continue
            page['recovery'].append(record)
            x,y,r,b = panel['box']
            record['raster'] = list(image.size)
            proposals = defaultdict(list)
            for mode in (11,6):
                crop = ImageOps.autocontrast(image,cutoff=1)
                if mode==6:
                    crop=crop.point(lambda a: 255 if a>=150 else 0)
                words = ocr(crop,psm=mode)
                record['modes'].append(mode)
                for label in detect._labels(words,panel,[]):
                    ident = match._norm(label['text'])
                    if ident not in missing:
                        continue
                    rect = [round((x + v*(r-x)/image.width) if i%2==0 else
                                  (y + v*(b-y)/image.height)) for i,v in enumerate(label['box'])]
                    if (rect[0]>=rect[2] or rect[1]>=rect[3] or any(detect._inside(rect,t) for t in mask)
                            or any(detect._overlap(rect,l['box'])>.45 for l in found)):
                        continue
                    proposals[ident].append(dict(label,box=rect,method='ocr-detail-'+str(mode)))
            for ident,votes in proposals.items():
                best = max(votes,key=lambda l:l['confidence'])
                if (any(detect._overlap(best['box'],v['box'])<.45 for v in votes)
                        or (best['confidence'] < .85 and len({v['method'] for v in votes})<2)):
                    continue
                if any(detect._overlap(best['box'],l['box'])>.45 for l in found):
                    continue
                page['labels'].append(best)
                found.append(best)
                record['added'].append(best['text'])
                panel['kind']='map'
        except (RuntimeError, OSError, ValueError, pdf.PdfiumError) as exc:
            page['diagnostics'].append('detail retry unavailable ('+type(exc).__name__+')')
