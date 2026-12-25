'use strict';
// PHB 2014 pp. 238, 243, 246 and XGE p. 165. Ground masks, interruption
// checks and observed traps stay on the host. None are public cast options.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,stamp,subject,sync}=require('../../spell-rulings/host.cjs');
const {series}=require('../../dm-spell-instant.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {ledger}=require('../../spell-levels/shared/bonus.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const C=require('../../spell-engine/conditions.cjs');
const {save}=require('../../dm-spell-containment.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const {graph,distance}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {area}=require('../../spell-world/movement.cjs');
const Timing=require('../../../game/spell-timing.js');
const integer=Number.isSafeInteger;
const definitions=Object.freeze([
  {id:'entangle',level:1,template:'ground-square',range:90,size:20,seconds:60,focus:true,
    components:'VS',ability:'strength'},
  {id:'grease',level:1,template:'ground-square',range:60,size:10,seconds:60,focus:false,
    components:'VSM',material:'butter',ability:'dexterity'},
  {id:'fog-cloud',level:1,template:'wind-cloud',range:120,radiusPerRank:20,seconds:3600,
    focus:true,components:'VS'},
  {id:'snare',level:1,template:'ground-trap',range:5,radius:5,seconds:28800,focus:false,
    components:'SM',material:'rope-25-ft',consume:true,ability:'dexterity'}
].map(Object.freeze));
const ids=new Set(definitions.map(d=>d.id));
const same=(a,b)=>a.spell===b.spell&&a.caster===b.caster&&a.instance===b.instance;
const roots=(s,place)=>s.effects.filter(r=>ids.has(r.spell)&&r.surface?.place===place&&
  !r.suppressed&&C.inTime(s,r));
const active=(s,place)=>roots(s,place).length>0;
const matching=(s,r,k)=>s.effects.find(x=>same(x,r)&&x.condition==='restrained'&&x.target===k);
const settled=s=>check(!s.pending&&!s.interrupt&&!s.focusSave&&!s.review&&!s.turn.prompt&&
  !s.spellPath&&!s.travelPending&&!s.pendingContacts&&!s.pendingFall);
const windSpeed=mph=>{check(Number.isFinite(mph)&&mph>=0);return mph>=10};
function measure(s,q,scene,a,d){
  check(a.complete===true&&integer(s.turnNo)&&s.turnNo>=0&&equal(a.subjects,[])&&
    stamp(s.sceneStamp)&&integer(s.clock)&&s.clock>=0&&integer(s.clock+d.seconds));
  const f=S.frame(s,q,scene,a,d.range),center=f.aim(a.center);
  check(scene.knownPoint(q.actor,center));
  if(d.id==='fog-cloud'){
    const dispersed=windSpeed(a.windMph);
    const cells=graph(restricted(s,f.place)).burst(center,d.radiusPerRank*q.rank).map(S.point);
    return {center,cells,dispersed,occupants:[]};
  }
  // Use the project's even-width tie and clip to actual measured floor.
  // A missing or occluded cell is not an invitation to extend past a wall.
  check(a.ground===true);
  // Entangle can originate at a reviewed point other than the square's
  // center. Grease always uses the centered tie of the square grid.
  const n=d.size/5,span=v=>v*2>=-n&&v*2<n;
  const corner=a.corner===undefined?null:f.cell(a.corner);
  if(corner)check(d.id==='entangle'&&corner.z===center.z&&
    ['q','r'].every(k=>center[k]>=corner[k]&&center[k]<corner[k]+n));
  const cells=f.site.cells.filter(p=>{
    if((p.z??0)!==center.z)return false;
    if(corner){
      if(['q','r'].some(k=>p[k]<corner[k]||p[k]>=corner[k]+n))return false;
    }else if(d.size?!(span(center.q-p.q)&&span(center.r-p.r)):distance(p,center)>d.radius)return false;
    const ray=scene.ray(center,p);
    check(typeof ray?.clear==='boolean');
    if(!ray.clear)return false;
    if(scene.isGround)check(scene.isGround(p)===true);
    return true;
  }).map(S.point);
  check(S.has(cells,center));
  for(const r of roots(s,f.place)){
    if(r.spell!==d.id||d.focus&&r.caster===q.actor)continue;
    check(!r.surface.cells.some(p=>S.has(cells,p)));
  }
  const occupants=d.id==='snare'?[]:f.creatures(cells);
  const ability=d.id==='entangle'?'str':'dex';
  for(const k of occupants){
    const u=subject(s,k);
    check(u.grounded===true&&!u.flying&&!u.heldAloft&&integer(u.saves?.[ability])&&
      scene.entities.some(e=>e.id===k&&S.same(e.position,u.position)));
  }
  const auras=Saves.hasAuras(s)?Saves.measure(s,{save:{ability,half:false},
    hold:{condition:ability==='str'?'restrained':'prone'}},{ids:occupants},scene):null;
  return {center,cells,occupants,auras};
}
function restrain(s,r,k){
  const {spell,caster,instance,rank,start,until,concentration}=r;
  const conditionId=spell+'-'+instance+'-'+k;
  s.effects.push({spell,caster,instance,rank,start,until,concentration,target:k,
    conditionId,condition:'restrained',...(spell==='snare'?{inverted:true,heightFeet:3}:{})});
  check(C.unique(s,k,conditionId));
}
function expose(s,r,k,die,scene){
  const u=subject(s,k),prone=r.spell==='grease',status=prone?'prone':'restrained';
  check(!u.dead&&u.kind!=='object'&&(!Saves.hasAuras(s)||scene)&&
    (!scene||scene.id===u.place&&scene.revision===s.revision));
  const result=save(s,scene,k,r.spell==='entangle'?'str':'dex',r.dc,0,die,[status]);
  const event={id:k,spell:r.spell,instance:r.instance,save:result};
  if(result.passes)return event;
  if(C.immunities(s,k).has(status)||C.prevents(s,k,status,true))return {...event,immune:true};
  if(prone){
    if(!C.list(s,k).some(c=>c.kind==='prone')){
      (u.conditions??=[]).push({kind:'prone',id:'grease-'+r.instance+'-'+k});
    }
  }else restrain(s,r,k);
  return {...event,condition:status};
}
function build(row,lookup){
  const d=definitions.find(r=>equal(row,r));
  check(d&&typeof lookup==='function');
  const {id,level}=d,long=id==='snare';
  function spec(book){
    check(book.id===id&&book.level===1&&equal(book.casting,[[1,long?'minute':'action']])&&
      equal(book.range,long?['point','touch',null]:['point','feet',d.range])&&
      book.components.join('')===d.components&&book.tags.includes('concentration')===d.focus&&
      !book.costCp&&!!book.consumes===!!d.consume&&equal(book.saves,d.ability?[d.ability]:undefined)&&
      equal(book.duration,[['timed',d.seconds>=3600?'hour':'minute',d.seconds>=3600?d.seconds/3600:1]]));
    return {local:true,target:{kind:'local'},focus:d.focus,seconds:d.seconds,
      component:{verbal:d.components.includes('V'),somatic:true,
        ...(d.material?{material:{id:d.material,consume:!!d.consume}}:{})}};
  }
  function review(s,q,scene,dc){
    check(q.id===id&&q.actor===s.turn.active&&equal(q.targets,[])&&integer(dc)&&dc>0&&
      integer(q.rank)&&q.rank>=1&&q.rank<=7&&
      !['ready','condition','point','boost'].some(name=>Object.hasOwn(q,name)));
    const a=choice(lookup(s,q.actor),q.decision);
    const data=measure(s,q,scene,a,d);
    const {revision,...terms}=a;
    // Preserve placement over the minute of casting. The reader quotes
    // again on completion and verifies this stable reference before debit.
    const reference=S.hash([terms,data.center,data.cells,s.units[q.actor].position,dc]);
    const seal=S.hash([reference,data,s.units,s.turnNo]);
    return {data,place:a.place,result:{ids:[],dc,reference,seal}};
  }
  function bind(s,q,scene,components,grant,debit){
    check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    if(long)check(components.consume&&components.method==='item');
    return {result:review(s,q,scene,grant.dc).result};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    if(!c)return after;
    check(c.id===id&&!after.last.local&&equal(before.units,after.units)&&before.sceneStamp===after.sceneStamp);
    const q={...after.last.choice,revision:before.revision};
    const {data,place,result:fresh}=review(before,q,scene,result.dc);
    check(equal(fresh,result)&&integer(after.clock+d.seconds));
    const s=structuredClone(after),{center,cells,occupants,dispersed}=data;
    s.last.local={id,instance:c.instance};
    if(dispersed){s.last.local.dispersed=true;return s}
    const r={spell:id,caster:c.actor,target:c.actor,instance:c.instance,rank:c.rank,dc:result.dc,
      concentration:d.focus,start:s.clock,until:s.clock+d.seconds,
      surface:{place,cells,center,created:s.turnNo,end:{},...(long?{seen:[c.actor]}:{})}};
    s.effects.push(r);
    const die=series(s.last.rolls,draw);
    s.last.events=occupants.map(k=>expose(s,r,k,die,{...scene,revision:s.revision}));
    return s;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}

// One step in the existing transaction. A temporary difficult mask never
// becomes a permanent part of the map or survives its source.
const key='world-terrain-step';
function step(s,e,draw,sceneFor,run=require('../../spell-engine/fields.cjs').step){
  sync(s,e);
  const k=e.actor,u=subject(s,k),to=S.point(e.to),place=u.place;
  check(e.reviewed===true&&integer(e.turn)&&e.turn===s.turnNo&&
    (e.kind==='forced'||e.kind==='walk'&&s.turn.active===k&&C.traits(s,k).canMove));
  const crossed=roots(s,place).filter(r=>r.spell!=='fog-cloud'&&S.has(r.surface.cells,to));
  if(!crossed.length)return run(s,e,draw,sceneFor);
  check(u.grounded===true&&!u.flying&&!u.heldAloft&&!Object.hasOwn(s.areas??{},key));
  const contacts=crossed.filter(r=>{
    if(r.spell==='entangle'||r.spell==='grease'&&S.has(r.surface.cells,u.position))return false;
    if(r.spell==='snare'){
      if(r.surface.caught)return false;
      check(['tiny','small','medium','large','huge','gargantuan'].includes(u.size));
      if(!['small','medium','large'].includes(u.size))return false;
      check(e.clearance===true);
    }
    check(e.instance===undefined||r.instance===e.instance);
    return true;
  });
  check(contacts.length<=1);
  if(contacts.length){
    check(!S.active(s,place).some(r=>!ids.has(r.spell)&&S.has(r.surface.cells??[],to))&&
      integer(u.saves?.dex)&&!s.pendingContacts);
  }
  const difficult=crossed.some(r=>r.spell!=='snare');
  const input=difficult?{...s,areas:{...s.areas,[key]:{...area([to],{difficult:true}),place}}}:s;
  const {world,events}=run(input,e,draw,sceneFor);
  check(world.revision===s.revision+1&&world.units[k].place===place);
  if(difficult)delete world.areas[key];
  if(!contacts.length||!S.same(world.units[k].position,to))return {world,events};
  check(!events.length&&!world.pendingContacts);
  const r=roots(world,place).find(x=>same(x,contacts[0]));
  const {die,rolls}=ledger(draw);
  check(r);
  const event=expose(world,r,k,die,sceneFor?.(world,k));
  if(r.spell==='snare'){
    if(event.condition)r.surface.caught=k;
    else world.effects=world.effects.filter(x=>!same(x,r));
  }
  const final=world.stride?.subject===k?require('../../spell-world/stride.cjs').refresh(world):world;
  return {world:final,events:[{...event,rolls}]};
}
function reconcile(before,after){
  const roots=after.effects.filter(r=>r.surface&&['entangle','snare'].includes(r.spell));
  const keep=r=>{
    if(!['entangle','snare'].includes(r.spell))return true;
    if(r.surface)return !r.surface.caught||!!matching(after,r,r.surface.caught);
    return roots.some(x=>same(x,r)&&(!x.surface.caught||x.surface.caught===r.target));
  };
  return after.effects.every(keep)?after:{...after,effects:after.effects.filter(keep)};
}
function due(s,k){
  const u=subject(s,k);
  return !u.dead&&k===s.turn.active?roots(s,u.place).filter(r=>
    (r.surface.end[k]??-1)<s.turnNo&&(r.spell==='grease'&&S.has(r.surface.cells,u.position)||
      r.spell==='snare'&&r.surface.caught===k&&!!matching(s,r,k))).map(r=>r.instance):[];
}
function source(s,e,kind){
  sync(s,e);settled(s);
  check(e.reviewed===true&&e.kind===kind&&e.turn===s.turnNo&&integer(s.turnNo));
  const r=roots(s,s.units[e.actor].place).find(r=>r.instance===e.instance);
  check(r&&r.surface.created<=e.turn);
  return r;
}
function finishEvent(s,n,event){
  n.revision++;
  const next=require('../../spell-engine/links.cjs').reconcile(s,reconcile(s,n));
  return {world:next.stride?.subject===event.id?require('../../spell-world/stride.cjs').refresh(next):next,events:[event]};
}
function end(s,e,draw,sceneFor){
  const k=e.actor,r=source(s,e,'end'),n=structuredClone(s),{die,rolls}=ledger(draw);
  check(due(s,k).includes(e.instance));
  const scene=sceneFor?.(n,k),anchor=roots(n,r.surface.place).find(x=>same(x,r));
  anchor.surface.end[k]=s.turnNo;
  if(r.spell==='grease'){
    check(n.units[k].grounded===true);
    return finishEvent(s,n,{...expose(n,anchor,k,die,scene),rolls});
  }
  check(!matching(n,anchor,k).suppressed&&(scene||!Saves.hasAuras(n)));
  const result=save(n,scene,k,'dex',r.dc,0,die,['restrained']);
  if(result.passes)n.effects=n.effects.filter(x=>!same(x,r));
  return finishEvent(s,n,{id:k,spell:r.spell,instance:r.instance,save:result,rolls});
}
function interact(s,e,draw,kind){
  const k=e.actor,u=subject(s,k),r=source(s,e,kind),t=r.surface;
  check(k===s.turn.active&&C.traits(s,k).canAct);
  let skill;
  if(kind==='escape'){
    check(r.spell==='entangle'&&matching(s,r,k)&&!matching(s,r,k).suppressed);
    skill='str';
  }else{
    check(r.spell==='snare');
    if(kind==='disarm'){
      check(t.caught&&e.reach===true&&distance(u.position,s.units[t.caught].position)<=5);
      skill='arcana';
    }else{
      check(!t.caught&&e.perceived===true&&!t.seen.includes(k));
      skill='investigation';
    }
  }
  const mod=skill==='str'?u.mods?.str:u.skills?.[skill]??u[skill];
  check(integer(mod));
  const n=structuredClone(s),{die,rolls}=ledger(draw);
  n.turn=Timing.use(n.turn,k,'action',0);
  const {advantage,disadvantage}=u.checkModifiers?.[skill]??{};
  const test=abilityCheck(n,k,{ability:skill==='str'?'str':'int',mod,dc:r.dc,advantage,disadvantage,
    guidance:e.guidance,fearInSight:e.fearInSight},die);
  if(test.passes){
    if(kind==='escape')C.remove(n,k,matching(n,r,k).conditionId);
    else if(kind==='disarm')n.effects=n.effects.filter(x=>!same(r,x));
    else roots(n,t.place).find(x=>same(x,r)).surface.seen.push(k);
  }
  return finishEvent(s,n,{id:k,spell:r.spell,instance:r.instance,skill,test,rolls});
}
function sight(s,place,path,base){
  const clouds=roots(s,place).filter(x=>x.spell==='fog-cloud');
  if(!clouds.length)return {...base};
  check(Array.isArray(path)&&path.length&&typeof base.visible==='boolean');
  const map=graph(restricted(s,place));
  for(const [i,p] of path.entries()){
    map.position(p);
    if(i)check(map.edge(path[i-1],p)||map.edge(p,path[i-1]));
  }
  return clouds.some(x=>path.some(p=>S.has(x.surface.cells,p)))?{...base,visible:false}:{...base};
}
function wind(s,e){
  const r=source(s,e,'wind');
  check(r.spell==='fog-cloud'&&windSpeed(e.windMph));
  const n=structuredClone(s);
  n.effects=n.effects.filter(x=>!same(x,r));
  return finishEvent(s,n,{id:e.actor,spell:r.spell,instance:r.instance,dispersed:true});
}
module.exports=Object.freeze({definitions,build,active,step,reconcile,due,end,wind,sight,
  escape:(s,e,draw)=>interact(s,e,draw,'escape'),disarm:(s,e,draw)=>interact(s,e,draw,'disarm'),
  inspectTrap:(s,e,draw)=>interact(s,e,draw,'inspect')});
