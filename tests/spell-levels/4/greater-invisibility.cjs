'use strict';
const assert=require('node:assert/strict');
const {cold,run,scene,no}=require('../../../evidence/production/spells/6.5/phone-a2/fixtures.cjs');
run('greater-invisibility',{
  seconds:60,willing:false,
  prepare({state,other}){
    state.units[other].willing=false;
  },
  verify({actor,state,other,q,engine,h,after,suppressed,expired,temp}){
    const {bind}=temp('campaign/spell-world/targets.cjs');
    const {list}=temp('campaign/spell-engine/conditions.cjs');
    const {apply}=temp('campaign/spell-engine/attacks.cjs');
    assert(list(after,other).some(c=>c.kind==='invisible'));
    const own={...q,targets:[actor]};
    const self=engine.commit(state,own,engine.quote(state,own),null,no);
    assert(h.invisible(self,actor));assert(!h.invisible(self,other));
    const measure=(s,sight,perceives)=>bind(h.view(s,scene(s),actor,perceives),
      actor,{kind:'creature',range:10,sight},[other]);
    assert.throws(()=>measure(after,true));
    assert.deepEqual(measure(after,false).result.ids,[other]); // location already known
    assert.deepEqual(measure(after,true,()=>true).result.ids,[other]);
    const wall=cold(after);wall.barrier=1;
    assert.throws(()=>measure(wall,true,()=>true));
    const hidden=cold(after);hidden.units[other].hidden=true;
    assert.throws(()=>measure(hidden,false));
    for(const s of [suppressed,expired]){
      assert(!h.invisible(s,other));assert.deepEqual(measure(s,true).result.ids,[other]);
    }
    const kit=cold(after);
    for(const prop of ['wornBy','carriedBy']){
      kit.units.coat={kind:'object',[prop]:other};
      assert(h.invisible(kit,'coat'));
      delete kit.units.coat[prop];assert(!h.invisible(kit,'coat'));
    }
    const attack=(from,to,negate)=>{
      const s=cold(after),mods=h.modifiers(s,from,to,negate);
      s.attackModifiers={[from]:{[to]:mods}};
      const dice=[4,11];
      const [event]=apply(s,{actor:from,id:'fire-bolt'},{hit:{type:'fire',count:1,sides:10},attack:0},
        {ids:[to],cover:[0]},d=>{assert.equal(d,20);return dice.shift()});
      assert(h.invisible(s,other));return event.attack;
    };
    assert.equal(attack(other,actor).kept,11);
    assert.equal(attack(actor,other).kept,4);
    assert.deepEqual(attack(actor,other).die,[4,11]);
    assert.deepEqual(attack(other,actor,()=>true).die,[4]);
    return {unwilling:true,self:true,attack:11,against:4};
  }
});
