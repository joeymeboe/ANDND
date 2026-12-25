"""Check repaired comparisons against the original positions, with aggregate reporting only."""
from pathlib import Path
from collections import Counter
from itertools import product
from runpy import run_path
import sys,traceback,json
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root/'private/campaigns/production-source'),str(root)]
import word_review38 as W
import word_cases38 as F
from atlas import g,require,pin,L
expected=run_path(str(Path(__file__).with_name('optical-review37.py')))['expected']

def main():
    u,l,path=L.inputs();rev=l['revision']
    packet=W.verified();d=W.reviewed();require(F.build()==d)
    reader=W.Supplement(rev);other=W.Supplement(rev);parent=W.O.R.Editor(rev)
    require(reader.pending()==other.pending())
    tally=Counter()
    def deny(f,*a):
        try:f(*a)
        except ValueError:tally['refused']+=1;return
        raise AssertionError
    deny(W.Supplement,'old')
    _,_,titles,batches,_=W.A.inputs()
    cases=W.candidates()
    # The original whole run must be visible in the independent reader.
    # Recompute the location and the image digest without invoking OCR again.
    idx=W.P.lexicon(u,l);read=W.K.cropboxes(path);prev=W.X.readings(u,l)
    with L.pdf.PdfDocument(path) as doc:
        for k,items in cases.items():
            image=None
            for key,request in items.items():
                raw=packet['rows'][key];require(raw['request']==request and raw['unit']==k)
                tally['checked']+=1
                if raw['status']!='corroborated':continue
                proof=raw['proof'];s=u[k]['text'];start,end=proof['proof']['indices']
                page=u[k]['pdf'];boxes=read(page);indices=[]
                for j in range(start,end):
                    word=idx[k]['spans'][j];label=s[word[0]:word[1]].replace('’',"'")
                    hits=[i for i,(r,w)in enumerate(boxes) if W.K.iou(r,word[4])>=100 and w.replace('’',"'")==label]
                    hit,=hits;indices.append(hit)
                    if word[5]=='optical':
                        require(prev[k]['layers'][0]['words'][word[6]][4]>=60);continue
                    ev=raw['evidence'][str(j)]
                    require(ev['text']==pin(label) and ev['observed'][5].replace('’',"'")==label and ev['observed'][4]>=75)
                    if image is None:image=W.X.poppler(path,page,4)
                    require(W.X.fingerprint(image.crop(ev['bounds']))==ev['pixels'])
                    tally['cropChecks']+=1
                require(indices==list(range(indices[0],indices[0]+end-start)))
                require(raw['sequence']==g.checksum([boxes[i]for i in indices]))
                if request['kind']=='sentence':
                    if key not in d['rows']:tally['damaged']+=1
                    continue
                z=d['actors'][key];who=z['owner']
                x,tok,v=next(t for t in batches[k]if t[1]==key)
                label=s[request['start']:request['end']].replace('’',"'")
                if z['parent']:
                    y,q,r=next(t for t in batches[k]if t[1]==z['parent'])
                    require(y['start']<=x['start']<x['end']<=y['end'] and who==r['reference'])
                    deny(reader.actor,'editor',key,k,who);tally['nested']+=1
                else:
                    if z['scope']=='possessive':
                        require(label.lower().endswith("'s"));label=label[:-2];tally['attributions']+=1
                    require(label.lower()in [v.lower()for v in [titles[who]['title'],*titles[who]['plural']]])
                    result=reader.actor('editor',key,k,who)
                    require(result==other.actor('editor',key,k,who) and not result['permissions']
                            and result['placement'] is None and result['speaker'] is None)
                    deny(reader.actor,'speaker',key,k,who);deny(reader.actor,'editor',key,'other',who)
                    deny(reader.actor,'editor',key,k,'other');tally['references']+=1
    for group in {r['group']for r in d['rows'].values()}:
        raw=parent.export('source',group);a=reader.bind(raw,'source',group);b=other.bind(raw,'source',group)
        deny(reader.bind,raw,'story',group);deny(reader.bind,raw+b' ','source',group)
        deny(reader.bind,raw,'source',(group+1)%25)
        for offer in a.offers():
            tally['cases']+=1;tally['added']+=len(offer['entries'])
            for v in product((True,False,None),repeat=len(offer['terms'])):
                inputs=dict(zip(offer['terms'],v))
                result=a.compare(offer,inputs)
                require(result==b.compare(offer,inputs) and result['status']==expected(offer['mode'],v))
                require(not result['permissions'] and all(result[k]is None for k in ('activation','effect','eligibility','writer')))
                tally['replays']+=1
            deny(a.compare,dict(offer,permissions=['grant']),inputs)
            deny(a.compare,dict(offer,entries=[]),inputs);deny(a.compare,offer,dict(inputs,extra=None))
            if inputs:deny(a.compare,offer,{k:0 for k in inputs})
    left=reader.pending()
    reasons=Counter(v['reason']for rows in left['conditions'].values()for v in rows.values())
    require(tally['cases']==6 and tally['added']==8 and tally['references']==7 and tally['nested']==1)
    require(tally['damaged']==1 and tally['checked']==150 and sum(reasons.values())==367 and len(left['actors'])==807)
    print('PASS',W.CASES,json.dumps(tally,sort_keys=True))
    print('HOLD',len(left['actors']),'actor spans,',sum(reasons.values()),'condition markers in',
          sum(bool(r)for r in left['conditions'].values()),'groups. No new map, action, audience or placement authority.')
if __name__=='__main__':
    try:main()
    except Exception as ex:
        print('Failed',type(ex).__name__,[(s.name,s.lineno)for s in traceback.extract_tb(ex.__traceback__)])
        raise SystemExit(1)
