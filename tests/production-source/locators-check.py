"""Check the review locators against glyphs and a separate 1x page rendering."""
import sys
from pathlib import Path
from copy import deepcopy
from collections import Counter
import json
import re
import traceback
sys.path[:0] = [str(Path(__file__).resolve().parents[2]), str(Path(__file__).resolve().parents[2]/'campaign/production-source')]
import locators as L
from locators import require


def compare(before, candidate):
    # Compare to a regeneration from the trusted original, including all
    # metadata. An edited checkpoint cannot bring its own authority.
    require(L.g.encode(candidate) == L.g.encode(before))


def verify(record):
    units, layout, source = L.inputs()
    require(record['authority']=='review-only' and record['revision']==layout['revision'])
    pages = {row['unit']:row for row in record['pages']}
    require(len(pages)==len(record['pages']) and set(pages)<=set(units))
    counts = Counter()
    with L.pdf.PdfDocument(source) as doc:
        for ref in layout['units']:
            k = ref['unit']
            u = units[k]
            expect = {(t['offset'],'check'):t['cue'] for t in u['checks']}
            for key,indices in u['markers'].items():
                for i in indices:
                    match = re.compile(L.g.MARKERS[key],re.I).match(u['text'],i)
                    require(match)
                    expect[(i,key)] = match.group()
            if not expect:
                require(k not in pages)
                continue
            row = pages[k]
            require(row['pdf']==u['pdf'] and row['pin']==u['pin'])
            page = doc[row['pdf']-1]
            text = page.get_textpage()
            bitmap = page.render(scale=1)
            try:
                image = bitmap.to_pil().convert('L')
                for spot in row['spots']:
                    i = spot['offset']
                    reftext = expect.pop((i,spot['kind']))
                    end = i+len(reftext)
                    require(spot['end']==end)
                    gaps = (v['source'] for v in ref['disagreements'])
                    disputed = any(i<=x<end or x<i<y for x,y in gaps)
                    if disputed:
                        require(spot['status']=='disputed' and not any(spot[f] for f in ['lines','glyphs','images']))
                        counts['withheld']+=1
                        continue
                    require(spot['glyphs']==sorted(set(spot['glyphs'])) and spot['lines'])
                    expected = re.sub('[^A-Za-z0-9]', '', reftext).lower()
                    actual = ''.join(text.get_text_range(n,1) for n in spot['glyphs']).lower()
                    require(actual==expected)
                    centers=[]
                    for n in spot['glyphs']:
                        left,bottom,right,top = text.get_charbox(n)
                        centers.append(((left+right)/2,page.get_height()-(top+bottom)/2))
                    poor=False
                    for l,t,r,b in spot['lines']:
                        require(0<=l<r<=image.width and 0<=t<b<=image.height)
                        hits=[(x,y) for x,y in centers if l<=x<=r and t<=y<=b]
                        require(hits)
                        centers=[pt for pt in centers if pt not in hits]
                        low, high = image.crop((l,t,r,b)).getextrema()
                        poor |= high-low<10
                    require(not centers)
                    if poor:
                        require(spot['status']=='review-image' and spot['images']==[])
                        counts['lowContrast']+=1
                        counts['heldRules' if spot['kind']=='check' else 'heldMarkers']+=1
                        continue
                    require(spot['status']=='located' and len(spot['lines'])==len(spot['images'])>0)
                    counts['lineBoxes']+=len(spot['lines'])
                    counts['glyphs']+=len(actual)
                    counts['located']+=1
                    counts['wrapped']+=int(len(spot['lines'])>1)
                    counts['rules' if spot['kind']=='check' else 'markers']+=1
                require(not expect)
                counts['pages']+=1
            finally:
                bitmap.close()
                text.close()
                page.close()
    require(counts['rules']+counts['heldRules']==164)
    require(counts['markers']+counts['heldMarkers']+counts['withheld']==1988)
    return counts


def run():
    record=L.prepare()
    counts=verify(record)
    # Synthetic equivalence tests for repeated words and edits between columns.
    repeated=L.correspondence('If if', 'If if', 'If if', [])
    require(repeated(0,2)==[0,1] and repeated(3,5)==[3,4])
    gap=L.correspondence('If if','If or if','If or if',[dict(source=[3,3],comparison=[3,6])])
    require(gap(0,2)==[0,1] and not gap(3,5))
    for op in range(10):
        bad=deepcopy(record)
        row=bad['pages'][0]
        hit=next(t for t in row['spots'] if t['lines'])
        if op==0: bad['authority']='approved'
        if op==1: bad['pages'].pop()
        if op==2: row['spots'].append(hit)
        if op==3: hit['lines'][0][0]+=1
        if op==4: hit['images'][0]=''
        if op==5: hit['glyphs'][0]+=1
        if op==6: row['pdf']+=1
        if op==7: row['pin']=''
        if op==8: hit['offset']+=1
        if op==9: next(t for p in bad['pages'] for t in p['spots'] if t['status']=='disputed')['status']='located'
        try:
            compare(record,bad)
        except ValueError:
            counts['changedRecordsRefused']+=1
        else:
            raise ValueError('mutation accepted')
    if '--prepare' in sys.argv:
        L.publish(record)
    path=L.g.WORK/'locators.json'
    L.g.src.ensure_private(path)
    compare(record,L.g.read(path))
    print(json.dumps(dict(counts,approvals=0,readsOfSetup=0),sort_keys=True))


if __name__=='__main__':
    try:
        run()
    except Exception as exc:
        print('Locator audit stopped',type(exc).__name__,[x.lineno for x in traceback.extract_tb(exc.__traceback__)],file=sys.stderr)
        raise SystemExit(1) from None
