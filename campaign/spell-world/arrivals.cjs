'use strict';
// The host opts in only after confirming a contact-free, single-room
// projection. Only recognized effects can relocate a token. Public views
// must never include these coordinates, inventory records or hidden IDs.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,subject,stamp}=require('../spell-rulings/host.cjs');
const {key,graph,distance}=require('./geometry.cjs');
const {inTime}=require('../spell-engine/conditions.cjs');
const {occupies}=require('../spell-levels/4/guardian-of-faith.cjs');
const wind=require('../spell-levels/6/investiture-of-wind.cjs');
const steel=require('../spell-levels/5/steel-wind-strike.cjs');
const grip=require('../spell-levels/5/telekinesis.cjs');
const double=require('../spell-levels/5/mislead.cjs');
const far=require('../spell-levels/5/far-step.cjs');
const gravity=require('../spell-levels/4/gravity-sinkhole.cjs');
const {open}=require('./cast.cjs');
const same=(p,q)=>key(p)===key(q);
const route=id=>id===gravity.id||id===far.id;
function routed(s,command){
  return command.kind==='cast'&&route(s.review?.choice?.id)||
    command.kind==='boundary'&&command.key===far.id;
}
function clear(s,place){
  check(!Object.values(s.areas??{}).some(a=>(!a.place||a.place===place)&&(a.onEntry||a.movable||a.barrier))&&
    !Object.values(s.shelters??{}).some(a=>a.place===place)&&
    !s.effects.some(x=>(x.surface&&x.surface.place===place)||x.spell==='antilife-shell'));
}
// The private path approval belongs to this room and this exact ledger
// version. Grounded forced movement cannot rely on a different ray graph.
function ready(s,id){
  const actor=s.turn.active,place=subject(s,actor).place;
  clear(s,place);
  check(route(id)&&s.places?.[place]?.authorized===true&&!s.focusSave&&!s.pendingFall&&require('./pending.cjs').settled(s)&&
    !s.pendingContacts&&!s.spellPath&&!s.travelPending&&!s.interrupt&&!s.counterReview&&!s.turn.prompt&&
    !Object.values(s.wards??{}).some(w=>w.place===place));
  if(id===gravity.id){
    const g=s.gravity;
    check(g?.verified===true&&g.actor===actor&&g.revision===s.revision&&g.stamp===s.sceneStamp&&
      g.grounded===true&&g.contactFree===true&&Array.isArray(g.order));
    for(const k of g.order){
      const u=subject(s,k);
      check(u.place===place&&u.grounded!==false&&!u.flying&&!u.heldAloft&&require('./altitude.cjs').settled(s,k));
    }
  }
  const participants=id===far.id?[actor]:s.gravity.order;
  check(!Object.values(s.units).some(x=>[x.heldBy,x.carriedBy,x.wornBy].some(k=>participants.includes(k))));
}
// Later Far Step uses the host's reviewed destination and existing link.
// The public boundary key conveys neither a coordinate nor a new grant.
function repeat(s,scene){
  ready(s,far.id);
  const actor=s.turn.active,a=s.localChoice;
  const rows=s.effects.filter(x=>x.spell===far.id&&x.caster===actor&&x.concentration&&
    !x.suppressed&&inTime(s,x));
  check(rows.length===1&&!s.review&&a?.actor===actor&&a.rank===rows[0].rank&&
    scene.id===subject(s,actor).place&&scene.revision===s.revision);
  return far.repeat(s,{id:far.id,actor,rank:rows[0].rank,instance:rows[0].instance,
    decision:a.token,revision:s.revision},scene);
}
function replay(clean,n,review,command,scene,options){
  const {choice:q,ticket}=review;
  check(q.actor===clean.turn.active&&n.last?.local?.id===q.id&&n.last.local.instance===n.revision&&
    equal(n.last.choice,q)&&Array.isArray(n.last.rolls)&&
    (command.ticket===undefined||equal(command.ticket,ticket)));
  ready(clean,q.id);
  let index=0;
  function draw(sides,i){
    const r=n.last.rolls[index];
    check(i===index&&r?.sides===sides&&Number.isInteger(r.value)&&r.value>=1&&r.value<=sides);
    index++;return r.value;
  }
  // An earned Gravity Sinkhole has a paid actor ledger. The raw cast
  // adapter cannot replay that debit. Preserve its original path elsewhere.
  const step=q.id===far.id&&options.earnedFarStep===true;
  if(step){
    const k=q.actor,a=clean.localChoice,to=n.units[k].position,place=clean.units[k].place;
    check(clean.spellLedger&&command.kind==='cast'&&q.rank>=5&&q.trigger===null&&
      a?.actor===k&&a.spell===far.id&&a.reviewed===true&&a.rank===q.rank&&
      a.place===place&&a.stamp===clean.sceneStamp&&a.revision===clean.revision&&
      a.contactFree===true&&a.arrivalReviewed===true&&a.landAllowed===true&&a.kind==='destination'&&
      equal(a.position,to)&&scene.knownPoint(k,to)&&require('./relocation.cjs').empty(clean,place,to)&&
      clean.turn.bonus===true&&n.turn.bonus===false&&n.last.rolls.length===0);
  }
  const paid=step||q.id===gravity.id&&options.earnedGravity===true&&clean.spellLedger;
  if(paid)check(q.mode==='slot'&&q.provider==='class'&&Number.isInteger(q.rank)&&
    q.rank>=4&&q.rank<=7&&!q.ready&&equal(command.ticket,ticket)&&
    n.spellLedger.balances[q.actor].serial===clean.spellLedger.balances[q.actor].serial+1);
  const exact=paid?
    require('../spell-session.cjs').create(options).execute({...clean,review},command,sides=>draw(sides,index)):
    open(options.library,options.geometryFor,options.handlers).confirm(clean,q,ticket,ticket.approval.replace,draw);
  check(index===n.last.rolls.length&&equal(exact,n));
  if(q.id===gravity.id){
    // Every resolved leg must also exist on the current measured scene.
    // The paid handler owns order, collision, outcomes and hidden subjects.
    const map=graph(scene);
    for(const hit of n.last.events){
      if(!hit.moved)continue;
      let p=hit.moved.from;
      const to=hit.moved.to,feet=distance(p,to);
      check(feet>0&&feet<=20);
      for(let i=0;i<feet;i+=5){
        const next={q:p.q+Math.sign(to.q-p.q),r:p.r+Math.sign(to.r-p.r),z:p.z??0};
        check((to.z??0)===next.z&&map.edge(p,next)?.walk&&!occupies(clean,scene.id,next));
        p=next;
      }
      check(same(p,to));
    }
  }
}
function approved(s,n,command,scene,options={}){
  const moved=[];
  for(const [k,u] of Object.entries(s.units)){
    const v=subject(n,k);
    check(v.place===u.place&&u.instance===v.instance);
    if(!same(v.position,u.position)||v.carriedBy!==u.carriedBy||v.wornBy!==u.wornBy)moved.push(k);
  }
  const requested=routed(s,command);
  if(!moved.length&&!requested)return moved;
  check(s.revision+1===n.revision&&scene.revision===s.revision&&s.sceneStamp===n.sceneStamp&&
    !n.interrupt&&!n.pendingFall&&!n.pendingContacts&&!n.spellPath&&!s.pendingContacts&&!s.spellPath);
  const {review,...clean}=s,actor=s.turn.active,ticket=review?.ticket;
  const place=s.units[actor].place;
  clear(s,place);
  for(const k of moved){
    const u=s.units[k],v=n.units[k];
    check(u.place===place&&(u.width??1)===1&&scene.cells.some(p=>same(p,v.position))&&
      !occupies(s,place,v.position)&&!Object.values(n.units).some(x=>x!==v&&x.place===place&&
        x.occupies!==false&&!x.dead&&same(x.position,v.position)));
    // A separate linked inventory requires an explicit equipment transaction.
    check(!Object.values(s.units).some(x=>x.carriedBy===k||x.wornBy===k));
  }
  if(requested){
    check(options.worldArrivals===true&&scene.id===place);
    if(command.kind==='cast')replay(clean,n,review,command,scene,options);
    else check(moved.length===1&&moved[0]===actor&&equal(repeat(s,scene),n));
  }else if(command.kind==='cast'&&options.worldArrivals===true&&(
    options.cantripSteps===true&&['infestation','lightning-lure'].includes(review?.choice?.id)||
    options.slotSteps===true&&['dissonant-whispers','thunderwave'].includes(review?.choice?.id))){
    // Only the opted-in local reader can reconcile one contact-free
    // horizontal displacement. The original handler resolves the save and path.
    const q=review.choice,k=moved[0],u=s.units[k],v=n.units[k];
    const wave=q.id==='thunderwave',retreat=q.id==='dissonant-whispers';
    const slot=wave||retreat;
    const validPrice=slot?q.mode==='slot'&&Number.isInteger(q.rank)&&q.rank>=1&&q.rank<=7:
      q.rank===0&&q.mode==='cantrip';
    check(scene.id===place&&s.places?.[place]?.authorized===true&&s.encounter&&
      !Object.values(s.wards??{}).some(w=>w.place===place)&&!s.pendingFall&&
      !s.focusSave&&!s.turn.prompt&&!s.interrupt&&!s.counterReview&&!s.travelPending&&
      require('./pending.cjs').settled(s)&&require('./pending.cjs').settled(n)&&
      q.actor===actor&&validPrice&&q.provider==='class'&&!q.ready&&
      moved.length===1&&equal(q.targets,wave?[]:[k])&&scene.known(actor,k)&&
      !u.dead&&u.hp>0&&!u.rider&&!u.mount&&equal(command.ticket,ticket)&&
      n.last?.local?.id===q.id&&n.last.local.instance===n.revision&&equal(n.last.choice,q)&&
      Array.isArray(n.last.rolls)&&same(v.position,n.encounter.units[k].position)===false&&
      (u.position.z??0)===(v.position.z??0));
    const feet=wave?10:5;
    check(distance(u.position,v.position)===feet);
    if(slot){
      check(k!==actor&&u.kind!=='object'&&!u.heldBy&&!u.carriedBy&&!u.wornBy&&
        !u.dead&&!v.dead&&v.hp>0&&scene.knownPoint(actor,v.position));
      if(retreat)check(s.turn.reactions?.[k]===true&&n.turn.reactions?.[k]===false);
    }
    let prev=u.position;
    for(let i=5;i<=feet;i+=5){
      const to=i===feet?v.position:{q:(u.position.q+v.position.q)/2,r:(u.position.r+v.position.r)/2,z:u.position.z??0};
      const x=graph(scene).edge(prev,to),y=graph(s.places[place]).edge(prev,to);
      check(x?.walk&&y?.walk);
      if(slot)check(x.feet===5&&y.feet===5&&scene.knownPoint(actor,to)&&!occupies(s,place,to));
      prev=to;
    }
    // Replay the exact reviewed action and its recorded dice through
    // the ordinary expense path, without another draw or journal write.
    let i=0;
    const exact=require('../spell-session.cjs').create(options).execute(s,command,sides=>{
      const die=n.last.rolls[i++];
      check(die?.sides===sides&&Number.isInteger(die.value)&&die.value>=1&&die.value<=sides);
      return die.value;
    });
    check(i===n.last.rolls.length&&equal(exact,n));
  }else if(command.kind==='cast'&&review?.choice?.id==='misty-step'){
    const q=review.choice,a=s.localChoice,from=s.units[actor].position,to=n.units[actor].position;
    check(moved.length===1&&moved[0]===actor&&q.actor===actor&&q.decision===a?.token&&q.revision===s.revision&&
      n.last?.local?.id===q.id&&n.last.local.instance===n.revision&&equal(n.last.choice,q)&&
      a.revision===q.revision&&a.actor===actor&&a.spell===q.id&&a.stamp===s.sceneStamp&&a.rank===q.rank&&
      a.kind==='destination'&&a.place===place&&a.reviewed===true&&a.landAllowed===true&&a.arrivalReviewed===true&&
      same(to,a.position)&&scene.knownPoint(actor,to)&&scene.ray(from,to)?.visible===true&&
      require('./geometry.cjs').distance(from,to)<=30&&s.units[actor].place===scene.id);
  }else if(command.kind==='cast'&&ticket?.follow===wind.id){
    const {event}=ticket;
    check(event.actor===actor&&n.lastInvestiture?.id===wind.id);
    const {rolls}=n.lastInvestiture;
    let used=0;
    const exact=wind.use(clean,scene,event,(sides,i)=>{
      const r=rolls[i];check(i===used++&&r?.sides===sides);return r.value;
    });
    check(used===rolls.length&&equal(exact,n));
  }else if(command.kind==='boundary'&&s.steelWind){
    const exact=steel.arrive(s,scene,{kind:'teleport',actor,instance:s.steelWind.instance,
      revision:s.revision,decision:s.localChoice.token});
    check(equal(exact,n));
  }else{
    const proof=s.localChoice,k=moved[0],u=s.units[k],v=n.units[k];
    const result=command.kind==='cast'&&review?.choice?.id===grip.id&&n.last?.local?.id===grip.id?
      n.last.events[0]:command.kind==='boundary'&&n.lastGrip!==undefined&&!equal(s.lastGrip,n.lastGrip)?
        n.lastGrip.result:null;
    check(moved.length===1&&result?.success&&result.mode==='move'&&result.subject===k&&
      proof?.actor===actor&&proof.spell===grip.id&&proof.stamp===s.sceneStamp&&proof.revision===s.revision&&
      proof.target===k&&proof.reviewed===true&&proof.contactFree===true&&proof.movementReviewed===true&&
      proof.airborne===false&&same(v.position,proof.path.at(-1)??u.position));
    const link=n.effects.find(x=>x.spell===grip.id&&x.caster===actor&&x.attemptedOn===s.turnSerial);
    check(link?.concentration&&!link.suppressed);
    if(u.kind==='object'){
      check(u.instance&&v.wornBy===null&&v.carriedBy===null&&
        (!(u.wornBy||u.carriedBy)||proof.removalReviewed===true)&&!s.inventory&&!s.ledger);
    }else check(link.target===k&&link.condition==='restrained'&&!link.suspended);
  }
  return moved;
}
// A second origin cannot authorize a cast, a new location or shared sight.
// Only pass an explicitly measured channel to the private observation reader.
function observe(s,actor,instance,lookup){
  const u=subject(s,actor),origin=double.senses(s,actor,instance);
  const live=s.effects.filter(e=>e.spell===double.id&&e.caster===actor&&double.active(s,actor,e.instance));
  check(live.length<=1&&(!live.length||live[0].instance===instance));
  const p=origin.personal?u.position:origin.position;
  const place=origin.personal?u.place:origin.place;
  check(stamp(s.sceneStamp)&&s.places?.[place]?.authorized===true&&
    s.places[place].cells.some(x=>same(x,p)));
  const f=lookup(s,actor,{origin:origin.personal?'self':'double',place,position:{...p}});
  check(f?.actor===actor&&f.stamp===s.sceneStamp&&f.revision===s.revision&&f.place===place&&
    f.permitted===true&&same(f.position,p)&&f.origin===(origin.personal?'self':'double'));
  return {personal:origin.personal,vision:structuredClone(f.vision),hearing:structuredClone(f.hearing)};
}
module.exports={approved,observe,repeat,ready,route,routed};
