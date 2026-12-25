"""Reopen scoped line-join receipts and independently compare their arms."""
from collections import Counter
from pathlib import Path
from itertools import product
import json,sys,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_wrapped as W
from atlas import g,require
from atlas_lexicon import norm
from atlas_ocr import readings

def run():
    data=W.verified();require(data==W.build())
    if '--rebuild' in sys.argv:require(W.rescan()==W.bound('wrapped-crops',W.CROPS))
    u,l,path=W.L.inputs();idx=W.P.lexicon(u,l);scans=readings(u,l);boxes=W.cropboxes(path)
    crops=W.bound('wrapped-crops',W.CROPS)['results']
    revision=data['revision']
    current=W.Reader(revision);base=W.D.B.Curator(revision);supp=W.D.Supplement(revision)
    counts=Counter();left=Counter();byentry={}
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:counts['denials']+=1;return
        raise AssertionError
    deny(W.Reader,'older')
    for key,r in data['rows'].items():
        unit=u[r['unit']];body=unit['text'];words=idx[unit['id']]['spans']
        page=boxes(unit['pdf']);layer=scans[unit['id']]['layers'][0]['words']
        for label,repair in r['repairs'].items():
            v=words[int(label)]
            start=repair['index']
            pair=page[start:start+len(repair['witnesses'])]
            require(len(pair) in (1,2) and v[5]=='glyph')
            if len(pair)==2:
                require(pair[0][1].endswith('\u00ad') and pair[0][0][0]>pair[1][0][0] and pair[0][0][1]<pair[1][0][1])
                require(pair[0][1][:-1]+pair[1][1]==body[v[0]:v[1]])
                counts['wraps']+=1
            else:
                require(pair[0][1]==body[v[0]:v[1]])
                counts['otherWords']+=1
            for (box,txt),w in zip(pair,repair['witnesses'],strict=True):
                if type(w['n']) is int:
                    opt=layer[w['n']]
                    require(opt[4]>=60 and norm(txt)==norm(opt[5]) and w['cut']==g.checksum(opt))
                else:
                    require(crops[g.checksum([unit['id'],box,txt])]['observed']==w)
                    counts['rescans']+=1
        for part in [r['complete'],*r['terms'],*r['cues'],r['consequence']]:
            require(part['pin']==W.pin(body[part['start']:part['end']]))
        require(all(not v['missing'] for v in [*r['terms'],*r['cues']]))
        counts['partialEffectRaster']+=bool(r['consequence']['missing'])
        for entry in r['prior']:
            require(entry not in byentry);byentry[entry]=r
    for name,rows in W.D.verified()['groups'].items():
        n=int(name)
        for row in rows:
            if row['reading']=='unresolved' and row['entry'] not in byentry:left[row['mode']]+=1
        for role in W.D.B.ROLES:
            raw=base.export(role,n)
            prior=supp.export(raw,role,n)
            view=current.bind(role,n,raw,prior)
            deny(current.bind,role,n,raw,prior+b' ')
            deny(current.bind,role,1+(n%25),raw,prior)
            offers=view.offers()
            scope=[W.D.B.BUNDLE,revision,role,n]
            expected={g.checksum([*scope,entry]):r for entry,r in byentry.items()
                      if role in ('story','source') and r['group']==n}
            require(Counter(t for q in offers for t in q['entries'])==Counter(expected.keys()))
            counts['views']+=1
            for q in offers:
                r=expected[q['entries'][0]]
                require(all(expected[t]==r for t in q['entries']))
                counts[role]+=1
                for values in product((True,False,None),repeat=len(q['terms'])):
                    supplied=dict(zip(q['terms'],values,strict=True))
                    result=view.decide(q,supplied)
                    op=r['operators'];first=values[0]
                    if None in values:status='pending'
                    elif op==['necessary']:status='other-requirements' if first else 'excluded'
                    elif op==['termination']:status='expired' if first else 'continuing'
                    elif op==['exception'] and first:status='exception'
                    elif op[0]=='positive' and not first:status='unwritten'
                    elif op==['positive','termination'] and values[-1]:status='expired'
                    else:status='reading-trigger' if r['directive'] else 'inspect'
                    ref=g.checksum([q,r['consequence']['pin']]) if status=='inspect' else None
                    require(result==dict(status=status,comparison=ref,permissions=[]))
                    require(view.decide(json.loads(g.encode(q)),supplied)==result)
                    counts['branches']+=1
                deny(view.decide,q,{})
                deny(view.decide,q,{k:1 for k in q['terms']})
                deny(view.decide,{**q,'permissions':['read']},supplied)
                deny(view.decide,{**q,'entries':[]},supplied)
                deny(view.decide,{**q,'comparison':'0'*64},supplied)
                deny(view.decide,q,{**supplied,'free':True})
    require(len(byentry)==69 and sum(left.values())==720 and counts['story']==counts['source']==68)
    # Same printed glyphs with a hard hyphen, a gap or a second nearby
    # candidate do not establish a join. Neither does a column jump.
    word='sunrise';rect=[0,0,180,62];pair=[([150,0,180,28],'sun\u00ad'),([0,33,33,62],'rise')]
    require(W.join(word,rect,pair) and not W.join(word,rect,pair+pair))
    require(not W.join(word,rect,[(pair[0][0],'sun-'),pair[1]]) and not W.join(word,rect,pair[::-1]))
    require(not W.orders([[100,850,134,881],[430,130,460,157]]))
    print('PASS',json.dumps(dict(counts,markers=len(byentry),contexts=len(data['rows']),remaining=sum(left.values()),held=left),sort_keys=True))
    print('Scoped comparison',W.WRAPPED,'No prose, revealed effect, actor, expense or movement grant.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
