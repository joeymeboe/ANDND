'use strict';
// PHB 289. Creating the zone is not an entry. The host dispatches actual
// crossings and turn starts separately. A successful later save never
// removes an earlier failure. No automatic answer or truth detection.
const {privateAction}=require('./enthrall.cjs');
const {World,key,unit,check,integer,save,Conditions,follow}=require('../../dm-spell-agents.cjs');
const {remember}=require('../../spell-rulings/knowledge.cjs');
const id='zone-of-truth';
function measure(s,q,scene,a){
  const area={kind:'creature',shape:'sphere',size:15};
  const {result}=World.bind(scene,q.actor,{kind:'point',range:60,sight:false,area},q.targets,a.origin);
  return {origin:a.origin,cells:result.cells.map(key)};
}
function apply(s,scene,r,d){
  s.effects.push({...r,...d,anchor:true,failed:[],triggers:[]});
  return [];
}
function inside(s,r,k){
  const u=s.units[k];
  return u&&u.kind!=='object'&&!u.dead&&u.place===r.place&&u.occupies!==false&&r.cells.includes(key(u.position));
}
function trigger(s,e,scene,draw){
  check(['enter','start-turn'].includes(e.kind));
  return follow(s,e,scene,id,e.kind,'event',draw,(out,r,map,die)=>{
    const k=e.actor,u=unit(out,scene,e.place,k);
    check(inside(out,r,k)&&e.turn>=r.turn&&integer(u.saves?.cha)&&e.exempt===false);
    if(e.kind==='enter'){
      check(e.crossing===true&&!r.cells.includes(key(map.position(e.from))));
    }else check(e.actor===s.turn.active&&e.turn>r.turn);
    r.triggers=r.triggers.filter(t=>t.turn===e.turn);
    check(!r.triggers.some(t=>t.actor===k&&t.kind===e.kind));
    r.triggers.push({turn:e.turn,kind:e.kind,actor:k});
    const test=save(out,scene,k,'cha',r.dc,0,die);
    // Keep the roll and subject in the host receipt. A private witness
    // learns the outcome, without a name or a hidden occupant's location.
    if(!s.units[r.caster].dead)remember(out,r.caster,test.passes?
      'A creature resisted your Zone of Truth.':'A creature failed to resist your Zone of Truth.');
    if(!test.passes&&!r.failed.includes(k)){
      r.failed.push(k);
      remember(out,k,'You are affected by a Zone of Truth.');
    }
    return [{id:k,save:test}];
  });
}
function restricted(s,k){
  return s.effects.some(r=>r.spell===id&&!r.suppressed&&Conditions.inTime(s,r)&&
    r.failed.includes(k)&&inside(s,r,k));
}
// The host, not the spell, decides the speaker's intent.
function permits(s,k,mode){
  check(['silence','evasion','honest','deliberate-lie'].includes(mode));
  return mode!=='deliberate-lie'||!restricted(s,k);
}
module.exports=Object.freeze({...privateAction({id,range:['point','feet',60],components:'VS',
  focus:false,duration:['timed','minute',10],measure,apply}),trigger,restricted,permits});
