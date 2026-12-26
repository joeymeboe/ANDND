"""Build the pinned offline authoring check. Never open an installed profile."""
from pathlib import Path
import json, re, runpy, subprocess, sys, tempfile

HERE=Path(__file__).resolve().parent
DEV=HERE.parent
proof=runpy.run_path(str(DEV/'verify.py'))
get,read,check,digest,encode=[proof[k] for k in ('get','read','check','digest','encode')]
root,evidence,work=[proof[k] for k in ('root','evidence','work')]
r1=evidence.parent/'r1'
mobile=runpy.run_path(str(DEV/'mobile.py'))


def propose(name):
    check(re.fullmatch('packs[0-9]+',name),'name')
    c=runpy.run_path(str(DEV/'compose.py'))
    take,emit=c['take'],c['emit']
    for filename in (DEV/'compose.py',DEV/'verify.py',DEV/'mobile.py',HERE/'tool.py',
                     HERE/'author.py',DEV.parent/'suite.py',r1/'1.4/owners.json'):
        take(filename,'static origin or isolated comparison')
    accepted=json.loads(take(r1/'suites/admission/acceptance.json','approved admission closure',
       '642877696480b1424e95bab69dc214d505a8e8f263e2cf9844acf254f0c94c95'))
    take(r1/'suites/admission/checked.json','isolated admission',accepted['checked'])
    suite=runpy.run_path(str(DEV.parent/'suite.py'))
    body,pin,programs,imports,specs,config=suite['build']('admission',True)
    check(accepted['accepted'] and accepted['reviewer']=='chat4' and accepted['review']==pin
          and accepted['proposal']==digest(body),'unverified closure')
    for f,h in [('1.2/sources','f3d7debcdeed28362b089358ef8c29ce4ac8bde90f1aa81268a2974f6aed65a4'),
                ('5.2/coverage','74e1ff616fce0aed61374b3df8b53991337aa674bf96828fd9cf18a2b68b4c82')]:
        take(r1/(f+'.json'),'accepted content inventory',h)
    phone=json.loads(take(evidence/'phone10/acceptance.json','first campaign outcome'))
    check(phone['accepted'] and phone['reviewer']=='chat4','need accepted pilot')
    parent=json.loads(take(evidence/'phone10/proposal.json','pilot map origin',phone['pins']['phone10/proposal.json']))
    scene=json.loads(take(work/'phone10/map.json','approved story action',parent['outputs']['map.json']['sha256']))
    check(scene['actions']==[dict(actor='active',id='tale',repeat='once',effects=[
          dict(fact='heard',value=True),dict(fact='heard',witness=['host'])])],'story changed')
    # Reuse the accepted canonical hash implementation, without a creator or live application.
    area=take(root/'game/area.js','data primitives',parent['inputs']['game/area.js']['sha256'])
    parts=[('canonical data',area.split(b' /* outside-client */')[0]+b'\nreturn {hash};})();\n'),
           ('table',"const PackCore74=(()=>{'use strict';const table=new Map();\n")]
    names=['inputs','compiler','lifecycle','records','rules','install']
    done=set()
    def include(k):
        if k in done:return
        for dep in imports[k]+specs.get(k,[]):include(dep)
        paths=[p for base in ('universal-effects','effect-operations','effect-steps')
               for p in (root/'campaign'/base).rglob(k+'.cjs') if get(p)==programs[k]]
        check(len(paths)==1,'ambiguous '+k)
        parts.extend([('scope','{const f=((module,require)=>{\n'),
                      (k,take(paths[0],'approved operation '+k,digest(programs[k]))),
                      ('imports','\nreturn module.exports})({},id=>table.get(id.slice(2,-4)));\n')])
        if k in specs:
            host='const h=Object.freeze({digestText:Area.hash,...Object.fromEntries('+json.dumps(specs[k])+'.map(k=>[k,table.get(k)]))});'
            parts.append(('bind '+k,host+'table.set('+json.dumps(k)+',(r,i)=>f(r,i,h));}\n'))
        else:parts.append(('link '+k,'table.set('+json.dumps(k)+',f);}\n'))
        done.add(k)
    for k in names:include(k)
    parts.append(('exports','return Object.freeze(Object.fromEntries('+json.dumps(names)+'.map(k=>[k,table.get(k)])));})();\n'))
    parts.append(('schema','const Contract74='+c['encode'](config['contract'])+';\n'))
    for x in ('contributions.js','depot.js'):parts.append((x,take(HERE/x,'current development content host')))
    emit('runtime.js',parts)
    for f in ('cohort.json','exercise.js','compare.cjs','sources.md'):
        emit(f,[(f,take(HERE/f,'passive content or disposable comparison'))])
    for path,raw in c['PRODUCT'].items():
        if path.endswith(('.js','.cjs')):
            subprocess.run(['/usr/bin/node','--check','-'],input=raw,cwd='/',env={},check=True)
    manifest=dict(phase='depot',author='chat1',inputs=c['SOURCES'],outputs=c['PARTS'],
        excluded=sorted(k for k,v in c['OWNER'].items() if v['action']=='replace'),
        admission=accepted['proposal'],scope='isolated test origin and disposable public rules only')
    folder=evidence/name
    folder.mkdir()
    with (folder/'proposal.json').open('xb') as f:f.write(encode(manifest))
    (work/name).mkdir()
    for path,raw in c['PRODUCT'].items():
        with (work/name/path).open('xb') as f:f.write(raw)
    print(name,digest(encode(manifest)))


def run(name):
    files,doc,proposal,review=read(name)
    check(doc['phase']=='depot' and set(files)=={'runtime.js','cohort.json','exercise.js','compare.cjs','sources.md'},'scope')
    report=evidence/name/'result.json'
    check(not report.exists(),'completed')
    author=runpy.run_path(str(HERE/'author.py'))
    rows=json.loads(files['cohort.json'])
    issue=author['issue']
    base=issue(rows[:-1])
    full=issue(rows)
    reduced=issue([row for row in rows if row['id']!='style.defense'])
    for stage,data in [('base',base),('full',full),('reduced',reduced)]:
        with (evidence/name/(stage+'.json')).open('xb') as f:f.write(encode(data))
    packs=dict(base=base,full=full,reduced=reduced)
    with tempfile.TemporaryDirectory() as tmp:
        env=dict(PATH='/usr/bin:/bin',HOME=tmp,TMPDIR=tmp,NODE_PATH=str(mobile['modules']),LANG='C.UTF-8')
        for k in ('runtime.js','exercise.js'):(Path(tmp)/k).write_bytes(files[k])
        (Path(tmp)/'packs.json').write_bytes(encode(packs))
        p=subprocess.run(['/usr/bin/node','-',str(mobile['chrome'])],input=files['compare.cjs'],
                         cwd=tmp,env=env,capture_output=True,timeout=60)
    result=dict(proposal=proposal,review=review,runtime=digest(files['runtime.js']),exit=p.returncode,
                packs={k:digest(encode(v)) for k,v in packs.items()})
    if p.returncode==0:result['observed']=json.loads(p.stdout)
    else:
        lines=p.stderr.decode(errors='replace').splitlines()
        result['failure']='\n'.join(line[:190] for line in lines if len(line)<700)[:1350]
    with report.open('xb') as f:f.write(encode(result))
    print(str(result.get('failure') or result['observed']['totals'])[:620])
    if p.returncode:raise SystemExit(1)


if __name__=='__main__':
    {'propose':propose,'run':run}[sys.argv[1]](sys.argv[2])
