"""Join independent challenge receipts without asserting that an unknown passes."""
from publish_results import *
def run():
    pins={};counts=collections.Counter();dec=base/'3.5/decisions.jsonl'
    def ref(f):
        if f not in pins:pins[f]=pin(base/f)
        return base/f
    def load(f):return json.loads(ref(f).read_text())
    def read(f):return p.read(ref(f))
    def note(group,key,source,rule,mismatch,decision,action,impact,**evidence):
        counts[group]+=1
        rows(dst,dict(group=group,key=key,scope=source,rule=rule,mismatch=mismatch,disposition=decision,action=action,impactAndBreakage=impact,recurrence=source,reviewer='guidance76 grouped audit, coordinator pending',approved=False,evidence=evidence))
    scope=load('1/scope.json');assert scope['accepted']
    two=load('2/rules-and-owners.json')
    assert all(pin(base/f)==h for f,h in two['pins'].items())
    pins.update(two['pins'])
    ops={}
    for f in ('4.1/gameplay-v4.jsonl','4.1/guidance-active.jsonl'):
        for x in read(f):
            assert x['path'] not in ops
            ops[x['path']]=(f,x)
    proof=load('4.1/gameplay-v4-proof.json')
    assert pins['4.1/gameplay-v4.jsonl']==proof['sha256']=='fc1274918f81647ea8e125636c830d4922c50cb266626a63854d196aa816be45'
    ref('4.1/guidance-active-proof.json')
    whole={x['before'] for f,x in ops.values() if x['kind']=='whole'}
    states={};index=collections.Counter()
    for stem in ('classification','supplement','builds','provenance','structure'):
        for x in read('1.4/'+stem+'.jsonl'):states[x['id']]=({'parsed':'structural','protected':'protected'}.get(x['status'],'limited') if stem=='structure' else x['status'])
    for x in read('1.2/entries.jsonl'):index[states[x['id']]]+=1
    assert index==scope['ledger']['final_counts']
    with dec.open('w') as dst:
        for k,n in index.items():
            note('inventory',k,'1.2/entries.jsonl by id, final status from 1.4 classification → supplement → builds → provenance → structure','8,22', 'membership only','preserve outside individually pinned findings','compare identity and recovery before any action','unreviewed file or private data loss',count=n)
        for q in two['ruleJoins']:
            note('rule',q['rule'],'2/rules-and-owners.json ruleJoins',q['rule'],q['counterexample'],'open applicability except observed cases',q['required'],'waiver by untested branch',tests=q['challenge'],line=q['line'])
        for route,issue in two['routes'].items():
            note('owner',route,'2.4/authority.json routes','3,5,6,7,8,17',issue,'split authoring, restore, display and gameplay','trace same command and saved actor through both owners','loss or duplicate effects')
        for key,chain in two['forward'].items():
            note('generation',key,'2.5/producers.json routes','22,32,34','regeneration or stale acceptance possible','hold until gate verified','verify clean provenance, warm restore and negative control','reintroduces old owner',chain=chain)
        totals=collections.defaultdict(collections.Counter)
        for i,x in enumerate(read('2/challenges.jsonl'),1):
            totals[x['prefix']].update(x['coverage'])
            op=ops.get(x['path'])
            target=op and op[1]['before']==x['sha256']
            note('unit',x['prefix']+x['unit'],'2/challenges.jsonl:'+str(i),'2/rules-and-owners.json methods and family',x['coverage']['gaps'],'scoped spans only' if target else 'open semantic ownership',x['question'],'dynamic or generated owner may bypass check',path=x['path'],coverage=x['coverage'],ledger=op[0] if target else None)
        for f,x in ops.values():
            note('exact',x['id'],f,x.get('rule',x.get('rules')),x['group'],'propose only pinned ranges','verify all consumers and replay. Preserve '+str(x['preserve']),x.get('risk',x.get('expected')),path=x['path'],ranges=x['ranges'],callers=x['callers'],before=x['before'])
        for stem in ('guidance-proposals','guidance-context'):
            f='3.5/'+stem+'.jsonl'
            for i,x in enumerate(read(f),1):
                op=ops.get(x['path'])
                note(stem,i,f+':'+str(i),x.get('rules',['3','32','34']),x.get('basis',x.get('kind')),x['recommendation'],x.get('action',x.get('next')),'retain factual proof. Block misleading completion or obsolete execution',path=x['path'],lines=x.get('lines',[x.get('line')]),scopeOnly=op[0] if op else None)
        residual={x['id'] for x in read('1/residual.jsonl')}
        qa=dict(zip('7097af3 893a8e6 4cdb845 8765f6c 07ab017 f2bdeb4'.split(),['android/build.sh:18,29-30 smoke only','tests/campaign-loader66.cjs:64-65,74,95 upgrade','tests/world72-game.cjs:46 and world72-house.cjs:36','tests/world73-party-pins.cjs:14 and world73-party-ui.cjs:86','tests/world74-play-helper.cjs:59','tests/world75-house-worker.cjs:38-44 HTML and worker']))
        for x in read('1/bridges.jsonl'):
            k=x['id'];kind=x['category']
            if kind=='mixed-script' and k not in residual:kind='protected-script'
            hint=qa[k[:7]] if kind=='qa-reader' else 'No direct public selector. Geometry sources.cjs:25 and review/source/index.cjs:28,31 read static image only' if kind=='protected-script' else x['via']
            note('bridge-'+kind,k,'1/bridges.jsonl','8,22,32,34',hint,'retain protected, no gameplay or approval authority',x['guard'],'prior reader can mask release differences',references=x['references'])
        exp=load('3.1/expected.json'); groups=load('3.1/groups.json')['groups'];actions=load('3.2/actions.json');comparison=load('3.2/comparison.json')
        ids={x['id']:x for x in actions['census']}
        assert sorted(ids)==sorted(x['id'] for v in groups.values() for x in v)==sorted(x['id'] for x in comparison['results'])
        for x in comparison['results']:
            key=x['id'];disp=x['disposition']
            nextcheck='Optional alignment derivation game/creator-rules.js:21,58-60. Keep value as input.' if disp.startswith('presentation') else 'Trace same grant, trigger, cost, target, effect, persisted state and both seats before acceptance'
            note('action',key,'3.1/groups.json → 3.2/actions.json census → 3.2/comparison.json results','3,6,16,17,30',disp,'confirmed loss' if disp.startswith('verified') else 'presentation only' if disp.startswith('presentation') else 'hold parity',nextcheck,'loss of earned capability or invalid grant',detail=x)
        for field in ('menus','controls','linked'):
            for i,x in enumerate(actions[field]):
                note(field,i,'3.2/actions.json '+field,'3,5,6,17','ending and resolution required' if field=='linked' else x.get('missing','menu presence does not prove effect'),'retain pending-decision guard, challenge completion lock' if field=='linked' else 'scope to observed fixture','compare reverse, restored action and opposite seat','lost return or actor capability',case=x)
        journey=load('3.3/journey.json')
        for run in journey['runs']:
            for step in run['steps']:
                assert pin(base/'3.3'/step['file'])==step['sha256']
            note('journey',run['width'],'3.3/journey.json runs','5,8,29,30','single blit at adjacent crossing lacks equal-distance proof','preserve stop and resume observation','time equal-length walks and unresolved exit on actual client','instant crossing or locked exit',stopped=run['stopped'],resume=run['resumeIdentical'])
        for f in ('3.4/workflow.json','3.4/controls.json'):
            for i,x in enumerate(load(f)['checks']):
                note('workflow',f+str(i),f,'22,28,29,32,34',x['test'],'guard gap' if x['mismatch'] else 'bounded observation','test same predicate at final promotion with mocked sink','partial proof may pass early check. No final bypass inferred',check=x)
        ref('3.5/copy-proof.json')
        for x in read('3.5/copy-review.jsonl'):
            if x['eligible']:assert x['proof'] and all(t['sha256'] in whole for t in x['proof'])
            note('copy',x['id'],'3.5/copy-review.jsonl','8,22,32',x['kind'],'inactive proposal' if x['eligible'] else 'exclude','verify inert restore and destination identity','reactivation by historical install, cache or stage reuse')
        choice={}
        for stem in ('retirement','extra','retained'):
            for x in load('3.5/v4/'+stem+'.json'):
                assert x['id'] not in choice
                choice[x['id']]=stem
        assert len(choice)==2780
        ref('3.5/v4/alias-families.json')
        for x in read('3.5/v4/alias-context.jsonl'):
            outcome=choice[x['id']] if x['context']=='inherited-desktop' else x['decision']
            note('alias',x['id'],'3.5/v4/alias-context.jsonl','8,22,32',x['source'],outcome,'check '+x['producer']+' before any reactivation','avoid rebuilding inactive code or losing historic data',callers=x['callers'])
    ref('3.5/decisions.jsonl')
    ref('2.5/origins.jsonl');ref('2.5/writers.jsonl');ref('2.2/references.jsonl')
    blocks=proof['blockedDependencies']+[load('4.1/recovery-v4.json')['scope']]
    assert sum(1 for x in read('4.1/operations.jsonl'))==3311 and pins['4.1/operations.jsonl']=='a7868ce852cacc759e9276bafa0ecc87eea9c06731908d5f5148d9a9713e4c6d'
    ref('4.1/projected-supplement.jsonl');blocks.append('Projected V4 supplement excluded, separate follow-up and dry run required.')
    result=dict(approved=False,status='candidate. No unknown passes. 4.4 must fail closed on broken dependencies',counts=counts,physical=index,coverageByOverlay=totals,childJoin='1.2 id → final 1.4 status. 2.5 origins by id and parent retained unless specifically scoped. 2.3 prefix + unit decision covers every child symbol, edge, region and gap by default. Exact proposals override only their identified bytes. Overlapping sets not additive.',comparisons=comparison['counts'],open=[*exp['limits'],*actions['limits'],*two['gaps'],'Verify independent approval of every operation, active destination exclusions and seal before removal. No gameplay or build authority.'],blockers=blocks,pins=pins)
    summary=f"Prepared by guidance76 via guidance/decisions.py. {sum(counts.values())} grouped decisions. {counts['unit']} overlapping code units, {counts['action']} action identities, one confirmed loss. Both widths sampled, equal-distance evidence open. {counts['exact']} source proposals. Recovery, signing and verification dependencies block operational reuse. No removal authorization. Decision digest {pins['3.5/decisions.jsonl']}."
    rec=Path('evidence/production/architecture-audit/3.5');rec.mkdir(exist_ok=True)
    (rec/'receipt.md').write_text('# 3.5 · Independent challenge candidate\n\n'+summary+' Coordinator review pending. Token measurements unavailable.\n')
    write('3','findings.json',result,summary)
    print(pin(base/'3/findings.json'),sum(counts.values()))
if __name__=='__main__':run()
