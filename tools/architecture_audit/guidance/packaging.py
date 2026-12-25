"""Generate byte-range proposals only. Never invoke any game/release script."""
from recheck import *
import difflib,subprocess,ast
P=base/'4.1'
def propose():
    backup={m['path']:m for m in json.loads((base/'1.5/recovery.json').read_text())['items']}
    prior={x['path']:x for x in p.read(P/'operations.jsonl')}
    edits=collections.defaultdict(list)
    stop='Packaging held pending shared gameplay and recovery review.'
    shell='echo "'+stop+'" >&2; exit 1'
    js="throw Error('"+stop+"');"
    def add(path,a,b,out,why):
        edits[path].append((a,b,out,why))
    for folder in ('','draft/rebuild/','draft/rebuild02/'):
        add(folder+'android/build.sh',12,20 if folder!='draft/rebuild/' else 18,shell,'Root and smoke HTML selection reaches signing before the late publish guard. Remove all asset selections, preserve identity and verification code.')
    add('android/release.sh',16,16,shell,'Release entry invokes generated build and dry-run signing.')
    add('draft/rebuild02/android/release.sh',14,14,shell,'Legacy launcher can redirect to private or public signer before final refusal.')
    add('draft/rebuild02/android/release.sh',17,21,shell,'Remove private or public draft signer redirection, keep tests.')
    add('game/build.cjs',26,26,'  '+js,'Block exported assembly of partial app, including all preview switches.')
    add('game/build.cjs',32,32,"  "+js,'Catalog selector lost its data source and can falsely report success.')
    add('game/build.cjs',23,24,'// Retain shared asset helpers and module lists for review. No alternate client edition is available.','Retire preview and legacy test assembly advice.')
    add('game/build.cjs',28,29,'// Preserve catalog input validation. The old selector did not consume the supplied catalog.','Prevent false claims of same-path catalog exercise.')
    add('game/build.cjs',34,36,coalesce('function documentFor(){','  '+js,'  const release=true,expanded=true,withClasses=true;'),'Remove boolean alternate fixture selection at source. Preserve the release module assembly specification, without callable export.')
    add('game/build.cjs',52,52,'  const scripts=modules.map(clientScript);','Remove orphaned campaign-data injection selector. No data module is registered in current module list.')
    add('game/build.cjs',60,64,'if(require.main===module)'+js,'Remove direct writer of unverified HTML.')
    for folder,last in [('draft/rebuild/',25),('draft/rebuild02/',27)]:
        add(folder+'game/build.cjs',last-3,last,coalesce('}',js),'Remove independent demo document writer and invocation, preserve art processing and historic source facts.')
        add(folder+'game/BUILD.md',6,7,'2. Retain the original assets for historical comparison. Demo assembly and signing are retired.','Legacy rebuild and packaging recipe.')
        add(folder+'android/README.md',9,11,'This historical demo is retired. Keep the signing identity private.','Legacy direct signing instructions.')
    add('draft/rebuild02/game/BUILD.md',11,11,'This draft is excluded from release.','Historical release instruction.')
    add('draft/rebuild02/android/README.md',21,23,'This historic delivery procedure is retired. Do not pair or submit a draft.','Legacy KDE pairing and release instructions.')
    add('draft/rebuild02/android/README.md',24,24,current('draft/rebuild02/android/README.md')[1].decode().splitlines()[23].replace('4. ','Historical receipt meaning — ',1),'Keep factual receipt semantics.')
    add('draft/rebuild02/Demo.md',3,12,'Historical 0.2 demo. The Android installation and update instructions for this prototype are retired.','Direct legacy setup and update instructions.')
    add('draft/rebuild/Demo.md',3,5,'Historical 0.1 demo. Its separate browser and Android editions are retired. The concept gallery is static.','Legacy launch and install instructions.')
    add('android/README.md',15,17,'Local packaging is held during the [architecture audit](../design/production/architecture-audit.md). Preserve the configured SDK and existing signing identity.','Direct stale build recipe.')
    add('android/README.md',27,27,current('android/README.md')[1].decode().splitlines()[26].replace('For gameplay changes, stage the matching reader before releasing','After architecture approval, verify the matching reader before releasing'),'Avoid inherited desktop selector before approval.')
    add('campaign/mapmaking/v2/release/manage.cjs',105,133,'function stage(){ '+js+' }','Copies full old staged owner with no shared-engine proof, overlays optional root HTML. Leave catalog status, edits and rollback alone.')
    add('campaign/offline/release/stage.cjs',175,176,"  if(action!=='check'||rest.length||!from||!to||from===to)throw Error('Only read-only comparison is available during review');",'Rehearse and stage inherit unverified code before checking only named inputs. Preserve read-only checks.')
    add('campaign/offline/release/README.md',3,3,'Historical reader 41 staging notes. Selection, stage inheritance and rehearsal are held for independent ownership and recovery checks.','Prevent old deployment guidance from bypassing the audit.')
    add('campaign/offline/release/README.md',7,12,'The original rehearsal used a disposable sibling and checked the service selection. No rehearsal or selection is authorized.','Retire executable staging commands.')
    add('campaign/offline/release/README.md',20,24,'Only a read-only comparison of already approved inputs may be considered. The previous staging example does not establish compatibility.','Retire executable inherited staging commands.')
    for path in ['README.md','TESTING.md','Demo.md']:
        for i,line in enumerate(current(path)[1].decode().splitlines(),1):
            updated=re.sub(r'\[([^\]]+)\]\(((?:ANDND|Briarwick)[^)]*?\.(?:apk|html|zip))\)',r'Historic artifact `\2`',line)
            if i==17 and path=='README.md':updated='**New in 0.40** — The desktop hosted the campaign without an API. The local fighter and wizard pilot and independent browser launcher are retired.'
            if path=='TESTING.md' and i in (104,295):updated='Historical browser and independent checks do not authorize a release. '+updated.split('. ',1)[1]
            if updated!=line:add(path,i,i,updated,'Remove direct historical launch, archive reimport or acceptance instructions. Preserve evidence links.')
    add('game/BUILD.md',43,43,'Keep earlier saves and signed proof intact. Never reconstruct a playable client from archived inputs.','Retire HTML extraction and package comparison as a build recipe.')
    add('game/BUILD.md',65,67,'The previous web build was a release input. Preserve retired-mode data. Neither a historical build nor an isolated browser run certifies the current game.','Legacy build assumed available.')
    add('game/BUILD.md',74,75,'2. Web assembly and Android packaging are held for [architecture review](../design/production/architecture-audit.md). Preserve the original signing certificate and all source assets.','Legacy assembly recipe.')
    add('game/BUILD.md',79,79,'6. The [Android guide](../android/README.md) records identity and storage requirements. Release authorization is separate.','Legacy release instruction.')
    output=[];patch=[]
    for path,changes in edits.items():
        m,b=current(path);a=b.splitlines(keepends=True);assert backup[path]['id']==m['id']
        assert digest(b)==(prior[path]['after'] if path in prior else backup[path]['sha256']),path
        ranges=[];z=b;limit=len(a)+1
        for start,end,text,why in sorted(changes,reverse=True):
            assert 1<=start<=end<limit and end<=len(a)
            limit=start
            l,r=len(b''.join(a[:start-1])),len(b''.join(a[:end]))
            rep=text+'\n'
            assert b[l:r]!=rep.encode(),(path,start)
            ranges.append(dict(start=l,end=r,line=start,endLine=end,unit='byte',sha256=digest(b[l:r]),operation='replace',replacement=rep,symbol=why))
            z=z[:l]+rep.encode()+z[r:]
        if path.endswith(('.sh','.cjs')):
            tool=['bash','-n'] if path.endswith('.sh') else ['node','--check']
            subprocess.run(tool,input=z,check=True)
        patch.extend(difflib.unified_diff(b.decode().splitlines(True),z.decode().splitlines(True),fromfile=path,tofile=path+'.proposed'))
        output.append(dict(id=m['id'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,path=path,before=digest(b),after=digest(z),ranges=ranges,group='guidance',kind='mixed',approval=False,rules=['3','8','22','32','34'],preserve='identity, data, existing checks and all non-target lines',risk='assembly and signing deliberately unavailable until review. No release or service action.',prior=path in prior))
    fn=P/'projected-packaging-v2.jsonl'
    with fn.open('w') as dest:
        for x in output:rows(dest,x)
    (P/'projected-packaging-v2.patch').write_text(''.join(patch))
    print(pin(fn),len(output),sum(len(x['ranges']) for x in output))
def coalesce(*lines):return '\n'.join(lines)
if __name__=='__main__':propose()
