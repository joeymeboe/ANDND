"""Check both directions with the original reader, plus local alias and kind constraints."""
import sys,json
from collections import Counter,defaultdict
from pathlib import Path
from copy import deepcopy
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_identities as ids
from campaign.source_review import links
from atlas import L,g,require,trusted,ATLAS
from atlas_ocr import FOLDER,seal

def audit():
    require(seal(FOLDER,'identities.json',ids.build())==ids.IDENTITIES)
    data=ids.graph()
    require(not data['permissions'] and data['purpose']=='index-only')
    units=L.inputs()[0]
    raw,log,mentions,inventory=ids.inputs()
    by={r['id']:r for r in raw}
    reverse=links(by,log)
    records=data['records']
    entries=records['entries']
    lookup={k:ids.key(v['kind'],k) for k,v in by.items()}
    stats=Counter()
    require(set(lookup.values())==set(entries))
    for k,r in by.items():
        entry=entries[lookup[k]]
        require(entry['kind']==r['kind'] and entry['source']==g.checksum(r))
        require(entry['citations']==[dict(unit=x,pin=units[x]['pin']) for x in r['evidence']])
        require(entry['uses']==[lookup[t] for t in r['refs']])
        require(entry['usedBy']==[lookup[t] for t in reverse[k]])
        for t in entry['uses']:
            require(lookup[k] in entries[t]['usedBy'])
            stats['recordPairs']+=1
    def deny(fn):
        try:fn()
        except ValueError:stats['refusals']+=1
        else:raise AssertionError
    for field in ('basis','refers_to','used_by','units','section','kind','id'):
        changed=deepcopy(log)
        changed[0][field]='unknown'
        deny(lambda:ids.record_index(units,raw,changed,mentions,inventory))
    changed=deepcopy(raw)
    changed[0]['id']=changed[1]['id']
    deny(lambda:ids.record_index(units,changed,log,mentions,inventory))
    for i,(alias,m) in enumerate(zip(records['mentions'],mentions,strict=True)):
        require(alias['record']==g.checksum(m) and alias['unit']==m['unit'])
        candidates=[] if m['candidates']=='-' else m['candidates'].split()
        require(alias['choices']==[lookup[c] for c in candidates])
        stats[alias['state']]+=1
        def resolve(kind='wrong',unit=m['unit'],context=g.checksum(m)):
            return ids.resolve(records,alias['name'],kind,unit,context)
        if len(candidates)!=1:
            deny(lambda:resolve(by[candidates[0]]['kind'] if candidates else 'place'))
        else:
            dest,=candidates
            kind=by[dest]['kind']
            require(resolve(kind)==lookup[dest])
            deny(resolve)
            deny(lambda:resolve(kind,unit=next(k for k in units if k!=m['unit'])))
            deny(lambda:resolve(kind,context=g.checksum(['other',m])))
    for p in inventory:
        if p['kind']!='map-key':continue
        dest=records['places'][g.checksum([p['locator'],p['observed']])]
        require(dest['target']==lookup[p['target']] and dest['source']==g.checksum(p))
        stats['levelKeys']+=1
    src=trusted('atlas',ATLAS)
    nodes=data['anchors']
    source={e['id']:e for e in src['edges']}
    reverse=defaultdict(set)
    for e in data['links']:
        origin=source.pop(e['id'])
        k=e['target']
        a=nodes[k]
        require(e['destination']==a['unit'] and e['kind']==a['kind'] and origin['unit']==e['source'])
        if e['state']=='optical':
            require(origin['reason']=='glyph' and origin['target'] is None)
        else:require(k==ids.key('anchor',origin['target']))
        reverse[k].add(e['id'])
        stats[e['state']]+=1
    for e in data['held']:
        row=source.pop(e['id'])
        require(row['target'] is None and row['reason']==e['reason'])
        stats['withheld']+=1
    require(not source)
    extra=defaultdict(set)
    for d in data['dependencies']:
        if d['status']=='linked':
            extra[d['target']].add(d['id'])
            stats['resolvedMarkers']+=1
        else:require('target' not in d)
    for k,a in nodes.items():
        require(sorted(reverse[k])==sorted(a['usedBy']) and sorted(extra[k])==sorted(a.get('markers',[])))
        require(a['unit'] in units)
    require((stats['single'],stats['ambiguous'],stats['excluded'],stats['recordPairs'])==(80,23,17,355))
    require(stats['located']+stats['optical']==1092 and stats['withheld']==78)
    print('PASS',json.dumps(dict(stats,entities=len(entries),anchors=len(nodes),kinds=len(set(e['kind'] for e in entries.values())),
          markers=len(data['dependencies']),play=0),sort_keys=True))
    print('PASS bidirectional index',ids.IDENTITIES)
if __name__=='__main__':
    try:audit()
    except Exception as e:
        import traceback
        print('STOP',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
