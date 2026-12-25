'use strict';
// PHB 215, 254. Keep the door, fasteners and ward in the world reader.
// The quote seals the entire selected object, including mundane fasteners.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,subject,valid,ceremony}=require('../../dm-spell-ceremony.cjs');
const {stamp}=require('../../spell-rulings/host.cjs');
const Objects=require('../../spell-world/objects.cjs');
function object(s,q,o,frame){
  const target=q.targets[0],u=subject(s,target);
  check(o.target===target&&stamp(u.instance)&&u.instance===o.object&&u.place===o.place&&
    u.kind==='object'&&u.destroyed===false&&o.accessible===true&&
    equal(u.position,frame.positions[1])&&Object.values(s.units).filter(v=>v.instance===u.instance).length===1);
  return {target,object:u.instance,place:u.place,positions:frame.positions};
}
function lock(id){
  const ward=id==='arcane-lock';
  check(ward||id==='knock');
  function inspect(s,q,o,scene,frame){
    const selection=object(s,q,o,frame),u=s.units[selection.target];
    check(u.closable===true&&u.closed===true&&Array.isArray(u.fasteners));
    const fact={...selection,fasteners:u.fasteners,existing:u.arcaneLock??null};
    if(ward){
      check(o.touch===true&&!u.arcaneLock&&Array.isArray(o.allow)&&new Set(o.allow).size===o.allow.length&&
        o.allow.every(k=>subject(s,k).kind!=='object')&&(o.passwordRef===null||valid(o.passwordRef)));
      return {...fact,touch:true,allow:o.allow,passwordRef:o.passwordRef};
    }
    check(o.visible===true&&valid(o.lock));
    if(o.lock==='arcane')check(u.arcaneLock);
    else check(u.fasteners.filter(r=>r.id===o.lock&&r.engaged&&['lock','stuck','bar'].includes(r.kind)).length===1);
    return {...fact,visible:true,lock:o.lock};
  }
  function apply(s,c,d){
    const u=s.units[d.target];
    check(equal(u.fasteners,d.fasteners)&&equal(u.arcaneLock??null,d.existing)&&u.instance===d.object);
    const event={kind:'resolved',instance:'lock-'+c.instance,rank:c.rank,actor:c.actor,spell:id,
      stamp:s.sceneStamp,revision:s.revision,targets:c.targets};
    const proof={...d,stamp:s.sceneStamp,revision:s.revision,authorized:true,accessible:true,
      clear:true,actor:c.actor,paidDust:ward};
    const {state,sound}=ward?{state:Objects.ward(s,event,proof)}:Objects.knock(s,event,proof);
    s.units[d.target]=state.units[d.target];
    s.resolvedWorld=state.resolvedWorld;
    s.last.events=[{id:d.target,...(sound?{sound}:{ward:event.instance})}];
  }
  return ceremony({id,level:2,casting:[1,'action'],range:ward?['point','touch',null]:['point','feet',60],
    target:{kind:'object',range:ward?5:60,sight:!ward},inspect,apply,...(ward?
      {duration:['permanent',null,null],material:'gold-dust',copper:2500,consume:true}:{components:'V'})});
}
module.exports=Object.freeze({...lock('arcane-lock'),lock,object});
