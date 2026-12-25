"""Offline detector control. No source study or annotated answer key required."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63.detect import detect
from campaign.mapmaking.source63.extract import extract


def check(work):
    raster = Image.new('L', (1020, 520), 255)
    draw = ImageDraw.Draw(raster)
    for b in ([40, 90, 480, 380], [560, 90, 980, 380]):
        draw.rectangle(b, outline=0, width=4)
    font = ImageFont.truetype('/usr/share/fonts/google-noto-vf/NotoSans[wght].ttf', 40)
    lines, words = [], []
    for x, y, text in [(60, 10, 'Map 1 Upper Floor'), (590, 10, 'Figure 2'),
                       (110, 120, 'A12'), (100, 255, 'Silver Hall'),
                       (60, 395, 'Key: S = Stairs'), (580, 405, 'This is ordinary prose.')]:
        lines.append(dict(text=text, box=list(draw.textbbox((x, y), text, font=font)), method='native'))
        for part in text.split():
            box = list(draw.textbbox((x, y), part, font=font))
            words.append(dict(text=part, box=box, method='native', confidence=1.))
            draw.text((x, y), part, fill=0, font=font)
            x += round(draw.textlength(part+' ', font=font))
    source = work/'study.png'
    raster.save(source)
    page, = extract(source, 'control', work)
    found = detect(dict(page, words=words, lines=lines, images=[]))
    assert [p['kind'] for p in found['panels']] == ['map', 'illustration'], found
    assert {l['text'] for l in found['labels']} == {'A12', 'Silver Hall'}, found
    assert [(l['symbol'], l['meaning'], l['panel']) for l in found['legends']] == [('S', 'Stairs', 'p1')]
    assert [c['panel'] for c in found['captions']] == ['p1', 'p2']
    # Selectable prose extends into the artwork, leaving just a digit in the crop.
    # Two genuine marginal markers must survive without suppressing inline OCR.
    mixed = raster.copy()
    overlay = ImageDraw.Draw(mixed)
    native, spans = [], []
    for x, y, text in [(448, 190, '7 more rooms'), (52, 170, 'B'), (52, 300, 'C')]:
        overlay.text((x, y), text, fill=0, font=font)
        spans.append(dict(text=text, box=list(overlay.textbbox((x, y), text, font=font)), method='native'))
        for part in text.split():
            native.append(dict(text=part, box=list(overlay.textbbox((x, y), part, font=font)),
                               method='native', confidence=1.))
            x += round(overlay.textlength(part+' ', font=font))
    mixed.save(work/'inline.png')
    inline = detect(dict(page, image=str(work/'inline.png'), words=native,
                         lines=spans, images=[[40, 90, 481, 381]]))
    assert {l['text'] for l in inline['labels'] if l['method'] == 'native'} == {'B', 'C'}, inline
    assert all(l['text'] != '7' for l in inline['labels']), inline
    assert any(l['text'] == 'Silver Hall' and l['method'] == 'ocr-psm11'
               for l in inline['labels']), inline
    # Simulate dropped first-pass words inside a full-page scan.
    retry = detect(dict(page, words=[w for w in page['words'] if w['text'] != 'A12']))
    assert len(retry['panels']) == 2, retry
    assert [l['text'] for l in retry['labels']].count('Silver Hall') == 1
    assert any(l['text'] == 'A12' and l['method'] == 'ocr-psm6' and
               95 < l['box'][0] < 135 and 115 < l['box'][1] < 165 for l in retry['labels']), retry
    print('Two panels, code, name, key, captions and local OCR retry passed.')


if __name__ == '__main__':
    with TemporaryDirectory() as folder:
        check(Path(folder))
