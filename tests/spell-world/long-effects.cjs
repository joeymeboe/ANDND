'use strict';
// External consumer check of the paired host and measured field, including
// the revised dotted-stamp, vulnerability and zero-HP boundaries.
const assert=require('node:assert/strict');
const {setup}=require('./cast.cjs'),{cold}=require('./knowledge.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {longEffect}=require('../../campaign/spell-engine/long-effects.cjs');
const {advance}=require('../../campaign/spell-support.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const feast=require('../../campaign/spell-levels/6/heroes-feast.cjs');
const form=require('../../campaign/spell-levels/6/create-homunculus.cjs');
const no=()=>assert.fail('unexpected roll');
const result=[];
for(const actor of ['hero','ally'])for(const rank of [6,7])for(const mode of ['meal','ordinary','vulnerable','down','dead']){
  const {state:s,choice,scene,other}=setup('field',actor);
  const isMeal=mode==='meal',spell=isMeal?feast:form;
  for(const u of Object.values(s.units))u.place='hall.1';
  const u=s.units[actor];u.resist=['piercing'];
  if(['vulnerable','down','dead'].includes(mode))u.vulnerable=['piercing'];
  if(mode==='down')u.hp=8;
  if(mode==='dead')u.hp=u.maxHp=4;
  const stock=isMeal?[feast.component.material]:form.component.material.alternatives[0];
  const items=stock.map(m=>({id:'one-'+m.id,type:m.id,owner:actor,copper:m.minCopper,quantity:1}));
  const build=isMeal?{cls:'cleric',mods:{wis:4}}:{cls:'wizard',mods:{int:4}};
  s.casters[actor]={...derive(library,{...build,actor,level:13,learned:[spell.id],prepared:[spell.id]}),
    components:{freeHands:1,focusTypes:[],canSpeak:true,armorProficient:true,items}};
  const q={...choice,id:spell.id,rank,targets:[],...(isMeal?{point:{...s.units[other].position}}:{})};
  const handlers=[longEffect(spell,isMeal?{}:{reviewedForm:'mm-homunculus'})];
  const engine=create(library,scene,handlers);
  const journal=segment(library,scene,s,handlers);
  const cmd={kind:'confirm',choice:q,quote:engine.quote(s,q),replace:null};
  let record=journal.append(journal.begin(),cmd,no);
  const seconds=isMeal?600:3600;
  const wait=(duration,draw=no)=>journal.append(cold(record),{kind:'elapsed',revision:record.state.revision,seconds:duration,interrupt:false},draw);
  record=wait(seconds-1);
  assert.deepEqual(record.state.casters,s.casters);
  const done=wait(1,isMeal?no:n=>{assert.equal(n,4);return 2});
  const end=journal.restore(cold(done));
  assert.deepEqual(end,done.state);assert.equal(end.clock,seconds);
  const paid=end.casters[actor];assert.equal(paid.pools['slot-'+rank].remaining,0);
  assert.equal(paid.components.items.filter(i=>i.quantity).length,isMeal?0:1);
  const row={actor,rank,mode,seconds,paid:1};
  if(isMeal){
    const instance='cast-'+end.revision;
    assert.equal(end.feasts[instance].stamp,'fixture.1');
    const e={instance,stamp:s.sceneStamp,actor,kind:'eat',revision:end.revision};
    const proof={instance,stamp:e.stamp,place:'hall.1',start:end.clock,confirmed:true,fullHour:[actor,other]};
    advance(end,3599);
    assert.throws(()=>engine.eat(end,e,proof,()=>1));
    advance(end,1);
    for(const patch of [{stamp:'elsewhere'},{place:undefined},{fullHour:[actor,actor]}])
      assert.throws(()=>engine.eat(end,e,{...proof,...patch},()=>1));
    const missing=cold(end);delete missing.units[other].place;
    assert.throws(()=>engine.eat(missing,e,proof,()=>1));
    const fed=engine.eat(cold(end),e,proof,n=>{assert.equal(n,10);return 4});
    assert.equal(fed.units[actor].hp,u.hp+8);
    assert.deepEqual(fed.units.guardian,s.units.guardian);
    assert.deepEqual(fed.casters,end.casters);assert.equal(fed.clock,4200);
    assert.throws(()=>engine.eat(fed,{...e,revision:fed.revision},proof,()=>1));
    row.meal=fed.clock;row.gain=8;
  }else{
    assert.equal(end.last.events[0].delta.damage,mode==='ordinary'?4:8);
    assert.equal(!!end.units[actor].dead,mode==='dead');
    assert.equal(!!end.last.creation,!['dead','down'].includes(mode));
    assert.deepEqual(Object.keys(end.units),Object.keys(s.units));
    row.remaining=end.units[actor].hp;row.creationRequested=!!end.last.creation;
  }
  result.push(row);
}
console.log(JSON.stringify(result));
