"""Non-mutating origin and reactivation review of withheld items. No reads of targets."""
from provenance import *
d=base/'1'
held={r['id']:r for r in read(base/'1.4/structure.jsonl') if r['status']=='protected'}
meta={m['id']:m for m in read(entries) if m['id'] in held}
assert len(meta)==len(held)==578
tails=collections.defaultdict(set)
for k,m in meta.items():
    parts=m['path'].split('/')
    for n in range(2,min(6,len(parts))+1):tails['/'.join(parts[-n:])].add(k)
references=collections.defaultdict(list)
skipped=[]
for m in read(entries):
    p=m['path']
    if p.startswith(('private/','tools/architecture_audit/')) or audit_policy(m)[0]!='approved':continue
    if not p.endswith(('.md','.cjs','.js','.sh','.py','.html','.java','.service')):continue
    try:data=content(m,audit_policy)
    except (OSError,ValueError):skipped.append(m['id']);continue
    for line,b in enumerate(data.splitlines(),1):
        if b'/' not in b:continue
        for raw in re.findall(rb'[a-zA-Z0-9_.:/-]+/[a-zA-Z0-9._-]+',b):
            token=raw.decode().lstrip('./')
            parts=token.split('/')
            for n in range(min(len(parts),6),1,-1):
                tail='/'.join(parts[-n:])
                if tail in tails:
                    for k in tails[tail]:
                        if len(tails[tail])==1 or token==meta[k]['path']:
                            references[k].append(dict(id=m['id'],path=p,line=line,match='exact' if token==meta[k]['path'] else 'suffix only'))
                    break

def role(p,r):
    ext=r['suffix']
    root=r['origin']
    name=p.rsplit('/',1)[-1]
    if p.startswith('draft/from-tmp/') and ext=='none':return 'record','draft/from-tmp/actorcheck/check.py:26 and rendering or Node diagnostic signatures'
    if name in ('cohorts.md','work.md','session40-rulings.md','gallery.md') and root in ('campaigns','mapmaking','room-builder','world74'):return 'review-guidance',{'cohorts.md':'PROJECT_LOG.md:803','work.md':'campaign/mapmaking/v2/review/README.md:11','session40-rulings.md':'evidence/production/20/session40.md:28','gallery.md':'evidence/production/world74/receipt.md:18'}[name]
    if p=='private/campaigns/production-maps/review.html':return 'review-preview','design/production/map-handoff.md:327'
    if p=='private/campaigns/production-maps/intro.andnd':return 'review-data','campaign/dm-crossing.cjs:39'
    if root in ('forge63','interpret68x','import-upgrade','priority-pipeline') and ext=='none':return 'benchmark-material','evidence/production/interpretation68x/maps/receipt.md:20 and import-comparison procedures'
    if ext=='.onnx':return 'model-reader','campaign/mapmaking/source63/{semantic.py:76,readers.py:36,layout.py:33}'
    if name in ('page','pin','url','source','.lock'):return 'record','local artifact, provenance or state marker'
    if root.startswith('world') and '/baseline/' in p:return 'qa-reader',dict(world72='tests/world72-house.cjs:36',world73='tests/world73-party-ui.cjs:86',world74='tests/world74-play-helper.cjs:59',world75='tests/world75-house-worker.cjs:38')[root]
    if root=='campaign-loader66':return 'qa-reader','tests/campaign-loader66.cjs:64'
    if p=='private/android/smoke.html':return 'qa-reader','android/build.sh:18'
    if p.startswith('private/local-agents/paperclip/state/'):return 'agent-store','tools/local_agents/board.sh:14'
    if ext in ('.prior','.service'):return 'held-service','campaign/offline/release/unit.cjs:7'
    if name=='GM.md':return 'play-only','campaign/memory/README.md:7'
    if name in ('progress-usage.md','spell-progress.md') or name.startswith('backlog-priorities-'):return 'admin-record','AGENTS.md administrative work'
    if ext=='.andnd' or ext=='.notes':return 'authored-input','campaign/catalog66/index.cjs:41 and compiler64'
    if ext in ('.tar','.zip'):return 'source-archive','manual extraction or source re-import only, no startup reader established'
    if ext in ('.py','.cjs','.js','.sh'):return 'mixed-script','manual invocation, dynamic module or file selection'
    if ext in ('.html','.fragment'):return 'standalone-preview','manual browser or test selection'
    if ext=='.md' or name in ('rubric','labels','engine','frozen'):return 'possible-instructions','manual authoring, agent or benchmark packet selection'
    if ext in ('.pyc','.onnx'):return 'loader-cache','Python import cache or model runtime'
    if ext in ('.bin','.cache-11','.cache-12','.TAG','.npy'):return 'data-cache','renderer, font or spatial data'
    if name.startswith('SHA256SUMS') or ext in ('.lock','.status','.err','.result','.pin') or 'log' in name.lower() or name in ('pins','checkpoint','.gitignore'):return 'record','diagnostic, coordination or manifest output'
    return 'unknown','no confirmed direct reader'
actions={
 'review-guidance':'Supersede any conflicted default assignment or ruling selector at originating public reference. Keep history and privileged context intact.',
 'review-data':'Retain authoring source behind editor-only decoder, do not feed independent runtime.',
 'review-preview':'Keep manual review isolated from the playable client and installation.',
 'model-reader':'Retain external model and checksum verification. Do not pass generated decisions straight to runtime.',
 'benchmark-material':'Keep outside active prompts until benchmark and frozen-script provenance has independent review.',
 'qa-reader':'Keep isolated prior fixtures for historical comparisons. Require a replacement-only build selector. Do not package test input.',
 'agent-store':'Exclude the installed rehearsal profiles and saved skill packages from active agent selection until reviewed. Preserve provider identity and third-party software.',
 'held-service':'Retain active and rollback unit history. Require independent source validation at next authorized service selection.',
 'play-only':'Preserve player records and dedicated campaign access, exclude from development guidance.',
 'admin-record':'Retain for authorized administrative use only.',
 'authored-input':'Leave authored data intact. Enforce validated data-only decoder and shared engine at import, never copy implementation into release.',
 'source-archive':'Keep outside discovery and promotion. Verify provenance and isolated unpacking before any re-import.',
 'mixed-script':'Keep off script search paths and require explicit reviewed source before invocation.',
 'standalone-preview':'Retire auto-discovery or packaging of previews. Preserve approved art and historical captures.',
 'possible-instructions':'Exclude from default agent examples, active prompts and benchmark packet preparation until reviewed.',
 'loader-cache':'Reject unverified executable cache imports. Keep original dependencies and licensed inputs intact.',
 'data-cache':'No direct execution identified. Preserve the original data and verify producer before reuse.',
 'record':'No execution established. Preserve historical output, avoid reuse as authority.',
 'unknown':'Require producer mapping before reactivation, no automatic discovery.'}
counts=collections.Counter()
residual={r['id']:r for r in read(d/'residual.jsonl')}
stable={x['path']:x['id'] for x in read(entries) if x['root']=='checkout'}
with (d/'bridges.jsonl').open('w') as out:
    for k,r in held.items():
        p=meta[k]['path']
        kind,via=role(p,r)
        confirmed=via.split(':')[0]
        ownerID=stable.get(confirmed)
        counts[kind]+=1
        out.write(row(dict(id=k,category=kind,via=via,sourceID=ownerID,guard=actions[kind],references=references[k],readPolicy=residual[k]['status'] if k in residual else 'metadata only')))
combined=json.loads((base/'1.3/complete.json').read_text())
recovery=json.loads((base/'1.5/recovery.json').read_text())
copies=json.loads((base/'4.1/copies.json').read_text())
assert recovery['verified'] and copies['verified']
save(d/'scope.json',dict(status='partial, coordinator review required',accepted=False,ledger=combined,
    residual=json.loads((d/'residual.json').read_text()),residualDigest=sha((d/'residual.jsonl').read_bytes()),
    gitTrial=dict(source=stable['handoffs/mystic-trial/README.md'],line=31,guard='Historical trial-v1 diff only with allowlisted review, never merge or copy directly. No Git object content inspection.'),
    deployment=json.loads((base/'1.1/deployment.json').read_text()),
    pathProof=json.loads((base/'1.2/proof.json').read_text()),
    recovery=dict(source=len(recovery['items']),sourceSeal=recovery['seal'],nonlive=copies['verifiedFiles'],copiesSeal=copies['seal'],heldMatches=len(copies['records'])-copies['verifiedFiles']),
    protectedReview=dict(total=len(held),roles=counts,withReference=sum(bool(v) for v in references.values()),changedCallerIDs=skipped,
        bridgeDigest=sha((d/'bridges.jsonl').read_bytes()),actions=actions),
    limitations=['No automatic eligibility from metadata. Exact and suffix matches are leads only. Mixed payloads were not opened.',
    'No default deployment selector for private reviewer notes or archived suites established. Conditional activation remains possible.',
    'Missing parser or provenance requires owner review. Never delete an installed game, historical evidence, live service, rollback, key or player record.',
    'New audit outputs and source deltas must be frozen separately before intervention.']))
print(counts,sum(bool(v) for v in references.values()),len(skipped))
