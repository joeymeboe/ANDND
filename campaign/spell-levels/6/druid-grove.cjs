// XGE p. 154. Caller supplies the entire surveyed cube, including any
// excluded structures. Tree stat blocks and combat remain with the host.
'use strict';
const {check,subject,valid}=require('../../spell-rulings/host.cjs');
const {traits}=require('../../spell-engine/conditions.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const wall=require('../3/wind-wall.cjs');
const S=require('../../spell-world/surfaces.cjs');
const W=require('../../spell-world/wards.cjs');
const id='druid-grove';
function inspect(s,a,f){
  const height=a.side,corner=f.cell(a.corner);
  check(a.surveyed===true&&['outdoors','underground'].includes(a.site)&&
    Number.isInteger(height)&&height>=30&&height<=90&&height%5===0);
  const excluded=W.cells(a.structures,f),floor=W.floor(s,a,f,324);
  const cube=p=>p.z===corner.z&&p.q>=corner.q&&p.r>=corner.r&&
    5*(p.q-corner.q)<height&&5*(p.r-corner.r)<height;
  check(floor.length+excluded.length===(height/5)**2&&floor.every(cube)&&
    excluded.every(p=>cube(p)&&!S.has(floor,p)));
  const chosen=(list,limit)=>{
    const out=W.cells(list,f,limit);check(out.every(p=>S.has(floor,p)));return out;
  };
  const fog=chosen(a.fog),vines=chosen(a.vines);
  check(!fog.some(p=>S.has(vines,p))&&Array.isArray(a.trees)&&a.trees.length<=4&&
    new Set(a.trees).size===a.trees.length);
  const trees=a.trees.map(k=>{
    const u=subject(s,k);
    check(u.place===f.place&&S.has(floor,u.position)&&u.kind==='object'&&u.tree===true&&
      !u.destroyed&&u.approvedGuardian==='awakened-tree'&&!Object.values(s.wards??{}).some(t=>
        t.spell===id&&W.live(s,t)&&t.parts.includes('guardians')&&t.trees.includes(k)));
    return k;
  });
  const data={height,floor,fog,vines,trees,...W.allies(s,a)},parts=[];
  if(fog.length)parts.push('fog');
  if(vines.length)parts.push('vines');
  if(trees.length)parts.push('guardians');
  const x=a.extra;check(['spikes','gust','wall'].includes(x.kind));
  if(x.kind==='spikes'){
    const center=f.cell(x.center);check(S.has(floor,center));
    data.spikes=floor.filter(p=>distance(center,p)<=20);
    data.seen=x.seen;
    check(Array.isArray(x.seen)&&new Set(x.seen).size===x.seen.length&&
      x.seen.every(k=>subject(s,k).place===f.place));
  }else if(x.kind==='gust')data.gusts=W.gusts(f,floor,x.lines,2);
  else{
    check(Array.isArray(x.walls)&&x.walls.length===2);
    data.walls=x.walls.map(path=>{
      const cells=chosen(path,10);
      check(cells.length&&cells.every((p,i)=>i===0||f.map.edge(cells[i-1],p)?.spread));
      return cells;
    });
    check(!data.walls[0].some(p=>S.has(data.walls[1],p)));
  }
  parts.push(x.kind);
  const tangled=f.creatures(vines).filter(k=>!data.friends.includes(k));
  const struck=f.creatures(data.walls?.flat()??[]).filter(k=>!data.friends.includes(k));
  for(const k of [...tangled,...struck])check(Number.isInteger(subject(s,k).saves?.str));
  return {...data,parts,tangled,struck,seq:W.sequence(s,[id,a.actor,f.place,corner,height,floor.map(key).sort()])};
}
function apply(s,row,{seq,tangled,struck,...data},draw){
  W.record(s,row,seq);W.install(s,row,data);
  const events=tangled.map(k=>W.trap(s,row,k,'vines','str',draw));
  if(struck.length)events.push(...S.hit(s,row,struck,{ability:'str',count:3,sides:8,type:'bludgeoning'},draw));
  if(row.gusts)events.push({doused:W.flames(s,row,draw)});
  if(events.length)s.last.events=events;
}
function terrain(s,e){
  const row=W.get(s,e,id),u=subject(s,e.actor),p=S.point(e.point);
  check(u.place===row.place);
  const affected=part=>W.affects(row,e.actor,part);
  const fog=affected('fog')&&W.inside({floor:row.fog,height:10},p);
  const spikes=affected('spikes')&&S.has(row.spikes,p);
  const rough=spikes||affected('vines')&&S.has(row.vines,p);
  const barrier=affected('wall')&&W.inside({floor:row.walls.flat(),height:15},p);
  const g=W.wind(row,e.actor,p);
  const against=g&&(p[g.axis]-u.position[g.axis])*g.sign<0;
  return {magic:W.inside(row,p),obscured:fog,spikes,difficult:rough,barrier,gasBlocked:!!g||barrier,
    factor:1+(fog?2:0)+Number(rough)+Number(!!against)};
}
function step(s,e,draw){
  const row=W.get(s,e,id),t=terrain(s,{...e,point:e.to});
  if(t.barrier)check(wall.passes(subject(s,e.actor)));
  const result=W.step(s,e,row,t.factor,draw),n=result.world;
  if(t.spikes&&S.same(n.units[e.actor].position,e.to)){
    check(!result.events.length&&!n.pendingContacts);
    const event={id:e.actor};damage(n,event,{type:'piercing',...dice(draw,4,2)},{},draw);
    result.events.push(event);
  }
  return result;
}
function recognize(s,e,draw){
  const world=structuredClone(s),row=W.get(world,e,id),k=e.actor,u=subject(world,k);
  check(W.affects(row,k,'spikes')&&u.place===row.place&&!S.has(row.spikes,u.position));
  if(row.seen.includes(k))return {world,result:{passes:true,automatic:true}};
  check(Number.isInteger(u.perception));
  const result=abilityCheck(world,k,{dc:row.dc,mod:u.perception,ability:'wis',
    fearInSight:e.fearInSight,guidance:e.guidance},draw);
  if(result.passes)row.seen.push(k);
  world.revision++;return {world,result};
}
// The host resolves a spoken order or chooses the allowed pursuit. No
// unrevealed creature is returned to the player and no free strike is paid.
function guardian(s,e){
  const row=W.get(s,e,id),tree=subject(s,e.tree),caster=subject(s,row.caster);
  check(row.parts.includes('guardians')&&row.trees.includes(e.tree)&&!tree.destroyed&&
    tree.place===row.place&&W.inside(row,tree.position));
  const data={profile:'awakened-tree',canSpeak:false};
  if(e.to)check(W.inside(row,e.to));
  if(e.command!==undefined){
    check(e.actor===row.caster&&traits(s,e.actor).canSpeak&&caster.place===row.place&&
      W.inside(row,caster.position)&&valid(e.command)&&e.heard===true);
    return {...data,command:e.command};
  }
  const present=Object.entries(s.units).some(([k,u])=>u.place===row.place&&u.kind!=='object'&&
    !u.dead&&W.affects(row,k,'guardians')&&W.inside(row,u.position));
  return {...data,mode:present?'defend':'idle'};
}
module.exports={...W.rule({id,level:6,source:'xge',range:null,minutes:10,
  material:{id:'full-moon-golden-sickle-mistletoe',consume:true},inspect,apply}),
  terrain,step,recognize,guardian,speak:(s,e)=>W.speak(s,e,id),
  escape:(s,e,draw)=>W.escape(s,e,id,draw),push:(s,e,draw)=>W.push(s,{...e,feet:5},id,draw),dispel:(s,e)=>W.dispel(s,e,id)};
