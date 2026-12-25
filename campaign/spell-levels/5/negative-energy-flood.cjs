'use strict';
// XGE p. 163. The candidate death is assessed after all prevention.
// A host must process a pending temporary hit-point choice before advancing.
const {instant,creature,hit,save,dice,check,World,Conditions}=require('../../dm-spell-instant.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const id='negative-energy-flood',level=5,target={kind:'creature',sight:true,range:60};
function measure(s,q,scene){
  const frame=World.bind(scene,q.actor,target,q.targets);
  const k=q.targets[0],u=creature(s,k);
  check(Conditions.knownType(u.type)&&!s.floodChoice&&Number.isSafeInteger(s.turnSerial)&&s.turnSerial>=0);
  if(u.type!=='undead')creature(s,k,'con');
  return {subject:k,type:u.type,positions:frame.positions,turn:s.turnSerial,temp:u.temp??0};
}
function apply(s,c,m,dc,draw,scene){
  const k=m.subject,u=s.units[k],packet=dice(draw,12,5),e={id:k};
  if(m.type==='undead'){
    const value=Math.floor(packet.sum/2);
    if(!m.temp)u.temp=value;
    else s.floodChoice={instance:c.instance,target:k,value,previous:m.temp};
    e.temporary={...packet,value,choice:!!m.temp};
  }else{
    Object.assign(e,save(s,k,'con',dc,draw,scene));
    hit(s,e,{type:'necrotic',...packet},draw,scene);
    if(u.dead&&e.delta?.damage>0&&!e.ward){
      s.floodDeaths??=[];
      s.floodDeaths.push({instance:c.instance,target:k,caster:c.actor,turn:m.turn});
    }
  }
  return [e];
}
function choose(s,e){
  const t=s.floodChoice;
  check(t&&e.revision===s.revision&&e.actor===t.target&&e.instance===t.instance&&
    e.authorized===true&&typeof e.replace==='boolean'&&s.units[t.target].temp===t.previous);
  const next=structuredClone(s);
  if(e.replace)next.units[t.target].temp=t.value;
  delete next.floodChoice;next.revision++;
  return next;
}
// New unit and placement need a separate trusted roster. Preserve the old
// actor and receipts. A tie requires an explicit host adjudication.
function rise(s,e){
  const d=s.floodDeaths?.find(t=>t.instance===e.instance);
  check(d&&s.revision===e.revision&&s.turn.active===d.caster&&s.turnSerial>d.turn&&
    e.startVerified===true&&e.placementVerified===true&&e.templateVerified===true&&
    !s.floodChoice&&s.units[d.target].dead===true&&s.units[d.target].hp===0);
  const body=s.units[d.target],z=e.unit;
  check(z?.type==='undead'&&e.template==='zombie'&&z.hp>0&&z.hp===z.maxHp&&
    typeof z.id==='string'&&/^[a-z][a-z0-9-]{0,45}$/.test(z.id)&&!(z.id in s.units)&&
    z.place===body.place&&key(z.position)===key(body.position)&&!z.owner);
  const out=structuredClone(s);
  out.units[d.target].occupies=false;
  out.units[z.id]={...structuredClone(z),origin:{spell:id,instance:d.instance,body:d.target}};
  out.floodDeaths=out.floodDeaths.filter(t=>t.instance!==d.instance);
  out.revision++;return out;
}
function pursuit(s,zombie,scene){
  const z=s.units[zombie];
  check(z?.origin?.spell===id&&z.type==='undead'&&!z.dead);
  const candidates=scene.entities.filter(e=>e.kind==='creature'&&e.id!==zombie&&
    s.units[e.id]?.place===z.place&&!s.units[e.id].dead&&scene.known(zombie,e.id)&&
    scene.ray(z.position,e.position,e.id).visible).map(e=>[e.id,distance(z.position,e.position)]);
  const nearest=Math.min(...candidates.map(x=>x[1]));
  return candidates.filter(x=>x[1]===nearest).map(x=>x[0]);
}
module.exports=Object.freeze({...instant({id,level,target,components:'VM',
  material:'broken-bone-and-black-silk',type:'necrotic',subjects:m=>m.type==='undead'?[]:[m.subject],
  measure,apply}),choose,rise,pursuit});
