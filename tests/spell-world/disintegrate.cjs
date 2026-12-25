'use strict';
const assert=require('node:assert/strict');
const {setup}=require('./cast.cjs');
const {cold}=require('./knowledge.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const spell=require('../../campaign/spell-levels/6/disintegrate.cjs');
const shape=require('../../campaign/spell-levels/4/polymorph.cjs');
const results=[];
for(const actor of ['hero','ally'])for(const rank of [6,7]){
  const dice=rank===6?10:13,amount=40+dice*2;
  for(const kind of ['survive','dust','ward','save','immune','resist','form','excess']){
    const {state:s,choice,scene}=setup('room',actor),key='guardian',u=s.units[key];
    const hp=kind==='survive'?amount+1:amount;
    Object.assign(u,{hp,maxHp:100,saves:{dex:0},gear:[{magic:true},{magic:false}]});
    if(kind==='ward')s.effects.push({target:key,spell:'death-ward',caster:actor,until:600});
    if(kind==='immune')u.immune=['force'];
    if(kind==='resist')u.resist=['force'];
    const transformed=['form','excess'].includes(kind);
    if(transformed){
      const original={...cold(u),hp:amount-10+Number(kind==='form')};
      s.transforms={[key]:{instance:1,original,form:'beast',owner:actor,until:900}};
      Object.assign(u,{hp:10,maxHp:10,mayCast:false});
      delete u.gear;
    }
    const caster=derive(library,{actor,cls:'wizard',level:13,mods:{int:4},learned:[spell.id],prepared:[spell.id]});
    caster.components={freeHands:1,armorProficient:true,canSpeak:true,focusTypes:[],
      items:[{type:'components',id:'pouch',quantity:1,owner:actor}]};
    s.casters[actor]=caster;
    const q={...choice,id:spell.id,rank,targets:[key]},engine=create(library,scene,[spell]);
    const command={kind:'confirm',choice:q,quote:engine.quote(s,q),replace:null};
    const session={execute(before,cmd,draw){
      let after=engine.commit(before,cmd.choice,cmd.quote,null,draw);
      const proof={instance:after.revision,actor,target:key,equipmentComplete:true,resolvedForm:true};
      if(transformed){
        const event=after.last.events[0];
        assert.throws(()=>spell.finish(before,after,proof));
        // Use the owner's form transition once on the original pool. Only
        // cases without a ward, temporary HP or concentration are admitted.
        const restored=shape.transition(before,{revision:before.revision,target:key,instance:1,cause:'damage',damage:event.delta.damage});
        assert.equal(restored.excess,amount-10);
        after.units[key]=restored.state.units[key];delete after.transforms;
      }
      return spell.finish(before,after,proof);
    }};
    const reader=segment(library,scene,s,[spell],session);
    const tape=Array(dice).fill(2).concat(kind==='save'?17:16);
    const outcome=reader.append(reader.begin(),command,(sides,i)=>{assert.equal(sides,i===dice?20:6);return tape[i]});
    const n=reader.restore(cold(outcome)),g=n.units[key];
    assert.equal(n.casters[actor].pools['slot-'+rank].remaining,0);assert.equal(n.turn.actions,0);
    assert.equal(n.last.events[0].save.passes,kind==='save');
    assert.equal(!!g.dust,['dust','excess'].includes(kind));
    assert.equal(g.gear.length,g.dust?1:2);assert(g.gear[0].magic);
    if(g.dust){assert(g.dead);assert(!g.deathSaves)}
    const expected={survive:1,dust:0,ward:1,save:amount,immune:amount,resist:amount/2,form:1,excess:0};
    assert.equal(g.hp,expected[kind]);assert.deepEqual(n,outcome.state);
    assert.throws(()=>reader.append(outcome,command,()=>2));
    results.push({actor,rank,kind,amount,hp:g.hp,dust:!!g.dust,magicPreserved:true});
  }
}
console.log(JSON.stringify(results));
