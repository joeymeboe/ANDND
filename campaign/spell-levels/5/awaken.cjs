'use strict';
// PHB 216. The intelligence, language and plant changes persist independently
// of the temporary disposition. Later friendship requires its own adjudication.
const {ceremony,check,valid,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const id='awaken',level=5,span=30*86400;
function inspect(s,q,o,scene,frame){
  const [target]=q.targets,u=subject(s,target),plant=u.type==='plant';
  check(o.target===target&&o.touch===true&&target!==q.actor&&!u.dead&&u.place===o.place&&
    !s.awakenings?.[target]&&key(frame.positions[1])===key(u.position)&&
    ['tiny','small','medium','large','huge'].includes(u.size)&&
    (plant||u.type==='beast')&&(u.scores?.int===null||Number.isSafeInteger(u.scores?.int)&&
      u.scores.int>=1&&u.scores.int<=3)&&valid(o.language)&&s.units[q.actor].languages?.includes(o.language));
  if(plant){
    const t=o.plant;
    // The encounter owner supplies the approved movement and senses for
    // this exact plant. A generic object is never converted implicitly.
    check(t?.verified===true&&t.for===target&&valid(t.template)&&t.humanSenses===true&&
      t.articulation===true&&Number.isSafeInteger(t.speed)&&t.speed>0);
  }else check(!o.plant);
  return {target,plant:plant?o.plant:null,language:o.language,position:u.position,int:u.scores.int};
}
function apply(s,c,{target,plant,language}){
  const u=s.units[target],caster=c.actor,instance=c.instance;
  u.scores.int=10;
  u.languages=[...new Set([...(u.languages??[]),language])];
  u.canSpeak=true;
  if(plant){
    u.speed=plant.speed;u.humanSenses=true;u.articulation=true;u.awakenedTemplate=plant.template;
  }
  const charm=!Conditions.immunities(s,target).has('charmed')&&!Conditions.prevents(s,target,'charmed',true);
  const until=s.clock+span;check(Number.isSafeInteger(until));
  (s.awakenings??={})[target]={caster,instance,language,until,phase:charm?'charmed':'undecided'};
  if(charm)s.effects.push({spell:id,caster,target,rank:c.rank,instance,start:s.clock,until,
    condition:'charmed',conditionId:'awaken-'+instance,concentration:false});
}
function follow(s,e){
  sync(s,e);
  const a=s.awakenings?.[e.target];
  check(e.authorized===true&&a&&e.instance===a.instance&&a.caster===e.actor&&!s.interrupt&&!s.pending);
  const out=structuredClone(s),next=out.awakenings[e.target];
  if(e.kind==='attitude'){
    check(a.phase==='undecided'&&e.treatmentReviewed===true&&typeof e.friendly==='boolean');
    next.phase=e.friendly?'friendly':'independent';
  }else{
    const ours=t=>t.spell===id&&t.instance===a.instance&&t.target===e.target;
    check(a.phase==='charmed'&&(
      e.kind==='harm'&&e.harmful===true&&(e.by===a.caster||e.companion===true&&
        e.by!==e.target&&!!subject(s,e.by))||
      e.kind==='expiry'&&s.clock>=a.until||e.kind==='removed'&&!s.effects.some(ours)));
    out.effects=out.effects.filter(t=>!ours(t));
    next.phase='undecided';
  }
  out.revision++;return out;
}
module.exports=Object.freeze({...ceremony({id,level,casting:[8,'hour'],range:['point','touch',null],
  target:{kind:'creature',range:5,sight:false},material:'agate',copper:100000,consume:true,inspect,apply}),follow});
