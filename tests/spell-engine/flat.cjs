// flat-r21. Synthetic creature trials kept above zero HP. Never register
// these descriptors with a production reader or call an object finalizer.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {pilot,scene,library}=require('./pilot.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {handlers}=require('../../campaign/spell-engine/handlers.cjs');
const probe={id:'disintegrate',level:6,spec:({rank})=>({
  target:{kind:'creature',range:60,sight:true},material:{id:'lodestone-and-dust'},
  save:{ability:'dex',half:false},damage:{type:'force',count:rank===6?10:13,sides:6,flat:40}
})};
const engine=create(library,scene,[probe]);
const cold=s=>JSON.parse(JSON.stringify(s));
function sample(actor,rank){
  const {state:s,choice}=pilot(actor);
  const spells=[probe.id];
  s.casters[actor]={...derive(library,{actor,cls:'wizard',level:13,mods:{int:4},learned:spells,prepared:spells}),
    components:{freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],
      items:[{owner:actor,id:'bag',type:'components',quantity:1}]}};
  Object.assign(s.units.guardian,{hp:160,maxHp:160,temp:0,saves:{dex:2}});
  return {s,q:{...choice,id:probe.id,rank,targets:['guardian']}};
}
function refused(s,q,quote){
  const before=structuredClone(s);
  let n=0;
  assert.throws(()=>engine.commit(s,q,quote,null,()=>{n++;return 1}));
  assert.equal(n,0);
  assert.deepEqual(s,before);
}
for(const actor of ['hero','ally'])for(const [rank,count,sum] of [[6,10,70],[7,13,79]]){
  test(actor+' · rank '+rank+' adds 40 once before defenses, save negates, both pay once',()=>{
    for(const [d20,resists,loss] of [[14,false,sum],[14,true,Math.floor(sum/2)],[15,false,0]]){
      const {s,q}=sample(actor,rank);
      if(resists)s.units.guardian.resist=['force'];
      const before=structuredClone(s),plan=engine.plan(s,q);
      assert.deepEqual(plan.approval,engine.quote(s,q));
      assert.equal(plan.parameters.dc,17);
      assert.deepEqual(plan.parameters.damage,{type:'force',sides:6,count,flat:40});
      assert.deepEqual(plan.debit,{pool:'slot-'+rank,units:1,before:1,after:0,when:'confirmation',items:[]});
      const journal=segment(library,scene,s,[probe]);
      const tape=[...Array.from({length:count},()=>({sides:6,value:3})),{sides:20,value:d20}];
      let calls=0;
      const command={kind:'confirm',choice:q,quote:plan.approval,replace:null};
      const saved=journal.append(journal.begin(),command,(sides,index)=>{
        assert.equal(index,calls++);
        assert.equal(sides,tape[index].sides);
        return tape[index].value;
      });
      const out=saved.state,paid=structuredClone(s.casters);
      paid[actor].pools['slot-'+rank].remaining--;
      assert.equal(calls,count+1);
      assert.deepEqual(out.last.rolls,tape);
      assert.deepEqual(out.casters,paid);
      assert.equal(out.turn.actions,0);
      assert.equal(out.units.guardian.hp,160-loss);
      assert.equal(out.last.events.length,1);
      const [event]=out.last.events;
      assert.equal(event.id,'guardian');
      assert.equal(event.save.total,d20+2);
      assert.equal(event.save.passes,d20===15);
      if(!loss){
        assert.equal(event.negated,true);
        assert.deepEqual(out.units,s.units);
      }else{
        assert.deepEqual(event.part,{type:'force',values:Array(count).fill(3),sum});
        assert.equal(event.delta.damage,loss);
      }
      assert.deepEqual(journal.restore(cold(saved)),out);
      refused(out,q,plan.approval);
      assert.deepEqual(s,before);
    }
  });
  test(actor+' · rank '+rank+' rejects unseen, moved, unfunded and ineligible targets before any draw',()=>{
    const {s,q}=sample(actor,rank),quote=engine.quote(s,q);
    for(const change of [x=>x.units.guardian.hidden=true,x=>x.units.guardian.position.q=5,
      x=>x.units.guardian.position.q=13,x=>delete x.units.guardian.saves.dex,
      x=>x.casters[actor].pools['slot-'+rank].remaining=0,x=>x.casters[actor].components.items=[]]){
      const bad=cold(s);
      change(bad);
      refused(bad,q,quote);
    }
    assert.throws(()=>engine.quote(s,{...q,targets:[actor,'guardian']}));
    assert.throws(()=>create(library,scene).quote(s,q));
  });
}

test('only the reviewed save and ranked damage formula admit a flat term',()=>{
  function resolve(handler,rank){
    const read=handlers(library,[handler]);
    return read(library.lookup(handler.id),{id:handler.id,rank,dc:17},{characterLevel:13});
  }
  for(const rank of [6,7])for(const edit of [x=>delete x.damage.flat,x=>x.damage.flat=39,
    x=>x.damage.flat='40',x=>x.damage.count=rank===6?13:10,x=>x.damage.sides=8,
    x=>x.save.half=true,x=>x.target.sight=false,x=>x.target.max=2]){
    const spec=probe.spec({rank});
    edit(spec);
    assert.throws(()=>resolve({...probe,spec:()=>spec},rank));
  }
  const other={id:'chain-lightning',level:6,spec:()=>({material:{id:'amber-wire-and-pins'},
    target:{kind:'creature',range:150,sight:true},save:{ability:'dex',half:true},
    damage:{type:'lightning',count:10,sides:8}})};
  assert.equal(resolve(other,6).damage.count,10);
  for(const flat of [0,40]){
    const spec=other.spec();
    spec.damage.flat=flat;
    assert.throws(()=>resolve({...other,spec:()=>spec},6));
  }
});
