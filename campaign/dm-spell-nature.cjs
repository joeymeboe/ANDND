'use strict';
// Trusted, measured terrain only. A private survey is not a map grant.
// Revalidate its seal and the decision boundary for each turn and action.
const {isDeepStrictEqual:equal}=require('node:util');
const {ceremony,check,subject,valid,Conditions}=require('./dm-spell-ceremony.cjs');
const {choice,sync,stamp}=require('./spell-rulings/host.cjs');
const {hash}=require('./spell-world/surfaces.cjs');
const {distance,key,graph}=require('./spell-world/geometry.cjs');
const {World,save}=require('./dm-spell-instant.cjs');
const Saves=require('./spell-engine/saves.cjs'),Roll=require('./spell-engine/rolls.cjs');
const Links=require('./spell-engine/links.cjs');
const {ledger}=require('./spell-levels/shared/bonus.cjs');
const n=Number.isSafeInteger;
const has=(cells,p)=>cells.some(c=>key(c)===key(p));
function unit(s,scene,k,object=false){
  const u=subject(s,k),r=scene.entities.find(row=>row.id===k);
  check(u.place===scene.id&&r&&r.kind===(object?'object':'creature')&&
    (u.kind==='object')===object&&(u.width??1)===1&&key(r.position)===key(u.position)&&
    !u.dead&&!u.destroyed&&has(scene.cells,u.position));
  return u;
}
function frame(s,scene,place){
  check(scene.id===place&&scene.revision===s.revision&&valid(place)&&s.places?.[place]?.authorized===true&&
    stamp(s.sceneStamp)&&n(s.turnNo)&&s.turnNo>=0&&n(s.clock)&&s.clock>=0);
}
function survey(s,scene,src){
  frame(s,scene,src.place);
  const site=choice(s.natureSites,src.survey);
  check(site.stamp===s.sceneStamp&&hash(site)===src.digest&&src.cells.every(p=>has(scene.cells,p)));
  return site;
}
function inside(src,p){return has(src.cells,p)}
function active(s,id,instance){
  return s.effects.find(x=>x.spell===id&&x.instance===instance&&x.nature===true&&
    x.concentration&&!x.suppressed&&Conditions.inTime(s,x));
}
function event(s,e,id,scene,draw){
  sync(s,e);
  check(e.reviewed===true&&e.spell===id&&e.turn===s.turnNo&&!s.pending&&!s.interrupt&&!s.review&&
    !s.turn.prompt&&!s.pendingContacts&&!s.pendingFall&&!s.focusSave&&!s.spellPath);
  const next=structuredClone(s),link=active(next,id,e.instance);
  check(link&&link.start<=s.clock&&e.turn>=link.created);
  const site=survey(s,scene,link);
  const {rolls,die}=ledger(draw);
  next.lastNature={spell:id,instance:link.instance,turn:e.turn,actor:e.actor,kind:e.kind,rolls,events:[]};
  return {next,link,site,die,events:next.lastNature.events};
}
function complete(s,next){
  next.revision=s.revision+1;
  return Links.reconcile(s,next);
}
function owner(s,src,e){
  check(e.actor===src.caster&&s.turn.active===e.actor&&s.units[e.actor].hp>0&&
    Conditions.traits(s,e.actor).canAct&&s.units[e.actor].place===src.place);
}
function action(s,actor){
  check(s.turn.active===actor&&Conditions.traits(s,actor).canAct&&s.units[actor].hp>0&&
    n(s.turn.actions)&&s.turn.actions>0);
  s.turn.actions--;
}
function once(src,reason,actor,t){
  check(valid(actor)&&valid(reason)&&n(t));
  const record=(src.history[reason]??={});
  check((record[actor]??-1)<t);record[actor]=t;
}
function prone(s,target,src){
  const u=subject(s,target);
  if(u.dead||Conditions.immunities(s,target).has('prone')||
    Conditions.list(s,target).some(c=>c.kind==='prone'))return false;
  (u.conditions??=[]).push({id:src.spell+'-'+src.instance+'-'+target,kind:'prone'});
  return true;
}
function athletics(s,e,src,die,disadvantage=false){
  const u=subject(s,e.actor);
  check(e.plainChecks===true&&n(u.skills?.athletics));
  return Roll.resolve({kind:'check',mod:u.skills.athletics,dc:src.dc,disadvantage:Number(disadvantage)},die);
}
function damage(s,src,ids,cover,ability,half,packet,die,scene){
  if(!ids.length)return [];
  const q={actor:src.caster,id:src.spell,rank:src.rank};
  const effect={dc:src.dc,save:{ability,half},damage:packet},result={ids,cover};
  Saves.validate(s,q,effect,result);
  return Saves.apply(s,q,effect,result,die,scene);
}
function axis(p,vertical=false){
  check(p&&[p.q,p.r,p.z??0].every(n)&&Math.abs(p.q)+Math.abs(p.r)+Math.abs(p.z??0)===1&&
    (vertical||!(p.z??0)));
}
function entry(s,e,src,u){
  check(inside(src,u.position));
  if(e.kind==='enter'){
    check(e.entryReviewed===true&&!inside(src,e.from)&&distance(e.from,u.position)===5&&
      has(s.places[src.place].cells,e.from));
  }else check(e.kind==='start'&&e.actor===s.turn.active);
  once(src,e.kind,e.actor,e.turn);
}
function rule({id,level,source,page,range,side,duration,seconds,material,inspect,begin}){
  function measure(s,q,o,scene){
    frame(s,scene,o.place);
    const u=unit(s,scene,q.actor),site=choice(s.natureSites,o.survey);
    check(s.turn.active===q.actor&&q.mode==='slot'&&q.targets.length===0&&
      site.reviewed===true&&site.stamp===s.sceneStamp&&site.spell===id&&site.place===o.place&&
      site.volumeReviewed===true&&key(site.center)===key(q.point)&&n(site.side)&&
      (side?site.side===side:site.side>=5&&site.side<=100&&site.side%5===0));
    const shape={kind:'point',range,sight:!!side,area:{shape:'cube',size:site.side,kind:'either'}};
    const cube=World.bind(scene,q.actor,shape,[],q.point);
    const cells=cube.result.cells;
    check(cells.length&&inside({cells},q.point)&&cells.every(p=>has(s.places[o.place].cells,p))&&
      key(cube.positions[0])===key(u.position)&&!s.effects.some(x=>x.spell===id&&x.nature&&
        x.place===o.place&&x.caster!==q.actor&&Conditions.inTime(s,x)&&x.cells.some(p=>has(cells,p))));
    const p=s.casters[q.actor],g=p.grants.find(g=>g.id===id&&g.provider===q.provider&&g.mode===q.mode&&g.rank===q.rank);
    check(n(g?.dc)&&g.dc>0&&n(g.attack));
    const src={nature:true,cells,place:o.place,survey:o.survey,digest:hash(site),dc:g.dc,
      attack:g.attack,created:s.turnNo,history:{},choice:structuredClone(o.selection)};
    inspect(src,site,o.selection,s,scene);
    return src;
  }
  function apply(s,c,data,die,scene){
    const src={...data,caster:c.actor,target:c.actor,spell:id,instance:c.instance,rank:c.rank,
      concentration:true,start:s.clock,until:s.clock+seconds};
    s.effects.push(src);
    if(begin)s.last.events=begin(s,src,s.natureSites[src.survey],die,scene);
  }
  const base=ceremony({id,level,casting:[1,'action'],range:['point','feet',range],
    target:{kind:'point',range,sight:!!side},components:material?'VSM':'VS',
    material,duration,seconds,focus:true,inspect:measure,apply});
  return {...base,spec(row){check(row.source===source&&row.page===page);return base.spec(row)}};
}
module.exports={check,valid,subject,Conditions,save,Roll,has,unit,active,event,complete,owner,action,once,
  prone,athletics,damage,axis,entry,rule,survey,inside,equal,n,key,distance,graph};
