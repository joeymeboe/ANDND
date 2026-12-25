'use strict';
const {example,assert,p,next,follow}=require('./spiritual-weapon.cjs');
const h=require('../../../campaign/spell-levels/2/zone-of-truth.cjs');
const {cast,actor,other,report}=example(h,'hero',2,({s,a,other})=>{
  a.origin=p(11);s.units[other].saves.cha=0;
},[]);
assert(!cast.last.events.length&&cast.effects[0].until===600&&!h.restricted(cast,other));
const moved=next(cast,other);
moved.units[other].position=p(8);
const entry=follow(h.trigger,moved,'enter',{from:p(7),crossing:true,exempt:false},()=>20);
assert(h.permits(entry,other,'deliberate-lie'));
const failed=follow(h.trigger,next(next(entry,actor),other),'start-turn',{exempt:false},()=>1);
assert(!h.permits(failed,other,'deliberate-lie')&&h.permits(failed,other,'silence')&&h.permits(failed,other,'evasion'));
assert(!failed.witnesses.guardian&&failed.witnesses[actor].length===2);
const left=next(failed,actor);
left.units[other].position=p(7);
assert(!h.restricted(left,other));
report(left);
