// XGE p. 167. The enclosure is a private overlay on an approved empty
// site. No new exit, walking link or campaign geometry is manufactured.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,valid,subject}=require('../../spell-rulings/host.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const {measured}=require('../../spell-world/relocation.cjs');
const {clear}=require('../../spell-world/transition.cjs');
const {knownType,traits}=require('../../spell-engine/conditions.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const Roll=require('../../spell-engine/rolls.cjs');
const S=require('../../spell-world/surfaces.cjs');
const W=require('../../spell-world/wards.cjs');
const id='temple-of-the-gods',level=7,integer=Number.isSafeInteger;
const axes=['q','r','z'],same=(p,q)=>key(p)===key(q);
const inside=(r,p)=>axes.every(a=>(p[a]??0)>=r.origin[a]&&(p[a]??0)<r.origin[a]+r.feet/5);
const edge=(r,p)=>inside(r,p)&&['q','r'].some(a=>p[a]===r.origin[a]||p[a]===r.origin[a]+r.feet/5-1);
function sites(s,place){
  return Object.values(s.wards??{}).filter(r=>r.spell===id&&r.place===place&&W.live(s,r));
}
function person(s,k){
  const u=subject(s,k);
  check(u.kind==='creature'&&integer(u.instance)&&u.instance>0);
  return {id:k,instance:u.instance};
}
function inspect(s,a,f){
  const origin=f.aim(a.origin,120,true),{feet,light,appearance,dedication}=a;
  const symbol=s.casters[a.actor].components.items.find(x=>x.id===a.symbol);
  const wisdom=subject(s,a.actor).mods?.wis;
  check(a.authorized===true&&a.visibleGround===true&&a.surveyed===true&&a.unoccupied===true&&
    a.openInterior===true&&integer(feet)&&feet>=5&&feet<=120&&feet%5===0&&integer(s.clock+W.day)&&
    valid(appearance)&&valid(dedication)&&symbol?.owner===a.actor&&symbol.dedication===dedication&&integer(wisdom)&&
    ['bright','dim','unlit'].includes(light)&&!s.pendingContacts&&!s.pendingFall&&!s.spellPath&&!s.travelPending);
  const volume={origin,feet},side=feet/5;
  // The signed survey confirms the full volume including the roof. The
  // entire horizontal floor must also exist on the host's measured map.
  for(let q=0;q<side;q++)for(let r=0;r<side;r++)f.cell(S.offset(origin,q,r));
  for(const u of Object.values(s.units))if(u.place===f.place)check(!inside(volume,u.position));
  for(const other of sites(s,f.place))check(axes.some(k=>
    other.origin[k]+other.feet/5<=origin[k]||other.origin[k]>=origin[k]+side));
  for(const row of Object.values(s.wards??{}))if(row.spell==='mirage-arcane'&&row.place===f.place&&W.live(s,row))
    check(!row.tiles.some(t=>inside(volume,t.at)));
  const door={outside:f.cell(a.door.outside),inside:f.cell(a.door.inside),open:a.door.open};
  check(a.door.reviewed===true&&typeof door.open==='boolean'&&door.inside.z===origin.z&&
    door.outside.z===origin.z&&edge(volume,door.inside)&&!inside(volume,door.outside)&&
    Math.abs(door.inside.q-door.outside.q)+Math.abs(door.inside.r-door.outside.r)===1&&
    f.map.edge(door.outside,door.inside)?.walk&&f.map.edge(door.inside,door.outside)?.walk);
  const feature={kind:a.feature.kind,at:f.cell(a.feature.at)},windows=a.windows.map(f.cell);
  check(['altar','idol'].includes(feature.kind)&&edge(volume,feature.at)&&feature.at.z===origin.z&&
    windows.every(p=>edge(volume,p)&&!same(p,door.inside))&&new Set(windows.map(key)).size===windows.length);
  const keepers=[person(s,a.actor),...a.keepers.map(x=>{
    const current=person(s,x.id);check(equal(current,x));return current;
  })];
  check(new Set(keepers.map(x=>x.id)).size===keepers.length);
  const seq=W.sequence(s,[id,a.actor,f.place,key(origin)]);
  return {...volume,light,appearance,dedication,feature,windows,door,keepers,types:W.types(a.types),
    healing:Math.max(1,wisdom),seq};
}
function apply(s,row,{seq,...facts}){
  W.record(s,row,seq);
  W.install(s,row,{...facts,barred:[],healed:{}});
}
const rule=W.rule({id,level,source:'xge',range:120,minutes:60,cost:500,
  material:{id:'holy-symbol',minCopper:500,consume:false},inspect,apply});
function handler(lookup){
  const base=rule.handler(lookup);
  return Object.freeze({...base,spec(row){
    check(row.page===167&&equal(row.casting,[[1,'hour']])&&equal(row.range,['point','feet',120])&&
      equal(row.duration,[['timed','hour',24]])&&equal(row.saves,['charisma'])&&!row.consumes);
    // The common ward validator counts casting minutes. The original
    // source row still drives the engine's one-hour payment and clock.
    return base.spec({...row,casting:[[60,'minute']]});
  },bind(s,q,scene,plan,...rest){
    check(q.mode==='slot'&&plan.method==='item'&&!plan.consume&&plan.itemId===choice(lookup(s,q.actor),q.decision).symbol);
    return base.bind(s,q,scene,plan,...rest);
  }});
}
function read(s,e,expired=false){
  clear(s,0);
  const row=W.get(s,e,id,expired);
  check(row.caster===e.caster);return row;
}
function view(s,e){
  const r=read(s,e),u=subject(s,e.actor);
  check(u.place===r.place&&e.perceived===true);
  const exterior={appearance:r.appearance,open:r.door.open,windows:r.windows.length};
  return inside(r,u.position)?{...exterior,dedication:r.dedication,feature:r.feature.kind,
    light:r.light,mild:true,incense:true}:exterior;
}
function toggle(s,e){
  const r=read(s,e),u=subject(s,e.actor);
  check(e.permitted===true&&u.place===r.place&&r.keepers.some(k=>equal(person(s,e.actor),k))&&
    traits(s,e.actor).canAct&&s.turn.active===e.actor&&e.reachable===true&&
    [r.door.inside,r.door.outside].some(p=>same(p,u.position))&&
    typeof e.open==='boolean'&&e.open!==r.door.open);
  const n=structuredClone(s);n.wards[W.ref(r.instance)].door.open=e.open;n.revision++;return n;
}
const through=(r,a,b)=>r.door.open&&((same(a,r.door.outside)&&same(b,r.door.inside))||
  (same(a,r.door.inside)&&same(b,r.door.outside)));
// Test every actual segment, including line of sight. A clear segment is
// never by itself permission to enter. Resolve the entry save in step.
function blocks(s,place,channel,to,from=null){
  measured(s,place,to);
  check(['physical','sight','ethereal','sensor','divination'].includes(channel));
  if(['physical','sight'].includes(channel)){
    check(from&&distance(from,to)===5);measured(s,place,from);
  }
  return sites(s,place).some(r=>{
    const b=inside(r,to);
    if(['divination','sensor','ethereal'].includes(channel))return b;
    return inside(r,from)!==b&&!through(r,from,to);
  });
}
function step(s,e,draw){
  const r=read(s,e),k=e.actor,u=subject(s,k),from=u.position,to=measured(s,r.place,e.to);
  check(e.permitted===true&&e.contactFree===true&&e.kind==='walk'&&s.turn.active===k&&
    u.place===r.place&&knownType(u.type)&&(inside(r,from)||inside(r,to))&&
    !blocks(s,r.place,'physical',to,from)&&!S.active(s,r.place).length&&
    !Object.values(s.areas??{}).some(x=>!x.place||x.place===r.place)&&
    !Object.values(s.units).some(x=>[x.heldBy,x.carriedBy,x.wornBy].includes(k)));
  // Validate the movement on a copy first. A solid wall, exhausted
  // allowance or occupied landing must never consume an entry roll.
  const out=S.step(s,e,draw,r);
  check(!out.events.length&&same(out.world.units[k].position,to));
  if(inside(r,from)||!r.types.includes(u.type))return out;
  const entrant=person(s,k);
  check(!r.barred.some(x=>equal(x.entrant,entrant)&&s.clock<x.until)&&
    integer(u.saves?.cha)&&integer(s.clock+W.day));
  const tested=structuredClone(s),result=save(tested,k,'cha',r.dc,0,draw);
  if(!result.passes){
    tested.wards[W.ref(r.instance)].barred.push({entrant,until:s.clock+W.day});
    tested.revision++;return {world:tested,events:[],save:result};
  }
  // A save may spend a one-shot bonus. Carry that forward exactly once.
  const passed=S.step(tested,e,draw,tested.wards[W.ref(r.instance)]);
  return {...passed,save:result};
}
function resident(s,k){
  const u=subject(s,k);
  if(u.kind==='object')return;
  return sites(s,u.place).find(r=>inside(r,u.position));
}
// Compose with the ordinary roll's penalty before rolling the d20. This
// preserves criticals and any previously applicable penalties.
function penalty(s,k,kind,prior){
  check(['attack','check','save'].includes(kind));
  const r=resident(s,k);
  if(!r)return prior;
  check(knownType(s.units[k].type));
  if(!r.types.includes(s.units[k].type))return prior;
  return draw=>(prior?.(draw)??0)+Roll.dice(draw,4,1).sum;
}
// Inside the healing spell's transaction only, after the ordinary heal.
// An authoritative consecutive pair prevents bonuses for zero healing.
function restore(before,after,e){
  const r=read(before,e),k=e.recipient,u=subject(before,k),v=subject(after,k);
  check(e.kind==='spell'&&e.verified===true&&integer(e.rank)&&e.rank>=1&&e.rank<=9&&
    after.revision===before.revision+1&&before.clock===after.clock&&
    equal(person(before,k),person(after,k))&&u.place===r.place&&v.place===r.place&&
    same(u.position,v.position)&&inside(r,u.position)&&v.hp>u.hp&&v.maxHp===u.maxHp&&v.hp<=v.maxHp&&
    e.regained===v.hp-u.hp&&after.wards?.[W.ref(r.instance)]?.healed?.[k]!==after.revision);
  const world=structuredClone(after);
  const bonus=Roll.healTarget(world,k,r.healing);
  world.wards[W.ref(r.instance)].healed[k]=after.revision;
  return {world,bonus};
}
function end(s,e){
  const expired=e.kind==='expire',r=read(s,e,expired);
  check(e.safe===true&&(expired||e.kind==='disintegrate'&&e.authorized===true&&e.succeeded===true));
  const n=structuredClone(s);delete n.wards[W.ref(r.instance)];n.revision++;return n;
}
// The generic suppression and Dispel Magic routers must leave this
// record alone. Destruction needs a separate verified force target.
function immune(s,place,instance,source){
  check(['antimagic-field','dispel-magic','disintegrate'].includes(source));
  return source!=='disintegrate'&&sites(s,place).some(r=>r.instance===instance);
}
module.exports=Object.freeze({id,level,handler,spec:row=>handler(()=>({})).spec(row),
  covers:inside,view,toggle,blocks,step,penalty,restore,immune,end});
