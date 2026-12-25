'use strict';
// Opt-in desktop field casts. The actor's original private authorization and
// the host's independent current decision must agree at settlement.
const {isDeepStrictEqual:equal,types}=require('node:util');
const {createHash}=require('node:crypto');
const {valid}=require('../../spell-rulings/host.cjs');
const {scene}=require('./world-scene.cjs');
const {ledger}=require('./knowledge-eligibility.cjs');
const {connect}=require('../../spell-reader.cjs');
const registry=require('../bind.cjs');
const check=ok=>{if(!ok)throw Error('Unsupported field authorization.')};
const ids=Object.freeze([
  'heroes-feast','create-homunculus','contingency',
  'draconic-transformation','fire-storm','project-image','reverse-gravity','teleport','tether-essence','plane-shift','sending','speak-with-dead',
  'passwall','transmute-rock','arcane-gate','bones-of-the-earth','gravity-fissure','wall-of-ice','wall-of-thorns',
  'control-water','control-winds','wrath-of-nature','giant-insect','danse-macabre','leomunds-secret-chest','stone-shape','create-spelljamming-helm','watery-sphere','modify-memory','swift-quiver','telekinesis','wall-of-stone',
  'spirit-guardians','word-of-recall','transport-via-plants','mass-suggestion','scatter','dimension-door','polymorph','wall-of-force','animate-objects',
  'jims-glowing-coin','antagonize','conjure-barrage','dispel-magic','hunger-of-hadar','pulse-wave','plant-growth',
  'encode-thoughts','animal-messenger','calm-emotions','cordon-of-arrows','crown-of-madness','detect-thoughts','dust-devil','enthrall','gentle-repose','gust-of-wind','heat-metal','immovable-object','wristpocket','levitate','locate-animals-or-plants','magic-weapon','maximilians-earthen-grasp','nathairs-mischief','nystuls-magic-aura','phantasmal-force','pyrotechnics','rope-trick','wither-and-bloom','zone-of-truth',
  'booming-blade','green-flame-blade','catapult','tashas-caustic-brew','beast-bond','magnify-gravity','earthbind','dragons-breath','enlarge-reduce','misty-step','vortex-warp','spiritual-weapon','warding-bond','warding-wind','warp-sense','skywrite','suggestion',
]);
// As in overnight-selector, hash only reproducible JSON data.
function canonical(x,depth=0){
  check(depth<=32);
  if(x===null||typeof x==='boolean'||typeof x==='string')return x;
  if(typeof x==='number'){check(Number.isFinite(x)&&!Object.is(x,-0));return x}
  check(typeof x==='object'&&!types.isProxy(x));
  const array=Array.isArray(x),keys=Object.keys(x);
  check(Reflect.ownKeys(x).length===keys.length+Number(array));
  if(array)check(keys.length===x.length&&keys.every((k,i)=>String(i)===k));
  else check(Object.getPrototypeOf(x)===Object.prototype);
  const read=k=>{
    const d=Object.getOwnPropertyDescriptor(x,k);
    check(Object.hasOwn(d,'value'));
    return canonical(d.value,depth+1);
  };
  return array?keys.map(read):Object.fromEntries(keys.sort().map(k=>[k,read(k)]));
}
const fallen=new Set(['gentle-repose','speak-with-dead']);
// Match spell-reader.inField at the terminal review. Its projected scene
// alone cannot refresh the independent permission and interval callbacks.
function atClock(s){
  if(!s.fieldHost||s.fieldHost.clock===s.clock)return s;
  const delta=s.clock-s.fieldHost.clock;
  check(s.pending&&delta>0&&Number.isSafeInteger(delta));
  const House=require('../../dm-house-events43.cjs'),events=[];
  const copy=structuredClone(s);
  House.tick(copy.fieldHost,delta,events);
  House.saveLines(copy.fieldHost,events);
  check(copy.fieldHost.clock===s.clock);
  return copy;
}
const timed=new Set(['create-homunculus','heroes-feast','contingency']);
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
// Reviewed paid host options by scene and inclusive rank. The effect
// owner still verifies current targets, earned payment and the decision.
const paidRanges=new Map();
for(const id of 'animal-messenger calm-emotions crown-of-madness detect-thoughts dragons-breath dust-devil earthbind enlarge-reduce enthrall gust-of-wind locate-animals-or-plants maximilians-earthen-grasp nathairs-mischief phantasmal-force skywrite spiritual-weapon suggestion warding-bond warding-wind warp-sense wither-and-bloom zone-of-truth'.split(' '))
  paidRanges.set(id,{"board":[2,7],"field":[3,7],"room":[2,7]});
for(const id of 'antagonize conjure-barrage dispel-magic hunger-of-hadar plant-growth sending spirit-guardians'.split(' '))
  paidRanges.set(id,{"board":[3,7],"field":[4,7],"room":[3,7]});
for(const id of 'control-water leomunds-secret-chest polymorph stone-shape watery-sphere'.split(' '))
  paidRanges.set(id,{"board":[4,7],"field":[5,7],"room":[4,7]});
for(const id of 'control-winds create-spelljamming-helm modify-memory swift-quiver transmute-rock wall-of-force wrath-of-nature'.split(' '))
  paidRanges.set(id,{"board":[5,7],"field":[6,7],"room":[5,7]});
for(const id of 'arcane-gate mass-suggestion transport-via-plants wall-of-thorns word-of-recall'.split(' '))
  paidRanges.set(id,{"board":[6,7],"field":[7,7],"room":[6,7]});
for(const id of 'draconic-transformation project-image tether-essence'.split(' '))
  paidRanges.set(id,{"board":[7,7],"room":[7,7]});
for(const id of 'immovable-object nystuls-magic-aura pyrotechnics'.split(' '))
  paidRanges.set(id,{"field":[3,7],"room":[2,7]});
for(const id of 'gentle-repose heat-metal levitate magic-weapon misty-step vortex-warp wristpocket'.split(' '))
  paidRanges.set(id,{"field":[3,7]});
for(const id of 'speak-with-dead'.split(' '))
  paidRanges.set(id,{"field":[4,7]});
for(const id of 'dimension-door giant-insect'.split(' '))
  paidRanges.set(id,{"field":[5,7]});
for(const id of 'passwall wall-of-stone'.split(' '))
  paidRanges.set(id,{"field":[6,7],"room":[5,7]});
for(const id of 'animate-objects danse-macabre telekinesis'.split(' '))
  paidRanges.set(id,{"field":[6,7]});
for(const id of 'bones-of-the-earth wall-of-ice'.split(' '))
  paidRanges.set(id,{"field":[7,7],"room":[6,7]});
for(const id of 'gravity-fissure scatter'.split(' '))
  paidRanges.set(id,{"field":[7,7]});
for(const id of 'rope-trick'.split(' '))
  paidRanges.set(id,{"room":[2,2]});
for(const id of 'fire-storm'.split(' '))
  paidRanges.set(id,{"room":[7,7]});
// Measured instant examples are a separate, owner-selected extension.
// Never widen the legacy opt-ins or an existing timed entry.
const measuredBands={
  'animate-objects':{"room":[5,7],"board":[5,7]},
  'cordon-of-arrows':{"field":[3,7],"room":[2,7],"board":[2,7]},
  'danse-macabre':{"room":[5,7],"board":[5,7]},
  'dimension-door':{"room":[4,7],"board":[4,7]},
  'gentle-repose':{"room":[2,7],"board":[2,7]},
  'giant-insect':{"room":[4,7],"board":[4,7]},
  'gravity-fissure':{"room":[6,7],"board":[6,7]},
  'heat-metal':{"room":[2,7],"board":[2,7]},
  'immovable-object':{"board":[2,7]},
  'jims-glowing-coin':{"field":[3,7],"room":[2,7],"board":[2,7]},
  'levitate':{"room":[2,7]},
  'magic-weapon':{"room":[2,7],"board":[2,7]},
  'misty-step':{"room":[2,7],"board":[2,7]},
  'nystuls-magic-aura':{"board":[2,7]},
  'passwall':{"board":[5,7]},
  'pulse-wave':{"field":[4,7],"room":[3,7],"board":[3,7]},
  'pyrotechnics':{"board":[2,7]},
  'reverse-gravity':{"room":[7,7]},
  'rope-trick':{"field":[3,7],"room":[3,7],"board":[2,7]},
  'scatter':{"room":[6,7],"board":[6,7]},
  'speak-with-dead':{"room":[3,7],"board":[3,7]},
  'telekinesis':{"room":[5,7],"board":[5,7]},
  'teleport':{"room":[7,7],"board":[7,7]},
  'vortex-warp':{"room":[2,7],"board":[2,7]},
  'wall-of-ice':{"board":[6,7]},
  'wristpocket':{"room":[2,7],"board":[2,7]},
};
function create(library,geometryFor,selection,approvedFor,royaltyFor,events){
  check(library?.edition===registry.edition&&typeof approvedFor==='function'&&
    Array.isArray(selection)&&selection.length&&selection.length===new Set(selection).size);
  // An encounter caller must explicitly supply the matching measured
  // adapter. Do not turn the ordinary field entry point into a combat one.
  const rounds=events?.roundFor!==undefined;
  if(rounds)check(selection.length===1&&['heroes-feast','contingency','create-homunculus'].includes(selection[0])&&
    typeof events.roundFor==='function'&&equal(Object.keys(events).sort(),['roundFor','roundRank'])&&
    ['room','board'].some(scene=>require('../../spell-world/pending.cjs').minuteAllowed(selection[0],'slot',events.roundRank,scene)));
  const battle=events?.instantEncounter===true;
  // Optional, single-spell host selection. The trusted reader must also
  // reproduce the rank in its current private approval and earned routes.
  const scoped=events?.slotRank!==undefined,mode=events?.slotScene;
  // A timed selection is disjoint from instant, projectile and battle modes.
  const timedSlot=events?.timeRank!==undefined;
  if(timedSlot)check(selection.length===1&&['heroes-feast','contingency','create-homunculus'].includes(selection[0])&&
    events.timeRank===7&&!battle&&!scoped&&mode===undefined&&events.firstSlot===undefined&&
    !events.projectile&&!events.measured&&Object.hasOwn(events,'timeRank')&&Reflect.ownKeys(events).length===1);
  const first=rounds?events.roundRank:timedSlot?events.timeRank:scoped?events.slotRank:events?.firstSlot;
  const measured=events?.measured===true,seat=events?.slotActor;
  const supplement=events?.surveyFor===undefined?null:require('./overnight-survey.cjs');
  const policy=supplement?Object.freeze({id:selection[0],actor:seat,context:mode,rank:first,supplement:true}):null;
  if(supplement)check(scoped&&measured&&battle&&typeof events.surveyFor==='function'&&['hero','ally'].includes(seat));
  else if(measured)check(scoped&&['hero','ally'].includes(seat)&&Object.hasOwn(measuredBands,selection[0]));
  if(scoped){
    const band=supplement?supplement.permit(selection[0],mode):measured?measuredBands[selection[0]]:paidRanges.get(selection[0]);
    check(selection.length===1&&events.firstSlot===undefined&&!events.projectile&&
      ['board','room','field'].includes(mode)&&events.instantEncounter===(mode!=='field')&&
      band&&Object.hasOwn(band,mode)&&Number.isInteger(first)&&
      first>=band[mode][0]&&first<=band[mode][1]);
  }
  const flight=battle&&events?.projectile===true;
  if(flight)check(first!==undefined&&selection[0]==='catapult');
  if(!rounds&&!scoped&&!timedSlot&&first!==undefined)check(selection.length===1&&Number.isInteger(first)&&first>=1&&first<=7&&
    ['beast-bond','magnify-gravity','tashas-caustic-brew',...battle&&!flight?[]:['catapult']].includes(selection[0]));
  if(battle&&first===undefined)check(selection.every(id=>['booming-blade','green-flame-blade','encode-thoughts'].includes(id)));
  const context=s=>rounds?!s.fieldHost&&s.encounter?.mode===s.context&&s.encounter.actor===s.turn.active&&
    s.encounter.castingRounds===selection[0]&&s.encounter.stamp===s.sceneStamp&&s.encounter.revision===s.revision&&
    require('../../spell-world/pending.cjs').minuteAllowed(selection[0],'slot',first,s.context):
    (!measured||s.turn.active===seat)&&(!scoped||s.context===mode)&&(battle?(['room','board'].includes(s.context)&&s.encounter?.mode===s.context&&
    s.encounter.actor===s.turn.active&&s.encounter.revision===s.revision&&
    s.encounter.stamp===s.sceneStamp&&!s.fieldHost):s.context==='field');
  const eligibleIds=Object.freeze([...selection]),rows=new Map(),config=new Map();
  function choice(s,k,id){
    const long=timed.has(id);
    if(long)s=atClock(s);
    const {row,direct}=rows.get(id),g=geometryFor(s,k);
    if(!s.spellLedger||!context(s)||s.turn.active!==k||g?.mode!==s.context||
      g.actor!==k||!g.permitted?.[k]?.includes(id)||s.legacyPending||s.triggerPending||
      s.casters?.[k]?.actor!==k||s.units[k].mayCast===false||s.units[k].dead||
      Object.values(s.counterOffers??{}).some(v=>v.includes(k))||
      s.pending&&(!long||s.pending.choice.id!==id||s.pending.remaining!==0))return;
    if(measured&&(s.sceneStamp!==g.stamp||g.revision!==undefined&&g.revision!==s.revision||
      battle&&(s.encounter.source!==g.id||s.turn.prompt||
      s.pendingFall||s.pendingContacts||s.spellPath||s.travelPending||s.counterReview)))return;
    const frame=scene(s,k,g);
    const raw=approvedFor(s,k,id);
    if(!Array.isArray(raw)||types.isProxy(raw)||raw.length!==1)return;
    let list;
    try{list=canonical(raw)}catch{return}
    const pair=list[0],a=pair?.record,label=pair?.label;
    if(!a||Object.keys(pair).length!==2||typeof label!=='string'||!label||label.trim()!==label||
      /[\x00-\x1f\x7f]/.test(label)||a.spell!==id||a.actor!==k||a.rank!==(first??row.level)||
      a.reviewed!==true||a.revision!==s.revision||a.place!==g.id||a.stamp!==g.stamp||
      !Array.isArray(a.subjects)||new Set(a.subjects).size!==a.subjects.length)return;
    for(const t of a.subjects){
      const u=s.units[t];
      if(!valid(t)||!Object.hasOwn(s.units,t)||!frame.known(k,t)||u.place!==g.id||u.hidden||u.destroyed||!!u.dead!==fallen.has(id))return;
    }
    if(direct?(!valid(a.token)||!equal(s.localChoice,a)):!!s.localChoice)return;
    if(supplement&&!supplement.approval(s,policy,events.surveyFor,a))return;
    if(rounds&&(a.complete!==true||a.contactFree!==true||s.encounter.source!==g.id||
      g.stamp!==s.sceneStamp||g.revision!==undefined&&g.revision!==s.revision||s.turn.prompt||
      s.pendingFall||s.pendingContacts||s.spellPath||s.travelPending||s.counterReview))return;
    if(measured&&(a.complete!==true||a.contactFree!==true))return;
    if(measured&&id==='jims-glowing-coin'){
      const fee=a.royalty;
      if(fee?.actor!==k||fee.spell!==id||fee.rank!==first||fee.place!==a.place||fee.context!==mode||
         fee.revision!==s.revision||fee.stamp!==s.sceneStamp||!equal(fee.subjects,a.subjects)||
         fee.coin!==a.coin||!equal(fee.center,a.center)||!fee.settled||!fee.reviewed)return;
    }
    if(flight&&!require('../../spell-world/projectile.cjs').eligible(s,k,a,frame))return;
    if(id==='rope-trick'&&!equal(s.ropeOffers?.[k]?.[a.token],a))return;
    // A staged claim cannot issue its own royalty. Require a separate
    // trusted host receipt bound to this precise event and replay state.
    if(id==='jims-glowing-coin'&&(!a.royalty||typeof royaltyFor!=='function'||
      !equal(royaltyFor(s,k,id),a.royalty)))return;
    // Only deterministic destinations with a reviewed arrival can finish
    // inside a field transaction. Never guess a mishap or off-target path.
    if(id==='teleport'){
      const route=s.teleportRoutes?.[a.route],l=a.landing;
      if(!['circle','object'].includes(route?.familiarity)||route.place!==g.id||
        a.contactFree!==true||l?.approved!==true||l.projectionVerified!==true||
        !equal(l.to,{place:route.place,position:route.position})||
        !Array.isArray(l.positions)||l.positions.length!==a.subjects.length)return;
    }
    if(id==='reverse-gravity'&&(!Array.isArray(a.columns)||a.columns.some(c=>c.ceiling!==false)))return;
    if(id==='plant-growth'&&a.use!=='overgrowth')return;
    if(id==='create-homunculus'&&(a.form!=='mm-homunculus'||s.homunculi?.[k]))return;
    if(id==='contingency'){
      if(a.occurrence!==undefined&&(typeof events?.injuryFor!=='function'||typeof events?.contingencyFor!=='function'))return;
      const link=a.linked;
      if(!equal(a.subjects,[k])||!require('../../spell-engine/contingency.cjs').supported(link)||
        !g.permitted[k].includes(link.id)||!require('../../spell-ledger.cjs').ledger(library).routes(s,link.id)
          .some(r=>r.actor===k&&r.kind==='personal'&&r.mode===link.mode&&r.provider===link.provider&&r.rank===link.rank))return;
    }
    const {revision,...terms}=a;
    if(long){
      const plan={id,rank:a.rank,targets:a.subjects,target:label};
      const seal=digest([registry.edition,label,terms]);
      if(id==='contingency'){
        plan.target+=' · plus '+library.lookup(a.linked.id).name+' slot '+a.linked.rank;
        plan.decision='w-'+seal;
      }else if(id==='heroes-feast'){
        if(!a.castPoint||!frame.knownPoint(k,a.castPoint))return;
        plan.point=a.castPoint;
      }
      return {record:terms,plan,seal};
    }
    const decision=direct?a.token:'w-'+createHash('sha256').update(JSON.stringify([registry.edition,pair])).digest('hex');
    const plan={id,rank:a.rank,targets:a.subjects,target:label,decision};
    if(a.castPoint!==undefined){
      if(!direct||!frame.knownPoint(k,a.castPoint))return;
      plan.point=a.castPoint;
    }
    return {record:a,plan};
  }
  for(const id of eligibleIds){
    check(ids.includes(id));
    const row=library.lookup(id),d=registry.describe(row);
    check((d.decision||d.adapter==='long-effect'&&timed.has(id))&&row.id===id&&(row.casting.length===1||id==='plant-growth'));
    const direct=d.adapter==='direct';
    rows.set(id,{row,direct});
    if(d.adapter==='long-effect'){
      if(id==='create-homunculus')config.set(id,{reviewedForm:'mm-homunculus'});
    }else if(!direct)config.set(id,{lookup(s,k){
      const approved=choice(s,k,id);
      return approved?{[approved.plan.decision]:approved.record}:{};
    }});
  }
  const access=ledger(library,geometryFor,eligibleIds);
  const handlers=registry.bind(library,eligibleIds,config).map(h=>{
    if(rounds)h=Object.freeze({...h,initiative:true});
    if(supplement)h=supplement.wrap(h,policy,events.surveyFor);
    if(h.kind==='contingency')return h;
    if(h.kind==='long-effect')return Object.freeze({...h,bind(s,q,...rest){
      const approved=choice(s,q.actor,h.id);
      check(approved&&q.rank===approved.plan.rank&&equal(q.point,approved.plan.point)&&!q.ready);
      const b=h.bind(s,q,...rest);
      return {...b,reservation:digest([b.reservation,approved.seal])};
    }});
    check(h.kind==='local-effect'||h.kind==='dialogue'&&['sending','speak-with-dead'].includes(h.id));
    const hooks={};
    if(h.id==='teleport')hooks.finish=(before,next,...args)=>{
      const {actor}=next.last.choice;
      const a=choice(before,actor,h.id).record;
      const out=h.finish(before,next,...args),pending=out.travelPending;
      check(pending?.route===a.route&&pending.attempts.length===1&&pending.attempts[0].result==='target');
      const landed=h.land(out,{kind:'arrival',actor,stamp:a.stamp,revision:out.revision,instance:pending.instance,
        reviewed:a.reviewed,attempt:1,route:a.route,contactFree:a.contactFree,result:'target',
        approved:a.landing.approved,projectionVerified:a.landing.projectionVerified,to:a.landing.to,positions:a.landing.positions});
      check(landed.revision===out.revision+1&&!landed.travelPending);
      // land is part of this same host operation, just like dialogue.finish.
      landed.revision=out.revision;
      return landed;
    };
    return Object.freeze({...h,...hooks,bind(s,q,...args){
      check((first===undefined||q.provider==='class')&&q.id===h.id&&q.mode===(!rows.get(h.id).row.level?'cantrip':'slot')&&!q.ready&&q.trigger===null&&q.revision===s.revision&&
        !s.pending);
      const plan=choice(s,q.actor,h.id)?.plan;
      check(plan&&q.decision===plan.decision&&q.rank===plan.rank&&equal(q.targets,plan.targets)&&equal(q.point,plan.point));
      return h.bind(s,q,...args);
    }});
  });
  function plans(s){
    if(!s.spellLedger?.records||!s.spellLedger.balances||s.pending||s.review||s.interrupt||
      !context(s)||s.focusSave||measured&&battle&&s.encounter.actions!==s.turn.actions)return [];
    const out=[];
    for(const [id,{row}] of rows){
      if(!access.routes(s,id).some(r=>r.mode===(!row.level?'cantrip':'slot')&&
        r.rank===(first??row.level)&&(first===undefined||r.provider==='class')))continue;
      const item=choice(s,s.turn.active,id);
      if(item)out.push(item.plan);
    }
    return out;
  }
  return Object.freeze({library,geometryFor,eligibleIds,handlers:Object.freeze(handlers),plans,
    ...rounds?{roundFor:events.roundFor}:{},
    ...supplement?{measuredInstant:policy,surveyFor:events.surveyFor}:
    measured&&battle&&require('./overnight-measured.cjs').supports(selection[0])?
      {measuredInstant:Object.freeze({id:selection[0],actor:seat,context:mode,rank:first})}:{},
    ...measured&&battle&&selection[0]==='misty-step'?{worldArrivals:true}:{},...flight?{projectile:true,worldArrivals:true}:{}});
}
function open({library,geometryFor,selection,approvedFor,royaltyFor,items,store,play,rules:pin,state,house,draw,ledger:history,injuryFor,contingencyFor}){
  check(state?.context==='field'&&history&&house);
  const options=create(library,geometryFor,selection,approvedFor,royaltyFor,{injuryFor,contingencyFor});
  return connect({store,play,rules:pin,state,house,draw,ledger:history,options:{...options,items,injuryFor,contingencyFor}});
}
module.exports=Object.freeze({ids,create,open});
