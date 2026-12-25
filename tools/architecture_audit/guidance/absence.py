"""Standalone checkout audit. No builds. No reads of deployment, feed, runtime or player data."""
from post import *
import sys
def check():
    ops=gate()
    allbatches={};deleted={};expected=Counter()
    for f in sorted((base/'4.1').glob('operations*.jsonl'),key=lambda x:x.stat().st_mtime_ns):
        h=pin(f);j=base/('4.1/application-'+h+'.jsonl')
        if not j.exists():continue
        before={x['id']:x['before'] for x in p.read(j) if x.get('state')=='intent'}
        changes=list(p.read(f));assert before=={x['id']:x['before'] for x in changes}
        for x in changes:
            if x['id'] in deleted:assert deleted[x['id']]==x['before']
            deleted[x['id']]=x['after']
        allbatches[f.name]=dict(sha=h,journal=pin(j),count=len(changes))
    assert {k:x['after'] for k,x in ops.items()}==deleted
    prev={x['id']:x for x in p.read(d/'latest-map.jsonl')}
    hold=json.loads((base/'1/scope.json').read_text())['deployment']['held']
    def excluded(s):return s.startswith(('private/architecture-audit/','evidence/production/architecture-audit/','tools/architecture_audit/','private/zerotier44/updates/')) or any(s.startswith('private/zerotier44/'+q+'/') for q in hold if q.startswith('release'))
    prior={m['id']:m for m in p.read(p.entries) if m['root']=='checkout'}
    seen=set();fail=[];eligible={};aliases=[]
    before={x['before']:x['path'] for x in ops.values() if not x['path'].startswith('private/')}
    for m in p.walk():
        k=m['id'];path=m['path'];seen.add(k)
        if excluded(path):expected['excluded']+=1;continue
        if k in ops:
            if not ops[k]['after'] or m['kind']!='file' or m['nlink']!=1 or path.startswith('private/'):
                fail.append([k,'unexpected object']);continue
            data=p.content(m,provenance.audit_policy);h=digest(data)
            if h!=ops[k]['after']:fail.append([k,'wrong digest'])
            expected['edited']+=1;eligible[path]=h;continue
        if k not in prev:
            if m['kind']=='file' and not path.startswith('private/') and path.endswith(('.js','.py','.sh','.cjs','.md','.html','.apk','.zip')) and k not in prior:fail.append([k,'new public input'])
            expected['metadata']+=1;continue
        if path.startswith('private/'):
            if any(m[q]!=prior[k][q] for q in ('ino','ctime_ns','dev','size','nlink')):fail.append([k,'unreviewed private change']);continue
            h=prev[k]['sha256'];expected['unchanged private']+=1
        else:
            h=digest(p.content(m,provenance.audit_policy))
            if h!=prev[k]['sha256']:fail.append([k,'changed public input'])
            expected['public']+=1
        if h in before:aliases.append([k,path,before[h]])
        eligible[path]=h
    for k,x in ops.items():
        if k not in seen:
            if x['after'] is not None:fail.append([k,'missing'])
            expected['absent']+=1
    for k,x in prev.items():
        if k not in ops and k not in seen and not excluded(x['path']):fail.append([k,'unregistered absence'])
    aged=[];roles=Counter()
    parent={r['id']:r['path'] for r in p.read(base/'4.1/operations-packaging.jsonl') if r['path'].endswith('.apk')}
    names={r['sha256']:parent[r['parent']] for r in p.read(base/'1.3/members.jsonl') if r.get('parent') in parent and r['path']=='assets/ANDND-Play.html'}
    extras={x['id']:x for x in p.read(d/'aged-review.jsonl') if x['role']=='unproven' and x['labels'] and x['proof'][0]['h'] not in names}
    for k,x in extras.items():
        if k not in seen:continue
        raw=p.content(prior[k],provenance.audit_policy)
        assert digest(raw)==x['sha256']
        x['proof'][0]['features']['paired']=[raw.index(t) for t in (b'const campaign=CampaignUI(',b'if(!link.linked()){connect(()=>resume(id',b'await link.play(',b'if(!link.linked()){creator.review();return}')]
    for x in p.read(d/'aged-review.jsonl'):
        k=x['id']
        if k not in seen:roles['removed']+=1;continue
        if k in ops:roles['modified by owner batch']+=1;continue
        label=x['role']
        if k in extras:x=extras[k];label='linked launcher variant'
        elif label=='unproven' and x['labels']:
            label='paired client alias';x['linked']=names[x['proof'][0]['h']]
        elif label=='unproven':
            roles['comparison, empty shell or non-game fixture']+=1;continue
        x['role']=label;roles[label]+=1;aged.append(x)
    checks={
    'android/build.sh':['exit 1','apksigner'],
    'android/release.sh':['exit 1','tests/quest-bundle.cjs'],
    'android/publish.py':['Publication held for architecture review.'],
    'campaign/offline/release/unit.cjs':['Desktop selection held for architecture review'],
    'campaign/offline/release/stage.cjs':["if(action!=='check'"],
    'campaign/mapmaking/v2/release/manage.cjs':['function stage(){ throw Error'],
    'game/build.cjs':['function documentFor(){','Packaging held pending'],
    'game/house-offline.js':['try{return await remote()}',"if(command.op!=='resume'||!legacy.has(play))",'if((ready&&command.op==='],
    'game/zero-link44.js':['local.route(request','if(!local)throw', 'return !!local&&'],
    'tests/quest-bundle.cjs':['Gameplay ownership remains unverified.']}
    blocked={}
    for path,markers in checks.items():
        data=current(path)[1]
        assert digest(data)==eligible[path]
        blocked[path]=[data[:data.index(s.encode())].count(b'\n')+1 for s in markers]
    alt=[]
    for name in ('projected-local-v2','projected-travel','projected-drafts','projected-owners','projected-precedent','projected-restore','projected-packaging-v2','projected-controllers','projected-supplement'):
        for x in p.read(base/('4.1/'+name+'.jsonl')):
            existed=x['path'] in eligible
            if existed and eligible[x['path']]==x['before']:alt.append([name,x['path'],'not applied'])
    baseChecks=['3.5/v4/alias-context.jsonl','4.5/aged-review.jsonl','4.5/latest-map.jsonl','4.5/latest-hits.jsonl','4.5/verified-hits.jsonl','4.5/owner-aliases.json']
    path=d/'active-exceptions.jsonl'
    with path.open('w') as out:
        for x in aged:rows(out,x)
    assert all(q[1].startswith('private/work-handoffs/attempts/') for q in aliases)
    assert allbatches['operations-local.jsonl']['journal']=='12a606474eb871f697cd70cad5bcc50657b9f992436f0d06efcc8bd682a7d221'
    from subprocess import run
    originals={q['path']:q for q in p.read(base/'4.1/projected-local-v2.jsonl')}
    v4={q['path']:q for q in p.read(base/'4.1/gameplay-v4.jsonl')}
    suite={}
    for name,b in readseal():
        if name not in originals:continue
        if name in v4:b=cut(b,v4[name])
        actual=current(name)[1]
        assert digest(b)==originals[name]['before'] and digest(actual)==originals[name]['after']
        suite[name]=[b.decode(),actual.decode()]
    assert len(suite)==5
    harness=Path(__file__).with_name('localonly.cjs')
    cases=json.loads(run(['node',str(harness)],input=json.dumps(suite).encode(),capture_output=True,check=True).stdout)
    assert cases==json.loads((base/'4.1/projected-local-v2-proof.json').read_text())['checks']
    anchors={'game/dm-link-ui.js':["!['resume','rules-capability'].includes(request.op)"],'game/session-ui.js':['const playable=id=>!!link.playable?.(id)'],'game/creator-ui.js':['const linked=!!DMConnect.playable?.()'],'tools/handoffs/publish.py':['doc[\'base\']==self.base(t)','live.get(p) in (base.get(p),result.get(p))'],'campaign/session-desktop40.cjs':['function handle(q,graphics','view=session.handle(q.request)'],'campaign/offline/runtime/entry.cjs':['desktop.open({store,preferences}'],'tests/legacy-page.cjs':['Retired client cannot establish gameplay acceptance'],'campaign/session-zero44.cjs':['return update(c.dir,socket,id,q)','playReply(session,id,q)']}
    for path,markers in anchors.items():
        data=current(path)[1];assert digest(data)==eligible[path]
        blocked[path]=[data[:data.index(s.encode())].count(b'\n')+1 for s in markers]
    baseChecks.extend(['4.1/projected-local-v2-proof.json','4.5/local-aliases.json','4.5/travel-aliases.json'])
    assert not fail and not aged and not alt
    report=dict(status='No reachable alternative found within reviewed checkout scope. Coordinator review pending.',absence=True,approval=False,actualDispatch=cases,harness=pin(harness),verification='actual checkout only. No identities or live artifacts opened. Historical corpus by content digest and metadata, release and source changes by fresh read.',batches=allbatches,operations=sum(x['count'] for x in allbatches.values()),unique=len(ops),walked=len(seen),observed=expected,mismatch=fail,aliases=aliases,active=roles,exceptions=pin(d/'active-exceptions.jsonl'),remainingProposals=alt,checks=blocked,inputs={q:pin(base/q) for q in baseChecks},limitations=['Installed, service, feed, active and rollback deployments excluded by scope. No claim of remote absence.','Three exact historical aliases remain in protected handoff attempts. Approval and captured-base checks reject automatic publication against changed files. No stale script selected from current release paths.','Actual 24 dispatch cases isolate functions using synthetic hooks. Existing-reader recovery, provisioning, background sync and Ask DM remain separate. Shared transport and canonical session.handle kept. The projected-ingress candidate was rejected and is not an operation.','Assembly and promotion now refuse, which does not prove gameplay parity. Broken consumers, canonical replacement and backed-up replay remain separate gates.'])
    report['handoff']={'classification':'Historical handoff attempts retained under controlled custody, not publication inputs. No automatic loading or execution found.','aliases':aliases,'selectors':{'tools/handoff.py:127-140':'mine lists lease metadata only. New claims use ledger.take.','tools/handoffs/work.py:74-92,98-130,143-157':'Brief takes metadata, not staged file contents. New lease materializes a fresh random stage. Write conflicts require reconciliation, inputs refresh from current base. Resume requires matching actor, active lease, base and gates.','tools/handoffs/publish.py:22-65,181-193':'Base equality and per-path conflict tests reject stale publication. Explicit inspect/export materializes into separate comparison storage.','tools/local_agents/dispatch.py:91-113,173-201':'Dispatch uses a task-specific Python prompt, authorized claim stage and lease revalidation. No historical stage discovery.'},'limits':'Only approved code aliases and selector logic examined. No protected journals, task bodies or live worker states opened. Manual archive export requires independent review.'}
    meta=json.loads((base/'4.3/handoff-meta.json').read_text())
    assert {r['id'] for r in meta}=={r[0] for r in aliases} and all(r['active']==0 and r['state']==[['accepted',1]] for r in meta)
    report['handoff']['meta']=dict(source='4.3/handoff-meta.json',sha256=pin(base/'4.3/handoff-meta.json'),active=0,accepted=len(meta))
    report['handoff']['pins']={p:eligible[p] for p in ['tools/handoff.py','tools/handoffs/work.py','tools/handoffs/publish.py','tools/local_agents/dispatch.py']}
    report['scope']='Independent review of checkout cleanup only. Intentional isolated, reference and source data preserved. Installed and external copies, active service, rollback and published feed outside this decision. Not gameplay acceptance or replacement authorization.'
    report['automation']={'task':'4.5','repeat':'reconcile fresh paths and final digests after overlapping retirement batches','solution':'join journals, rerun dispatch probes and check source selectors independently','status':'implemented'}
    (d/'absence-guidance.json').write_text(json.dumps(report,indent=1))
    write('4.5','absence.json',report,f"Independent scoped absence check via guidance/absence.py. Verified {len(allbatches)} journals, {report['operations']} operations on {len(ops)} distinct paths. {expected['absent']} absent and {expected['edited']} final contents verified. Zero mismatches. No reachable alternate owner found in reviewed checkout paths. Three old handoff copies belong to accepted units with zero live lease references. They remain isolated behind lease, fresh-input, reconciliation and publication checks. All 24 synthetic dispatch comparisons matched the projected behavior on the actual edited functions. No rebuild, external access, player data, live service or device operations. Active installations, update feed and rollback deployments are outside this checkout verdict. No gameplay readiness claim.")
    print(pin(d/'absence-guidance.json'),report['operations'],len(ops),expected,roles,len(fail),len(aliases),len(alt))
if __name__=='__main__':check()
