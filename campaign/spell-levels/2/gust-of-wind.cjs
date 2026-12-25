'use strict';
// PHB p. 248. Recompute a measured line from the current caster position.
// The host chooses a side for the second file of a cardinal ten-foot line.
const {field,source}=require('./moonbeam.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {graph,distance}=require('../../spell-world/geometry.cjs');
const {area}=require('../../spell-world/movement.cjs');
const Path=require('../../spell-world/path.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {save}=require('../../dm-spell-containment.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Links=require('../../spell-engine/links.cjs');
const {ledger}=require('../shared/bonus.cjs');
const id='gust-of-wind',ward='warding-wind';
function direction(a){
  const {q,r}=a.direction,{side}=a;
  check([q,r].every(Number.isInteger)&&Math.abs(q)+Math.abs(r)===1&&[1,-1].includes(side));
  return {q,r,side};
}
function footprint(s,scene,place,caster,line){
  const u=subject(s,caster),origin=S.point(u.position);
  check(u.place===place&&scene.id===place&&scene.revision===s.revision);
  const site=S.geometry(s,place);
  graph(site).position(origin);
  return site.cells.filter(p=>{
    if(line){
      const x=p.q-origin.q,y=p.r-origin.r,forward=x*line.q+y*line.r,across=y*line.q-x*line.r;
      if((p.z??0)!==origin.z||forward<=0||forward>12||![0,line.side].includes(across))return false;
    }else if(distance(origin,p)>10)return false;
    const r=scene.ray(origin,p);check(typeof r?.clear==='boolean');return r.clear;
  }).map(S.point);
}
function cells(s,r,scene){
  check([id,ward].includes(r.spell)&&S.active(s,r.surface.place).includes(r));
  return footprint(s,scene,r.surface.place,r.caster,r.surface.line);
}
function flames(s,r,scene,die){
  const mask=cells(s,r,scene),place=r.surface.place,doused=[],flutter=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.kind!=='object'||!u.burning||u.destroyed||u.place!==place)continue;
    const owners=[u.heldBy,u.wornBy,u.carriedBy].filter(x=>x!=null);
    check(new Set(owners).size<=1);
    const holder=owners.length?subject(s,owners[0]):u;
    if(holder.place!==place||!S.has(mask,holder.position))continue;
    check(typeof u.exposed==='boolean'&&typeof u.torchOrSmaller==='boolean');
    if(!u.torchOrSmaller)continue;
    if(!u.exposed){
      if(r.spell===ward||r.surface.flutter[k])continue;
      // A protected flame already tested is not a reroll on every redraw.
      r.surface.flutter[k]=true;flutter.push(k);
      if(die(2)===2)continue;
    }
    u.burning=false;doused.push(k);
  }
  return {doused,flutter};
}
function create(s,r,data,die,scene){
  Object.assign(r.surface,data,{start:{},flutter:{}});
  const event=flames(s,r,scene,die);
  if(event.doused.length||event.flutter.length)s.last.events=[event];
}
const rule=field({id,range:60,material:'legume-seed',saves:['strength'],
  inspect(s,a,f,scene){
    const line=direction(a);check(footprint(s,scene,f.place,a.actor,line).length);
    return {line};
  },create});
function sweep(s,e,draw,scene,spell=id){
  const n=structuredClone(s),r=S.source(n,e,spell),{rolls,die}=ledger(draw);
  check(!n.focusSave&&e.kind==='flames'&&e.actor===r.caster);
  const event=flames(n,r,scene,die);
  check(event.doused.length||event.flutter.length);
  n.revision++;
  return {world:Links.reconcile(s,n),events:[{...event,rolls}]};
}
function redirect(s,e,draw,scene){
  const r=source(s,e,id,'redirect'),line=direction(e);
  check(r.caster===e.actor&&s.turn.bonus&&Conditions.traits(s,e.actor).canAct&&
    footprint(s,scene,r.surface.place,r.caster,line).length);
  const n=structuredClone(s),link=S.source(n,e,id),{rolls,die}=ledger(draw);
  link.surface.line=line;n.turn.bonus=false;
  const event=flames(n,link,scene,die);n.revision++;
  return {world:Links.reconcile(s,n),events:[{...event,rolls}]};
}
function start(s,e,draw,sceneFor){
  const r=source(s,e,id,'start'),t=r.surface,k=e.actor,u=subject(s,k),scene=sceneFor(s,k);
  check(!u.dead&&u.kind!=='object'&&u.hp>0&&(u.width??1)===1&&e.turn>t.created&&
    e.turn>(t.start[k]??-1)&&S.has(cells(s,r,scene),u.position)&&e.contactFree===true&&
    !s.shelters&&S.active(s,t.place).every(x=>x===r));
  const geometry=S.geometry(s,t.place),map=graph(geometry),path=[];
  let prev=u.position;
  for(let j=0;j<3;j++){
    const to=S.offset(prev,t.line.q,t.line.r);
    check(map.edge(prev,to)?.feet===5);
    path.push(to);prev=to;
  }
  const result=Path.run(s,geometry,{kind:'forced',revision:s.revision,subject:k,feet:15,path});
  check(!result.world.pendingContacts&&result.events.every(x=>x.reason==='stopped'));
  const n=structuredClone(s),{rolls,die}=ledger(draw);
  S.source(n,e,id).surface.start[k]=e.turn;
  const event={id:k,instance:r.instance,save:save(n,scene,k,'str',r.dc,0,die),rolls};
  if(!event.save.passes){
    const to=S.point(result.world.units[k].position);
    event.push={from:S.point(u.position),to,stopped:!!result.events.length};
    n.units[k].position=to;
  }
  n.revision++;
  return {world:Links.reconcile(s,n),events:[event]};
}
// Project wind into one voluntary leg only. Do not stack two instances
// of difficult terrain or take movement from a forced displacement.
function step(s,e,draw,sceneFor){
  const u=subject(s,e.actor),place=u.place,to=S.point(e.to),temp='wind-ground';
  check(!Object.hasOwn(s.areas??{},temp));
  let hard=false;
  for(const r of S.active(s,place))if(e.kind==='walk'&&[id,ward].includes(r.spell)&&r.caster!==e.actor){
    const mask=cells(s,r,sceneFor(s,e.actor)),origin=subject(s,r.caster).position;
    if(r.spell===ward?S.has(mask,to):S.has(mask,u.position)&&distance(to,origin)<distance(u.position,origin))
      hard=true;
  }
  const input=hard?{...s,areas:{...s.areas,[temp]:{...area([to],{difficult:true}),place}}}:s;
  const out=require('../../spell-engine/fields.cjs').step(input,e,draw,sceneFor);
  if(hard)delete out.world.areas[temp];
  return out;
}
// The gas owner applies its own dispersion clock and immunity rules.
function gases(s,place,scene){
  const site=require('../3/wind-wall.cjs').gases(s,place),gust=[],warded=[];
  for(const r of S.active(s,place))if([id,ward].includes(r.spell))
    (r.spell===id?gust:warded).push(...cells(s,r,scene));
  return {gust,warded,geometry:{...site,links:site.links.map(edge=>
    S.has(warded,edge.from)||S.has(warded,edge.to)?{...edge,spread:false}:edge)}};
}
module.exports=Object.freeze({...rule,start,redirect,step,sweep,gases,cells,footprint,create});
