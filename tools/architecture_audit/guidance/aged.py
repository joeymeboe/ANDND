"""Classify known approved non-live copies by positive execution hooks."""
from post import *
import zipfile,io
markers={
'bell':['function beginBattle(','function act(','init();'],
'trials':['Lantern trials','function create(','localStorage'],
'area':['AreaPlay.create(','AreaStore','AreaUI'],
'legacy':['BellQuest','BellDisk','AreaStore'],
'standard':['pack-adventure66','Expedition65'],
'field':['ContentPackPlay','contentPlay'],
'mine':['Expedition65','function depart('],
'actor':['function CampaignUI(','CampaignApp','function journal('],
'practice':['function cast(state,id,level)','openSpells(document.getElementById'],
'world':['function project(run,entry,previous)','inventoryActions:'],
'quest':['function beginBattle(','function dialogue('],
'installer':['apksigner','--ks-pass'],
'delivery':['kdeconnect-cli','--share'],
'publisher':['android/push.py','android/build.sh'],
'creator':['ANDND_CREATOR_PREVIEW','CampaignCreator'],
'older':['function create(','Bell Lane','localStorage']}
def scan():
    roots=json.loads((base/'1/scope.json').read_text())['deployment']['held']
    removed={k for k,x in gate().items() if not x['after']}
    hmap={x['id']:x for x in p.read(d/'latest-map.jsonl')}
    prior={x['id']:x for f in ('members','supplement','builds','provenance') for x in p.read(base/('1.3/'+f+'.jsonl')) if not x.get('parent')}
    counts=Counter();cache={}
    with (d/'aged-review.jsonl').open('w') as dest:
        for m in p.read(p.entries):
            path=m['path'];k=m['id']
            if k not in prior or k in removed or not path.endswith(('.apk','.html','.sh','.py','.zip')):continue
            if path.startswith('private/zerotier44/updates/') or any(path.startswith('private/zerotier44/'+r+'/') for r in roots if r.startswith('release')):continue
            if path.startswith('private/') and not path.startswith(('private/android/','private/zerotier44/','private/death-house-playthrough/','private/work-handoffs/attempts/')):continue
            if not path.startswith('private/') and not path.endswith(('.html','.apk','.zip')):continue
            if path.endswith('.zip') and '/' in path:continue
            if provenance.audit_policy(m)[0]!='approved':continue
            try:b=p.content(m,provenance.audit_policy)
            except (FileNotFoundError,ValueError):continue
            h=digest(b);assert h==prior[k]['sha256']
            if h not in cache:
                members=[]
                if b.startswith(b'PK'):
                    with zipfile.ZipFile(io.BytesIO(b)) as z:
                        for info in z.infolist():
                            if info.filename not in ('assets/ANDND-Play.html','assets/Briarwick-Play.html','assets/Briarwick.html','game/main.js','game/build.cjs','android/build.sh') or not 0<info.file_size<=50_000_000:continue
                            members.append((info.filename,z.read(info)))
                else:members=[('self',b)]
                proof=[]
                for name,data in members:
                    forms={key:[data.index(t.encode()) for t in ts] for key,ts in markers.items() if all(t.encode() in data for t in ts)}
                    proof.append(dict(name=name,h=digest(data),features=forms))
                cache[h]=proof
            evidence=cache[h]
            labels=sorted(set(q for x in evidence for q in x['features']))
            if not labels and path.endswith(('.py','.sh')):continue
            role='confirmed alternate' if set(labels)-{'actor','creator','installer','publisher','delivery'} else 'caller' if set(labels)&{'installer','publisher','delivery'} else 'unproven'
            counts[role]+=1
            rows(dest,dict(path=path,id=k,sha256=h,proof=evidence,labels=labels,role=role))
    print(counts)
if __name__=='__main__':scan()
