// PHB p. 266. A host attests the circle of hands, destination options and
// landing survey. No client coordinates, attunements or raw sigils.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {check,subject,choice,stamp,valid}=require('../../spell-rulings/host.cjs');
const {die}=require('../../spell-rulings/influence.cjs');
const {bind:spatial}=require('../../spell-world/targets.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {location,measured,empty,placeAll}=require('../../spell-world/relocation.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const Attacks=require('../../spell-engine/attacks.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const Gate=require('../4/gate-seal.cjs');
const Sanctuary=require('../4/mordenkainens-private-sanctum.cjs');
const Forbiddance=require('../6/forbiddance.cjs');
const Circle=require('../5/circle-of-power.cjs');
const id='plane-shift',level=7;
const integer=Number.isSafeInteger;
function spec(row){
  check(row.id===id&&row.level===level&&row.source==='phb'&&row.components.join('')==='VSM'&&
    equal(row.casting,[[1,'action']])&&equal(row.duration,[['instant',null,null]])&&
    equal(row.range,['point','touch',null])&&equal(row.saves,['charisma'])&&equal(row.attack,['M'])&&
    row.costCp===25000&&!row.consumes&&!row.tags.includes('concentration'));
  return {local:true,target:{kind:'local'},focus:false,seconds:0,
    component:{verbal:true,somatic:true,material:{id:'forked-metal-rod',minCopper:25000,consume:false}}};
}
function standing(s,plane,place,position){
  const site=location(s,place);
  check(site.plane===plane&&Array.isArray(site.landingOrder)&&site.landingComplete===true&&
    site.landingOrder.some(p=>key(p)===key(position))&&empty(s,place,position)&&
    Object.values(s.units).every(u=>u.place!==place||(u.width??1)===1));
  const p=measured(s,place,position);
  check([position.q,position.r,position.z??0].every(integer));
  return p;
}
function route(s,actor,d,members){
  const {plane,kind,place}=d;
  if(kind==='banish'){
    check(d.randomComplete===true&&Array.isArray(d.choices)&&d.choices.length>=2&&d.choices.length<=100&&
      new Set(d.choices.map(p=>p.place+'/'+key(p.position))).size===d.choices.length);
    return d.choices.map(t=>({place:t.place,arrivals:[{id:members[0],position:standing(s,plane,t.place,t.position)}]}));
  }
  let positions;
  if(kind==='general'){
    check(d.inOrNear===true&&Array.isArray(d.positions)&&d.positions.length===members.length&&new Set(d.positions.map(key)).size===members.length);
    positions=d.positions;
  }else{
    check(kind==='circle'&&s.circleKnowledge?.[actor]?.includes(d.sequence));
    const circle=choice(s.circles,d.sequence),site=location(s,place);
    check(circle.approved===true&&circle.permanent===true&&circle.place===place&&d.surveyed===true&&
      Array.isArray(d.cells)&&d.cells.length===4&&new Set(d.cells.map(key)).size===4&&
      d.cells.some(p=>key(p)===key(circle.position))&&site.landingComplete===true&&
      new Set(site.landingOrder.map(key)).size===site.landingOrder.length);
    const cells=d.cells.map(p=>measured(s,place,p));
    check(cells.every(p=>(p.z??0)===(circle.position.z??0)));
    for(const axis of ['q','r']){
      const ns=cells.map(p=>p[axis]);check(Math.max(...ns)-Math.min(...ns)===1);
    }
    const near=p=>Math.min(...cells.map(c=>distance(c,p)));
    // The complete standing order decides ties, never the client.
    positions=site.landingOrder.filter(p=>empty(s,place,p)).sort((a,b)=>near(a)-near(b)).slice(0,members.length);
    check(positions.length===members.length);
  }
  return [{place,arrivals:members.map((k,i)=>({id:k,position:standing(s,plane,place,positions[i])}))}];
}
function inspect(s,q,scene,lookup,stats){
  const caster=subject(s,q.actor),place=caster.place,origin=location(s,place);
  check(q.id===id&&q.rank===7&&q.actor===s.turn.active&&q.revision===s.revision&&
    scene.id===place&&scene.revision===s.revision&&stamp(s.sceneStamp)&&valid(q.decision)&&
    ['ready','point','condition','boost'].every(k=>!Object.hasOwn(q,k))&&
    !s.pending&&!s.review&&!s.travelPending&&!s.pendingContacts&&!s.pendingFall&&!s.spellPath&&!s.steelWind&&
    !Object.keys(s.banishmentTransit??{}).length&&valid(origin.plane)&&integer(stats.attack)&&
    integer(stats.dc)&&stats.dc>0&&integer(s.clock));
  const a=choice(lookup(s,q.actor),q.decision);
  check(a.reviewed===true&&a.authorized===true&&a.contactFree===true&&a.revision===s.revision&&
    a.actor===q.actor&&a.spell===id&&a.rank===7&&a.stamp===s.sceneStamp&&a.place===place&&
    equal(a.subjects,q.targets)&&a.rod===stats.item&&valid(a.rod));
  const d=choice(choice(s.planeRoutes,q.actor),a.destination);
  const rod=s.casters[q.actor].components.items.find(x=>x.id===a.rod);
  check(d.approved===true&&valid(d.plane)&&d.plane!==origin.plane&&rod?.type==='forked-metal-rod'&&
    rod.copper>=25000&&rod.quantity===1&&rod.owner===q.actor&&rod.attunedPlane===d.plane);
  const hostile=d.kind==='banish';
  const members=hostile?q.targets:[q.actor,...q.targets];
  check(members.length<=9&&new Set(members).size===members.length&&!caster.dead&&
    scene.known(q.actor,q.actor)&&scene.entities.some(r=>r.id===q.actor&&r.kind==='creature'&&
      key(r.position)===key(caster.position)));
  for(const k of members){
    const t=subject(s,k),row=scene.entities.find(r=>r.id===k);
    check(t.kind!=='object'&&!t.dead&&(t.width??1)===1&&t.place===place&&row?.kind==='creature'&&
      key(row.position)===key(t.position)&&scene.known(q.actor,k)===true);
    measured(s,place,t.position);
  }
  let strike=null;
  if(hostile){
    const k=members[0],t=subject(s,k);
    check(members.length===1&&k!==q.actor&&t.willing===false&&integer(t.saves?.cha)&&
      a.reachConfirmed===true&&[5,10,15].includes(caster.reachFeet));
    strike=spatial(scene,q.actor,{kind:'creature',range:caster.reachFeet,sight:false},members).result;
    Attacks.validate(s,q,strike);
  }else if(members.length>1){
    check(a.handsLinked===true&&equal(a.ring,members));
    for(const [i,k] of members.entries()){
      const u=subject(s,k),v=subject(s,members[(i+1)%members.length]);
      check(u.willing===true&&u.canLinkHands===true&&distance(u.position,v.position)<=5&&
        scene.ray(u.position,v.position)?.clear===true);
    }
  }
  const alternatives=route(s,q.actor,d,members);
  const places=new Set([place,...alternatives.map(x=>x.place)]);
  // Unsupported follow-on checks or contact damage cannot be bypassed.
  check(!Object.values(s.areas??{}).some(x=>(!x.place||places.has(x.place))&&(x.onEntry||x.movable||x.barrier))&&
    !Object.values(s.shelters??{}).some(x=>places.has(x.place))&&
    !s.effects.some(x=>x.surface&&places.has(x.surface.place)&&inTime(s,x))&&
    !Object.values(s.wards??{}).some(w=>places.has(w.place)&&w.spell==='magic-circle'&&inTime(s,w)));
  const gear=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.kind!=='object')continue;
    const owners=[u.heldBy,u.carriedBy,u.wornBy].filter(Boolean);
    if(!owners.some(x=>members.includes(x)))continue;
    check(new Set(owners).size===1&&u.occupies===false&&u.place===place&&
      key(u.position)===key(s.units[owners[0]].position));
    gear.push([k,owners[0]]);
  }
  const {revision,...terms}=a;
  const seal=createHash('sha256').update(JSON.stringify([terms,q.decision,stats,s.clock,s.units,s.effects,
    s.wards??{},s.attackModifiers??{},origin.plane,d,d.kind==='circle'?s.circles[d.sequence]:null,
    alternatives,gear,strike])).digest('hex');
  return {seal,alternatives,gear,strike};
}
function veto(s,place,{id:k,position}){
  const from=subject(s,k),to={place,position};
  return Gate.blocks(s,{kind:'planar',from,to})||!Forbiddance.permits(s,place,position,'planar')||
    Sanctuary.blocks(s,place,'planes',position)||Sanctuary.blocks(s,from.place,'planes',from.position);
}
function handler(lookup){
  function bind(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===7&&grant.pool===debit.pool&&components.method==='item'&&!components.consume);
    const stats={attack:grant.attack,dc:grant.dc,item:components.itemId};
    const {seal}=inspect(s,q,scene,lookup,stats);
    return {result:{ids:q.targets.slice(),stats,seal}};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&equal(result.ids,c.targets)&&!after.last.local&&equal(before.units,after.units)&&
      before.sceneStamp===after.sceneStamp&&before.clock===after.clock);
    const q={...after.last.choice,revision:before.revision};
    const {seal,alternatives,gear,strike}=inspect(before,q,scene,lookup,result.stats);
    check(seal===result.seal);
    const out=structuredClone(after),roll=die(draw,out.last.rolls);
    out.last.local={id,instance:c.instance,moved:false};
    if(strike){
      const event=Attacks.attackOnly(out,q,{attack:result.stats.attack},strike,roll);
      out.last.events=[event];
      if(!event.attack.passes)return out;
      event.save=Circle.save(out,{...scene,revision:out.revision},event.id,
        {key:'cha',dc:result.stats.dc,cover:0,magical:true,half:false,causes:[]},roll).save;
      if(event.save.passes)return out;
    }
    const chosen=alternatives[strike?roll(alternatives.length)-1:0];
    // A hidden ward can deny the paid trip. No free probe or reroll.
    if(chosen.arrivals.some(a=>veto(out,chosen.place,a)))return out;
    out.units=placeAll(out,chosen.place,chosen.arrivals).units;
    for(const [k,owner] of gear)Object.assign(out.units[k],{place:chosen.place,position:{...out.units[owner].position}});
    out.last.local.moved=true;
    return out;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}
module.exports=Object.freeze({id,level,spec,handler});
