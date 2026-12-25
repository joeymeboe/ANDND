"""Fresh metadata walk, input pinning and structural/consumer search. Read only."""
from recheck import *
from collections import Counter
opsha='a7868ce852cacc759e9276bafa0ecc87eea9c06731908d5f5148d9a9713e4c6d'
journal='8c5b93285f0d350fbecd4ec541422cfb428f88ac3d49fbfd3aef68e391edf0b3'
def gate():
    f=base/'4.1/operations.jsonl';j=base/('4.1/application-'+opsha+'.jsonl')
    assert pin(f)==opsha and pin(j)==journal
    ops={x['id']:x for x in p.read(f)}
    applied={x['id']:x['after'] for x in p.read(j) if x.get('state')=='verified'}
    assert len(ops)==3311 and applied=={k:x['after'] for k,x in ops.items()}
    for label,h in [('supplement','24e56a508f3af0866e56ced3a52d2a6d31527d20081f49a5c46526d62c1fe8f5'),('legacy','41a51bb46ad7e3e2bf1cd15150dcbf9f20b76eee50fa0d1de58707258397c08b')]:
        f=base/('4.1/operations-'+label+'.jsonl');j=base/('4.1/application-'+pin(f)+'.jsonl')
        assert pin(j)==h
        batch={x['id']:x for x in p.read(f)}
        assert {x['id']:x['after'] for x in p.read(j) if x.get('state')=='verified'}=={k:x['after'] for k,x in batch.items()}
        ops.update(batch)
    for file in sorted((base/'4.1').glob('operations-*.jsonl'),key=lambda f:f.stat().st_mtime_ns):
        if file.stem in ['operations-legacy','operations-supplement']:continue
        j=base/('4.1/application-'+pin(file)+'.jsonl')
        if not j.exists():continue
        batch={x['id']:x for x in p.read(file)}
        assert {x['id']:x['after'] for x in p.read(j) if x.get('state')=='verified'}=={k:x['after'] for k,x in batch.items()}
        ops.update(batch)
    return ops
terms={
'packaging':r'ANDND-Play\.html|android/(?:build\.sh|release\.sh|publish\.py|push\.py)|\bapksigner\b|game/build\.cjs|\.assembleCatalog\b',
'delivery':r'\b(?:systemctl|ExecStart|kdeconnect-cli)\b|--publish\b|liveName\(|\bFEED\b|latest\.json',
'projection':r'ContentPackPlay|World72|Expedition65|Adventure65|open-field\.1|party73-house|pack-adventure66|(?:[A-Za-z]+\.)?fromHouse\(|departure75',
'legacy':r'AreaPlay\.create|EncounterRules|WolfRules|BellQuest|BellDisk|WorldRules|\.createHero\(|TrialStore|TrialsUI|WolfDuel|DMConnect\.play|adventure\.act\(|AreaStore|[Tt]rial\.create\(|\b[Ss]quare\.(?:start|create|apply|execute)\(',
'predicate':r'(?:(?:assert|check|expect|verify|require|reject|throws).*?(?:ending|resolved|shield|pugilist|expedition|departure|unavailable|exit|pending|[Aa]dventure|[Tt]rial))|(?:ending|resolution|resolved|isComplete).*?(?:throw|return|refus|require)',
'guidance':r'(?:^|\s)(?:[Rr]un|[Pp]ublish|[Rr]ebuild|[Rr]estore|[Ss]hip|[Pp]lay|[Bb]uild|[Tt]est|[Vv]erify|[Dd]eploy|[Ll]aunch|[Uu]se|[Aa]ccept)\b.*?(?:[Ff]ield|[Pp]review|[Ee]xpedition|[Tt]rial|[Dd]emo|[Cc]atalog|[Pp]ack|[Bb]ell [Ll]ane|[Ww]olf|[Hh]andoff|[Aa]dventure|[Ww]orld7[2-5]|[Ss]tandard|[Pp]lay\.html)',
'authority':r'(?:\bfunction\s+(?:[A-Za-z]*(?:[Aa]ttack|[Dd]amage|[Tt]ravel|[Jj]ournal|[Ii]nventory|[Pp]assage|[Tt]ransition|[Cc]ombat|[Rr]eward|[Bb]attle|[Cc]ast|[Rr]est|[Ee]nding|[Cc]hoices|[Ss]heet|[Pp]lay|[Hh]andoff)[A-Za-z]*|step|act|advance|command|walk|depart|arrive)\s*\()|(?:\.hp|\.xp|\.turn|\.scene|\.outcome|\.location|\.position|\.inventory|\.party)\s*(?:[+\-]?=(?!=)|\.push\()',
'writer':r'writeFileSync\(|\.copyFileSync\(|\.write_text\(|\.write_bytes\(|\bcopytree\(|shutil\.copy|\b(?:tar |rsync |cp -[aRr])|\.extractall\('}
compiled={k:re.compile(v) for k,v in terms.items()}
def run():
    ops=gate()
    cache2={x['sha256'] for x in p.read(d/'verified-map.jsonl') if x['path'].startswith('private/')}
    terms['legacy']=terms['legacy'].replace(r'(?:[A-Za-z]+\.)?','')
    terms['projection']=terms['projection'].replace(r'(?:[A-Za-z]+\.)?','')
    compiled.update({k:re.compile(v) for k,v in terms.items()})
    seen=set(); covered=Counter();hits=Counter();cache={};changed=[];missing=[];added=[]
    old={m['id']:m for m in p.read(p.entries) if m['root']=='checkout'}
    prior={r['id']:r['sha256'] for f in ['members','supplement','builds','provenance'] for r in p.read(base/('1.3/'+f+'.jsonl')) if not r.get('parent')}
    held=json.loads((base/'1/scope.json').read_text())['deployment']['held']
    exact={r['before']:r['path'] for r in ops.values() if not r['path'].startswith('private/')}
    with (d/'latest-map.jsonl').open('w') as idx,(d/'latest-hits.jsonl').open('w') as evidence:
        for m in p.walk():
            k=m['id'];path=m['path'];seen.add(k)
            if path.startswith(('private/architecture-audit/','tools/architecture_audit/','evidence/production/architecture-audit/')):
                covered['own']+=1;continue
            if k not in old:added.append(k)
            if k in ops and ops[k]['after'] is None:changed.append(k)
            if m['kind']!='file':covered['metadata']+=1;continue
            if path.startswith('private/zerotier44/updates/') or any(path.startswith('private/zerotier44/'+r+'/') for r in held if r.startswith('release')):
                covered['held']+=1;continue
            status,reason=provenance.audit_policy(m)
            if status!='approved' or (path.startswith('private/') and k not in prior):
                covered['excluded']+=1;continue
            if path.startswith('private/') and any(old[k][q]!=m[q] for q in ('dev','ino','ctime_ns','size')):
                changed.append(k);continue
            if not path.endswith(('.py','.js','.cjs','.mjs','.sh','.md','.java','.html','.xml','.service','.notes','.csv','.json','.txt')):
                covered['nontext']+=1;continue
            b=p.content(m,provenance.audit_policy);h=digest(b)
            if k in ops and ops[k]['after']!=h:changed.append(k)
            elif k in prior and h!=prior[k]:changed.append(k)
            if path.startswith('private/'):assert prior[k]==h
            covered['source']+=1
            rows(idx,dict(id=k,path=path,sha256=h,kind=reason,matchedBefore=exact.get(h),wasApplied=k in ops))
            if h in cache or h in cache2 and path.startswith('private/'):continue
            cache[h]=1
            if path.endswith(('.json','.csv')):covered['data']+=1;continue
            if b'\0' in b[:2048]:covered['binary']+=1;continue
            for i,l in enumerate(b.decode(errors='replace').splitlines(),1):
                if len(l)>5000:
                    for key in ('ANDND-Play.html','ContentPackPlay','WolfDuel','AreaPlay.create','EncounterRules','WorldRules','fromHouse(','departure75','assembleCatalog'):
                        if key in l:hits[key]+=1;rows(evidence,[h,i,'long',key,digest(l.encode())])
                    continue
                if len(l)>850:
                    for key,pat in compiled.items():
                        if key in ('guidance','predicate','authority'):continue
                        if pat.search(l):hits[key]+=1;rows(evidence,[h,i,key,'long',digest(l.encode())])
                else:
                    for key,pat in compiled.items():
                        if key=='guidance' and not path.endswith(('.md','.txt','.sh')):continue
                        if key=='predicate' and not path.startswith(('tests/','tools/','game/','campaign/')):continue
                        if key=='authority' and not path.endswith(('js','.html')):continue
                        t=pat.search(l)
                        if t:hits[key]+=1;rows(evidence,[h,i,key,t.group(0)[:120] if not path.startswith('private/') else 'protected stage',digest(l.encode())])
    for k,m in old.items():
        if k not in seen and k not in ops:missing.append(k)
    assert all((k in seen)==(v['after'] is not None) for k,v in ops.items())
    result=dict(reusedPrivate=pin(d/'verified-hits.jsonl'),applied=len(ops),manifest=opsha,journal=journal,scanned=len(seen),unique=len(cache),coverage=covered,hits=hits,missing=missing,added=added,changed=changed,map=pin(d/'latest-map.jsonl'),matches=pin(d/'latest-hits.jsonl'))
    (d/'verified-summary.json').write_text(json.dumps(result))
    print(covered,hits,len(missing),len(added),len(changed))
if __name__=='__main__':run()
