'use strict';
// XGE p. 167. Use a fresh d6 for each affected test. The end-of-turn
// Intelligence save and ordinary saves are not concentration checks.
const {instant,creature,series,save,dice,check,World,Conditions}=require('../../dm-spell-instant.cjs');
const id='synaptic-static',level=5;
const target={kind:'point',range:120,sight:false,area:{shape:'sphere',size:20}};
function measure(s,q,scene){
  const frame=World.bind(scene,q.actor,target,q.targets,q.point);
  const subjects=frame.result.ids.filter(k=>{
    const value=creature(s,k).scores?.int;
    check(Number.isSafeInteger(value)&&value>=1&&value<=30);
    if(value<3)return false;
    creature(s,k,'int');
    check(!s.effects.some(e=>e.spell===id&&e.target===k&&Conditions.inTime(s,e)));
    return true;
  });
  return {subjects,positions:frame.positions,center:q.point};
}
function apply(s,c,m,dc,draw,scene){
  if(!m.subjects.length)return [];
  const packet={type:'psychic',...dice(draw,6,8)};
  const events=m.subjects.map(k=>({id:k,...save(s,k,'int',dc,draw,scene)}));
  require('../../spell-engine/attacks.cjs').simultaneous(s,events,packet,scene,draw);
  for(const e of events){
    if(!e.save.passes&&!s.units[e.id].dead)s.effects.push({spell:id,instance:c.instance,target:e.id,
      caster:c.actor,rank:c.rank,start:s.clock,until:s.clock+60,concentration:false,dc});
  }
  return events;
}
function link(s,key){
  return s.effects.find(e=>e.spell===id&&e.target===key&&Conditions.inTime(s,e)&&!e.suppressed);
}
function penalty(s,key,kind,draw){
  if(!['attack','check','concentration'].includes(kind)||!link(s,key))return 0;
  return dice(draw,6,1).sum;
}
function endTurn(s,e,draw,scene){
  const {actor,instance,attempt}=e,r=link(s,actor);
  check(r&&s.revision===e.revision&&r.instance===instance&&typeof attempt==='boolean'&&
    actor===s.turn.active&&Number.isSafeInteger(s.turnSerial)&&s.turnSerial>(r.lastTurn??-1)&&
    e.turn===s.turnSerial&&e.endVerified===true&&!s.interrupt&&!s.pending);
  const out=structuredClone(s),copy=link(out,actor),rolls=[];
  const result=attempt?save(out,actor,'int',copy.dc,series(rolls,draw),scene,false).save:null;
  copy.lastTurn=s.turnSerial;
  if(result?.passes)out.effects=out.effects.filter(x=>x!==copy);
  out.revision++;
  return {state:out,result,rolls};
}
module.exports=Object.freeze({...instant({id,level,target,components:'VS',type:'psychic',
  subjects:m=>m.subjects,measure,apply}),penalty,endTurn});
