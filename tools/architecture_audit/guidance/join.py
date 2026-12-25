"""Group candidates using exact source spans. No write to any inventoried input."""
from index import *
import os
here=Path(__file__).parent
out25=base/'2.5'
out25.mkdir(exist_ok=True)
def rows(dst,obj):
    dst.write(json.dumps(obj,separators=(',',':'))+'\n')
def current(path):
    m=p.metadata(path)
    return m,p.content(m)
def own(path):
    if path.startswith('private/'):return 'staged or vendor, restoration unverified'
    if path.startswith(('tests/','evidence/')):return 'verifier or evidence'
    if path.startswith(('tools/','android/')):return 'workflow'
    if path.endswith('.md'):return 'document'
    return 'executable or data'
def investigate():
    cases=[]; refs=collections.Counter()
    with (out/'references.jsonl').open('w') as dest:
        lookup={}; markers={
        'legacy':r'AreaPlay|AreaStore|AreaUI|BellQuest|WolfDuel|BellSave|WolfRules|FerryData|Lantern trials|Classic sparring|Bell Lane|square-demo|area-lib|area-play|area-store|area-ui|bell-quest|bell-save|wolf-duel|expedition-demo|expedition-handoff|TrialsUI|SquareDemo|game-runtime\.cjs|SquareUI|trial[s]?.js',
        'desktop':r'LocalAdventure|campaign64|runtime64|client64',
        'field':r'open-field|dedicated field|content-play|content-packs/(?:play|host|field)|field campaign|play-session|ContentPackPlay',
        'projection':r'Party73|Combat65|Expedition65|Adventure65|world7[2-5]|mine-2014|standard-2014|pool-road-preview|CampaignShelf66|pack-adventure66|fromHouse|departure75|House75|one-way handoff|post-house|expedition reader|catalog66|gameplay67',
        'promotion':r'release\.sh|android/(?:build|publish|push)|quest-bundle|movement-ownership|release-audit|handoff\.py|production-trees\.py|--publish|rollback|\.accepted\('}
        for m in p.read(p.entries):
            path=m['path']
            if path.startswith('private/') or closing.final_policy(m)[0]!='approved' or not path.endswith(('.md','.txt','.py','.js','.cjs','.sh','.java','.patch','.csv','.service','.html','.json')):continue
            try:data=p.content(m,closing.final_policy)
            except ValueError:
                if path!='design/production/architecture-audit.md':continue
                m,data=current(path)
                (out/'refresh.json').write_text(json.dumps(dict(id=m['id'],sha256=digest(data),path=path,spans=index(data))))
            sha=digest(data)
            if sha not in lookup:
                lines=data.decode().splitlines()
                lookup[sha]={g:[n for n,l in enumerate(lines,1) if rx.search(l)] for g,pat in markers.items() for rx in [re.compile(pat,re.I)]}
            for group,lines in lookup[sha].items():
                if lines:
                    refs[group]+=1
                    rows(dest,dict(id=m['id'],sha256=sha,path=path,group=group,lines=lines,context=own(path),status='retrieve and compare; no automatic verdict'))
    cases_only()
    (out/'references-counts.json').write_text(json.dumps(refs))
def cases_only():
    cases=[]
    for raw in (here/'cases.tsv').read_text().splitlines():
        path,ns,kind,rules,action=raw.split('\t')
        m,data=current(path); sha=digest(data); lines=data.decode().splitlines()
        for n in map(int,ns.split(',')):
            assert 0<n<=len(lines),(path,n)
            if not lines[n-1].strip():print('empty',path,n);continue
            cases.append(dict(id=digest(f'{m["id"]} {sha} {n}'.encode()),entry=m['id'],path=path,sha256=sha,line=n,endLine=n,lineDigest=digest(lines[n-1].encode()),kind=kind,rules=rules.split(','),action=action,approval=False))
    (out/'cases.json').write_text(json.dumps(cases,indent=1))
if __name__=='__main__':investigate()
