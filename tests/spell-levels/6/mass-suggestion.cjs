'use strict';
const assert=require('node:assert/strict');
const {setup,cold,view,hash}=require('../../spell-world/knowledge.cjs');
const {one}=require('../../spell-levels.cjs');
const {id,apply,active,update}=require('../../../campaign/spell-levels/6/mass-suggestion.cjs');
const never=()=>assert.fail('unearned roll');
const results=[];
for(const actor of ['hero','ally'])for(const rank of one(id).scope.castRanks){
  const {s,event,other}=setup(actor);
  s.units.guardian.languages=['common'];
  s.units.listener=cold(s.units.guardian);
  s.units.listener.conditionImmunities=['charmed'];
  const target={feet:60,seen:true,hears:true,clear:true};
  const ready={sentences:['Wait here.'],language:'common',reasonable:true,harmful:false,reviewed:true};
  const room={stamp:'room',actor,dc:14,courses:{wait:ready,leave:{...ready,trigger:'bell',sentences:['Leave when the bell sounds.']},
    harm:{...ready,harmful:true},unreasonable:{...ready,reasonable:false}},
    observers:{[other]:target,guardian:target,listener:target}};
  const e=event(id,rank,['guardian',other,'listener'],'wait');
  for(const option of ['harm','unreasonable'])assert.deepEqual(apply(s,{...e,option},room,never).effects,[]);
  assert.throws(()=>apply(s,{...e,option:'private'},room,never));
  for(const change of [{hears:false},{seen:false},{clear:false},{feet:61}]){
    const bad=cold(room);bad.observers.guardian=change;
    assert.throws(()=>apply(s,e,bad,never));
  }
  const foreign=cold(s);foreign.units.guardian.languages=['elvish'];
  assert.throws(()=>apply(foreign,e,room,never));
  const rolls=[13,14];
  const a=apply(s,e,room,n=>{assert.equal(n,20);return rolls.shift()});
  assert.deepEqual(rolls,[]);assert.deepEqual(active(a,'guardian'),['wait']);
  assert.deepEqual(active(a,other),[]);assert.deepEqual(active(a,'listener'),[]);
  const until=s.clock+(rank===6?86400:864000);
  assert.equal(a.effects[0].until,until);
  assert.deepEqual(active({...a,clock:until},'guardian'),[]);
  const both=apply(s,{...e,option:'leave'},room,()=>1);
  assert.deepEqual(active(both,other),[]);
  const advance=(n,k,kind,data={})=>update(cold(n),{revision:n.revision,stamp:n.sceneStamp,actor:k,kind,instance:e.instance,...data},
    (a,b)=>a===actor&&b===other);
  const first=advance(both,'guardian','trigger',{trigger:'bell'});
  assert.deepEqual(active(first,'guardian'),['leave']);assert.deepEqual(active(first,other),[]);
  const free=advance(first,'guardian','done');
  assert.deepEqual(free.effects.map(e=>e.target),[other]);
  assert.deepEqual(advance(both,'guardian','damage',{amount:1,source:'listener'}).effects,both.effects);
  for(const source of [actor,other]){
    const damaged=advance(both,'guardian','damage',{amount:1,source});
    assert.deepEqual(damaged.effects,free.effects);
  }
  const over=advance({...both,clock:until},other,'trigger',{trigger:'bell'});
  assert.deepEqual(over.effects,[]);
  for(const k of [actor,other,'guardian','listener'])assert.deepEqual(view(a,k),view(s,k));
  results.push({actor,rank,until,failed:1,resisted:1,immune:1,publicMemory:[actor,other,'guardian'].map(k=>hash(view(a,k)))});
}
console.log(JSON.stringify(results));
