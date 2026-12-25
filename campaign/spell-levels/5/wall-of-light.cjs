'use strict';
// XGE 170. Surveyed five-foot voxels on the host's measured plane. The
// luminous mask occludes sight only. It never edits ray or movement edges.
const {wall}=require('../../dm-spell-wall.cjs');
const {check,integer,coords,unit,follow,anchor,save,key,distance,ray,Conditions}=require('../../dm-spell-containment.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const Saves=require('../../spell-engine/saves.cjs'),Attacks=require('../../spell-engine/attacks.cjs');
const Focus=require('../../spell-focus.cjs');
const id='wall-of-light';
const lit=(link,p)=>link.strips.some(strip=>strip.some(x=>key(x)===key(p)));
const formula=(rank,dc)=>({dc,save:{ability:'con',half:true},repeat:{condition:'blinded'},
  damage:{type:'radiant',count:rank-1,sides:8}});
const axes=['q','r','z'];
function measure(s,q,scene,a,map,dc){
  const {length,along,up,origin,place}=a;
  check(integer(length)&&length>=5&&length<=60&&length%5===0);
  for(const v of [along,up])check(axes.every(k=>[-1,0,1].includes(v[k]))&&axes.some(k=>v[k]));
  check(axes.reduce((n,k)=>n+along[k]*up[k],0)===0);
  const strips=Array.from({length:length/5},(_,i)=>[0,1].map(j=>{
    const p=coords(origin);
    for(const k of axes)p[k]+=along[k]*i+up[k]*j;
    return coords(map.position(p));
  }));
  const selection={ids:[],cover:[]};
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==place||u.kind==='object'||u.dead||u.occupies===false)continue;
    unit(s,scene,place,k);
    // A large or flying subject needs a reviewed occupied volume.
    check((u.width??1)===1);
    if(lit({strips},u.position)){selection.ids.push(k);selection.cover.push(0)}
  }
  const effect=formula(q.rank,dc);
  Saves.validate(s,q,effect,selection);
  return {strips,selection,auras:Saves.hasAuras(s)?Saves.measure(s,effect,selection,scene):null};
}
function apply(s,scene,link,{strips,selection},draw){
  link.strips=strips;
  if(!selection.ids.length)return [];
  const events=Saves.apply(s,s.last.choice,formula(link.rank,link.dc),selection,draw,scene);
  for(const e of events){
    if(e.save.passes||s.units[e.id].dead||Conditions.immunities(s,e.id).has('blinded')||
        !anchor(s,id,link.instance))continue;
    e.conditionId=id+'-'+link.instance+'-'+e.id;
    s.effects.push({spell:id,target:e.id,instance:link.instance,caster:link.caster,rank:link.rank,
      condition:'blinded',conditionId:e.conditionId,concentration:true,start:s.clock,until:s.clock+60});
  }
  return events;
}
function light(s,place,p){
  let level=null;
  for(const link of s.effects){
    if(link.spell!==id||!link.anchor||link.place!==place||link.suppressed||!Conditions.inTime(s,link))continue;
    const feet=Math.min(...link.strips.flat().map(v=>distance(v,p)));
    if(feet<=120)return 'bright';
    if(feet<=240)level='dim';
  }
  return level;
}
function blocksSight(s,place,path){
  check(Array.isArray(path)&&path.length>0);
  return s.effects.some(l=>l.spell===id&&l.anchor&&l.place===place&&!l.suppressed&&
    Conditions.inTime(s,l)&&path.some(p=>lit(l,p)));
}
function endTurn(s,e,scene,draw){
  return follow(s,e,scene,id,'end-turn',null,draw,(n,l,map,die)=>{
    check(e.turn>(l.lastEnd??-1)&&typeof e.retry==='boolean');
    l.lastEnd=e.turn;
    const u=n.units[e.actor],event={id:e.actor};
    const row=n.effects.find(t=>t.instance===l.instance&&t.target===e.actor&&t.spell===id&&
      t.condition==='blinded'&&!t.suppressed&&Conditions.inTime(n,t));
    check(!e.retry||row);
    if(e.retry){
      event.save=save(n,scene,e.actor,'con',l.dc,0,die,['blinded']);
      if(event.save.passes)Conditions.remove(n,e.actor,row.conditionId);
    }
    if(lit(l,u.position)){
      const part={type:'radiant',...dice(die,8,l.rank-1)};
      Attacks.damage(n,event,part,{auraScene:scene},die);
    }
    return [event];
  });
}
function beam(s,e,scene,draw){
  return follow(s,e,scene,id,'beam','action',draw,(n,l,map,die)=>{
    const {actor,target,from,sight,trim}=e;
    check(actor===l.caster&&['start','end'].includes(trim)&&lit(l,from)&&
      !Conditions.list(n,actor).some(x=>x.kind==='blinded')&&scene.known(actor,target));
    const u=unit(n,scene,l.place,target);
    check(u.kind!=='object'&&distance(from,u.position)<=60);
    const eye=n.units[actor].position;
    check(ray(scene,eye,u.position,target).visible===true&&Array.isArray(sight)&&sight.length>0&&
      key(sight[0])===key(eye)&&key(sight.at(-1))===key(u.position)&&
      sight.every((p,i)=>map.position(p)&&(!i||distance(p,sight[i-1])===5))&&
      !blocksSight(n,l.place,sight));
    const cover=ray(scene,from,u.position,target).cover;
    const q={actor,id,rank:l.rank},result={ids:[target],cover:[cover]};
    Attacks.validate(n,q,result);
    const effect={attack:l.attack,hit:formula(l.rank,l.dc).damage};
    const events=Attacks.apply(n,q,effect,result,die,scene,
      Conditions.list(n,target).some(t=>t.kind==='blinded'));
    const live=anchor(n,id,l.instance);
    if(live){
      live.strips=trim==='start'?live.strips.slice(2):live.strips.slice(0,-2);
      if(!live.strips.length)Focus.release(n,actor);
    }
    return events;
  });
}
module.exports=Object.freeze({...wall({id,material:'hand-mirror',measure,apply}),light,blocksSight,endTurn,beam});
