"""Verify an editor-only profile variant overlay. Never print source strings or IDs."""
from pathlib import Path
import json,sys,traceback
from collections import Counter
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import actor_variants as V
from atlas import require,g,L
stats=Counter()
def deny(fn,*args):
    try:fn(*args)
    except ValueError:stats['refused']+=1;return
    raise AssertionError
def run():
    d=V.bound('actor-variants',V.VARIANTS)
    require(d==V.build() and not d['permissions'])
    reader=V.Directory('editor',d['revision'])
    deny(V.Directory,'narrator',d['revision']);deny(V.Directory,'editor','stale')
    src=V.source.sources();us,layout,_=L.inputs()
    cast=V.trusted('roster-v2',V.ROSTER)
    earlier={m['id']:m for m in cast['mentions']}
    anchors={}
    for m in earlier.values():
        if m['identity']:anchors.setdefault(m['identity'],m)
    require(len(anchors)==18)
    meta={e['id']:e for e in src['roster-review']['entries']}
    hits=src['roster']['appearances']
    original={m['id']:hit for m,hit in zip(cast['mentions'],hits,strict=True)}
    for i,v in d['rows'].items():
        base=original[i];p=earlier[i]
        require(v['source']==g.checksum(base) and v['unit']==p['unit'])
        if p['identity']:
            require(v['reference']==p['identity'] and v['scope']=='earlier')
            stats['prior']+=1;continue
        if v['reference'] is None:
            deny(reader.offer,i,v['unit'])
            if v['scope']=='subspan':
                parent=original[v['parent']]
                require(parent['unit']==base['unit'] and parent['start']<=base['start']<base['end']<=parent['end'])
                require(parent['candidates']==base['candidates'])
                stats['withinTitle']+=1
            else:stats['held']+=1
            continue
        k=v['reference'];require(base['candidates']==[k] and v['proof']['proof']['allOptical'])
        row=meta[k];body=us[p['unit']]['text']
        literal=V.fold(body[base['start']:base['end']])
        if v['scope']=='same-sentence':
            require(literal in map(V.fold,row['ambiguous']) and earlier[v['parent']]['identity']==k)
        else:
            require(literal in map(V.fold,[row['title'],*row['plural']]))
            if v['scope']=='possessive':require(V.fold(body[base['end']:base['end']+2])=="'s")
        stats[v['scope']]+=1
        offer=reader.offer(i,v['unit'])
        deny(reader.offer,i,'wrong')
        deny(reader.related,offer,offer)
        for other in anchors.values():
            ticket=reader.offer(other['id'],other['unit'])
            require(reader.related(offer,ticket)==dict(sameReference=k==other['identity'],permissions=[]))
            stats['pairs']+=1
            deny(reader.related,{**offer,'receipt':ticket['receipt']},ticket)
    require(len(d['rows'])==1452 and stats['prior']==425 and stats['pairs']==66*18)
    print('PASS private occurrence comparison',json.dumps(stats,sort_keys=True))
    print('No alias disclosure, equipped actor, physical appearance or witness permission.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
