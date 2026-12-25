// Trusted, measured host decisions only. Surfaces live on the concentration
// link itself. Derive movement and sight from live links, never copy a wall
// into a permanent navigation graph or expose its private mask in a quote.
'use strict';
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {check,valid,choice,sync,subject}=require('../spell-rulings/host.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const {inTime,traits}=require('../spell-engine/conditions.cjs');
const {location}=require('./relocation.cjs');
const {graph,distance,key}=require('./geometry.cjs');
const Space=require('./space.cjs');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const same=(a,b)=>key(a)===key(b);
const has=(cells,p)=>cells.some(c=>same(c,p));
const point=({q,r,z=0})=>{check([q,r,z].every(Number.isSafeInteger));return {q,r,z}};
const offset=(p,q,r)=>point({q:p.q+q,r:p.r+r,z:p.z});
const active=(s,place)=>s.effects.filter(e=>e.surface?.place===place&&
  e.concentration&&inTime(s,e)&&!e.suppressed);
function source(s,e,id){
  sync(s,e);
  const u=subject(s,e.actor);
  location(s,u.place);
  const src=active(s,u.place).find(x=>x.spell===id&&x.instance===e.instance);
  check(src&&e.reviewed===true&&s.turnNo===e.turn&&Number.isSafeInteger(e.turn)&&
    !s.pending&&!s.interrupt&&!s.turn.prompt&&!s.pendingContacts&&!s.pendingFall&&!s.review);
  return src;
}
function frame(s,q,scene,a,range){
  const u=subject(s,q.actor),place=u.place,site=location(s,place),map=graph(site);
  check(scene.revision===s.revision&&scene.id===place&&a.place===place&&a.reviewed===true&&
    a.stamp===s.sceneStamp&&a.revision===s.revision&&a.actor===q.actor&&
    a.rank===q.rank&&a.spell===q.id&&scene.known(q.actor,q.actor));
  const origin=map.position(u.position);
  const cell=p=>point(map.position(point(p)));
  function aim(p,feet=range,sight=false){
    const to=cell(p),ray=scene.ray(origin,to);
    check(distance(origin,to)<=feet&&ray?.clear===true&&
      (!sight||scene.knownPoint(q.actor,to)&&ray.visible===true));
    return to;
  }
  const units=Object.entries(s.units).filter(([,x])=>x.place===place&&x.occupies!==false);
  for(const [,x] of units){cell(x.position);check((x.width??1)===1)}
  function creatures(cells){
    return units.filter(([,x])=>!x.dead&&x.kind!=='object'&&has(cells,x.position)).map(([id])=>id);
  }
  return {place,site,map,cell,aim,creatures};
}
function rule({id,level=6,range,material,save=false,seconds=600,inspect,create}){
  const ranked=n=>Number.isSafeInteger(n)&&n>=level&&n<=7;
  function spec(row,grant){
    const rank=grant?.rank??level;
    check(row.id===id&&row.level===level&&ranked(rank)&&row.range[2]===range&&
      equal(row.casting,[[1,'action']])&&row.tags.includes('concentration')&&
      equal(row.components,material?['V','S','M']:['V','S'])&&!row.costCp&&!row.consumes);
    const component={verbal:true,somatic:true};
    if(material)component.material={id:material};
    return {local:true,component,target:{kind:'local'},focus:true,seconds};
  }
  function handler(lookup){
    function resolve(s,q,scene,dc){
      sync(s,{actor:q.actor,revision:q.revision,stamp:s.sceneStamp});
      check(q.actor===s.turn.active&&q.id===id&&valid(q.decision)&&!q.ready&&
        !Object.hasOwn(q,'point')&&!Object.hasOwn(q,'condition')&&equal(q.targets,[])&&
        ranked(q.rank)&&(!save||Number.isSafeInteger(dc)&&dc>0));
      const a=choice(lookup(s,q.actor),q.decision);
      check(equal(a.subjects,[]));
      const f=frame(s,q,scene,a,range),data=inspect(s,a,f);
      const {revision,...terms}=a;
      const seal=hash([id,q.decision,dc,terms,data,s.clock,s.units,s.places,s.walls]);
      return {data,place:f.place,seal};
    }
    function bind(s,q,scene,components,grant,debit){
      check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
      const dc=save?grant.dc:null,{seal}=resolve(s,q,scene,dc);
      return {result:{ids:[],dc,seal}};
    }
    function finish(before,after,scene,result,draw){
      const c=completed(before,after);
      if(!c)return after;
      check(c.id===id&&equal(c.targets,[])&&equal(result.ids,c.targets)&&!after.last.local&&
        equal(before.units,after.units)&&before.sceneStamp===after.sceneStamp&&before.clock===after.clock);
      const q={...after.last.choice,revision:before.revision};
      const {data,seal,place}=resolve(before,q,scene,result.dc);
      check(seal===result.seal);
      const n=structuredClone(after),rolls=n.last.rolls;
      const die=sides=>{
        const value=draw(sides,rolls.length);
        check(Number.isSafeInteger(value)&&value>=1&&value<=sides);
        rolls.push({sides,value});return value;
      };
      const link={spell:id,caster:c.actor,target:c.actor,rank:c.rank,instance:c.instance,
        start:n.clock,until:n.clock+seconds,concentration:true,dc:result.dc,surface:{place}};
      n.last.local={id,instance:c.instance};
      if(data.failed)n.last.local.failed=true; // A blocked portal is a paid failure.
      else{
        n.effects.push(link);
        create(n,link,data,die);
      }
      check(equal(n.casters,after.casters)&&equal(n.turn,after.turn));
      return n;
    }
    return Object.freeze({id,level,kind:'local-effect',bind,finish,spec});
  }
  return {id,level,spec,handler};
}
module.exports={active,source,frame,rule,same,point,offset,has,hash};

// The measured floor has one layer. A host-reviewed ring uses cell centers
// around the grid intersection at its center. Never approximate an unknown
// 3-D edge by treating it as a traversable square.
function wall({id,range,length,height,diameter,material,dice}){
  const blades=id==='blade-barrier';
  function inspect(s,a,f){
    const cells=[];
    check(a.clearance===true&&(blades||a.solid===true));
    if(a.shape==='line'){
      check(['q','r'].includes(a.axis)&&Number.isSafeInteger(a.feet)&&
        a.feet>=5&&a.feet<=length&&a.feet%5===0);
      for(let i=0;i<a.feet/5;i++){
        const p=f.aim(offset(point(a.start),a.axis==='q'?i:0,a.axis==='r'?i:0));
        if(i)check(f.map.edge(cells.at(-1),p)||f.map.edge(p,cells.at(-1)));
        cells.push(p);
      }
    }else{
      const d=a.diameter;
      check(a.shape==='ring'&&a.gridApproved===true&&Number.isSafeInteger(d)&&d%10===0&&d>=10&&
        (blades?d<=diameter:d===diameter)&&Number.isSafeInteger(a.height)&&
        a.height>=5&&a.height<=20&&a.height%5===0&&(!blades||a.height===20));
      const center=f.aim(point(a.center)),outer=d/10;
      for(let i=-outer;i<outer;i++)for(let j=-outer;j<outer;j++){
        const radius=Math.hypot(i+0.5,j+0.5);
        if(radius>=outer-1&&radius<=outer)cells.push(f.aim(offset(center,i,j)));
      }
    }
    return {shape:a.shape,cells,height:a.shape==='ring'?a.height:height,
      initial:blades?[]:f.creatures(cells),damage:dice(a.rank)};
  }
  function create(s,link,data,draw){
    const {initial,...area}=data;
    Object.assign(link.surface,area,{entered:{},boundary:{}});
    if(initial.length)s.last.events=hit(s,link,initial,area.damage.appear,draw);
  }
  function boundary(s,e,draw){
    const src=source(s,e,id),a=src.surface,u=subject(s,e.actor);
    check(e.actor===s.turn.active&&e.kind===(blades?'start':'end')&&u.kind!=='object'&&!u.dead&&
      has(a.cells,u.position)&&a.boundary[e.actor]!==e.turn);
    const n=structuredClone(s),row=source(n,e,id);
    row.surface.boundary[e.actor]=e.turn;
    const events=hit(n,row,[e.actor],a.damage.enter,draw);
    n.revision++;
    return {world:n,events};
  }
  return {...rule({id,range,material,save:true,inspect,create}),boundary};
}
function hit(s,link,ids,spec,draw){
  const saves=require('../spell-engine/saves.cjs');
  const q={id:link.spell,actor:link.caster,rank:link.rank};
  const effect={dc:link.dc,save:{ability:spec.ability,half:true},
    damage:{type:spec.type,count:spec.count,sides:spec.sides}};
  const result={ids,cover:ids.map(()=>0)};
  saves.validate(s,q,effect,result);
  return saves.apply(s,q,effect,result,draw);
}
const spans=(edge,a,b)=>same(edge[0],a)&&same(edge[1],b)||same(edge[0],b)&&same(edge[1],a);
const section=(surface,a,b)=>surface.sections?.find(p=>p.edges.some(edge=>spans(edge,a,b)));
// Combine the pre-existing measured ray with every crossed surface.
// A sight-only obstruction is not total physical cover.
function sight(s,place,path,base){
  const map=graph(location(s,place));
  check(Array.isArray(path)&&path.length>=2&&typeof base.clear==='boolean'&&typeof base.visible==='boolean');
  const out={...base};
  for(const [i,b] of path.entries()){
    map.position(point(b));if(!i)continue;
    const a=path[i-1];
    check(map.edge(a,b)||map.edge(b,a));
    for(const {spell,surface:t} of active(s,place)){
      if(section(t,a,b)?.hp>0)return {clear:false,visible:false,cover:Infinity};
      if(t.rings?.some(r=>has(r.cells,b)||has(r.cells,a)))out.visible=false;
      if(!t.cells||!has(t.cells,b))continue;
      if(spell==='wall-of-thorns')out.visible=false;
      if(spell==='blade-barrier'&&i<path.length-1&&out.clear)out.cover=Math.max(5,out.cover);
    }
  }
  return out;
}
function geometry(s,place){
  const g=Space.restricted(s,place),list=active(s,place);
  return {...g,links:g.links.map(edge=>{
    if(!list.some(x=>section(x.surface,edge.from,edge.to)?.hp>0))return edge;
    return {...edge,walk:false,spread:false};
  })};
}
const here=(a,place)=>!a.place||a.place===place;
// The shared path and stride helpers expect a single floor. Keep foreign
// masks and their entry ledgers outside that projection, then restore them
// in their original order before resolving any concentration changes.
function localStep(s,place,run){
  const all=Object.entries(s.areas??{});
  const local=all.filter(([,a])=>here(a,place));
  if(local.length===all.length)return run(s);
  const result=run({...s,areas:Object.fromEntries(local)});
  const areas=result.world.areas;
  result.world.areas=Object.fromEntries(all.map(([k,a])=>[k,here(a,place)?areas[k]:structuredClone(a)]));
  return result;
}
// One measured leg per call. Existing stride and path code retain ownership
// of the budget. Do not resolve simultaneous unrelated contacts out of order.
function step(s,e,draw,site){
  sync(s,e);
  const u=subject(s,e.actor),place=u.place,from=u.position,to=point(e.to);
  const forced=e.kind==='forced';
  check(e.reviewed===true&&Number.isSafeInteger(e.turn)&&s.turnNo===e.turn&&
    (forced||e.kind==='walk'&&s.turn.active===e.actor&&traits(s,e.actor).canMove)&&
    !s.interrupt&&!s.turn.prompt&&!s.pending&&!s.pendingFall&&!s.spellPath&&!s.pendingContacts&&
    (u.width??1)===1&&u.kind!=='object'&&u.hp>0&&!u.dead);
  const g=geometry(s,place),edge=g.links.find(x=>same(x.from,from)&&same(x.to,to));
  check(edge?.walk);
  let factor=1;
  const entries=[];
  for(const link of active(s,place)){
    const t=link.surface;
    check(!t.rings?.some(r=>has(r.cells,to)));
    const air=section(t,from,to);
    if(air){check(air.hp===0);entries.push(link)}
    if(!['blade-barrier','wall-of-thorns'].includes(link.spell)||!t.cells||!has(t.cells,to))continue;
    factor=Math.max(factor,link.spell==='wall-of-thorns'?4:2);
    if(!has(t.cells,from))entries.push(link);
  }
  if(!forced&&factor>1&&!require('../spell-levels/4/freedom-of-movement.cjs').active(s,e.actor)){
    const difficult=Object.values(s.areas??{}).some(x=>here(x,place)&&x.difficult&&has(x.cells,to));
    // A second difficult square never doubles the Blade Barrier cost.
    // Additional unrelated costs inside thorns need separate adjudication.
    check(!difficult||factor===2);
    if(!difficult)edge.feet*=factor;
  }
  if(site)require('./sites.cjs').admit(s,g,e,site);
  const result=localStep(s,place,state=>!forced&&state.stride?
    require('./stride.cjs').leg(state,g,e.revision,to):
    require('./path.cjs').run(state,g,{kind:e.kind,subject:e.actor,revision:e.revision,feet:e.feet,path:[to]}));
  const {world:n,events}=result;
  if(events.some(r=>r.reason==='stopped'))return result;
  const due=entries.filter(x=>x.surface.entered[e.actor]!==e.turn);
  check(due.length<=1&&(!due.length||!n.pendingContacts));
  if(due.length){
    const row=active(n,place).find(x=>x.instance===due[0].instance);
    row.surface.entered[e.actor]=e.turn;
    events.push(...hit(n,row,[e.actor],row.surface.damage.enter,draw));
  }
  return result;
}
Object.assign(module.exports,{wall,hit,sight,geometry,step,localStep,here});
