'use strict';
const assert=require('node:assert/strict'),{setup}=require('./cast.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const levels=require('../spell-levels.cjs');
function verify(id){
  const rows=[],mass=id==='mass-healing-word',entry=levels.one(id);
  for(const rank of entry.scope.castRanks)for(const actor of ['hero','ally'])for(const mode of ['board','field','room']){
    const {state:s,other,geometry:g,cast}=setup(mode,actor);
    g.permitted[actor]=[id];
    const p=derive(library,{actor,cls:'cleric',mods:{wis:4},level:13,learned:[id],prepared:[id]});
    p.components={canSpeak:true,armorProficient:true,freeHands:1,items:[],focusTypes:[]};
    s.casters[actor]=p;
    Object.assign(s.units[other],{hp:0,maxHp:100,deathSaves:{success:2,failure:1},
      conditions:['blinded','deafened','disease','poisoned'].map(kind=>({kind,id:kind}))});
    const targets=mass?[other,actor]:[other];
    const q={schema:1,actor,id,mode:'slot',provider:'class',revision:1,rank,targets,trigger:null};
    const start=structuredClone(s),ticket=cast.quote(s,q);
    assert.deepEqual(s,start);
    const n=mass?rank-2:0,amount=mass?4+2*n:rank===6?70:80;
    const draw=d=>{assert.equal(d,4);return 2};
    const journal=segment(library,cast.scene,s),cmd={kind:'confirm',choice:q,quote:ticket.approval,replace:null};
    const record=journal.append(journal.begin(),cmd,draw),next=record.state;
    assert.deepEqual(journal.restore(JSON.parse(JSON.stringify(record))),next);
    assert.throws(()=>journal.append(record,cmd,()=>assert.fail('duplicate draw')));
    assert.equal(next.units[other].hp,amount);assert.deepEqual(next.units[other].deathSaves,{success:0,failure:0});
    assert.equal(next.units[actor].hp,mass?18:15);assert.equal(record.events[0].rolls.length,n);
    assert.equal(next.turn.actions,mass?1:0);assert.equal(next.turn.bonus,!mass);
    assert.equal(next.casters[actor].pools['slot-'+rank].remaining,p.pools['slot-'+rank].remaining-1);
    assert.deepEqual(next.units[other].conditions.map(c=>c.id),mass?['blinded','deafened','disease','poisoned']:['poisoned']);
    const bad=structuredClone(s);bad.units[other].hidden=true;
    assert.throws(()=>cast.confirm(bad,q,ticket,null,draw));
    assert.deepEqual(bad.casters,start.casters);
    for(const type of ['undead','construct']){
      const immune=structuredClone(s);immune.units[other].type=type;
      const result=cast.confirm(immune,q,cast.quote(immune,q),null,draw);
      assert.deepEqual(result.units[other],immune.units[other]);
    }
    assert.throws(()=>cast.quote(s,{...q,targets:[other,other]}));
    const denied=structuredClone(s);denied.casters[actor].components.canSpeak=false;
    assert.throws(()=>cast.quote(denied,q));assert.deepEqual(s,start);
    rows.push({id,rank,actor,mode,restored:true,hp:amount,rolls:n});
  }
  return rows;
}
module.exports={verify};
