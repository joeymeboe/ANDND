"""Review literal registration and active spell grants in approved public source.
No recovered code is executed. Hash checked prior release entries are inert.
"""
import json,zlib,re,hashlib
from pathlib import Path
p=Path('private/architecture-audit')
sha=lambda b:hashlib.sha256(b).hexdigest()
records=json.loads((p/'1.5/recovery.json').read_text())
cases='beacon-of-hope spiritual-weapon zone-of-truth water-breathing water-walk revivify beast-sense speak-with-animals'.split()
prior={}
def inspect(path,data):
    out={}
    for name in cases:
        rows=[i for i,line in enumerate(data.splitlines(),1) if re.search(r'\b'+name.replace('-',r'[\s_-]?')+r'\b',line,re.I)]
        if rows:out[name]=rows
    return dict(path=path,sha256=sha(data.encode()),references=out)
with (p/'recovery/baseline.bin').open('rb') as f:
    for r in records['items']:
        path=r['path']
        if not path.startswith(('campaign/','game/')) or not path.endswith(('.cjs','.js')):continue
        f.seek(r['offset']);data=zlib.decompress(f.read(r['length']))
        assert r['sha256']==sha(data)
        prior[path]=inspect(path,data.decode())
approved={**json.load(open('campaign/offline/runtime/reader41.json')),**json.load(open('campaign/offline/runtime/reader53.json'))}
def refs(rows):
    return [r for r in rows if r['references'] or r['path'] in ['game/spell-data.js','game/house-choices43.js','game/tactics.js','campaign/quick-ritual.cjs','campaign/dm-house-battle43.cjs','campaign/session-senses43.cjs','campaign/spell-build/integration/overnight-exchange.cjs','campaign/spell-build/integration/overnight-exchange-live.cjs']]
current=[inspect(f,Path(f).read_text()) for f in approved if f.endswith(('.js','.cjs')) and Path(f).is_file()]
out={'priorCount':len(prior),'prior':refs(prior.values()),'currentCount':len(current),'current':refs(current),'seal':records['seal']}
grants={'game/'+name+'.js' for name in ('creator-classes','creator-growth43','creator-martial43','creator-spells43','expanded-classes44')}
assert {f for f,r in prior.items() if f.startswith('game/') and r['references']}==grants
for f in ['game/tactics.js','game/spell-data.js','campaign/quick-ritual.cjs','campaign/session-senses43.cjs']:
    assert not prior[f]['references']
out['classification']={key:'Prior grant only, no playable activation' for key in cases[:6]+['ritual-'+x for x in cases[3:5]+cases[6:]]}
out['mechanism']=['Prior client references only grant metadata. No matching playable list, tactical, senses or ritual activation.',
 'overnight-world-area and overnight-selector-reviewed contain proposals. overnight-exchange-live authorizes guiding-bolt only. Neither the personal exchange lists nor session-exchange-next admit these actions.',
 'Beacon healing reads an existing effect. No cast producer is registered. spell-house-field selfSpeech is a restricted benchmark, never the Barbarian ritual.',
 'Static literal review supplemented by dispatch inspection. The current paired phone proof verifies the visible status of grants.']
(p/'5.4/code/spell-reach.json').write_text(json.dumps(out,indent=1)+'\n')
print(len(prior),len(current))
for r in out['prior']:
    if r['references'] and (r['path'].startswith('game/') or 'house' in r['path'] or 'session' in r['path']):print(r['path'],','.join(r['references']))
