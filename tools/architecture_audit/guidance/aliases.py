"""Review every registered alias and variant, without modifying or executing candidates."""
from publish_results import *
import decode
d=base/'3.5/v4'
def run():
    op={r['path']:r for r in p.read(base/'4.1/gameplay-v4.jsonl')}
    guidance={r['path']:r for r in p.read(base/'4.1/guidance-active.jsonl')}
    inputs={path:decode.retrieve(r['id']) for path,r in op.items()}
    aliases=list(p.read(d/'alias-review.jsonl'))
    paths={r['path'] for r in aliases}
    incoming=collections.defaultdict(set)
    for r in p.read(base/'2.3/imports.jsonl'):
        for target in r['candidates']:
            if target in paths:incoming[target].add(r['path'])
    snapshots={}; groups=collections.Counter(); confirmed=[]; partial=[]
    stage='campaign/offline/release/stage.cjs:49–64, campaign/mapmaking/v2/release/manage.cjs:105–130'
    contexts={'held-stage':'tools/handoffs/work.py:145–175, publish.py:13–32 restores pinned inputs, no approval inherited','held-deployment':'deployment or rollback, no operation','held-historical-builder':'preserved build stage may invoke local release.sh or push.py, block promotion','copy-review':'already checked by copy_review.py','inherited-desktop':stage}
    with (d/'alias-context.jsonl').open('w') as dest:
        for r in aliases:
            k=r['id'];path=r['path'];ctx=r['context']
            assert len(r['source'])==1
            match,src=r['source'][0];x=op.get(src,guidance.get(src))
            assert x and (match!='exact' or r['sha256']==x['before'])
            prod=contexts.get(ctx,'archive restore' if path.endswith('.zip') else 'draft builder' if path.startswith('draft/') else 'historical proof stage')
            if ctx in ['copy-review','held-stage','held-historical-builder','held-deployment']:
                status=ctx; spans=[]
            else:
                data=decode.retrieve(k);assert digest(data)==r['sha256']
                info=(src,r['sha256'])
                if info not in snapshots:
                    spans=[]
                    for e in x['ranges']:
                        piece=inputs[src][e['start']:e['end']]
                        assert digest(piece)==e['sha256']
                        if match=='exact' or (len(piece) and data.count(piece)==1):
                            a=e['start'] if match=='exact' else data.index(piece);assert piece==data[a:a+len(piece)];spans.append(dict(start=a,end=a+len(piece),unit='byte',sha256=e['sha256'],symbol=e['symbol']))
                    hooks=[]
                    if src.endswith(('build.cjs','session-zero44.cjs','session-ui.js','main.js')):
                        for n,line in enumerate(data.splitlines(),1):
                            terms=[term for term in ('content-packs/play','content-play','area-play','area-store','area-ui','LocalAdventure','expedition65','WolfDuel','bell-quest','wolf-duel','trials','pack-adventure','campaign-catalog','outside-client','writeFileSync','open-field','campaign-data') if term.encode() in line]
                            if terms:hooks.append([n,terms])
                    snapshots[info]=dict(spans=spans,hooks=hooks,sha256=r['sha256'],source=src,kind=match,total=len(x['ranges']))
                spans=snapshots[info]['spans']
                if ctx!='inherited-desktop':
                    status='preserve ZIP, exclude old source reimport' if path.endswith('.zip') else 'independent draft compiler' if path.startswith('draft/') else 'archival implementation, exclude executable reuse'
                else:
                    m=decode.inputs[k];assert m['nlink']==1 and re.fullmatch('private/zerotier44/release[0-9]+[a-z]?/'+re.escape(src),path)
                    assert not re.match('private/zerotier44/release(153a|146a)/',path)
                    unit=dict(id=k,path=path,before=r['sha256'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,source=src,kind=x['kind'],ranges=spans,eligible=False,approval=False)
                    if match=='exact' and x['kind']=='whole':
                        assert len(spans)==1 and spans[0]['end']==len(data)
                        status='exact whole demo, seal separately';confirmed.append(unit)
                    elif match=='exact':
                        assert len(spans)==len(x['ranges'])
                        status='exact mixed, preserve non-target bytes';partial.append(unit)
                    elif spans:status='variant with changed context, no automated edit'
                    else:status='variant without a unique exact target, review semantics'
            groups[status]+=1
            rows(dest,dict(**r,producer=prod,callers=sorted(incoming[path]),decision=status,signatures=len(spans),reviewOnly=True))
    (d/'confirmed-inactive.json').write_text(json.dumps(confirmed))
    (d/'mixed-inactive.json').write_text(json.dumps(partial))
    (d/'alias-families.json').write_text(json.dumps(dict(counts=groups,families=list(snapshots.values())),indent=1))
    print(groups,len(snapshots))
if __name__=='__main__':run()
