"""Final origin overlay, explicit owner checks for remaining mixed inputs."""
from closing import *
safe=set('campaign/compiler64/alternate.notes campaign/compiler64/control.notes tests/fixtures/gameplay67/reed.notes campaign/character-build/classes/expected.csv design/production/spells-redistribution-r4.csv design/production/spells-rolling.csv'.split())
def audit_policy(m):
    status,why=final_policy(m)
    if status!='unresolved':return status,why
    p=m['path']
    if p in safe:return 'approved','compiler or schedule input'
    if re.fullmatch(r'private/zerotier44/release\d+[a-z]?/(?:campaign/(?:encounter-policies|spell-build/integration/roster)\.json|android/AndroidManifest\.xml|game/Cinzel-OFL\.txt)',p):return 'approved','staged public rules or notice'
    if re.fullmatch(r'private/work-handoffs/attempts/[a-f0-9]{32}/(?:campaign|game|android|tests|design|evidence)/[\w./-]+\.(?:csv|service|svg|sha256)',p):return 'approved','attempt source or proof'
    if p=='private/death-house-playthrough/r1/1.3/android/fixture.apk':return 'approved','Android test fixture'
    if p.startswith('private/'):
        if '/blobs/' in p or '/backups/' in p:return 'protected','reactivatable handoff blob, mixed approval'
        if p.startswith('private/zerotier44/'):return 'protected','service state or enrollment'
        if p.startswith('private/death-house-playthrough/'):return 'protected','QA device or mixed journal'
        if p.startswith(('private/chatgpt47/','private/dm-usage/','private/delivery/','private/player-content/','private/recovery-','private/overnight/','private/local-first/')):return 'protected','provider, live or recovery records'
        if p.endswith(('.md','.py','.cjs','.js','.sh','.html','.notes','.andnd','.service','.prior','.pyc','.gz','.zip','.apk')):return 'unresolved','private implementation, template or package'
        if p.endswith(('.json','.labels','.tsv','.sha','.sha256','.mtl','.svg','.obj','.rgba','.txt')):return 'protected','mixed authoring, rules or generated material'
        return 'unresolved','untyped private input'
    if p.startswith('.codex-attachments/'):return 'protected','attachment, unrelated content possible'
    if p.endswith(('.log','.err')):return 'protected','historical output, possible mixed diagnostics'
    if p.endswith(('.andnd','.css','.sha256','.txt','.png','.snapshot')):return 'approved','public export, proof or fixture'
    return 'unresolved','unknown public artifact or cache'
origin={
 'work-handoffs':'tools/handoffs/files.py capture -> token -> export or publish, backup.py restores stores',
 'local-agents':'tools/local_agents/bench.py and bench2.py, local jobs or request caches',
 'room-builder':'campaign/room-den.cjs and room compiler inputs, authored geometry and design reviews',
 'mapmaking':'campaign/mapmaking/v2/index.cjs and autonomous63/cache.cjs, reference and survey products',
 'campaigns':'campaign/room-package37.cjs, dm-house-sources43.cjs, conversion/compile.py, private authoring',
 'world72':'campaign/world72/reconstruct.cjs environment inputs and compiler output',
 'forge63':'forge63 acceptance and site exam, review against design/production',
 'import-upgrade':'tests/scorejoinr.py and import pipeline test inputs',
 'priority-pipeline':'campaign/exceptions71/{resolution,coverage}.py review and coverage',
 'floor-coverage':'campaign/mapmaking/v2/floor-audit.cjs produces room comparisons',
 'interpret68x':'text and geometry score trace products, review against published score suite',
 'zerotier44':'android/publish.py and campaign/session-zero44.cjs, hold identity, active service, last rollback and feed',
 'android':'android/build.sh and release.sh generated assets or historical build records',
 'death-house-playthrough':'tests/world75-house-fixture.cjs archived journal consumer, excluded',
 'chatgpt47':'campaign/chatgpt47.cjs provider stores prohibited',
 'world75':'tests/world75-journey.cjs archived results or test report',
 'world74':'tests/world74-play-helper.cjs archived gameplay and fixture baselines',
 'world73':'world73 tests and prior service definition',
 'campaign-runtime64':'tools/campaign64, authored notes, operator inputs and reports',
 'dm-usage':'provider usage excluded','player-content':'player or licensed sources excluded',
 'delivery':'distribution state excluded'}
def generate():
    prior=base/'1.4'
    sources={}
    mrows=list(read(entries))
    blobnames={m['path'].rsplit('/',1)[1]:m for m in mrows if m['kind']=='file' and m['path'].startswith('private/work-handoffs/blobs/')}
    matches=collections.defaultdict(list)
    for m in mrows:
        if m['kind']!='file':continue
        p=m['path']
        status,why=final_policy(m)
        if status!='approved' or not (why in ('project source','handoff source copy','handoff source data','public evidence')):continue
        try:data=content(m,final_policy)
        except (ValueError,OSError):continue
        for mode in set([stat.S_IMODE(m['mode']),0o644,0o600,0o755,0o700]):
            token=sha(mode.to_bytes(2,'big')+data)
            if token in blobnames and blobnames[token]['size']==len(data)+2:matches[blobnames[token]['id']].append(m['id'])
        if p.startswith('private/'):continue
        for hit in re.findall(rb'private/[a-zA-Z0-9_./-]+\.(?:cjs|py|js|sh)\b',data):sources.setdefault(hit.decode(),p)
    groups=collections.Counter()
    counts=collections.Counter()
    with (base/'1.3/provenance.jsonl').open('w') as out,(prior/'provenance.jsonl').open('w') as f:
        for m in mrows:
            if final_policy(m)[0]!='unresolved':continue
            p=m['path']
            status,why=audit_policy(m)
            owner=p.split('/')[1] if p.startswith('private/') else p.split('/')[0]
            consumer=origin.get(owner,'public '+owner if not p.startswith('private/') else 'owner required for '+owner)
            if p in sources:consumer=sources[p]
            ext=Path(p).suffix or 'none'
            record=dict(id=m['id'],path=p,status=status,reason=why,origin=owner,consumer=consumer,suffix=ext)
            if m['id'] in matches:record.update(knownTokenOrigins=matches[m['id']],reason='reactivatable handoff, known token lineage only')
            if p in sources:record['explicitReference']=True
            counts[status]+=1
            groups[status,record['reason'],owner,ext]+=1
            f.write(row(record))
            if status=='approved':
                reader.budget=[512*1024**2]
                reader.inspect(dict(id=m['id'],path=p,parent=None,origin=why),content(m,audit_policy),out)
    save(prior/'origins.json',dict(total=sum(counts.values()),counts=counts,knownTokens=len(matches),tokens=len(blobnames),groups=[dict(status=k[0],reason=k[1],owner=k[2],suffix=k[3],count=n) for k,n in sorted(groups.items())],
      next='Mixed author scripts need approved public equivalence or owner provenance. Preserve raw logs, coordination state and historical evidence. Quarantine incompatible restore selectors before any reactivation.'))
    print(counts,len(matches),len(blobnames))
if __name__=='__main__':generate()
