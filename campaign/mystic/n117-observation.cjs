'use strict';
// Completed, verified observations only. A host offer carries the witness
// dossier. Commands and public views carry no scope for arbitrary questions.
const K=require('../spell-rulings/knowledge.cjs');
const UA=require('../character-build/mystic/ua-class/index.cjs');
const {key,check,integer}=require('../rules-expansion/record.cjs');
const id='psionic-investigation';
const {display}=require('./n149-perception.cjs');
const allowed=new Set(['actor','revision','subject','permitted','at','until','perspective','kind',
  'channel','visible','feet','publicFinding','held','publicAppearance','privateName','audible',
  'nonverbal','omitFromMemory']);
function observe(s,o,sheet){
  if(o.operation!==undefined)return require('./n168-sensor.cjs').observe(s,o,sheet);
  const k=o.actor,seat=s.seats[k],u=s.units[k],item=s.units[o.subject];
  check(sheet?.actor===k&&sheet.order==='awakened'&&seat&&!seat.investigated&&
    !s.active&&!s.pending&&u.hp&&!u.dead&&!u.incapacitated&&
    !s.effects.length&&!s.tables.length&&!s.spines.length&&!s.provoked.length&&
    !Object.values(s.seats).some(a=>a.concentration)&&!Object.values(s.units).some(v=>v.regrowth)&&
    o.kind===id&&o.verified===true&&o.event===true&&o.quiet===true&&o.completed===true&&
    typeof o.sensor==='boolean'&&o.question===undefined&&key(o.subject)&&item?.kind==='object'&&
    item.heldBy===k&&item.place===u.place&&key(u.place)&&o.place===u.place&&
    o.start===s.clock&&integer(o.finish,s.clock,1000000000)&&o.historyComplete===true&&Array.isArray(o.facts));
  const limits=UA.previewFeature({actor:k,order:sheet.order,level:sheet.level,picks:sheet.history.at(-1).picks.build},
    {actor:k,id,available:true,held:o.held,uninterrupted:o.uninterrupted,minutes:(o.finish-o.start)/60,sensor:o.sensor});
  for(const f of o.facts){
    if(!f||Object.keys(f).some(key=>!allowed.has(key))||f.actor!==k||f.permitted!==true||f.omitFromMemory||f.subject!==o.subject||f.revision!==s.revision||
       f.perspective!=='object'||!integer(f.at,0,o.finish)||!integer(f.until,o.finish+1,1000000000))continue;
    const age=o.finish-f.at;
    // Never use the dossier's actual identity or a witness transcript.
    // Only reviewed surface appearances and nonverbal observations qualify.
    if(f.kind==='holder'&&age<=limits.holderHours*3600&&f.visible===true&&f.held===true&&
       f.channel==='sight'&&display(s,f,f.publicAppearance))K.remember(s,k,f.publicAppearance);
    if(f.kind==='event'&&age<=limits.eventHours*3600&&integer(f.feet,0,limits.rangeFeet)&&
       (f.channel==='sight'&&f.visible===true||f.channel==='hearing'&&f.audible===true&&f.nonverbal===true)&&
       display(s,f,f.publicFinding))K.remember(s,k,f.publicFinding);
  }
  s.clock=o.finish;
  seat.investigated=true;
  if(o.sensor)require('./n168-sensor.cjs').install(seat,o,limits.sensorHours);
  return {completed:true};
}
module.exports={observe};
