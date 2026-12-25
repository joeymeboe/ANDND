"""Offline layout controls. Supply the V2 directory to include the development PDF."""
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from campaign.mapmaking.source63 import layout, extract, detect


def control(tmp):
    page = dict(image='unused', width=400, height=200, images=[], panels=[
        dict(id='a', box=[0,0,100,100]), dict(id='b', box=[250,0,350,100])],
        lines=[dict(text='A paragraph that extends through the margin', box=[0,y,200,y+15])
               for y in range(0,100,20)])
    for group in ('labels','captions','legends'):
        page[group] = [dict(panel='a',box=[1,1,3,3]),dict(panel='b',box=[260,10,280,20])]
    page['lines'].append(dict(text='Diagram',box=[260,10,280,20]))
    assert layout.apply(page,tmp) == []
    assert 'fallback' in page['diagnostics'][0]
    assert [p['id'] for p in page['panels']] == ['b']
    assert all([a['panel'] for a in page[g]] == ['b'] for g in ('labels','captions','legends'))
    assert [l['role'] for l in page['lines']] == ['prose']*5+['caption']


def development(root, tmp):
    page = extract.extract(root/'development/ironflow.pdf','dev',tmp)[0]
    page.update(detect.detect(page))
    assert len(page['panels']) == 3
    original = page['panels'][0]
    regions = layout.apply(page,root/'models')
    assert any(r['kind']=='image' and layout._coverage(original['box'],[r['box']])>.9 for r in regions)
    assert page['panels'] == [original]
    assert all(a['panel']==original['id'] for g in ('labels','captions','legends') for a in page[g])
    print(page['diagnostics'][-3:])


if __name__ == '__main__':
    with TemporaryDirectory() as tmp:
        control(tmp)
        if len(sys.argv)>1:
            development(Path(sys.argv[1]),tmp)
    print('layout controls passed')
