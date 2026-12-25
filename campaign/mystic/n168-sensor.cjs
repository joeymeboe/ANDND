'use strict';
// Only the private host may attest a paid action or a later witnessed fact.
// The sensor does not enumerate a room or expose raw object histories.
const {check,integer,key,fields}=require('../rules-expansion/record.cjs');
const K=require('../spell-rulings/knowledge.cjs');
const {display}=require('./n149-perception.cjs');
const UA=require('../character-build/mystic/ua-class/index.cjs');
const feature=UA.orders.find(o=>o.id==='awakened').features.find(f=>f.id==='psionic-investigation');
const permitted=new Set(['actor','subject','revision','at','until','permitted','reviewed','channel','visible',
  'audible','nonverbal','perspective','place','publicFinding','privateName','omitFromMemory']);
function install(seat,o,hours){
  check(hours===feature.sensorHours&&feature.sensorTiming==='action'&&feature.sensorUntil==='start-next-turn');
  const live=(seat.sensors??[]).filter(t=>t.until>o.finish&&t.subject!==o.subject);
  seat.sensors=[...live,{subject:o.subject,created:o.finish,until:o.finish+hours*3600}];
}
function observe(s,o,sheet){
  fields(o,['actor','revision','kind','event','verified','operation','subject','place','at','allowed','facts']);
  const k=o.actor,u=s.units[k],a=s.seats[k],item=s.units[o.subject];
  check(sheet?.actor===k&&sheet.order==='awakened'&&sheet.level>=feature.level&&
    sheet.profile.features.includes(feature.id)&&a&&s.active&&!s.pending&&u.hp&&!u.dead&&!u.incapacitated&&
    K.present(s,k)&&o.allowed===true&&o.verified===true&&o.event===true&&o.kind===feature.id&&
    o.revision===s.revision&&o.at===s.clock&&key(o.subject)&&Object.hasOwn(s.units,o.subject)&&
    item.kind==='object'&&key(o.place)&&item.place===o.place&&!item.destroyed&&
    Array.isArray(o.facts)&&o.facts.length<=64);
  const sensor=a.sensors?.find(x=>x.subject===o.subject&&x.created<=s.clock&&s.clock<x.until);
  check(sensor);
  // The writer clears used only at this seat's next start. Another seat's
  // intervening turn leaves this exact activation available to witnesses.
  if(o.operation==='open-sensor'){
    check(s.active===k&&!a.used.includes('action'));
    a.used.push('action','sensor-'+s.revision);
    sensor.activation=s.revision;
  }else check(o.operation==='sensor-witness'&&integer(sensor.activation,0,s.revision-1)&&
    a.used.includes('sensor-'+sensor.activation));
  for(const f of o.facts){
    if(!f||Object.keys(f).some(x=>!permitted.has(x))||f.actor!==k||f.subject!==o.subject||
      f.perspective!=='object'||f.revision!==s.revision||f.place!==item.place||f.permitted!==true||
      f.reviewed!==true||f.omitFromMemory||f.at!==s.clock||!integer(f.until,s.clock+1,1000000000)||
      !display(s,f,f.publicFinding))continue;
    if(f.channel==='sight'&&f.visible===true||f.channel==='hearing'&&f.audible===true&&f.nonverbal===true)
      K.remember(s,k,f.publicFinding);
  }
  return {observed:true};
}
module.exports={install,observe};
