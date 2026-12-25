"""Small checks for region learning, evidence integrity and untitled prose."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63 import HOME, learning, match, semantic, MODELS
from PIL import Image


def check():
    bodies = ['5. A light filters through cracks.', '7. Five candles burn. Water drips.',
              '22. Many keys. One glints.']
    lines = [dict(text=text,box=[2,20*n,300,20*n+15],role='prose',size=12,method='native')
             for n,text in enumerate(bodies)]
    rows = list(match._sections([dict(lines=lines,doc='d1',page=1)],set()))
    assert [(a['title'],a['description']['text']) for a in rows] == [tuple(t.split('. ',1)) for t in bodies]
    dev = HOME/'development'
    if not (dev/'reviews.json').is_file():
        print('no prior region reviews supplied')
        return
    records = json.loads((dev/'reviews.json').read_bytes())
    profile = learning.load(dev/'profile-1.json')
    assert learning.fit(dev/'reviews.json')['digest'] == profile['digest']
    with Image.open(dev/records[0]['image']) as image:
        v,scores = semantic.embed(image.crop(records[0]['box']),MODELS)
        assert semantic._suggest(v,scores,profile)['method']=='reviewed-centroids'
    with TemporaryDirectory() as tmp:
        copy = Path(tmp)/'bad.json'
        profile['counts']['map'] += 1
        copy.write_text(json.dumps(profile))
        try:
            learning.load(copy)
        except ValueError:
            pass
        else:
            raise AssertionError('accepted altered profile')
        copy.write_text(json.dumps([dict(records[0],verified=False)]))
        try:
            learning.fit(copy)
        except ValueError as exc:
            assert 'verified' in str(exc)
        else:
            raise AssertionError('unreviewed input')
    print('PASS unheaded series, CLIP, reproducible profile, tamper and unverified refusals')


if __name__=='__main__':
    check()
