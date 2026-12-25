"""Propose only. No mutation of source, no evaluation of retired modules."""
from pathlib import Path
import hashlib,json,subprocess
P=Path('private/architecture-audit')
A=P/'4.1'
inspection=P/'5.4/inventory/pack-inspection.json'
info=json.loads(inspection.read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
manifest=[];preserved=[]
def plan(path,edits,contracts,requirements):
 p=Path(path);st=p.stat();before=p.read_bytes();lines=before.splitlines(keepends=True)
 assert p.absolute()==p.resolve() and st.st_nlink==1
 chain=info['chain'][path];assert chain[-1]['after']==sha(before)
 assert all(path not in files for files in info['membership'].values())
 ranges=[];after=before;prev=len(before)
 for start,end,label,replacement in sorted(edits,reverse=True):
  assert 1<=start<=end<=len(lines)
  i=sum(map(len,lines[:start-1]));j=sum(map(len,lines[:end]))
  assert j<=prev;prev=i
  ranges.append(dict(start=i,end=j,line=start,endLine=end,unit='byte',sha256=sha(before[i:j]),operation='replace',replacement=replacement,symbol=label))
  after=after[:i]+replacement.encode()+after[j:]
 subprocess.run(['node','--check'],input=after,check=True)
 assert not any(t in after for t in [b'module.exports',b'CampaignShelf66',b'function create(',b'commit(',b'adventure.restore',b'fromHouse(',b'start(x)',b'gameplay.bind',b'Party73Sync.observe'])
 for check in requirements: assert check.encode() in after,check
 frozen=[]
 for lo,hi in contracts:
  block=b''.join(lines[lo-1:hi])
  frozen.append(dict(first=lo,last=hi,sha256=sha(block),text=block.decode().splitlines()))
 preserved.append(dict(path=path,before=sha(before),requirements=requirements,contracts=frozen))
 manifest.append(dict(path=path,id=sha(('checkout:'+path).encode()),dev=st.st_dev,ino=st.st_ino,mode=st.st_mode&0o777,before=sha(before),after=sha(after),ranges=ranges,kind='mixed',group='pack54',rules=['3','8','13','17','32'],preserve='Sealed original, inert pack54-facts-v2.json, guarded metadata and existing active recovery, catalog and source readers. Preserve all storage keys, layout, version and replay checks, authored descriptions and licenses.',risk='Retire an excluded incomplete registration and dangling callback only. Direct old calls must fail. Never promote a saved projection or give up original or backup data.',approval=False))
plan('game/pack-adventure66.js',[
 (1,3,'remove global and unused dependency injection',"""// Historical pack format constraints. No gameplay or saved-state adoption.
(()=>{
"""),
 (7,9,'remove unused navigation and create selector',"""  function layoutChecks(input){
"""),
 (12,12,'removed routing index',''),
 (36,47,'remove dead route calls and gameplay bind; retain format discriminator',"""    const rules=p.version===2;
"""),
 (51,62,'remove writer and restore entry; retain expected-state format',"""    const expected=({commands,initial,house75,...state})=>JSON.stringify(rules?{...state,commands}:state);
    function checkEnvelope(json){
"""),
 (72,90,'drop unbound replay and exported reader',"""      throw Error('Retired gameplay binding');
    }
  }
  throw Error('Retired gameplay binding');
})();
""")],[(10,11),(21,32),(38,44),(48,50),(56,61),(63,71),(73,74),(80,81)],['Invalid interior interaction','room.grid,anchors','Incompatible pack save','LAYOUT_MISMATCH','rules?{...state,commands}:state','Retired gameplay binding'])
plan('game/expedition65/world.js',[
 (2,4,'remove global and bind only licensed facts',"""// CC BY-SA 3.0. See data.js for the source. Descriptions and v1 format only.
((pack)=>{
"""),
 (17,33,'remove obsolete handler claims',''),
 (51,56,'remove obsolete replay claim',''),
 (59,64,'withdraw obsolete save and restore; retain envelope checks',"""  function checkEnvelope(json){
    const x=typeof json==='string'?JSON.parse(json):json;
"""),
 (67,74,'remove dead replay and stale dependencies, preserve unconditional refusal',"""    throw Error('Retired expedition gameplay');
  }
  throw Error('Retired expedition gameplay');
})(typeof Mine65!=='undefined'?Mine65:require('./data.js'));
""")],[(1,2),(10,16),(34,50),(57,66),(69,69)],['Louis Lucien','CC BY-SA 3.0','Exposed staircase','Investigate the chest','mine-2014-v1','x.party.length!==2','Retired expedition gameplay'])
client=Path('game/expedition65/client.js').read_text().splitlines()
notice=client[50].split("copy('")[1].split("')")[0]
plan('game/expedition65/client.js',[
 (1,74,'withdraw create, UI, obsolete sync and departure callbacks; retain attribution and refuse',"""// Gunpowder & Goblins by Louis Lucien, CC BY-SA 3.0. See data.js.
// """+notice+"""
// ANDND adapts 2014 rules for a two-character party, including expedition class abilities and enemy tactics.
// legacy-recovery.js checks and exports existing envelopes read-only. It does not replay them.
// Never fall back from an incompatible head.
throw Error('Retired expedition gameplay');
""")],[(5,6),(8,10),(15,24),(30,40),(49,52),(62,68)],[notice,'Louis Lucien','Retired expedition gameplay'])
plan('game/campaign-catalog.js',[
 (1,31,'withdraw unreachable campaign shelf, selector global and stale lifecycle callbacks',"""// Current titles come from CampaignCatalog in game/build.cjs. Historical keys remain read-only.
// andnd.expedition65, andnd.adventure.1.<id>, .run.1.<slot> and .previous.
// Linked slot identity uses ['andnd.world75', village.id, play].
throw Error('Retired campaign selector');
""")],[(5,18),(29,29)],['CampaignCatalog in game/build.cjs','andnd.world75','Retired campaign selector'])
for x in ['campaign/catalog66/index.cjs','game/legacy-recovery.js','game/party73-sync.js','campaign/party73-sync.cjs','game/expedition65/data.js','game/expedition65/scene.js','game/expedition65/combat.js','game/gameplay67-engine.js','game/world72.js']:
 assert Path(x).is_file()
facts=dict(origin=sha(inspection.read_bytes()),records=preserved,conditions=['Catalog66 retains live capacity checks for two connected party squares and three encounter squares.','Prior layouts bind grid and action coordinates. Version one excludes commands from expected state. Version two includes commands. Exact order, duplicate operation refusal, both seat identities and House source digest remain mandatory.','Only torn bytes permit fallback. Incompatible revisions, different linked departures and suspicious backups must never replace a later head. Public signed readers remain unchanged.'])
for name,body in [('pack54-facts-v2.json',json.dumps(facts,indent=1)+'\n'),('projected-pack54-v2.jsonl',''.join(json.dumps(r,separators=(',',':'))+'\n' for r in manifest))]:
 p=A/name
 if p.exists():assert p.read_text()==body
 else:p.write_text(body)
 print(name,sha(body.encode()))
print(len(manifest),sum(len(r['ranges'])for r in manifest))
