"""Independent expectations from reviewed data, never from the JS outcome."""
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
from unittest.mock import patch
import json
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from campaign.conversion import batches as b
from campaign.conversion import compile as src

require = src.require
# Introductory sheets. Do not use the exported modifiers or selected dice as an oracle.
SHEETS = {
    'guard': (dict(str=3,dex=2,con=2,int=-1,wis=1,cha=0),
              {'Athletics','Intimidation','Perception','Survival'}, {'str','con'}),
    'mage': (dict(str=-1,dex=2,con=2,int=3,wis=2,cha=0),
             {'Insight','Investigation','Perception','Survival'}, {'int','wis'})
}


def example(row, passes):
    c = row['check']
    who = 'guard' if c['ability']=='str' else 'mage'
    mods, skills, saves = SHEETS[who]
    trained = c['ability'] in saves if c['kind']=='save' else c.get('skill') in skills
    modifier = mods[c['ability']]+2*(trained or row['trainedTool'])
    if c['kind']=='passive':
        shift = next(d for d in [0,-1,1] if (10+5*d+modifier>=c['dc']) == passes)
        faces, total = [], 10+5*shift+modifier
    else:
        shift = 0
        total = c['dc']-(not passes)
        faces = [total-modifier]
        require(1<=faces[0]<=20)
    return who, shift, faces, total


def examples(inputs):
    rows = {r['id']:r for book, _ in inputs[-1].values() for r in book['rows']}
    links = src.read(src.PRIVATE/'links.json')
    rows = {k:dict(r,trainedTool=k in links['trained']) for k,r in rows.items()}
    suites = []
    def plan(ids, outcomes, report=False):
        visits, rolls = [], []
        for n,(decision,ok) in enumerate(zip(ids,outcomes,strict=True)):
            actor,shift,faces,_ = example(rows[decision],ok)
            present = ['guard','mage','nearby']+(['later'] if n else [])
            permit = []
            if n==1 and report:
                permit = [dict(source=visits[0]['id'],to='later',**{'from':visits[0]['actor']})]
            visits.append(dict(id='visit'+str(n),decision=decision,actor=actor,present=present,
                               witnesses=['guard','mage'],adjustment=shift,reports=permit))
            rolls.append(faces)
        suites.append((dict(id='trial'+str(len(suites)),visits=visits,rolls=rolls,
                            allowReport=report and outcomes[0]),outcomes))
    for decision in rows:
        for success in (True,False):
            plan([decision],[success])
    for pair in links['pairs']:
        for success in (True,False):
            plan(pair,[success,True],pair[0] in links['observations'])
    # All permitted sources also get a separate later observer exercise.
    # The host supplies distinct visits. No path or fact dependency is inferred.
    for source in links['observations']:
        target = next(k for k in rows if k[0]!=source[0] and example(rows[k],False)[0]!=example(rows[source],True)[0])
        for success in (True,False):
            plan([source,target],[success,False],True)
    for success in (True,False):
        ids = [next(k for k in rows if k[0]==name) for name in b.BANDS]
        plan(ids,[success,not success,success,not success])
    return rows,suites


def verify_states(rows,suites,traces):
    reports,totals,restored = 0,0,0
    for (plan,outcomes),history in zip(suites,traces,strict=True):
        memories, effects, settled = [], [], []
        seq = iter(history)
        def restore():
            nonlocal restored
            cp = next(seq)
            require(sha256(cp['text'].encode()).hexdigest()==cp['head'])
            state = json.loads(cp['text'],object_pairs_hook=src.unique)
            require(state['revision']==len(state['entries']))
            restored += 1
            return state
        def expected(state):
            require(state['memories']==memories and state['effects']==effects and state['settled']==settled)
        for i,(v,passes) in enumerate(zip(plan['visits'],outcomes,strict=True)):
            before = restore()
            row = rows[v['decision']]
            actor,_,faces,total = example(row,passes)
            expected(before)
            require(before['pending']['visit']==v['id'] and before['current']==v['id'])
            after = restore()
            require(after['pending'] is None and after['current']==v['id'])
            log = after['entries'][-4:]
            require([entry['command']['verb'] for entry in log]==['prepare','cancel','prepare','confirm'])
            require(all(entry['result'] is None for entry in log[:-1]))
            require(log[-1]['command']['faces']==faces)
            result = log[-1]['result']
            require(result['total']==total and result['success'] is passes)
            require(result['selected']==(faces[0] if faces else None) and result['dc']==row['check']['dc'])
            totals += 1
            fact = row['onPass' if passes else 'onFail']
            if fact:
                if row['check']['kind']=='save':
                    effects.append(dict(target=actor,visit=v['id'],fact=fact['fact']))
                else:
                    for observer in ([actor] if fact['audience']=='actor' else ['guard','mage']):
                        memories.append(dict(owner=observer,fact=fact['fact'],via='direct',visit=v['id']))
            settled.append(v['id'])
            expected(after)
            if v['reports'] and plan['allowReport']:
                report = restore()
                origin = plan['visits'][0]
                memories.append(dict(owner='later',via='report',visit=v['id'],
                                     fact=rows[origin['decision']]['onPass']['fact'],**{'from':origin['actor']}))
                require(report['entries'][-1]['command']['verb']=='report')
                expected(report)
                reports += 1
        require(next(seq,None) is None)
    return dict(reports=reports,totals=totals,restores=restored)


def negative(inputs,raw):
    count = 0
    def refuse(fn):
        nonlocal count
        try:
            fn()
        except (ValueError,KeyError,TypeError,IndexError,FileNotFoundError):
            count += 1
            return
        raise AssertionError('Accepted altered evidence')
    pilot,queue,pages,original = inputs
    # Mutate only copies. The accepted private export must remain byte-identical.
    for group,(book,gates) in original.items():
        for n,r in enumerate(book['rows']):
            def altered(change):
                row,gate = deepcopy(r),deepcopy(gates['gates'][n])
                change(row,gate)
                rows, gs = list(book['rows']), list(gates['gates'])
                rows[n],gs[n] = row,gate
                batches = dict(original)
                batches[group] = (dict(book,rows=rows),dict(gates,gates=gs))
                return b.compile_batch(pilot,queue,pages,batches)
            for change in [
                lambda x,g:x.update(pdf=pilot['rows'][0]['pdf']),lambda x,g:x.update(offset=x['offset']+1),
                lambda x,g:x.update(stripHash='changed'),lambda x,g:x.update(pageHash='changed'),
                lambda x,g:x.update(approved=True),lambda x,g:x.update(limit=''),lambda x,g:x.update(cue='other'),
                lambda x,g:x['check'].update(dc=1),lambda x,g:x['check'].update(kind='attack'),
                lambda x,g:x['onPass'].update(audience='everyone'),lambda x,g:x['onPass'].update(fact=group+'-other'),
                lambda x,g:g.update(all=[]),lambda x,g:g['all'].append(g['all'][0]),
                lambda x,g:g['all'][0].update(subject='any'),lambda x,g:g['all'][0].update(isTrue=True),
                lambda x,g:g['all'][0].update({'is':not g['all'][0]['is']})
            ]:
                refuse(lambda:altered(change))
            key = f"u.pdf{r['pdf']:03}"
            for updates in [dict(requirements=[]),dict(approved=True),dict(active=True)]:
                units = {**queue['pages'],key:dict(queue['pages'][key],**updates)}
                refuse(lambda:b.compile_batch(pilot,{**queue,'pages':units},pages,original))
    real = b.sealed
    for variant in range(3):
        def altered_links(directory,name):
            pin,data = real(directory,name)
            if name=='links':
                if variant==0:
                    data['observations'].reverse()
                elif variant==1:
                    data['pairs'][1]=data['pairs'][0]
                else:
                    data['pairs'][1]=dict.fromkeys(data['pairs'][1])
                pin = b.fingerprint(data)
            return pin,data
        with patch.object(b,'sealed',altered_links):
            refuse(lambda:b.compile_batch(*inputs))
    for changed in [raw[:-1],raw+b' ',b'{}',raw.replace(b'disposable-only',b'active'),raw.replace(b'"dc":',b'"dc":1,"dc":')]:
        refuse(lambda:b.publish_export(changed,inputs))
    refuse(lambda:b._write('elsewhere',raw))
    refuse(lambda:b.compile_batch(pilot,{**queue,'source':'other'},pages,original))
    with patch.object(b,'verify_inputs',return_value=inputs),patch.object(b,'compile_batch',side_effect=ValueError()):
        refuse(b.build)
    require((src.PRIVATE/'outcomes.json').read_bytes()==raw)
    return count


def worker(payload):
    result = subprocess.run(['node','tests/conversion-visits.cjs'],input=src.encoded(payload),
                            cwd=ROOT,capture_output=True,timeout=90)
    require(result.returncode==0 and not result.stderr)
    return json.loads(result.stdout,object_pairs_hook=src.unique)


def main():
    inputs = b.verify_inputs()
    raw = (src.PRIVATE/'outcomes.json').read_bytes()
    head = b.validate_export(raw,inputs)
    rows,suites = examples(inputs)
    require(len(rows)==45 and len(inputs[0]['rows'])==8)
    refusals = negative(inputs,raw)
    payload = dict(text=raw.decode(),head=head,suites=[s for s,_ in suites])
    first = worker(payload)
    second = worker({**payload,'previous':first['traces']})
    require(first==second and first['gateRefusals']>=6*120*2)
    verified = verify_states(rows,suites,second['traces'])
    require(verified['restores']==first['restored'] and verified['reports']==4)
    require(src.digest(src.STAGE/'queue/review-queue.json')==src.BASE)
    src.ensure_private(src.PRIVATE/'outcomes.json')
    # Persist only the traces compared across processes and independently
    # checked by verify_states. The compiler never imports these as inputs.
    require(head==b.validate_export((src.PRIVATE/'outcomes.json').read_bytes(),inputs))
    b._write('outcome-trials.json',src.encoded(dict(head=head,suites=payload['suites'],traces=first['traces'])))
    counts = dict(batches=len(inputs[-1]),newChecks=len(rows),includingPilot=len(rows)+8,
                  predicates=sum(len(g['all']) for _,c in inputs[-1].values() for g in c['gates']),
                  casesEachDirection=len(rows),crossPagePlays=len(suites)-2*len(rows),
                  refusedInputs=refusals,refusedCommandsAndImports=first['denied'],
                  predicateRefusals=first['gateRefusals'],exactRetries=first['retried'],
                  promotedPages=0,**verified)
    print(json.dumps(counts,sort_keys=True))


if __name__=='__main__':
    try:
        main()
    except Exception:
        raise SystemExit('FAIL private outcome checks. Inspect locally with content redacted.') from None
