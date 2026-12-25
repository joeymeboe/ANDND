'use strict';
// PHB 2014 p. 217. Transit is an obligation of one recipient and survives
// the removal of its concentration link. The player supplies no plane data.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {check,named,creature,series,save,World,Conditions}=require('../../dm-spell-instant.cjs');
const {subject,valid}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Focus=require('../../spell-focus.cjs');
const R=require('../../spell-world/relocation.cjs');
const {graph,key,distance}=require('../../spell-world/geometry.cjs');
const id='banishment',level=4,seconds=60;
function target(rank){
  check(Number.isSafeInteger(rank)&&rank>=level&&rank<=7);
  return {kind:'creature',range:60,sight:true,max:rank-3};
}
function spec(row,grant){
  check(row.id===id&&row.level===level&&row.components.join('')==='VSM'&&!row.costCp&&!row.consumes&&
    equal(row.casting,[[1,'action']])&&equal(row.range,['point','feet',60])&&equal(row.saves,['charisma'])&&
    row.tags.includes('concentration')&&equal(row.duration,[['timed','minute',1]]));
  return {local:true,focus:true,seconds,target:target(grant?.rank??level),
    component:{verbal:true,somatic:true,material:{id:'distasteful-object'}}};
}
// Reserve everyone's free original square first. A blocked recipient cannot
// steal another returner's own square. Equal distances use the host order.
function landing(site){
  const map=graph(site);
  check(site.landingComplete===true&&Array.isArray(site.landingOrder)&&site.landingOrder.length>0&&
    new Set(site.landingOrder.map(key)).size===site.landingOrder.length);
  return site.landingOrder.map(p=>map.position(p));
}
function place(s,requests){
  let out=s;
  for(const at of new Set(requests.map(r=>r.place))){
    const wanted=requests.filter(r=>r.place===at);
    const site=R.location(out,at);
    const cells=landing(site).filter(p=>R.empty(out,at,p));
    check(cells.length>=wanted.length);
    const arrivals=new Map();
    for(const r of wanted){
      check(site.plane===r.plane);
      const origin=R.measured(out,at,r.position),i=cells.findIndex(p=>key(p)===key(origin));
      if(i>=0)arrivals.set(r.id,cells.splice(i,1)[0]);
    }
    for(const r of wanted)if(!arrivals.has(r.id)){
      const best=cells.reduce((a,b)=>distance(b,r.position)<distance(a,r.position)?b:a);
      arrivals.set(r.id,best);cells.splice(cells.indexOf(best),1);
    }
    out=R.placeAll(out,at,wanted.map(r=>({id:r.id,position:arrivals.get(r.id)})));
  }
  return out;
}
function inspect(s,q,scene,dc){
  const a=named(s,q),placeId=subject(s,q.actor).place,site=R.location(s,placeId);
  check(q.id===id&&q.actor===s.turn.active&&scene.id===placeId&&scene.revision===s.revision&&
    a.place===placeId&&equal(a.subjects,q.targets)&&valid(site.plane)&&
    !Object.hasOwn(q,'point')&&!Object.hasOwn(q,'condition')&&Number.isSafeInteger(dc)&&dc>0&&
    Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+seconds));
  const frame=World.bind(scene,q.actor,target(q.rank),q.targets);
  check(key(frame.positions[0])===key(s.units[q.actor].position));
  const approved=new Set(landing(site).map(key));
  const facts=q.targets.map((k,i)=>{
    const u=creature(s,k,'cha');
    check(u.place===placeId&&valid(u.nativePlane)&&(u.width??1)===1&&u.occupies!==false&&
      approved.has(key(u.position))&&key(u.position)===key(frame.positions[i+1])&&
      !s.banishmentTransit?.[k]&&!s.banishments?.[k]&&!s.blinkTransit?.[k]&&!s.controlled?.actors[k]&&
      !s.effects.some(e=>e.spell===id&&e.target===k&&Conditions.inTime(s,e)));
    const native=u.nativePlane===site.plane;
    const origin={id:k,place:placeId,plane:site.plane,position:frame.positions[i+1]};
    if(native)return {origin,native};
    const anchor=u.nativeAnchor;
    check(anchor?.reviewed===true&&R.location(s,anchor.place).plane===u.nativePlane);
    return {origin,native,home:{id:k,place:anchor.place,plane:u.nativePlane,position:anchor.position}};
  });
  // Confirm the most demanding case before charging. A successful save
  // must not be needed to make an otherwise impossible transfer legal.
  place(s,facts.filter(f=>!f.native).map(f=>f.home));
  const auras=Saves.hasAuras(s)?Saves.measure(s,{save:{ability:'cha',half:false}},frame.result,scene):null;
  const seal=createHash('sha256').update(JSON.stringify([a,dc,s.clock,facts,frame.positions,
    frame.result,s.places,s.units,auras])).digest('hex');
  return {result:{ids:q.targets.slice(),dc,seal},facts};
}
function bind(s,q,scene,components,grant,debit){
  check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
  if(components.method==='item')check(s.localChoice?.item===components.itemId);
  return {result:inspect(s,q,scene,grant.dc).result};
}
function finish(before,after,scene,result,draw){
  const cast=completed(before,after);
  check(cast?.id===id&&!after.last.local&&before.clock===after.clock&&equal(before.units,after.units));
  const proof=inspect(before,after.last.choice,scene,result.dc);
  check(equal(result,proof.result));
  const {actor:caster,rank,instance}=cast;
  const out=structuredClone(after),die=series(out.last.rolls,draw);
  // Score every save on the same frame before any recipient disappears,
  // including when one of those creatures provides a bonus to the others.
  const stage={...out,revision:before.revision};
  out.last.events=cast.targets.map(k=>({id:k,...save(stage,k,'cha',result.dc,die,scene,false)}));
  const homes=[],lost=[];
  for(const [i,event] of out.last.events.entries()){
    if(event.save.passes)continue;
    const {origin,native,home}=proof.facts[i],target=event.id,u=out.units[target];
    const row={spell:id,caster,rank,instance,target,start:out.clock,until:out.clock+seconds,concentration:true};
    const t={caster,rank,instance,origin,native,start:row.start,until:row.until};
    if(native){
      t.inside='banishment-'+instance+'-'+i;
      check(!Object.hasOwn(out.places,t.inside));
      u.place=t.inside;delete u.position;
      row.condition='incapacitated';row.conditionId=id+'-'+instance+'-'+target;
    }else{
      t.homePlane=home.plane;
      homes.push(home);
    }
    (out.banishmentTransit??={})[target]=structuredClone(t);
    out.effects.push(row);
    if(native){
      check(Conditions.unique(out,target,row.conditionId));
      if(out.casters[target]&&Conditions.traits(out,target).incapacitated)lost.push(target);
    }
  }
  out.units=place(out,homes).units;
  // Finish the whole target set first. A native self-banishment can end
  // the very spell that displaced the others, in this same paid operation.
  for(const k of lost)Focus.release(out,k);
  out.last.local={id,instance};
  return out;
}
// Called after a staged change and at each expiry boundary. Do not clear
// any obligation until all destinations have passed the placement checks.
function settle(s){
  if(!s.banishmentTransit)return;
  const returns=[],done=[];
  for(const [k,t] of Object.entries(s.banishmentTransit)){
    const u=subject(s,k);
    check(t.origin.id===k&&typeof t.native==='boolean'&&Number.isSafeInteger(t.start)&&
      t.start<=s.clock&&t.until===t.start+seconds);
    if(t.native)check(u.place===t.inside&&!Object.hasOwn(u,'position'));
    else{
      check(R.location(s,u.place).plane===t.homePlane);
      R.measured(s,u.place,u.position);
    }
    const rows=s.effects.filter(r=>r.spell===id&&r.target===k&&Conditions.inTime(s,r));
    if(rows.length){
      const [r]=rows;
      check(rows.length===1&&r.caster===t.caster&&r.instance===t.instance&&r.rank===t.rank&&
        r.concentration===true&&r.start===t.start&&r.until===t.until&&!r.suppressed);
      continue;
    }
    if(t.native||s.clock<t.until)returns.push(t.origin);
    done.push(k);
  }
  s.units=place(s,returns).units;
  for(const k of done)delete s.banishmentTransit[k];
  if(!Object.keys(s.banishmentTransit).length)delete s.banishmentTransit;
}
function reconcile(s){
  const out=structuredClone(s);
  settle(out);return out;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish,settle,reconcile});
