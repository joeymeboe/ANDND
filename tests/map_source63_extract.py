"""One offline extraction fixture for map-source63 branch 1."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen.canvas import Canvas

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63.extract import extract


def check(root):
    raster = root / 'label.png'
    img = Image.new('RGB', (480, 120), 'white')
    ImageDraw.Draw(img).text((30, 12), 'A12 Gate', fill='black',
                             font=ImageFont.load_default(size=68))
    img.save(raster)
    path = root / 'mixed.pdf'
    canvas = Canvas(str(path), pagesize=(400, 400))
    canvas.setFont('Helvetica', 16)
    canvas.drawString(20, 350, 'West Hall')
    canvas.setFont('Helvetica-Bold', 16)
    canvas.drawString(240, 350, 'East Room')
    canvas.beginForm('sign')
    canvas.drawImage(str(raster), 0, 0, 200, 50)
    canvas.scale(2, 1)
    canvas.line(10, 60, 40, 80)
    canvas.endForm()
    canvas.translate(60, 200)
    canvas.doForm('sign')
    canvas.showPage()
    canvas.showPage()
    canvas.save()
    notes = root / 'notes.md'
    notes.write_text('# A12\n\nA gate.', encoding='utf-8')
    work = root / 'pages'
    mixed, blank = extract(path, 'book', work)
    assert mixed['images'] == [[150, 375, 650, 500]], mixed['images']
    assert mixed['segments'] == [[200, 350, 350, 300]], mixed['segments']
    assert [l['text'] for l in mixed['lines']] == ['West Hall', 'East Room'], mixed['lines']
    assert mixed['lines'][0]['size'] == 40 and mixed['lines'][0]['box'][2] < 500
    assert mixed['lines'][1]['box'][0] >= 590
    assert [l['bold'] for l in mixed['lines']] == [False, True]
    assert [w['bold'] for w in mixed['words']] == [False, False, True, True]
    assert not any(blank[k] for k in ('lines', 'words', 'images')) and blank['page'] == 2
    scan, = extract(raster, 'scan', work)
    key = next(w for w in scan['words'] if w['text'] == 'A12')
    assert key['method'] == 'ocr' and 0 < key['confidence'] <= 1
    note, = extract(notes, 'notes', work)
    assert note['image'] is None and note['lines'][1]['box'] == [0, 40, 70, 58]
    for page in [mixed, blank, scan, note]:
        if page['image']:
            with Image.open(page['image']) as saved:
                assert saved.size == (page['width'], page['height'])
        for item in page['lines'] + page['words']:
            x, y, r, b = item['box']
            assert 0 <= x < r <= page['width'] and 0 <= y < b <= page['height']
    print(f"Branch 1 passed, raster A12 confidence {key['confidence']:.3f}")


if __name__ == '__main__':
    with TemporaryDirectory() as directory:
        check(Path(directory))
