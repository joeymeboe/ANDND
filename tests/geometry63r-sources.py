"""Offline controls for the #63 source adapters."""
import base64
from io import BytesIO
import json
from pathlib import Path
import sys
import tempfile
import unittest
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63 import sources

GRID = dict(x=0,y=0,dx=20,dy=20,cols=6,rows=4)
WALLS = [[[1,2],[3,2]], [[4,2],[6,2]]]
GAP = [[3,2],[4,2]]


def authored(folder, step=20, extent=(6,4)):
    image = Image.new('RGB',(120,80),'white')
    for line in WALLS:
        ImageDraw.Draw(image).line([(20*x,20*y) for x,y in line], fill='black', width=2)
    buf = BytesIO()
    image.save(buf,'PNG')
    def coords(pair):
        return [dict(x=x+7.5,y=y-1) for x,y in pair]
    data = dict(format=0.3, image=base64.b64encode(buf.getvalue()).decode(),
                resolution=dict(map_origin=dict(x=7.5,y=-1),map_size=dict(x=extent[0],y=extent[1]),pixels_per_grid=step),
                line_of_sight=list(map(coords,WALLS)), custom_access=True,
                portals=[dict(bounds=coords(GAP),closed=False,locked=True)])
    path = Path(folder)/'sample.uvtt'
    path.write_text(json.dumps(data))
    return sources.load_uvtt(path)


def drawing(folder):
    # Crop offset, translated path and non-unit scaling. Two wall runs,
    # a short tick and a solid decorative rectangle.
    stream = b'2 0 0 2 10 20 cm 5 10 m 15 10 l 20 10 m 30 10 l S 0 5 m 1 5 l S 0 0 10 5 re f'
    objects = [b'<< /Type /Catalog /Pages 2 0 R >>',
               b'<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
               b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 90 80] /CropBox [10 20 70 60] /Resources <<>> /Contents 4 0 R >>',
               b'<< /Length %d >>\nstream\n'%len(stream)+stream+b'\nendstream']
    data = b'%PDF-1.4\n'
    offsets = []
    for i,obj in enumerate(objects,1):
        offsets.append(len(data))
        data += b'%d 0 obj\n'%i+obj+b'\nendobj\n'
    xref = len(data)
    data += b'xref\n0 5\n0000000000 65535 f \n'
    for n in offsets:
        data += b'%010d 00000 n \n'%n
    data += b'trailer << /Root 1 0 R /Size 5 >>\nstartxref\n%d\n%%%%EOF'%xref
    path = Path(folder)/'floor.pdf'
    path.write_bytes(data)
    return path


class Sources(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.folder = work.name
        self.addCleanup(work.cleanup)

    def test_pdf(self):
        obs = sources.pdf(drawing(self.folder),1,(120,80))
        self.assertEqual(obs['transform']['box'],[10,20,70,60])
        self.assertEqual(obs['transform']['scale'],[2,2])
        v = sources._vectors(obs,GRID)
        self.assertEqual(v['walls'],WALLS)
        self.assertEqual(v['gaps'],[GAP])
        self.assertEqual(v['decorativeSegments'],5)

    def test_select(self):
        image, uvtt = authored(self.folder)
        vector = sources.pdf(drawing(self.folder),1,image.size)
        mixed = sources.select([vector,uvtt], dict(GRID,x=5), image.size)
        self.assertEqual(mixed['kind'],'uvtt')
        self.assertEqual(mixed['grid'],GRID)
        self.assertTrue(mixed['conflicts'])
        self.assertIn(mixed['conflicts'][0],mixed['holds'])
        _, invalid = authored(self.folder,step=15)
        fallback = sources.select([invalid,vector], GRID, image.size)
        self.assertEqual(fallback['kind'],'pdf')
        self.assertTrue(fallback['conflicts'])
        self.assertEqual(sources.select(vector,None,image.size)['walls'],[])
        wrong = sources.pdf(drawing(self.folder),1,(80,80))
        self.assertTrue(sources.select(wrong,GRID,(80,80))['conflicts'])
        json.dumps(mixed, allow_nan=False)

    def test_floor(self):
        image, uvtt = authored(self.folder)
        png = Path(self.folder)/'floor.png'
        image.save(png)
        with Image.open(png) as plain:
            pixels = sources.select(None,GRID,plain.size)
            self.assertEqual(plain.getpixel((30,40)),(0,0,0))
        native = sources.pdf(drawing(self.folder),1,image.size)
        vector = sources.select(native,GRID,image.size)
        structured = sources.select([native,uvtt],None,image.size)
        self.assertEqual(vector['walls'],structured['walls'])
        self.assertEqual(vector['gaps'],[structured['portals'][0]['bounds']])
        self.assertFalse(vector['portals'] or pixels['portals'])
        for kind,result in zip(('uvtt','pdf','image'),(structured,vector,pixels)):
            self.assertEqual(result['kind'],kind)
            self.assertEqual(result['grid'],GRID)
            self.assertFalse(result['movementAuthority'])
            self.assertFalse(result['conflicts'])

    def test_uvtt(self):
        image, obs = authored(self.folder)
        _, tiny = authored(self.folder,step=.125,extent=(960,640))
        self.assertNotIn('grid',tiny)
        self.assertTrue(tiny['conflicts'])
        self.assertEqual(image.size,(120,80))
        self.assertEqual(obs['grid'], GRID)
        self.assertEqual(obs['walls'], WALLS)
        self.assertEqual(obs['transform']['origin'],[7.5,-1])
        portal, = obs['portals']
        self.assertEqual(portal['bounds'],GAP)
        self.assertIs(portal['closed'],False)
        self.assertIsNone(portal['freesMovement'])
        self.assertIn('locked', str(portal['holds']))
        self.assertIn('custom_access', str(obs['holds']))

if __name__ == '__main__':
    unittest.main()
