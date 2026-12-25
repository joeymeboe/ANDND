'use strict';
// Independent probes of the shared resolver. Level 5 owns real selection,
// geometry and grant tests. No production module is enrolled by this file.
const assert=require('node:assert/strict'),{test}=require('node:test');
const {pilot,scene,library}=require('./pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const timing=require('../../game/spell-timing.js');
const W=require('../../campaign/spell-world/targets.cjs');
const hold={id:'hold-monster',level:5,bind:W.bind,spec:({rank})=>({
  target:{kind:'creature',sight:true,range:90,max:rank-4},save:{ability:'wis',half:false},
  material:{id:'straight-iron'},hold:{exclude:'undead',condition:'paralyzed',seconds:60}})};
const mass={id:'mass-cure-wounds',level:5,spec:({rank})=>({
  target:{kind:'point',range:60},heal:{count:rank-2,sides:8,flat:null}}),
  bind(frame,actor,target,targets,point){
    const b=W.bind(frame,actor,{...target,area:{kind:'creature',shape:'sphere',size:30,includeOrigin:true}},[],point);
    assert(targets.every(id=>b.result.ids.includes(id)&&frame.known(actor,id)));
    return {...b,result:{...b.result,ids:targets.slice()}};
  }};
const engine=create(library,scene,[hold,mass]);
const never=()=>assert.fail('unexpected draw');
function sample(actor,spell,rank){
  const {state:s,choice,other}=pilot(actor);
  const book=[hold.id,mass.id];
  s.casters[actor]={...derive(library,{actor,cls:'bard',level:13,learned:book,mods:{cha:4}}),
    components:{freeHands:1,focusTypes:[],items:[{id:'bag',type:'components',quantity:1}],
      canSpeak:true,armorProficient:true}};
  for(const u of Object.values(s.units))Object.assign(u,{hp:5,maxHp:50});
  s.units[other].saves={wis:2};
  s.units.guardian.type='undead';
  const q={...choice,id:spell.id,rank,targets:[other,'guardian']};
  if(spell===mass)q.point={q:2,r:0};
  return {s,q,other};
}
for(const actor of ['hero','ally']){
  test(actor+' · Hold Monster skips undead and saves again at turn end',()=>{
    const {s,q,other}=sample(actor,hold,6);
    const quote=engine.quote(s,q),before=structuredClone(s);
    assert(!JSON.stringify(quote).includes('undead'));
    const changed=structuredClone(s);
    changed.units.guardian.type='unknown';
    assert.throws(()=>engine.quote(changed,q));
    changed.units.guardian.type='beast';
    changed.units.guardian.saves={wis:0};
    assert.throws(()=>engine.commit(changed,q,quote,null,never),/confirmation changed/);
    const held=engine.commit(s,q,quote,null,()=>14);
    assert.equal(held.last.rolls.length,1);
    assert.deepEqual(held.last.events[1],{id:'guardian',immune:true});
    assert.equal(held.casters[actor].pools['slot-6'].remaining,0);
    assert(engine.repeatDue(held,other));
    held.turn=timing.next(held.turn,other);
    const event={kind:'repeat-save',revision:held.revision,actor:other,turn:1};
    const done=engine.repeat(held,event,()=>15);
    assert(!engine.repeatDue(done,other));
    assert.equal(done.effects.length,0);
    assert.deepEqual(s,before);
  });
  test(actor+' · one healing sum for a selected subset and no healing for excluded types',()=>{
    for(const rank of [5,6,7]){
      const {s,q,other}=sample(actor,mass,rank);
      s.units.guardian.type=rank===6?'construct':'undead';
      const plan=engine.plan(s,q);
      assert.deepEqual(plan.approval.healing,{min:rank-2+4,max:8*(rank-2)+4});
      assert.throws(()=>engine.quote(s,{...q,targets:[other,other]}));
      assert.throws(()=>engine.quote(s,{...q,targets:[]}));
      for(const selected of [false,true]){
        const choose=selected?{...q,targets:[actor,...q.targets]}:q;
        const out=engine.commit(s,choose,engine.quote(s,choose),null,d=>{assert.equal(d,8);return 3});
        const hp=5+3*(rank-2)+4;
        assert.equal(out.last.rolls.length,rank-2);
        assert.equal(out.units[other].hp,hp);
        assert.equal(out.units[actor].hp,selected?hp:5);
        assert.equal(out.units.guardian.hp,5);
        assert.equal(out.casters[actor].pools['slot-'+rank].remaining,s.casters[actor].pools['slot-'+rank].remaining-1);
      }
    }
  });
}
