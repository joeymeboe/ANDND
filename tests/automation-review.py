"""Focused fixtures for the offline audit. No account or game activity."""
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools/automation_checks'))
import recent, effect, tree
from automation import group


def refused(fn):
    try:
        fn()
    except ValueError:
        return
    raise AssertionError("Expected refusal")


with TemporaryDirectory() as tmp:
    root = Path(tmp)
    ledger = root / 'private/automation-reports/alpha'
    handoff = root / 'private/alpha'
    unit = handoff / 'owner/new'
    def save(path, data, stamp=20):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data))
        os.utime(path, (stamp,stamp))
        return path
    first = dict(task='1',agent='owner',status='proposed',repeat='Repeat?',solution='Use tool')
    a = save(ledger / 'a.json', first, 10)
    save(ledger / 'future.json',dict(first,solution='excluded'),30)
    save(ledger / 'past.json',dict(first,solution='old'),9)
    b = save(unit/'automation.json',[dict(task='2',status='implemented',repeat='repeat',solution='Use tool'),
                                     dict(first,task='3',solution='Needs review')])
    save(handoff/'implementation-usage.json',dict(owner={'calls':1,'extra':'drop'},missing={'calls':2}))
    save(handoff/'stage-next-copy/a/automation.json',dict(first,solution='copy'))
    save(handoff/'saves/automation.json',{'malformed':True})
    bad = save(root/'outside.json',{'malformed':True})
    (unit/'link').symlink_to(root)
    (ledger/'bad.json').symlink_to(bad)
    save(unit/'package.py',{}); save(handoff/'owner/other/package.py',{})
    save(root/'private/automation-reports/bravo/first.json',first)
    audit = recent.collect(root,10,30,['alpha'])
    alpha,beta = (audit['trees'][k] for k in ('alpha','bravo'))
    assert alpha['notes']==3 and alpha['groups']==1 and alpha['inferred']==1
    assert alpha['unmatchedContributors']==['missing']
    assert alpha['usage']['owner']=={'calls':1,'status':'unavailable','provisional':True}
    assert alpha['actions']=={'proposed':1,'implemented':1}
    assert {v['solution']:v['status'] for v in alpha['solutions']}==group([a,b])['repeat']['solutions']
    assert beta['notes']==1 and beta['actions']=={'proposed':1}
    assert not {x['id'] for x in alpha['solutions']} & {x['id'] for x in beta['solutions']}
    assert len(audit['repeatedScripts']['package.py'])==2
    assert list(recent.report(audit))==list(recent.report(recent.collect(root,10,30,['alpha'])))
    assert 'owner · usage unavailable' in '\n'.join(recent.report(audit))
    legacy=dict(calls=3,fresh=40,cached=0,out=5)
    summary=save(handoff/'implementation-usage.json',dict(
        legacy=dict(legacy,extra='drop'), error=dict(legacy,status='unavailable'),
        badType=dict(legacy,provisional=1), badGap=dict(legacy,gaps=False),
        malformed=None, missing={}, negative=dict(legacy,fresh=-1), zero=dict(legacy,calls=0),
        gaps=dict(legacy,gaps=3)))
    audit=recent.collect(root,10,30,['alpha'])
    assert 'legacy · 3 calls · 40 uncached input · 0 cached input · 5 output' in '\n'.join(recent.report(audit))
    rows=audit['trees']['alpha']['usage'].copy()
    assert rows.pop('legacy')==legacy and rows['gaps']['gaps']==3
    assert all(row['status']=='unavailable' and 'calls' not in row for row in rows.values())
    assert len(rows)==8
    save(summary,[])
    refused(lambda:recent.usage(summary))
    save(summary,{})
    save(unit/'automation.json',[dict(first,status='pass')])
    refused(lambda:recent.collect(root,10,30,['alpha']))
    refused(lambda:recent.collect(root,30,30))
    refused(lambda:recent.collect(root,10,30,['missing']))

schedule="""| ID | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Status |
| 1 | — | One | first | staff | why | now | complete |
| 2 | 1 | Two | second | staff | why | then | complete |

| ID | Needs | Integration and acceptance | Status |
| root | 1 2 | check | complete |"""
check=lambda s:tree.validate({'x':(2,1,s)})
assert check(schedule)['nodes']==3
for change in (schedule.replace('| 1 2 |','| 1 |'),schedule.replace('| — |','| 2 |'),
               schedule.replace('first',''),schedule.replace('complete','planned',1),
               schedule.replace('Measurable','Other'),schedule.replace('| 2 | 1 |','| 2 | #3.1 |')):
    refused(lambda:check(change))
pins=dict(test='a'*64,fixture='b'*64,desktop='c'*64,matchedInputs=3)
case=dict(id='test',method='act',level=1,cls='wizard',seat='hero',context='yard',
          coldRestored=True,staleRefused=True,actionSeconds=6)
proof={**pins, **case}
assert not effect.compare(proof,case,pins)['different']
for key,value in [('level',True),('level',5),('seat','ally'),('cls','bard'),('fixture','d'*64),
                  ('test','a'),('desktop','d'*64),('staleRefused',False),('actionSeconds',0)]:
    assert effect.compare({**proof,key:value},case,pins)['different']==[key]
refused(lambda:effect.compare(proof,dict(case,staleRefused=False),pins))
refused(lambda:effect.compare(proof,{k:v for k,v in case.items() if k!='actionSeconds'},pins))
print('PASS time bounds, copies, ownership, usage gaps and legacy counts, groups, handoffs, plans and effect evidence')
