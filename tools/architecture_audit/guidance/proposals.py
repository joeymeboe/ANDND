"""Propose in-memory line edits. Never write source or mark findings approved."""
from publish_results import *
import difflib,tempfile,subprocess
out35=base/'3.5'; out41=base/'4.1'
for d in (out35,out41):d.mkdir(exist_ok=True)
def propose():
    cases=json.loads((out/'cases.json').read_text())
    refs=collections.defaultdict(list);links=collections.defaultdict(list);writers=collections.defaultdict(list)
    for r in p.read(out/'references.jsonl'):refs[r['path']].append(r)
    authority=json.loads((base/'2.4/authority.json').read_text())
    for r in authority['review']:links[r['path']].append(r['group'])
    for r in p.read(out25/'writers.jsonl'):
        if r['path']:writers[r['path'],r['line']].append(r['source'])
    grouped=collections.defaultdict(list)
    scopes={'tests/quest-bundle.cjs':'bundle','tools/handoffs/queue.py':'import','tools/handoffs/work.py':'submitted','tools/handoffs/publish.py':'submitted','android/release.sh':'shell','android/publish.py':'publisher'}
    probes=json.loads((base/'3.4/workflow.json').read_text())['checks']
    with (out35/'guidance-proposals.jsonl').open('w') as dest:
        for r in cases:
            path=r['path'];n=r['line']
            assert digest(Path(path).read_bytes())==r['sha256'],path
            grouped[path].append(r)
            verdict='unresolved'
            if r['kind']=='history' or path in ('AGENTS.md','PROJECT_LOG.md','tests/remaining-trees.py','tests/production-trees.py','tests/overnight-packs-retention.cjs'):verdict='keep with evidence'
            elif path.endswith('.md') and r['kind']=='instruct':verdict='retire active guidance'
            elif path in links:verdict='refer to code owner'
            elif path in scopes:verdict='preserve general check, retire broader inference'
            rows(dest,{**r,'recommendation':verdict,'references':[x['group'] for x in refs[path] if n in x['lines']],'codeGroups':links[path],'writers':writers[path,n],'probes':[i for i,q in enumerate(probes) if scopes.get(path,'!') in q['scope']],'dependencies':['2.2','2.3','2.4','2.5','3.4'],'reviewer':'coordinator pending'})
    extra=[]
    for path,rr in refs.items():
        covered={r['line'] for r in grouped.get(path,[])}
        for r in rr:
            missing=sorted(set(r['lines'])-covered)
            if missing:extra.append(dict(**{**r,'lines':missing},next='check source, scope and actual consumer. Keep factual history.'))
    with (out35/'guidance-unresolved.jsonl').open('w') as f:
        for r in extra:rows(f,r)
    # Exact replacement lists, never search-and-replace through historical receipts.
    edits=collections.defaultdict(list)
    def edit(path,a,b,text):
        edits[path].append((a,b,text))
    def note(path,reason):
        link=os.path.relpath('design/production/architecture-audit.md',Path(path).parent)
        edit(path,2,1,'\n> **Superseded for implementation and approval.** '+reason+' Follow the [current architecture audit]('+link+'). Preserve historical observations and save compatibility.\n')
    reasons={
    'desktop':'The desktop test injected a separate panel and gameplay runtime. A phone-width capture of that panel cannot verify the packaged game.',
    'legacy':'This record describes an earlier demo. Its commands, panels and rules must stay outside active gameplay and acceptance.',
    'party':'The checks covered selected actions. They did not prove that every earned ability remained usable through one rules owner.',
    'travel':'The earlier test required a resolved ending, projected a subset of powers and omitted return travel. Verify lawful crossings in both directions independently of story completion.',
    'catalog':'A data-only manifest does not establish shared gameplay. No adventure may choose a separate rules owner.',
    'field':'The pilot used an independent host and limited party. Retain grant checks and existing data without reactivating pilot gameplay.'}
    for reason,paths in {
      'desktop':'design/production/campaign-runtime64.md evidence/production/campaign-runtime64/receipt.md evidence/production/campaign-runtime64/client/receipt.md',
      'legacy':'game/BUILD.md design/npc-agency-brain-tree.md design/campaign-engine-brain-tree.md design/exploration-brain-tree.md design/encounters-brain-tree.md design/characters-brain-tree.md',
      'party':'design/production/world73.md evidence/production/world73/party/receipt.md evidence/production/world73/receipt.md',
      'travel':'design/production/world75.md design/production/post-house-travel.md evidence/production/world75/party/receipt.md evidence/production/world75/receipt.md',
      'catalog':'design/production/campaign-loader66.md design/production/expedition65.md evidence/production/campaign-loader66/receipt.md design/production/world74.md',
      'field':'campaign/content-packs/OPERATIONS.md'}.items():
        for path in paths.split():note(path,reasons[reason])
    edit('tools/campaign64/README.md',1,21,'# Historical desktop experiment\n\n'+reasons['desktop']+' Use the [current audit](../../design/production/architecture-audit.md). Preserve existing trial saves and original data.\n')
    edit('campaign/content-packs/OPERATIONS.md',6,7,'2. Keep the existing approved sets and separate grant history available for recovery. Never enroll a phone with a test identity. Hold activation until the shared game reads approved data and verifies the exact set before switching.\n')
    path='campaign/catalog66/README.md'
    note(path,reasons['catalog'])
    edit(path,7,17,'The earlier manifest selected a separate gameplay reader. Its selector survives only as migration evidence. Keep disposable content outside the production catalog.\n')
    edit(path,25,27,'Require a reviewed data-only addition and the same action, movement, scene and inventory owners as every other campaign. Verify offline operation, prior saves, drafts, camera, bookmarks, server sync and recovery. Keep compatible data for previous revisions. Preserve existing keys and IDs. Hold publication pending the shared release decision.\n')
    edit(path,31,31,Path(path).read_text().splitlines()[30].split('. ',1)[1]+'\n')
    for path,ns in [('ROADMAP.md',[139,337]),('TODO.md',[15,212])]:
        for n in ns:edit(path,n,n,Path(path).read_text().splitlines(keepends=True)[n-1].replace('[x]','[ ]',1))
    for n,key in [(16,'catalog'),(213,'travel')]:
        path='TODO.md'
        prior=Path(path).read_text().splitlines(keepends=True)[n-1]
        edit(path,n,n,'  **Reopened for architecture review.** '+reasons[key]+' Historical results follow. '+prior.strip()+'\n')
    path='design/production/README.md'
    edit(path,5,5,'**Travel review open** · [Upgrade 11](world75.md) · [Historical evidence](../../evidence/production/world75/receipt.md). '+reasons['travel']+'\n')
    path='design/production/world75.md'
    edit(path,7,7,Path(path).read_text().splitlines(keepends=True)[6].replace('This is the authoritative implementation record for the requested journey. Reuse','The prior experiment used'))
    edit('tests/quest-bundle.cjs',44,44,"console.log('PASS selected bundle markers, storage references and retired-name checks. Gameplay ownership remains unverified.');\n")
    from ranges import scope
    scope(edits,edit,note,reasons)
    recovery=json.loads((base/"1.5/recovery.json").read_text())
    backups={r["path"]:r for r in recovery["items"]}
    # Check targeted edits against isolated copies using exact hunk matching.
    parts=[];manifest=[]
    with tempfile.TemporaryDirectory() as d:
        for path,changes in sorted(edits.items()):
            m,data=current(path);src=data.decode().splitlines(keepends=True);buf=src.copy()
            assert path!='AGENTS.md' and m['nlink']==1 and not path.startswith('private/')
            for a,b,repl in sorted(changes,reverse=True):
                assert 1<=a<=b+1<=len(src)+1
                buf[a-1:b]=[repl]
            result=''.join(buf).encode()
            assert data!=result,path
            assert backups[path]['sha256']==digest(data),path
            if path.endswith('.py'):compile(result,path,'exec')
            if path.endswith('.sh'):subprocess.run(['bash','-n'],input=result,check=True)
            if path.endswith('.cjs'):subprocess.run(['node','--check'],input=result,check=True)
            part=''.join(difflib.unified_diff(src,result.decode().splitlines(keepends=True),fromfile='a/'+path,tofile='b/'+path))
            parts.append(part)
            target=Path(d)/path;target.parent.mkdir(exist_ok=True,parents=True);target.write_bytes(data)
            manifest.append(dict(backup=backups[path],path=path,id=m['id'],dev=m['dev'],ino=m['ino'],before=digest(data),after=digest(result),ranges=[[a,b] for a,b,_ in changes],findingIds=[r['id'] for r in grouped.get(path,[])],approval=False,retained='all other source lines. Original records remain in recovery copy',risk='reopen schedule and dependent checks. Verify links and reviewer approval before promotion'))
        patch=''.join(parts)
        subprocess.run(['patch','--batch','-F0','-p1'],input=patch.encode(),cwd=d,check=True,capture_output=True)
        assert all(pin(Path(d)/r['path'])==r['after'] for r in manifest)
    (out41/'guidance.patch').write_text(patch)
    (out41/'guidance.json').write_text(json.dumps(dict(recoverySeal=recovery["seal"],proposed=manifest,dryRun=True,approved=False,patchSha256=digest(patch.encode()),gaps=['Review linked records without line findings individually. No removal authority.','Banner-only proposals preserve history. Still require exclusion from active retrieval and stale completion imports.','Overlapping code, active hooks and tests remain blocked on owner review.']),indent=1))
    print(len(cases),len(extra),len(manifest))
if __name__=='__main__':propose()
