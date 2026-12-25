"""Compare private die-token recoveries. Only aggregate counts are published."""
from pathlib import Path
from hashlib import sha256
from copy import deepcopy
from itertools import chain
import argparse,json,re,sys,traceback

ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT),str(ROOT/'campaign'/'production-source')]
import atlas_dice as D
from atlas_dice import E,L,O,g,require
PIN='739cf598ab872ef2b9eee82c7e47c2565159c274a01eff2b4a5f264d18889424'

def reject(f):
    try:f()
    except ValueError:return 1
    raise RuntimeError('Unexpected acceptance')

def verify_pin(record):
    require(sha256(g.encode(record)).hexdigest()==PIN)

def run():
    path=O.FOLDER/'dice.json'
    g.src.ensure_private(O.FOLDER,True)
    g.src.ensure_private(path)
    require(g.digest(path)==PIN)
    record=g.read(path)
    verify_pin(record)
    require(record==D.build())
    base=D.trusted('atlas-effects',D.BASE)
    require(all(record[k]==v for k,v in base.items() if k not in ('cases','held')))
    require(record['cases'][:len(base['cases'])]==base['cases'])
    units,layout,src=L.inputs()
    frames=O.readings(units,layout)
    expected={c['reviewed']:(u,c) for u in units.values() for c in u['checks'] if c['check']['kind']=='save'}
    cases={row['decision']:row for row in record['cases']}
    require(len(cases)==len(record['cases'])==6 and len(record['held'])==len(set(record['held']))==26)
    require(set(cases).isdisjoint(record['held']) and set(cases)|set(record['held'])==set(expected))
    info=record['provenance']
    require(info['base']==D.BASE and info['inventory']==O.INVENTORY and info['minimum']==80)
    supplements={z['decision']:z for z in info['records']}
    require(len(supplements)==len(info['records'])==2 and list(supplements)==[k for k in base['held'] if k in cases])
    require(record['held']==[k for k in base['held'] if k not in supplements])
    stats=dict(previous=len(base['cases']),added=len(supplements),eligible=len(cases),held=len(record['held']),
               matchingTokens=0,matchingLines=0,minimumConfidence=100,denials=0,applied=0)
    api,handle=O.engine()
    try:
        for key,link in supplements.items():
            row=cases[key]
            unit,check=expected[key]
            data=unit['text'];a,b=row['span']
            left,right=link['span']
            require(row['source']==unit['pin'] and check['offset']==a and a<left<right<b)
            require(row['signature']==D.pin(data[a:b]) and link['original']==D.pin(data[left:right]))
            frame=frames[row['unit']]['layers'][0]
            page=O.poppler(src,unit['pdf'],4)
            first=[];second=[]
            try:
                for pair in link['lines']:
                    primary=[frame['words'][i] for i in pair['indices']]
                    patch=page.crop(pair['bounds'])
                    require(O.fingerprint(patch)==pair['pixels'])
                    secondary=O.words(api,handle,patch,4,7)['words']
                    require([w[4] for w in primary]==pair['primary'] and [w[4] for w in secondary]==pair['secondary'])
                    require([w[5] for w in primary]==[w[5] for w in secondary])
                    stats['matchingLines']+=1
                    first.extend(primary);second.extend(secondary)
            finally:page.close()
            stats['matchingTokens']+=len(first)
            stats['minimumConfidence']=min(stats['minimumConfidence'],*(w[4] for w in chain(first,second)))
            tokens=[w[5] for w in first]
            literal=' '.join(tokens)
            require(link['comparison']==D.pin(literal) and literal.startswith(check['cue']+', taking '))
            i,j=left-a,right-a
            require(literal[:i]+data[left:right]+literal[j:]==data[a:b])
            require(literal[i:j]!=data[left:right] and literal[i:j] in tokens)
            expression=literal[i:j]
            require(expression[0]=='(' and expression[-1]==')')
            n,sides=map(int,expression[1:-1].split('d'))
            require(1<=n<=20 and sides in (4,6,8,10,12,20))
            require(expression=='('+str(n)+'d'+str(sides)+')')
            mean=sum(range(1,sides+1))*n//sides
            category=tokens[tokens.index(expression)+1]
            require(category in E.TYPES)
            require(literal==check['cue']+', taking '+str(mean)+' '+expression+' '+category+
                ' damage on a failed save, or half as much damage on a successful one.')
            require(row['payload']==dict(mean=mean,number=n,sides=sides,category=category,
                passDivisor=2,failDivisor=1,end=b))
            boundary=len(check['cue'])
            original=data[a:b]
            require(E.select(original,boundary) is None)
            # Every token in either reading must participate in the check.
            for side in [first,second]:
                for v in side:
                    for field,wrong in [(4,79),(5,v[5]+'!')]:
                        old=v[field]
                        v[field]=wrong
                        stats['denials']+=reject(lambda:D.verify(original,boundary,first,second))
                        v[field]=old
            for bad in [original.replace('half','twice'),original[:-1],literal,
                        original.replace('successful','failed'),original.replace(category,'unknown')]:
                stats['denials']+=reject(lambda:D.verify(bad,boundary,first,second))
            for token,bad in [(str(mean),str(mean+1)),(expression,'('+str(n)+'d1)'),
                              (expression,expression.upper()),('half','twice')]:
                v=deepcopy(first)
                idx=tokens.index(expression)-1 if token==str(mean) else tokens.index(token)
                v[idx][5]=bad
                wrong=' '.join(data[left:right] if h==tokens.index(expression) else w[5]
                               for h,w in enumerate(v))
                stats['denials']+=reject(lambda:D.verify(wrong,boundary,v,v))
    finally:api.TessBaseAPIDelete(handle)
    for k in ('parent','authority','provenance','cases','held','permissions','regional'):
        stats['denials']+=reject(lambda:verify_pin({**record,k:None}))
    for k in ('comparison','span','decision','original','lines'):
        altered=deepcopy(record)
        altered['provenance']['records'][0][k]=None
        stats['denials']+=reject(lambda:verify_pin(altered))
    require(stats['minimumConfidence']>=80)
    return stats

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--evidence',action='store_true')
    args=parser.parse_args()
    try:
        text='PASS '+json.dumps(run(),sort_keys=True)+'\n'
        if args.evidence:
            target=ROOT/'evidence'/'production'/'19'/'dice.log'
            if target.exists():require(target.read_text()==text)
            else:target.write_text(text)
        print(text,end='')
    except Exception as err:
        location=[(f.name,f.lineno) for f in traceback.extract_tb(err.__traceback__)]
        raise SystemExit('Comparison failed: '+type(err).__name__+' '+str(location)) from None
