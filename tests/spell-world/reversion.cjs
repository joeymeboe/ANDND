// Independent consumer for Chat 3's paired form finalizer. Earn the Wizard
// book, resolve on the measured room and board and restore each transaction.
'use strict';
const assert=require('node:assert/strict');
const {setup}=require('./cast.cjs');
const {cold,hash}=require('./knowledge.cjs');
const {caster}=require('../dm-spell-mage.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const shape=require('../../campaign/spell-levels/4/polymorph.cjs');
const ray=require('../../campaign/spell-levels/6/disintegrate.cjs');
const {finish}=require('../../campaign/dm-spell-reversion.cjs');
const rows=[],target='guardian',form='sample';
const sample={type:'beast',cr:1,maxHp:10,ac:12,saves:{dex:0},conditions:[]};
for(const actor of ['hero','ally'])for(const rank of [6,7])for(const mode of ['room','board']){
  const raw=rank===6?70:79;
  for(const kind of ['last','zero','ward','buffer']){
    const {state:s,other,choice,scene}=setup(mode,actor);
    const hp=raw-10+Number(kind==='last');
    Object.assign(s.units[target],{level:2,shapechanger:false,hp,maxHp:100,
      gear:[{id:'plain',magic:false},{id:'enchanted',magic:true}]});
    s.casters[actor]=caster(actor,ray.id);
    const base=shape.begin(s,{id:shape.id,actor:other,target,form,rank:4,revision:s.revision},
      scene(s,other),{sample},null).state;
    const t=base.transforms[target];
    base.effects.push({spell:shape.id,caster:other,target,instance:t.instance,start:0,until:t.until,concentration:true});
    if(kind==='ward')base.effects.push({spell:'death-ward',target,caster:actor,instance:1,start:0,until:25});
    if(kind==='buffer')base.units[target].temp=4;
    const q={...choice,revision:base.revision,id:ray.id,rank,targets:[target]};
    const e=create(library,scene,[ray]),command={kind:'cast',choice:q,quote:e.quote(base,q)};
    const j=segment(library,scene,base,[ray],{execute(before,cmd,draw){
      const after=e.commit(before,cmd.choice,cmd.quote,null,draw);
      const proof={actor,target,equipmentComplete:true,formInstance:t.instance,instance:after.revision};
      if(kind==='zero'){
        assert.throws(()=>finish(before,after,{...proof,formInstance:t.instance+1}));
        assert.throws(()=>finish(before,after,{...proof,equipmentComplete:false}));
        const temp=cold(before);temp.transforms[target].original.temp=2;
        assert.throws(()=>finish(temp,after,proof));
        const stale=cold(before);stale.effects=[];
        assert.throws(()=>finish(stale,after,proof));
      }
      return finish(before,after,proof);
    }});
    const tape=Array(rank===6?10:13).fill(3).concat(1);
    const record=j.append(j.begin(),command,d=>{
      assert.equal(d,tape.length===1?20:6);return tape.shift();
    });
    const result=j.restore(cold(record)),u=result.units[target];
    assert.deepEqual(tape,[]);assert.deepEqual(result,record.state);
    assert.equal(result.last.events[0].part.sum,raw);
    assert.equal(result.casters[actor].pools['slot-'+rank].remaining,0);
    assert.deepEqual(result.casters[other],base.casters[other]);
    assert.equal(u.hp,({last:1,zero:0,ward:1,buffer:4})[kind]);
    assert.equal(!!u.dust,kind==='zero');
    assert.equal(!!result.transforms,kind==='ward');
    assert(!result.effects.some(x=>x.spell==='death-ward'));
    if(kind!=='ward'){
      assert.equal(result.last.reversion.excess,raw-10-(kind==='buffer'?4:0));
      assert.deepEqual(u.gear.map(i=>i.id),kind==='zero'?['enchanted']:['plain','enchanted']);
    }
    assert.throws(()=>j.append(record,command,()=>3));
    rows.push({actor,rank,mode,kind,hp:u.hp,dust:!!u.dust,form:!!result.transforms,digest:hash(record)});
  }
}
console.log(JSON.stringify(rows));
