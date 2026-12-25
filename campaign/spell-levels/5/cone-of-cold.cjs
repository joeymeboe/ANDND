'use strict';
// PHB 2014 p. 224. A selected adjacent cardinal cell specifies facing.
// The center remains the caster's position on the measured square scene.
const W=require('../../spell-world/targets.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const id='cone-of-cold',level=5;
function check(v){if(!v)throw Error('Invalid cold cone.')}
function spec({rank}){
  check(Number.isSafeInteger(rank)&&rank>=level&&rank<=7);
  return {target:{kind:'point',range:60},material:{id:'crystal-or-glass-cone'},
    save:{ability:'con',half:true},damage:{type:'cold',count:rank+3,sides:8}};
}
function aim(scene,actor,point){
  const origin=scene.entities.find(x=>x.id===actor)?.position;
  check(origin&&point&&Object.keys(point).every(k=>['q','r','z'].includes(k))&&
    Number.isSafeInteger(point.q)&&Number.isSafeInteger(point.r)&&
    (point.z??0)===(origin.z??0)&&scene.knownPoint(actor,point)&&scene.cells.some(c=>
      c.q===point.q&&c.r===point.r&&(c.z??0)===(point.z??0)));
  const direction={q:point.q-origin.q,r:point.r-origin.r};
  check(Math.abs(direction.q)+Math.abs(direction.r)===1);
  return {origin,spec:{kind:'point',range:0,area:{shape:'cone',size:60,direction}}};
}
function bind(scene,actor,target,targets,point){
  check(!targets.length&&target.kind==='point'&&target.range===60);
  const a=aim(scene,actor,point);
  return W.bind(scene,actor,a.spec,[],a.origin);
}
function preview(scene,actor,point){
  const a=aim(scene,actor,point);
  return W.preview(scene,actor,a.spec,[],a.origin);
}
function freeze(before,after){
  const c=completed(before,after);
  if(c?.id!==id)return after;
  const next=structuredClone(after);
  for(const row of after.last.events){
    const unit=next.units[row.id];
    if(!unit.dead||before.units[row.id].dead)continue;
    check(!unit.frozenRemains);
    unit.frozenRemains={spell:id,instance:c.instance};
  }
  return next;
}
function thaw(s,e){
  check(e.kind==='thaw'&&e.verified===true&&s.revision===e.revision&&s.units[e.target]?.dead&&
    s.units[e.target].frozenRemains?.spell===id&&s.units[e.target].frozenRemains.instance===e.instance);
  const next=structuredClone(s);delete next.units[e.target].frozenRemains;return next;
}
module.exports=Object.freeze({id,level,spec,bind,preview,freeze,thaw});
