// 2014 PHB p. 258. Host-reviewed sensory cues only. No creature, obstacle,
// damage, condition, inventory or global discovery is created by the image.
'use strict';
const {handler:local,bindWorld,effect}=require('../../spell-rulings/routes.cjs');
const {check,sync,choice}=require('../../spell-rulings/host.cjs');
const {text}=require('../../spell-rulings/knowledge.cjs');
const {graph,key,distance}=require('../../spell-world/geometry.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {series}=require('../../dm-spell-instant.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {action}=require('../5/mislead.cjs');
const id='major-image',seconds=600;
function appearance(site,actor,ref,at){
  const src=choice(site.imagery,ref);
  check(src.reviewed===true&&src.harmless===true&&src.actors.includes(actor)&&
    Array.isArray(src.feet)&&src.feet.length===3&&[...src.feet].every(v=>Number.isFinite(v)&&v>0&&v<=20)&&
    src.placements.some(p=>key(p)===key(at)));
  graph(site).position(at);
  return {look:text(src.look),sound:text(src.sound),scent:text(src.scent),temperature:text(src.temperature)};
}
const rule={id,level:3,casting:[[1,'action']],range:['point','feet',120],duration:['timed','minute',10],
  seconds,material:{id:'fleece'},focus:true,
  inspect(input){
    const {s,q,o,site}=input;
    bindWorld(input,{kind:'point',range:120,sight:true},o.at);
    const g=s.casters[q.actor].grants.filter(r=>r.id===id&&r.provider===q.provider&&r.rank===q.rank&&r.mode===q.mode);
    check(g.length===1&&Number.isSafeInteger(g[0].dc)&&g[0].dc>0);
    return {dc:g[0].dc,at:o.at,place:o.place,ref:o.ref,cues:appearance(site,q.actor,o.ref,o.at)};
  },
  apply(next,{q},facts,c){
    const permanent=q.rank>=6;
    effect(next,c,'@'+facts.place+'/image-'+c.instance,seconds,{...facts,aware:[],concentration:!permanent,
      until:permanent?null:next.clock+seconds});
  }};
function handler(lookup){
  const h=local(rule,lookup);
  return Object.freeze({...h,spec(row,grant){
    const out=h.spec(row,grant);
    if(grant?.rank>=6){out.focus=false;out.seconds=null}
    return out;
  }});
}
function image(s,e){
  sync(s,e);
  const row=s.effects.find(x=>x.spell===id&&x.caster===e.caster&&x.instance===e.instance&&
    !x.suppressed&&inTime(s,x));
  check(row&&s.places?.[row.place]?.authorized===true&&e.place===row.place&&
    s.units[e.actor].place===row.place&&e.reviewed===true&&!s.focusSave);
  return row;
}
function relocate(s,e,scene){
  const row=image(s,e),u=s.units[e.actor],site=s.places[e.place];
  check(e.actor===row.caster&&scene.revision===s.revision&&distance(row.at,u.position)<=120);
  const b=bind(scene,e.actor,{kind:'point',range:120,sight:false},[],e.to);
  check(key(b.positions[0])===key(u.position)&&choice(site.imagery,row.ref).follow.includes(e.ref));
  const cues=appearance(site,e.actor,e.ref,e.to),out=action(s,e);
  Object.assign(out.effects[s.effects.indexOf(row)],{at:{...e.to},ref:e.ref,cues});
  return out;
}
function inspect(s,e,draw){
  const row=image(s,e),u=s.units[e.actor];
  check(!row.aware.includes(e.actor)&&e.perceived===true&&Number.isSafeInteger(u.investigation));
  const out=action(s,e),rolls=[];
  const result=abilityCheck(out,e.actor,{mod:u.investigation,ability:'int',dc:row.dc,
    fearInSight:e.fearInSight,guidance:e.guidance},series(rolls,draw));
  if(result.passes)image(out,{...e,revision:out.revision}).aware.push(e.actor);
  out.lastInspection={actor:e.actor,instance:row.instance,rolls,checkResult:result};
  return out;
}
function interact(s,e){
  const row=image(s,e);
  check(e.physical===true&&e.witnessed===true&&!row.aware.includes(e.actor));
  const next=structuredClone(s);
  next.effects[s.effects.indexOf(row)].aware.push(e.actor);
  next.revision++;
  return next;
}
function view(s,e){
  const row=image(s,e),result={};
  for(const [channel,words] of Object.entries(row.cues))if(e.permitted?.[channel]===true)result[channel]=words;
  if(!Object.keys(result).length)return null;
  if(row.aware.includes(e.actor)||e.truesightApplies===true)
    Object.assign(result,{faint:true,...(result.look?{transparent:true}:{})});
  return result;
}
module.exports=Object.freeze({id,level:3,handler,relocate,inspect,interact,view});
