'use strict';
// PHB 231. Only reviewed observations enter a caster's private memories.
// A scan yields presence, never a name, location or right to read a log.
const {privateAction}=require('./enthrall.cjs');
const {World,unit,distance,ray,check,integer,save,follow,remove}=require('../../dm-spell-agents.cjs');
const {choice}=require('../../spell-rulings/host.cjs');
const {text,remember,localSenses}=require('../../spell-rulings/knowledge.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const id='detect-thoughts';
function thinking(u){
  check(integer(u.scores?.int)&&Array.isArray(u.languages));
  return u.scores.int>3&&u.languages.length>0;
}
function open(p){
  check(p?.reviewed===true&&[p.rockInches,p.metalInches].every(x=>Number.isFinite(x)&&x>=0)&&
    typeof p.lead==='boolean'&&typeof p.protected==='boolean');
  return !p.protected&&!p.lead&&p.rockInches<24&&p.metalInches<2;
}
function line(o,r,k,kind){
  check(o?.approved===true&&o.actor===r.caster&&o.subject===k&&o.kind===kind);
  return text(o.words);
}
function inspect(s,scene,r,a){
  const actor=r.caster,c=unit(s,scene,r.place,actor);
  if(a.mode==='scan'){
    check(a.complete===true);
    const detected=[];
    for(const [k,u] of Object.entries(s.units)){
      if(k===actor||u.kind==='object'||u.dead||u.place!==r.place||u.occupies===false||
        distance(c.position,u.position)>30)continue;
      unit(s,scene,r.place,k);
      if(thinking(u)&&open(choice(a.barriers,k)))detected.push(k);
    }
    return {mode:a.mode,detected};
  }
  const k=a.subject,u=unit(s,scene,r.place,k);
  check(k!==actor&&u.kind!=='object'&&distance(c.position,u.position)<=30&&
    ['surface','probe'].includes(a.mode));
  if(a.mode==='probe')check(k===r.target&&integer(u.saves?.wis)&&!r.probed);
  else if(!r.detected?.includes(k)){
    check(!localSenses(s,actor).blinded&&scene.known(actor,k)===true&&ray(scene,c.position,u.position,k).visible);
  }
  if(!thinking(u)||!open(a.barrier))return {mode:a.mode,blocked:true};
  return {mode:a.mode,subject:k,words:line(a.observation,r,k,a.mode)};
}
function measure(s,q,scene,a){
  World.bind(scene,q.actor,{kind:'self',range:0},q.targets);
  if(a.mode==='strand')return require('../0/encode-thoughts.cjs').readStrand(s,q,a);
  check(a.strand===undefined&&(a.mode==='scan'||a.mode==='surface'));
  return inspect(s,scene,{caster:q.actor,place:a.place},a);
}
function read(s,scene,r,d,die){
  const k=d.subject;
  if(d.mode==='scan'||d.blocked){
    r.target=r.caster;r.probed=false;r.detected=d.detected??[];
    if(d.mode==='scan'&&r.detected.length)remember(s,r.caster,'You sense thinking creatures nearby.');
    return [{mode:d.mode,present:!!r.detected.length}];
  }
  const event={mode:d.mode};
  if(d.mode==='probe'){
    event.save=save(s,scene,k,'wis',r.dc,0,die);
    remember(s,k,'You notice someone probing your mind.');
    if(event.save.passes){remove(s,r);return [event]}
    r.probed=true;
  }else if(k!==r.target)r.probed=false;
  r.target=k;
  remember(s,r.caster,d.words);
  return [event];
}
function apply(s,scene,r,d,die){
  s.effects.push(r);
  if(d.mode==='strand'){
    (s.thoughtReceipts??={})[r.caster]={instance:r.instance,source:d.source,packet:d.packet};
    // This does not recast Encode Thoughts, consume the object, scan a
    // creature, establish another target or share a thought with observers.
    r.detected=[];r.probed=false;
    return [{mode:'strand'}];
  }
  return read(s,scene,r,d,die);
}
function focus(s,e,scene,draw){
  return follow(s,e,scene,id,'focus','action',draw,(out,r,map,die)=>{
    check(e.actor===r.caster);
    return read(out,scene,r,inspect(out,scene,r,e),die);
  });
}
function contest(s,e,scene,draw){
  return follow(s,e,scene,id,'contest','action',draw,(out,r,map,die)=>{
    check(r.probed&&r.target===e.actor&&r.target!==r.caster);
    const u=unit(out,scene,r.place,r.caster);
    check(distance(u.position,out.units[e.actor].position)<=30&&open(e.barrier));
    function test(k,dc){
      const mod=out.units[k].mods?.int;
      check(integer(mod));
      return abilityCheck(out,k,{ability:'int',mod,dc,guidance:e.guidance?.[k],
        fearInSight:e.fearInSight?.[k]},die);
    }
    const caster=test(r.caster,0),subject=test(e.actor,caster.total+1);
    if(subject.passes)remove(out,r);
    return [{caster,subject}];
  });
}
module.exports=Object.freeze({...privateAction({id,range:['point','self',null],components:'VSM',
  material:'copper-piece',focus:true,duration:['timed','minute',1],measure,apply}),focus,contest});
