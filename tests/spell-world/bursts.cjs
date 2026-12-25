// Measured synthetic spell levels. All rolls are explicit independent vectors.
'use strict';
const assert=require('node:assert/strict');
const library=require('../spell-source-join.cjs'),levels=require('../spell-levels.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const T=require('../../game/spell-timing.js');
const fire=require('../spell-levels/3/fireball.cjs'),chain=require('../spell-levels/6/chain-lightning.cjs');
function run(f,actor,rank){
  const {spell}=f,area=f===fire;
  const geometry=f.field(),seat=id=>id==='hero'?actor:id;
  const units={};
  for(const e of geometry.entities){
    const {id,...facts}=e;
    units[seat(id)]={...facts,hp:100,maxHp:100,conditions:[],...(e.kind==='object'?{autoFailSaves:['dex']}:{saves:{dex:2}})};
  }
  const caster=derive(library,{actor,cls:'wizard',level:13,mods:{int:4},learned:[spell.id],prepared:[spell.id]});
  caster.components={freeHands:1,armorProficient:true,canSpeak:true,focusTypes:[],items:[{owner:actor,type:'components',id:'pouch',quantity:1}]};
  const start={revision:1,clock:0,context:'board',units,casters:{[actor]:caster},effects:[],turn:T.start(actor)};
  const scene=s=>({...geometry,revision:s.revision,entities:Object.entries(s.units).map(([id,u])=>({id,...u}))});
  const q={schema:1,id:spell.id,actor,mode:'slot',rank,revision:1,provider:'class',trigger:null,
    targets:area?[]:chain.names.slice(0,rank-2),...(area?{point:fire.at}:{})};
  const engine=create(library,scene,[spell]),journal=segment(library,scene,start,[spell]);
  const before=structuredClone(start),quote=engine.quote(start,q);
  assert.deepEqual(before,start);assert(!JSON.stringify(quote).includes('unseen'));
  const dice=area?rank+5:10,raw=dice*3;
  const expected=area?[['edge',15],['bent',14],['unseen',15]]:
    chain.names.slice(0,rank-2).map((id,i)=>[id,id==='book'?null:i%2?14:15]);
  const rolls=Array.from({length:dice},()=>[area?6:8,3]).concat(expected.filter(([,v])=>v!==null).map(([,v])=>[20,v]));
  const cmd={kind:'confirm',choice:q,quote,replace:null};
  const next=journal.append(journal.begin(),cmd,(s,i)=>{assert.equal(rolls[i][0],s);return rolls[i][1]});
  const result=next.state;
  assert.deepEqual(next.events[0].rolls,rolls.map(([sides,value])=>({sides,value})));
  assert.deepEqual(result.last.events.filter(e=>e.save).map(e=>e.id),expected.map(e=>e[0]));
  for(const [id,roll] of expected)assert.equal(result.units[id].hp,100-(roll===15?Math.floor(raw/2):raw));
  if(area){
    assert.equal(result.units.book.burning,true);assert.equal(result.units.packed.burning,false);
    for(const k of ['outside','long'])assert.equal(result.units[k].hp,100);
  }
  assert.deepEqual(journal.restore(JSON.parse(JSON.stringify(next))),result);
  assert.throws(()=>journal.append(next,cmd,()=>assert.fail('second draw')),/stale/);
  const changed=structuredClone(start);
  if(area)changed.units.book.carriedBy=actor;
  else changed.units.book.position=changed.units.far.position;
  assert.throws(()=>engine.commit(changed,q,quote,null,()=>assert.fail('stale draw')),/confirmation changed|Invalid spell target/);
  assert.deepEqual(changed.casters,start.casters);
  assert.equal(result.turn.actions,0);
  assert.equal(result.casters[actor].pools[quote.pool].remaining,caster.pools[quote.pool].remaining-1);
  assert.deepEqual(start,before);
  return {id:spell.id,actor,rank,dice,raw,targets:expected.map(([id])=>[id,result.units[id].hp]),drawCount:rolls.length,restored:true};
}
const all=[];
for(const f of [fire,chain]){
  const entry=levels.one(f.spell.id);
  for(const rank of entry.scope.castRanks)for(const actor of ['hero','ally'])all.push(run(f,actor,rank));
}
assert.equal(all.length,14);
console.log(JSON.stringify(all));
