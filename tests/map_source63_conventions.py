"""Offline marker convention checks on generated textured maps."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63.conventions import recover, _merge


def fixture(path, ink, ring=False):
    paper = np.random.default_rng(22).integers(190,250,(200,480),dtype=np.uint8)
    rgb = cv2.cvtColor(paper,cv2.COLOR_GRAY2BGR)
    for x,text in zip((90,230,370),('2','3','5')):
        if ring:
            cv2.circle(rgb,(x,100),40,ink,2)
        cv2.putText(rgb,text,(x-13,114),cv2.FONT_HERSHEY_SIMPLEX,1.3,ink,3)
    assert cv2.imwrite(str(path),rgb)
    return dict(image=str(path),panels=[dict(id='map',box=[20,20,450,190])],labels=[])


def test_recovery():
    with TemporaryDirectory() as folder:
        for ink,ring in [((210,35,20),False),((20,20,20),True),((20,20,20),False)]:
            page = fixture(Path(folder)/'fixture.png',ink,ring)
            recover(page,{'2','3','4','5'})
            labels = page['labels']
            assert {l['text'] for l in labels} == {'2','3','5'},page
            assert len(labels)==3
            assert all(('ring' in l['method'])==ring for l in labels)
            assert all(abs((l['box'][0]+l['box'][2])/2-x)<7
                       for l,x in zip(sorted(labels,key=lambda l:l['text']),(90,230,370)))
            assert any(len(a['votes'])>1 for r in page['conventions'] for a in r['attempts'])
            original = list(labels)
            recover(page,{'2','3','4','5'})
            assert labels == original


def test_conflict():
    panel = dict(id='map')
    base = dict(panel='map',box=[1,1,30,40],text='3',method='native',confidence=1)
    page = dict(labels=[base])
    _merge(page,panel,[dict(base,text='2',method='ocr-ring-dark')])
    assert page['labels']==[base]
    page['labels'] = []
    _merge(page,panel,[dict(base),dict(base,text='2')])
    assert not page['labels']


if __name__=='__main__':
    test_recovery()
    test_conflict()
