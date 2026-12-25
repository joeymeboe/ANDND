"""Model-free source and trace boundary on one disposable two-story packet."""
import json
import subprocess
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63 import intake
from campaign.mapmaking.source63 import extract
from campaign.mapmaking.source63.native import read
from campaign.mapmaking.source63.runner import interpret
from PIL import Image, ImageDraw
from reportlab.pdfgen.canvas import Canvas


def check(root):
    plan, notes, scan = root/'map.pdf', root/'key.txt', root/'scan.png'
    canvas = Canvas(str(plan), pagesize=(350, 260))
    for story in (1, 2):
        canvas.rect(30, 45, 270, 180)
        canvas.drawString(50, 235, f'Story {story} Variant A')
        canvas.drawString(60, 180, 'A12')
        if story == 1:
            canvas.drawString(145, 120, 'B3')
            canvas.drawString(200, 90, 'C4')
        canvas.showPage()
    canvas.save()
    notes.write_text('Story 1 Variant A\nA12. Docks\nA boat is moored here.\n'
                     'C4. Vault\nA chest waits.\nC4. Garden\nTwo trees.\n'
                     'Story 2 Variant A\nA12. Loft\nA tall shelf.\nB3. Ramp\nA path climbs.\n'
                     'Story 2 Variant B\nA12. Cellar\nA hidden door.\n')
    image = Image.new('RGB', (300, 180), 'white')
    ImageDraw.Draw(image).text((40, 40), 'A12', fill='black')
    image.save(scan)
    paths = [plan, scan, notes]
    with patch.object(extract, '_recognize', side_effect=AssertionError('OCR')) as ocr:
        packet = read(paths)
        assert json.loads(json.dumps(packet)) == packet
        assert [p['id'] for p in packet['pages']] == ['s1p1', 's1p2', 's2p1', 's3p1'], packet['holds']
        assert [(len(p['segments']), len(p['labels'])) for p in packet['pages'][:2]] == [(4,3),(4,1)]
        assert {(x['page'], x['title']) for x in packet['locations']} == {(1,'Docks'),(2,'Loft')}, packet['holds']
        assert len(packet['locations']) == 2 and packet['conflicts'][0]['key'] == 'C4'
        assert any(x['reason'] == 'incompatible context' and x['key'] == 'B3' for x in packet['unresolved'])
        assert any('scan labels unlinked' in h for h in packet['holds'])
        trace = intake.read([plan, scan])
        for sheet, page in zip(trace['sheets'], packet['pages'][:3], strict=True):
            assert (sheet['id'], sheet['source']['sha256']) == (page['id'], page['sourceSHA'])
        assert len(trace['sheets']) == 3
        assert packet['modelCalls'] == 0 and 'onnxruntime' not in sys.modules
        out = root/'results'
        cli = subprocess.run([sys.executable, '-B', '-m', 'campaign.mapmaking.source63',
                              *paths, '--out', out], check=True, capture_output=True)
        counts = json.loads(cli.stdout)
        assert counts['modelCalls'] == 0 and counts['locations'] == 2 and counts['cached'] == 0
        first = json.loads((out/'last.json').read_bytes())
        cached = interpret(paths, out)
        assert first['digest'] == cached['digest'] and cached['metrics']['counts']['cached'] == 3
        assert not list(out.rglob('*.png'))
        missing = read([root/'absent.pdf', notes])
        assert missing['pages'][0]['doc'] == 's2' and any('source-read-failed' in h for h in missing['holds'])
        ocr.assert_not_called()
    print('PASS 4 pages, 4 native markers, 2 links, conflict, wrong story, scan hold, native reuse')


if __name__ == '__main__':
    with TemporaryDirectory() as scratch:
        check(Path(scratch))
