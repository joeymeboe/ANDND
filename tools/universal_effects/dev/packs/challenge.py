"""Branch 5. One blank-author exercise with the exact accepted author and reader."""
from pathlib import Path
import json, re, runpy, subprocess, sys, tempfile

here=Path(__file__).resolve().parent
loader=runpy.run_path(str(here/'tool.py'))
get,read,check,digest,encode=[loader[k] for k in ('get','read','check','digest','encode')]
root,evidence,work,mobile=[loader[k] for k in ('root','evidence','work','mobile')]


def propose(tag,base):
    check(re.fullmatch('blind[0-9]+',tag) and re.fullmatch('packs[0-9]+',base),'invalid name')
    files,parent,proposal,review=read(base)
    inputs=dict(parent['inputs'])
    def use(p,role,h=None):
        data=get(p,h)
        inputs[str(p.relative_to(root))]=dict(purpose=role,sha256=digest(data))
        return data
    use(here/'challenge.py','isolated exercise controller')
    use(here/'README.md','author instructions')
    previous=evidence/base
    for p,h in [('proposal',proposal),('review',review)]:
        use(previous/(p+'.json'),'previous '+p,h)
    accepted=json.loads(use(previous/'acceptance.json','admission decision'))
    check(accepted['reviewer']=='chat4' and accepted['accepted'] and not accepted['gaps'] and
          all(accepted['verdicts'][k]['accepted'] for k in ('5.6','5.7')),'acceptance')
    result=json.loads(use(previous/'result.json','previous results'))
    check(result['exit']==0 and result['proposal']==proposal and result['review']==review and
          result['runtime']==digest(files['runtime.js']),'prior reader')
    use(previous/'full.json','exact first cohort',result['packs']['full'])
    trial=use(evidence/'forward/author.json','independent author input')
    author=json.loads(use(evidence/'forward/author-review.json','independent data decision'))
    check(author['reviewer']=='chat1' and author['author']=='chat4' and author['accepted'] and
          author['input']==digest(trial) and not author['gaps'],'unreviewed author data')
    reports=[evidence.parent/'r1/5.2/review.json',evidence.parent/'r1/5.2/coverage.json',
             evidence.parent/'r1/suites/bounds/acceptance.json',evidence.parent/'r1/suites/authoring/acceptance.json',
             evidence/'pilot-review.json']
    for p in reports:use(p,'branch trace')
    scripts={k:files[k] for k in ('runtime.js','compare.cjs','cohort.json')}
    scripts['exercise.js']=use(here/'challenge.js','independent exercise assertions')
    subprocess.run(['/usr/bin/node','--check','-'],input=scripts['exercise.js'],cwd='/',env={},check=True)
    outputs={key:dict(sha256=digest(raw),size=len(raw),ranges=[[key,0,len(raw),digest(raw)]])
             for key,raw in scripts.items()}
    doc=dict(phase='blind',author='chat1',inputs=inputs,outputs=outputs,excluded=parent['excluded'],
             predecessor=base,scope='independent author contribution in an offline disposable store')
    (evidence/tag).mkdir()
    with (evidence/tag/'proposal.json').open('xb') as f:f.write(encode(doc))
    (work/tag).mkdir()
    for path,raw in scripts.items():
        with (work/tag/path).open('xb') as f:f.write(raw)
    print(tag,digest(encode(doc)))


def run(tag):
    files,doc,proposal,review=read(tag)
    check(doc['phase']=='blind' and set(files)=={'runtime.js','compare.cjs','cohort.json','exercise.js'},'scope')
    report=evidence/tag/'result.json'
    check(not report.exists(),'already ran')
    author=runpy.run_path(str(here/'author.py'))
    rows=json.loads(files['cohort.json'])
    trial=json.loads(get(evidence/'forward/author.json'))
    prior=author['issue'](rows)
    check(encode(prior)==get(evidence/doc['predecessor']/'full.json'),'prior pack changed')
    source=loader['r1']/'5.2/coverage.json'
    inventory=json.loads(get(source))
    for p in (loader['r1']/'5.2/review.json',loader['r1']/'suites/bounds/acceptance.json',
              loader['r1']/'suites/authoring/acceptance.json',evidence/'pilot-review.json'):
        decision=json.loads(get(p))
        check(decision['accepted'] and decision['reviewer']=='chat4','missing approval '+p.name)
    selection=inventory['selections']
    check(len(selection)==len({s['key'] for s in selection})==521 and
          all(s['row']==i and s['needs'] and s['binding'] and s['grant']
              for i,s in enumerate(selection)),'unexplained selection')
    check(len(inventory['identities'])==2053 and len(inventory['rituals'])==15 and
          all(inventory['selections'][k]['status'] for f in inventory['forms'].values()
              for k in f['selectionRows']),'selection index')
    try:author['issue'](rows+[trial['invalid']])
    except ValueError as e:reason=str(e)
    else:raise ValueError('unsupported change accepted')
    check(reason.endswith('unsupported contribution defense.unknown'),'wrong failure')
    next_pack=author['issue'](rows+[trial['row']])
    data=dict(prior=prior,next=next_pack,answer=dict(id=trial['row']['id'],expected=trial['expected']))
    with (evidence/tag/'addition.json').open('xb') as f:f.write(encode(next_pack))
    with tempfile.TemporaryDirectory() as tmp:
        env=dict(PATH='/usr/bin:/bin',HOME=tmp,TMPDIR=tmp,NODE_PATH=str(mobile['modules']),LANG='C.UTF-8')
        for k in ('runtime.js','exercise.js'):(Path(tmp)/k).write_bytes(files[k])
        (Path(tmp)/'packs.json').write_bytes(encode(data))
        p=subprocess.run(['/usr/bin/node','-',str(mobile['chrome'])],input=files['compare.cjs'],
                         cwd=tmp,env=env,capture_output=True,timeout=60)
    coverage=dict(ledger=digest(get(source)),selection=len(selection),
                  needs={t:sum(t in s['needs'] for s in selection) for t in sorted({v for s in selection for v in s['needs']})},
                  identity=len(inventory['identities']),rituals=len(inventory['rituals']),
                  scope='source obligations only, no current gameplay credit')
    result=dict(proposal=proposal,review=review,runtime=digest(files['runtime.js']),coverage=coverage,
                rejected=reason,exit=p.returncode,addition=digest(encode(next_pack)))
    if p.returncode==0:result['observed']=json.loads(p.stdout)
    else:result['failure']='\n'.join(l[:175] for l in p.stderr.decode(errors='replace').splitlines() if len(l)<700)[:900]
    with report.open('xb') as f:f.write(encode(result))
    print(str(result.get('failure') or result['observed'])[:520])
    if p.returncode:raise SystemExit(1)


if __name__=='__main__':
    {'propose':propose,'run':run}[sys.argv[1]](*sys.argv[2:])
