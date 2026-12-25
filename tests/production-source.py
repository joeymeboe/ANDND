"""Offline acceptance checks for the restricted source authoring workspace.

Run with Python, pypdf, pypdfium2, Pillow, Node and restricted inputs. --prepare
replaces only derived review outputs after all checks and never activates a play.
--evidence emits numeric, spoiler-free summaries under the four owned items.
"""
import argparse
from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
HERE=Path(__file__).resolve().parent/'production-source'
sys.path[:0]=[str(ROOT),str(ROOT/'campaign/production-source'),str(HERE)]
import guide as g
import layout
import roster
import census


def check(ok):
    if not ok:
        raise ValueError('verification failed')


def verify(role, source, payload=None):
    cmd=['node',HERE/(source+'.cjs')] if role=='node' else [sys.executable,'-B',HERE/(source+'.py')]
    result=subprocess.run(cmd,cwd=ROOT,input=g.encode(payload) if payload else b'',
                          capture_output=True,timeout=60)
    check(result.returncode==0)
    return json.loads(result.stdout)


def review_negative(data):
    rejected=0
    def deny(operation):
        nonlocal rejected
        try:
            operation()
        except (ValueError,TypeError,StopIteration,KeyError):
            rejected+=1
            return
        raise AssertionError('missing rejection')

    queue,reg,index,review=g.sources()
    units=data['citations']['units']
    docs={u['pdf']:u['text'] for u in units.values() if 'text' in u}
    bad=deepcopy(index)
    bad[0]['pdf']=2
    deny(lambda:g.inventory(reg,bad,queue))
    broken=deepcopy(reg)
    affected=next(u for u in broken['units'].values() if u['keys'])
    affected['keys'].append(affected['keys'][0])
    deny(lambda:g.inventory(broken,index,queue))
    for group in ('events','people','items'):
        bad=deepcopy(review)
        next(p for p in bad['places'] if p[group])[group].append('unknown')
        deny(lambda:g.intro(bad,docs,reg))
    bad=deepcopy(review)
    bad['cases'][0]['source']['offset']+=1
    deny(lambda:g.intro(bad,docs,reg))
    bad=deepcopy(review)
    next(c for c in bad['cases'] if c['check'])['check']['dc']+=1
    deny(lambda:g.intro(bad,docs,reg))
    bad=deepcopy(review)
    bad['cases'][0]['place']='unknown'
    deny(lambda:g.intro(bad,docs,reg))
    bad=deepcopy(review)
    bad['profiles'][0]['hp']+=1
    deny(lambda:g.profiles(bad,docs,reg,[]))
    bad=deepcopy(review)
    bad['profiles'][0]['strip']='bad'
    deny(lambda:g.profiles(bad,docs,reg,[]))
    bad=deepcopy(queue)
    next(r for u in bad['pages'].values() for r in u['references'] if r.get('pdf'))['pdf']=-1
    deny(lambda:g.regions(reg,bad,units))
    for field,value in [('offset',-1),('cue','invalid'),('hash','foreign')]:
        ref=deepcopy(review['cases'][0]['source'])
        ref[field]=value
        deny(lambda:g.cited(ref,docs,reg))
    return rejected


def numeric_tree(x):
    if type(x) is int:
        check(x>=0)
    else:
        check(type(x) is dict and len(x)<=48)
        for k,v in x.items():
            check(type(k) is str and k.replace('.','').isalnum())
            numeric_tree(v)


def audit(data):
    units=data['citations']['units']
    rows=list(units.values())
    counts=data['coverage']
    check(len(rows)==258 and counts['checks']==counts['reviewed']==164)
    check(sum(len(r['bindings']) for r in rows)==164)
    check(all(u['approval']=='withheld' for u in rows))
    check(all('text' not in u and 'markers' not in u and not u['bindings']
              for u in rows if u['status']=='reserved'))
    check(len({r['strip'] for r in data['rules']['entries']})==101)
    check(sum(len(p['coverage']) for p in data['intro']['places'])==64)
    for u in rows:
        if 'checks' not in u:
            continue
        check(set(c['reviewed'] for c in u['checks'])==set(u['bindings']))
        for hit in u['checks']:
            check(u['text'][hit['offset']:].startswith(hit['cue']))
    refs=data['regions']['regions']
    check(len({x['id'] for x in refs})==26)
    check(all(x['authority']=='review-only' for x in refs))
    for r in refs:
        for link in r['references']:
            check((link['destination'] is not None)==(link['status']=='candidate'))
            if link['destination']:
                check(units[link['destination']]['status']!='reserved')
    for f in g.WORK.rglob('*'):
        g.src.ensure_private(f,f.is_dir())
    return dict(boundPages=sum(bool(u['bindings']) for u in rows),
                layouts=dict(Counter(k for u in rows for k in u.get('risks',[]))),
                heldForReview=len(rows),runtimeApprovals=0)


def main():
    global phase
    parser=argparse.ArgumentParser()
    parser.add_argument('--prepare',action='store_true')
    parser.add_argument('--evidence',action='store_true')
    args=parser.parse_args()
    phase='setup'
    starts=verify('python','starts')
    phase='source'
    data=g.prepare()
    phase='independent review'
    evaluation=audit(data)
    rejected=review_negative(data)
    comparison=layout.validate(data)
    phase='profile census'
    data['roster']=roster.prepare(data)
    appearances=census.test(data)
    phase='reader'
    loaded=dict(intro=data['intro'],profiles=data['profiles'],area=g.read(g.INTRO/'outcome.json'),
                journey=g.read(g.INTRO/'journey.json'),trials=g.read(g.INTRO/'consequence.json'))
    run=verify('node','rehearsal',loaded)
    phase='conditions'
    raw=g.encode(data['rules'])
    cases=verify('node','decisions',dict(raw=raw.decode(),expected=sha256(raw).hexdigest(),
                                         regions=data['regions']))
    check(cases['decisions']+cases['linked']==101)
    check(run['locations']==16 and run['directions']==32 and run['traits']==6)
    phase='aggregate'
    reports={
        15:dict(**{k:run[k] for k in ('records','storySteps','boardSteps','directions','locations',
                'carried','speakers','checks')},categories=data['coverage']['categories'],
                reviewedConditions=len(data['intro']['cases']),fullAreaApprovals=0),
        17:starts,
        19:dict(inventory=data['coverage'],decisions=cases,negativeSourceChecks=rejected,
                secondPass=comparison,**evaluation),
        21:dict(**{k:run[k] for k in ('profiles','traits','actorMoves')},
                combinedWithIntro={k:run[k] for k in ('restores','refusals','independentTotals','gates','events')},
                census=appearances,
                fullProfilesApproved=0)
    }
    for report in reports.values():
        numeric_tree(report)
    phase='restricted output'
    if args.prepare:
        for name,content in data.items():
            g.publish(name,content)
    for name,content in data.items():
        target=g.WORK/(name+'.json')
        g.src.ensure_private(target)
        check(g.encode(content)==target.read_bytes())
    phase='public evidence'
    for item,summary in reports.items():
        if args.evidence:
            path=ROOT/'evidence/production'/str(item)/'summary.json'
            check(path.parent.is_dir() and not path.is_symlink())
            path.write_text(json.dumps(summary,indent=2,sort_keys=True)+'\n')
        print('PASS',item,json.dumps(summary,sort_keys=True))


if __name__=='__main__':
    phase='initialization'
    try:
        main()
    except Exception as exc:
        tb=exc.__traceback__
        while tb.tb_next:
            tb=tb.tb_next
        raise SystemExit(f'FAIL {phase} / {type(exc).__name__} at line {tb.tb_lineno}. Private details withheld.') from None
