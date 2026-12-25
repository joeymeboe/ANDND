"""Blind scoring. The answer key is read only after interpretation and never given to the reader."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import unicodedata


def flat(s):
    return re.sub(r'[^\w]', '', unicodedata.normalize('NFKC',str(s)).casefold())


def score(key, report):
    assert len(report['sources']) == 1 and report['sources'][0]['sha256'] == key['source']
    assert not report['permissions'] and report['authority'] == 'authoring-only'
    assert not report['exclusions'] and not report['metrics']['counts']['priorityOverrides']
    pages = [p for p in report['pages'] if (p['doc'], p['page']) == (key['doc'],key['page'])]
    assert len(pages) <= 1
    idx = {(p['doc'],p['page']):p for p in report['pages']}
    target = {flat(k):(x,y,title,opening) for k,x,y,title,opening in key['labels']}
    assert len(target)==len(key['labels'])

    def point(row):
        page = idx[row['doc'],row['page']]
        l,t,r,b = row['box']
        return ((l+r)*key['size'][0]/(2*page['width']),(t+b)*key['size'][1]/(2*page['height']))

    def correct_position(row):
        ident = flat(row['key'])
        if ident not in target or (row['doc'],row['page']) != (key['doc'],key['page']):
            return False
        x,y = point(row)
        tx,ty,_,_ = target[ident]
        panel = next(p for p in idx[row['doc'],row['page']]['panels'] if p['id']==row['panel'])
        return panel['kind']=='map' and (tx-x)**2+(ty-y)**2 <= key['tolerance']**2

    recognized = {flat(l['text']) for p in pages for l in p['labels']
                  if correct_position(dict(l,doc=p['doc'],page=p['page'],key=l['text']))}
    matched = set()
    invalid = 0
    for row in report['locations']:
        name = flat(row['key'])
        if not correct_position(row) or name in matched:
            invalid += 1
            continue
        _,_,title,opening = target[name]
        desc = row['description']
        if (flat(row['title']) != flat(title) or (desc['doc'],desc['page'])!=(key['doc'],key['page'])
                or not flat(desc['text']).startswith(flat(opening))):
            invalid += 1
            continue
        matched.add(name)
    panel_iou = 0
    for page in pages:
        for panel in page['panels']:
            if panel['kind']!='map':
                continue
            a,b,c,d=key['map']
            x,y,r,t=[n * key['size'][i%2]/page[['width','height'][i%2]] for i,n in enumerate(panel['box'])]
            intersection=max(0,min(c,r)-max(a,x))*max(0,min(d,t)-max(b,y))
            panel_iou=max(panel_iou,intersection/((c-a)*(d-b)+(r-x)*(t-y)-intersection))
    return dict(expected=len(target),located=len(recognized),correct=len(matched),
                wrong_or_extra=invalid,missed=len(target)-len(matched),panel_iou=round(panel_iou,3),
                extras_or_wrong_markers=sum(len(p['labels']) for p in pages)-len(recognized),
                raw_sha256=key['source'],run=report['run'],seconds=report['metrics']['seconds'])


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('key',type=Path)
    ap.add_argument('report',type=Path)
    args=ap.parse_args()
    keybytes=args.key.read_bytes()
    result=score(json.loads(keybytes),json.loads(args.report.read_bytes()))
    result['key_sha256']=hashlib.sha256(keybytes).hexdigest()
    print(json.dumps(result,sort_keys=True))
