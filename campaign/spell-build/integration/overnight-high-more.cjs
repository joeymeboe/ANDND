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
  'alarm', 'animate-dead', 'arcane-lock', 'ashardalons-stride', 'augury', 'awaken', 'call-lightning',
  'ceremony', 'clairvoyance', 'commune', 'commune-with-nature', 'conjure-animals', 'conjure-celestial',
  'conjure-elemental', 'conjure-fey', 'conjure-minor-elementals', 'conjure-woodland-beings',
  'contact-other-plane', 'continual-flame', 'create-food-and-water', 'create-magen', 'create-undead',
  'creation', 'daylight', 'distort-value', 'divination', 'drawmijs-instant-summons', 'dream',
  'dream-of-the-blue-veil', 'druid-grove', 'etherealness', 'fabricate', 'find-familiar',
  'find-greater-steed', 'find-steed', 'find-the-path', 'flock-of-familiars', 'forbiddance',
  'fortunes-favor', 'galders-tower', 'gate-seal', 'geas', 'gift-of-alacrity',
  'globe-of-invulnerability', 'glyph-of-warding', 'guards-and-wards', 'hallow',
  'hallucinatory-terrain', 'identify', 'illusory-script', 'infernal-calling', 'knock', 'legend-lore',
  'leomunds-tiny-hut', 'linked-glyphs', 'magic-circle', 'magic-jar', 'magic-mouth', 'major-image',
  'meld-into-stone', 'mending', 'mirage-arcane', 'mordenkainens-magnificent-mansion',
  'mordenkainens-private-sanctum', 'nondetection', 'phantom-steed', 'planar-ally', 'planar-binding',
  'prayer-of-healing', 'prismatic-spray', 'programmed-illusion', 'raise-dead', 'reincarnate',
  'remove-curse', 'resurrection', 'revivify', 'scrying', 'sequester', 'simulacrum', 'snare',
  'speak-with-plants', 'summon-greater-demon', 'summon-lesser-demons', 'symbol',
  'tashas-otherworldly-guise', 'teleportation-circle', 'temple-of-the-gods', 'thunder-step',
  'tiny-servant', 'wind-walk'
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
const continuity=new Map([['ceremony','riteInterval'],['planar-binding','bindingTrace'],['simulacrum','replicaInterval']]);
const fallen=new Set(['raise-dead','resurrection','reincarnate','revivify']);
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
function create(library,geometryFor,selection,approvedFor,intervalFor){
  return factory(library,geometryFor,selection,approvedFor,intervalFor,false);
}
// The encounter host supplies dated turn receipts. No field clock is used.
function repairRounds(library,geometryFor,approvedFor,roundFor){
  check(typeof roundFor==='function');
  return {...factory(library,geometryFor,['mending'],approvedFor,null,false,true),roundFor};
}
// Separate earned slot entry. Never change the rank or casting time
// of a ritual, the legacy field reader or an initiative receipt.
function firstField(library,geometryFor,id,rank,approvedFor,intervalFor){
  check(['alarm','ceremony','distort-value','find-familiar','gift-of-alacrity',
    'identify','illusory-script','snare'].includes(id)&&Number.isInteger(rank)&&rank>=2&&rank<=7);
  return factory(library,geometryFor,[id],approvedFor,intervalFor,false,false,rank);
}
// Higher paid slots with a measured minute or hour interval. Each pair
// has an independent history and a terminal decision. Keep rituals separate.
const timedMinimum=new Map();
for(const id of 'augury find-steed flock-of-familiars fortunes-favor magic-mouth prayer-of-healing'.split(' '))timedMinimum.set(id,3);
for(const id of 'animate-dead clairvoyance galders-tower glyph-of-warding leomunds-tiny-hut linked-glyphs magic-circle phantom-steed plant-growth tiny-servant'.split(' '))timedMinimum.set(id,4);
for(const id of 'conjure-minor-elementals fabricate find-greater-steed gate-seal hallucinatory-terrain mordenkainens-private-sanctum'.split(' '))timedMinimum.set(id,5);
for(const id of 'awaken commune commune-with-nature conjure-elemental contact-other-plane creation dream geas hallow infernal-calling legend-lore planar-binding raise-dead reincarnate scrying teleportation-circle'.split(' '))timedMinimum.set(id,6);
for(const id of 'conjure-fey create-undead drawmijs-instant-summons druid-grove find-the-path forbiddance guards-and-wards magic-jar planar-ally wind-walk'.split(' '))timedMinimum.set(id,7);
function rankedTime(library,geometryFor,id,rank,approvedFor,intervalFor){
  const min=timedMinimum.get(id);
  check(min!==undefined&&Number.isInteger(rank)&&rank>=min&&rank<=7);
  return factory(library,geometryFor,[id],approvedFor,intervalFor,id==='plant-growth',false,rank);
}
// Reviewed paid host options by scene and inclusive rank. The effect
// owner still verifies current targets, earned payment and the decision.
const paidRanges=new Map();
for(const id of 'ashardalons-stride create-food-and-water daylight major-image nondetection remove-curse speak-with-plants'.split(' '))
  paidRanges.set(id,{"board":[3,7],"field":[4,7],"room":[3,7]});
for(const id of 'divination'.split(' '))
  paidRanges.set(id,{"board":[4,7],"field":[5,7],"room":[4,7]});
for(const id of 'globe-of-invulnerability programmed-illusion tashas-otherworldly-guise'.split(' '))
  paidRanges.set(id,{"board":[6,7],"field":[7,7],"room":[6,7]});
for(const id of 'etherealness prismatic-spray sequester'.split(' '))
  paidRanges.set(id,{"board":[7,7],"room":[7,7]});
for(const id of 'arcane-lock continual-flame knock'.split(' '))
  paidRanges.set(id,{"field":[3,7]});
for(const id of 'conjure-animals'.split(' '))
  paidRanges.set(id,{"field":[4,7]});
for(const id of 'summon-lesser-demons'.split(' '))
  paidRanges.set(id,{"field":[4,7]});
for(const id of 'call-lightning'.split(' '))
  paidRanges.set(id,{"field":[4,7],"room":[3,7]});
for(const id of 'meld-into-stone revivify thunder-step'.split(' '))
  paidRanges.set(id,{"field":[4,7]});
for(const id of 'conjure-woodland-beings'.split(' '))
  paidRanges.set(id,{"field":[5,7]});
for(const id of 'summon-greater-demon'.split(' '))
  paidRanges.set(id,{"field":[5,7]});
// One reviewed instant with a dedicated held projection. No timed options.
function encounter(library,geometryFor,policy,approvedFor,skyFor){
  return require('./overnight-scene.cjs').create(factory,library,geometryFor,policy,approvedFor,skyFor);
}
function ranked(library,geometryFor,id,rank,mode,approvedFor){
  const ranges=paidRanges.get(id);
  check(ranges&&['field','room','board'].includes(mode)&&Object.hasOwn(ranges,mode)&&
    Number.isInteger(rank)&&rank>=ranges[mode][0]&&rank<=ranges[mode][1]);
  return factory(library,geometryFor,[id],approvedFor,null,false,false,rank,mode);
}
function hourRounds(library,geometryFor,id,rank,mode,approvedFor,roundFor,intervalFor,sequenceFor,revivalFor){
  const revival=require('./overnight-revival.cjs').supports(id);
  if(revival)check(mode==='slot'&&typeof revivalFor==='function');
  const pending=require('../../spell-world/pending.cjs');
  check(typeof roundFor==='function'&&pending.castSeconds(id,mode)>=3600&&
    ['room','board'].some(scene=>pending.minuteAllowed(id,mode,rank,scene)));
  const ritual=mode==='ritual';
  return {...factory(library,geometryFor,[id],approvedFor,intervalFor,ritual||id==='plant-growth',true,rank,undefined,revivalFor),
    ...revival?{revivalFor}:{},
    roundFor,encounterRitual:ritual,sequenceFor};
}
function ritualRounds(library,geometryFor,id,rank,approvedFor,roundFor){
  check(typeof roundFor==='function'&&['room','board'].some(scene=>
    require('../../spell-world/pending.cjs').minuteAllowed(id,'ritual',rank,scene)));
  return {...factory(library,geometryFor,[id],approvedFor,null,true,true,rank),roundFor,encounterRitual:true};
}
function slotRounds(library,geometryFor,id,rank,approvedFor,roundFor){
  check(typeof roundFor==='function'&&['room','board'].some(scene=>
    require('../../spell-world/pending.cjs').minuteAllowed(id,'slot',rank,scene)));
  return {...factory(library,geometryFor,[id],approvedFor,null,false,true,rank),roundFor};
}
function factory(library,geometryFor,selection,approvedFor,intervalFor,timed,rounds=false,firstRank,slotScene,revivalFor){
  const context=s=>rounds?['room','board'].includes(s.context)&&!s.fieldHost&&
    s.encounter?.mode===s.context&&s.encounter.castingRounds===selection[0]&&
    (firstRank===undefined||require('../../spell-world/pending.cjs').minuteAllowed(selection[0],timed&&selection[0]!=='plant-growth'?'ritual':'slot',firstRank,s.context))&&
    s.turn.active===s.encounter.actor&&s.encounter.stamp===s.sceneStamp:
    slotScene&&slotScene!=='field'?s.context===slotScene&&!s.fieldHost&&
      s.encounter?.mode===s.context&&s.turn.active===s.encounter.actor&&
      s.encounter.revision===s.revision&&s.encounter.stamp===s.sceneStamp:s.context==='field';
  const policy=timed?require('./overnight-join-time.cjs'):null;
  const mode=id=>policy?policy.mode(id):(id==='mending'?'cantrip':'slot');
  check(library?.edition===registry.edition&&typeof approvedFor==='function'&&
    Array.isArray(selection)&&selection.length&&selection.length===new Set(selection).size);
  const eligibleIds=Object.freeze([...selection]),rows=new Map(),config=new Map();
  function choice(s,k,id){
    s=atClock(s);
    const {row,direct}=rows.get(id),g=geometryFor(s,k),pending=s.pending?.choice;
    if(!s.spellLedger||!context(s)||s.turn.active!==k||g?.mode!==s.context||
      g.actor!==k||!g.permitted?.[k]?.includes(id)||s.legacyPending||s.triggerPending||
      s.casters?.[k]?.actor!==k||s.units[k].mayCast===false||s.units[k].dead||
      Object.values(s.counterOffers??{}).some(v=>v.includes(k))||
      s.pending&&(!pending||pending.actor!==k||pending.id!==id))return;
    const frame=scene(s,k,g);
    const raw=approvedFor(s,k,id);
    if(!Array.isArray(raw)||types.isProxy(raw)||raw.length!==1)return;
    let list;
    try{list=canonical(raw)}catch{return}
    const pair=list[0],a=pair?.record,label=pair?.label;
    if(!a||Object.keys(pair).length!==2||typeof label!=='string'||!label||label.trim()!==label||
      /[\x00-\x1f\x7f]/.test(label)||a.spell!==id||a.actor!==k||a.rank!==(firstRank??row.level)||
      a.reviewed!==true||a.revision!==s.revision||a.place!==g.id||a.stamp!==g.stamp||
      !Array.isArray(a.subjects)||new Set(a.subjects).size!==a.subjects.length)return;
    if(policy&&!policy.accepts(row,a))return;
    if(rounds&&require('./overnight-revival.cjs').supports(id)){
      try{require('./overnight-revival.cjs').verify(s,k,a,g,revivalFor)}catch{return}
    }
    for(const t of a.subjects){
      const u=s.units[t];
      if(!valid(t)||!Object.hasOwn(s.units,t)||!frame.known(k,t)||u.place!==g.id||u.hidden||u.destroyed||!!u.dead!==(fallen.has(id)||id==='gentle-repose'))return;
    }
    // Normalize only the changing journal revision. Keep the original
    // decision, place, observed facts, costs and scene stamp pinned.
    const original={...a,revision:pending?.revision??s.revision};
    if(direct?(!valid(a.token)||!equal(s.localChoice,original)):!!s.localChoice)return;
    const decision=direct?a.token:'w-'+createHash('sha256')
      .update(JSON.stringify([registry.edition,label,{...a,revision:0}])).digest('hex');
    if(pending&&(pending.decision!==decision||!equal(pending.targets,a.subjects)))return;
    const plan={id,rank:a.rank,targets:a.subjects,target:label,decision};
    if(a.castPoint!==undefined){
      if(!direct||!frame.knownPoint(k,a.castPoint))return;
      plan.point=a.castPoint;
    }
    return {record:a,plan};
  }
  for(const id of eligibleIds){
    check((policy?.ids??ids).includes(id)&&(!continuity.has(id)||typeof intervalFor==='function'));
    const row=library.lookup(id),d=registry.describe(row);
    check(d.decision&&row.id===id&&(policy&&id==='plant-growth'||row.casting.length===1));
    const direct=d.adapter==='direct';
    rows.set(id,{row,direct});
    if(!direct)config.set(id,{lookup(s,k){
      const approved=choice(s,k,id);
      return approved?{[approved.plan.decision]:approved.record}:{};
    }});
  }
  const access=ledger(library,geometryFor,eligibleIds);
  const handlers=registry.bind(library,eligibleIds,config).map(h=>{
    check(h.kind==='local-effect');
    // Only the host can certify continuity over the entire interval.
    // Supply the same independent receipt to the native terminal quote
    // and before-state validation. Never persist it or infer it from endpoints.
    const key=continuity.get(h.id);
    function finish(before,after,frame,result,draw){
      const {interval,...native}=result;
      check(interval?.verified===true&&interval.revision===before.revision&&
        before.pending?.choice.id===h.id&&!Object.hasOwn(before,key));
      return h.finish({...before,[key]:interval},after,frame,native,draw);
    }
    // A lookup can inspect the just-resolved state again after pending
    // is cleared but before the field reader advances its host. Project
    // that host for the synchronous inspection only. Never tick it twice.
    function settled(before,after,...args){
      if(rounds||!before.pending||after.clock===after.fieldHost.clock)return h.finish(before,after,...args);
      const event=require('../../spell-engine/completion.cjs').completed(before,after);
      check(event?.id===h.id&&after.clock-before.clock===before.pending.remaining);
      const fieldHost=atClock({...after,pending:before.pending}).fieldHost;
      const next=h.finish(before,{...after,fieldHost},...args);
      return {...next,fieldHost:after.fieldHost};
    }
    return Object.freeze({...h,...(rounds?{initiative:true}:{}),...(key?{finish}:!rows.get(h.id).direct?{finish:settled}:{}),bind(s,q,...args){
      check((firstRank===undefined||q.provider==='class')&&q.id===h.id&&q.mode===mode(h.id)&&!q.ready&&q.trigger===null&&q.revision===s.revision&&
        (!s.pending||s.pending.remaining===0&&equal(q,{...s.pending.choice,revision:s.revision})));
      const plan=choice(s,q.actor,h.id)?.plan;
      check(plan&&q.decision===plan.decision&&q.rank===plan.rank&&equal(q.targets,plan.targets)&&equal(q.point,plan.point));
      if(!key)return h.bind(s,q,...args);
      check(!Object.hasOwn(s,key));
      if(!s.pending)return h.bind(s,q,...args);
      const interval=canonical(intervalFor(atClock(s),q.actor,h.id));
      check(interval?.verified===true&&interval.revision===s.revision&&interval.stamp===s.sceneStamp);
      const binding=h.bind({...s,[key]:interval},q,...args);
      // Carry the receipt within this synchronous resolution only. Asking
      // the earlier snapshot for proof of future events would be unsound.
      return {...binding,result:{...binding.result,interval}};
    }});
  });
  function plans(s){
    if(!s.spellLedger?.records||!s.spellLedger.balances||s.pending||s.review||s.interrupt||
      !context(s)||s.focusSave)return [];
    const out=[];
    for(const [id,{row}] of rows){
      if(!access.routes(s,id).some(r=>r.mode===mode(id)&&r.rank===(firstRank??row.level)&&
        (firstRank===undefined||r.provider==='class')))continue;
      const item=choice(s,s.turn.active,id);
      if(item)out.push(item.plan);
    }
    return out;
  }
  return Object.freeze({library,geometryFor,eligibleIds,handlers:Object.freeze(handlers),plans});
}
function open({library,geometryFor,selection,approvedFor,intervalFor,items,store,play,rules:pin,state,house,draw,ledger:history}){
  check(state?.context==='field'&&history&&house);
  const options=create(library,geometryFor,selection,approvedFor,intervalFor);
  return connect({store,play,rules:pin,state,house,draw,ledger:history,options:{...options,items}});
}
function openTimed({library,geometryFor,selection,approvedFor,intervalFor,items,store,play,rules:pin,state,house,draw,ledger:history}){
  check(state?.context==='field'&&history&&house);
  const options=factory(library,geometryFor,selection,approvedFor,intervalFor,true);
  return connect({store,play,rules:pin,state,house,draw,ledger:history,options:{...options,items}});
}
module.exports=Object.freeze({ids,create,open,openTimed,repairRounds,hourRounds,ritualRounds,firstField,ranked,rankedTime,slotRounds,encounter});
