"""Verify five nonspell statuses and join the ten grant-only assessments."""
from pathlib import Path
import hashlib,json,zlib,re
p=Path('private/architecture-audit');d=p/'5.4/code'
h=lambda x:hashlib.sha256(x).hexdigest()
r=json.loads((p/'1.5/recovery.json').read_text())
ids=['arcane-recovery','natural-recovery','deflect-missiles','turn-the-unholy','primeval-awareness','uncanny-dodge']
hits={i:{}for i in ids}
prior={}
with (p/'recovery/baseline.bin').open('rb')as f:
 for item in r['items']:
  k=item['path']
  if not k.startswith(('game/','campaign/')) or not k.endswith(('.js','.cjs')):continue
  f.seek(item['offset']);data=zlib.decompress(f.read(item['length']))
  assert h(data)==item['sha256']
  text=data.decode()
  if k in ['game/house-choices43.js','game/mastermind44.js','campaign/session-rest43.cjs','campaign/dm-house-battle43.cjs']:prior[k]=text
  for i in ids:
   regex=re.compile(r'\b'+i.replace('-',r'[ _-]?')+r'\b',re.I)
   if regex.search(text):hits[i][k]=[n for n,line in enumerate(text.splitlines(),1) if regex.search(line)]
for i in ids:assert i in prior['game/house-choices43.js']
for i in ids[:2]:assert i in prior['campaign/session-rest43.cjs'] and i not in Path('game/house-choices43.js').read_text()
for i in ids[2:5]:
 assert set(hits[i]).issubset({'game/creator-martial43.js','game/house-choices43.js','campaign/character-build/expansions/index.cjs','campaign/dm-spell-paths.cjs'}),hits[i]
assert "subclass==='mastermind'" in prior['game/mastermind44.js'] and "mastermind(a)" in prior['campaign/dm-house-battle43.cjs']
status=json.loads((d/'spell-reach.json').read_text())['classification']
status.update({'arcane-recovery':'Prior short-rest action, mislabeled inactive. Restored accurate label plus eligible third-level choice for spent slot.',
 'uncanny-dodge':'Mastermind only in both live resolvers before and after. Explicit Assassin hold, no inherited usable command removed.',
 'primeval-awareness':'Prior creator hold. Primal Awareness replacement metadata is not an activation.',
 'turn-the-unholy':'Prior creator hold, no executable offer found.',
 'deflect-missiles':'Prior creator hold, no executable offer found.'})
assert len(status)==15
rows=json.loads((d/'recovery.json').read_text())['rows']
assert [x['id']for x in rows]==ids[:2][::-1] and all(x['remaining']==0 and x['staleRefused'] for x in rows)
report=dict(status=status,additional='Natural Recovery shares the corrected label and rank 3 allocation.',scope='Reviewed prior public engine and campaign script references, admission gates and current command paths. No evidence for removal of any earned usable action in these cases. Character-specific exclusions remain explicit.',refs=hits,seal=r['seal'],proof={str(f):h(f.read_bytes()) for f in [d/'recovery.json',d/'spell-reach.json',d/'before-recovery/rest.json',d/'inactive.json',Path('campaign/session-rest43.cjs'),Path('campaign/session-desktop40.cjs'),Path('game/house-choices43.js'),Path('game/mastermind44.js'),Path('campaign/dm-house-battle43.cjs')]})
(d/'held.json').write_text(json.dumps(report,indent=1)+'\n')
