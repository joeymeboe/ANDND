'use strict';
const assert=require('node:assert/strict');
const {setup}=require('./overnight-access.cjs');
const {admit}=require('../../campaign/spell-build/admission.cjs');
const {create}=require('../../campaign/spell-build/integration/overnight-access.cjs');
const {measured}=require('../../campaign/spell-build/integration/overnight-world.cjs');
const {atPoint}=require('../../campaign/spell-build/integration/overnight-world-point.cjs');
const selected=['hold-person','mass-cure-wounds'];
function subjects(){
  const {s,opts:{library,geometryFor},g}=setup('ally',['heal'],selected);
  const unit=s.units.guardian;
  unit.saves={wis:3};
  s.casters.ally.components.focusTypes=['symbol'];
  s.casters.ally.components.items=[{id:'emblem',owner:'ally',type:'symbol',held:true,quantity:1}];
  g.permitted.ally=selected;
  const policies=measured(library,['hold-person'],()=>[{id:'guardian',label:'Guardian'}])
    .concat(atPoint(library,(s,actor)=>({actor,revision:s.revision,stamp:s.sceneStamp,reviewed:true,
      point:s.units.ally.position,id:'hero',label:'Companion near caster'})));
  const config={library,geometryFor,eligibleIds:selected,...admit(library,geometryFor,policies)};
  const known={kind:'save',roll:'normal',modifier:3};
  const witnessFor=(s,scope)=>({reviewed:true,scope,known,ability:'wis'});
  const api=create(config),before=structuredClone(s);
  const original=api.preview(s,'ally');
  const holds=original.filter(r=>r.id==='hold-person');
  const cures=original.filter(r=>r.id==='mass-cure-wounds');
  assert.deepEqual(holds.map(x=>x.rank),[2,3,4,5,6,7]);
  assert.match(holds[0].estimate,/WIS save DC 16 .*Save chance unknown .*Concentration up to 1 min/);
  assert.deepEqual(cures.map(x=>x.rank),[5,6,7]);
  assert.match(cures[0].estimate,/Heal 6–27 HP .*30 ft radius/);
  assert.equal(cures[0].cost,'Slot 5 · 2 left');
  assert.deepEqual(before,s);
  const hidden=structuredClone(s);hidden.units.guardian.saves.wis=-1;
  assert.deepEqual(api.preview(hidden,'ally'),original);
  const proved=create({...config,witnessFor}).preview(s,'ally');
  assert.match(proved.find(x=>x.id==='hold-person').estimate,/40% to save/);
  const wrong=create({...config,witnessFor:(s,q)=>({...witnessFor(s,q),ability:'cha'})});
  assert.deepEqual(wrong.preview(s,'ally'),original);
  s.casters.ally.components.items=[];
  assert.deepEqual(api.preview(s,'ally').map(r=>r.id),Array(3).fill('mass-cure-wounds'));
  return original.length;
}
function darts(){
  const {s,opts:{library,geometryFor},g}=setup('hero',['fire-bolt']);
  s.turnNo=1;
  const id='magic-missile';
  g.permitted.hero=[id];
  const policies=[{id,offers:()=>[{targets:Array(3).fill('guardian'),target:'Guardian · All three'}]}];
  const api=create({library,geometryFor,eligibleIds:[id],...admit(library,geometryFor,policies)});
  const rows=api.preview(s,'hero');
  assert.equal(rows.length,1);
  assert.match(rows[0].estimate,/^3 darts · 1d4 \+ 1 force/);
  assert.equal(rows[0].cost,'Slot 1 · 2 left');
  assert(!JSON.stringify(rows).includes('decision'));
  assert(api.resolve(s,'hero',rows[0].key).choice.decision);
  g.revision=s.revision-1;
  assert.throws(()=>api.resolve(s,'hero',rows[0].key));
  return rows.length;
}
if(process.argv[2]==='darts')console.log('N3 decision and stale geometry passed, board rows = '+darts());
else console.log('N3 additional preview joins passed, room rows = '+subjects()+', board rows = '+darts());
