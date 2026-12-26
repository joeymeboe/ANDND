"""Run with Python -I -B. Never launch a browser, reader, agent or publisher."""
from pathlib import Path
import sys
import tempfile
from unittest.mock import patch

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'tools'))
sys.path.insert(0,str(root))
from automation_checks import parity as p, selection as s, run, scope
from engine_registry import registry

for kind,examples in p.INCIDENTS.items():
    selected,_,hints=p.expand(dict(engines=[]),[],[],[],browser=False,incidents=[kind,kind])
    assert {c.name for c in selected}==set(examples)
    assert all(hints['reasons'][c.name]==['incident/'+kind] for c in selected)
try:
    p.expand(dict(engines=[]),[],[],[],browser=False,incidents=['untrusted command'])
except ValueError:
    pass
else:
    raise AssertionError('Unknown incident accepted')

files=scope.snapshot(root)
inventory=registry.build(root,files)
engines={row['id']:row for row in inventory['engines']}
names={c.name for c in s.RULES}
assert not names.intersection(p.EXAMPLES)
assert set(p.ROUTES)<=engines.keys()
for name,example in p.EXAMPLES.items():
    assert any(arg in files for arg in example.argv),name
    assert name in p.MARKERS
for key,routes in p.ROUTES.items():
    assert routes or p.HOLDS[key]
    assert set(routes.split()) <= names|p.EXAMPLES.keys()
def plan(paths, browser=True, data=inventory):
    current, unmatched=s.select(root,files,set(paths))
    result,remaining,info=p.expand(data,set(paths),current,unmatched,browser=browser)
    byname={r.name:r for r in result}
    assert len(byname)==len(result)
    assert all(byname[c.name].argv==c.argv for c in current)
    return byname,remaining,info

baseline={path for row in engines.values() for path in row['files']}
before={path for path in baseline if any(s.matches(path,c.triggers) for c in s.RULES)}
routes,left,policy=plan(baseline)
assert not (before & set(left))
assert set(policy['examples'])==set(engines)
assert set(policy['gaps'])=={'local-agents'}|set(engines).difference(p.ROUTES)
assert not any('ship' in c.argv or 'supervisor.py' in c.argv for c in routes.values())
assert not plan(['game/unmapped.js'])[0]
assert plan(['game/unmapped.js'])[1]==['game/unmapped.js']
assert not plan(['design/engines.md','TODO.md'])[0]
assert plan(['tools/local_agents/supervisor.py'])[2]['gaps']==['local-agents']
unknown=dict(id='future',sources=['game/removed/*.js'],plans=[],used_by=[],catalog='catalog',effective_revision='1')
assert plan(['game/removed/old.js'],data={'engines':[unknown]})[2]['gaps']==['future']
worker,_,impact=plan(['campaign/offline/worker.js'])
assert {'journey','save-writer','save-runtime','save-snapshot'} <= worker.keys()
assert 'sync' in impact['downstream']
rule,_,info=plan(['game/dm-rules.js'])
assert {'action-grants','rolls','focus','buffs','play-soul'} <= rule.keys()
assert '--controls' in rule['play-soul'].argv
thin,_,info=plan(['game/dm-rules.js'],False)
assert 'play-soul' in info['unavailableControls'] and '--controls' not in thin['play-soul'].argv
c=worker['save-runtime']
key=lambda c,f:run.check_key(c,f,None,root)
assert key(c,files)==key(c,{**files,'unrelated.txt':'different'})
assert key(c,files)!=key(c,{**files,'campaign/offline/worker.js':'different'})
assert key(c,files)!=key(p.replace(c,revisions=(('saves','test'),)),files)
with tempfile.TemporaryDirectory() as td:
    root2=Path(td)
    directory=root2/'private/demo/journeys/door-xxxxxx'
    directory.mkdir(parents=True)
    proof=directory/'observations.json'
    proof.write_text('observations')
    result={'detail':{'playtest':{'directory':directory.name}}}
    p.bind_proof(root2,root2/'private/demo',result)
    assert p.proof_present(root2,result)
    proof.write_text('edited')
    assert not p.proof_present(root2,result)
cases=[dict(layer='controls',case=char*64,status='failed',cause='b'*64) for char in 'ac']
rows=[dict(name='play-soul',state='failed',key='e'*64,detail={'playtest':{'exceptions':cases}}),
      dict(name='play-door',state='passed')]
reasons={'reasons':{'play-soul':['mystic'],'play-door':['movement']}}
issue,=p.findings(rows,reasons)
assert issue['locations']==['a'*64,'c'*64] and issue['checks']==['play-soul']
assert p.findings(rows*2,reasons)==[issue]
assert p.findings([{**rows[0],'key':'f'*64}],reasons)[0]['key']!=issue['key']
print('PASS parity',len(engines),'engines',len(before),'previous matches retained,',
      len(baseline)-len(left),'assigned files,',len(routes),'checks, one finding from two affected cases')
