'use strict';
// Opt-in, host-only. A staged decision is approved independently of the
// current journal. Never manufacture the review from the journal or UI.
const {isDeepStrictEqual:equal}=require('node:util');
const selector=require('./overnight-selector.cjs');
const {scene}=require('./world-scene.cjs');
const {ledger}=require('./knowledge-eligibility.cjs');
const {connect}=require('../../spell-reader.cjs');
const {edition}=require('../bind.cjs');
// rank, subject count, measured anchor (if any), auxiliary host table
const rules={
  'melfs-minute-meteors':[3,0,null,'meteorOffers'],
  'elemental-weapon':[3,1,null,'weaponOffers'],
  'flame-arrows':[3,1,null,'weaponOffers'],
  banishment:[4,1],
  confusion:[4,0,'origin'],
  'dominate-beast':[4,1],
  'grasping-vine':[4,0,'origin'],
  'guardian-of-faith':[4,0,'position'],
  'locate-creature':[4,0],
  'mordenkainens-faithful-hound':[4,0,'origin'],
  'otilukes-resilient-sphere':[4,1],
  'storm-sphere':[4,0,'origin'],
  'holy-weapon':[5,1,null,'weaponOffers'],
  'bigbys-hand':[5,1,'origin'],
  'wall-of-light':[5,0,'origin'],
  contagion:[5,1],
  'dominate-person':[5,1],
  enervation:[5,1],
  'far-step':[5,0,'position'],
  maelstrom:[5,0,'center'],
  'rarys-telepathic-bond':[5,2],
  seeming:[5,1],
  'tree-stride':[5,0],
  'tensers-transformation':[6,0],
  sunbeam:[6,0],
  'move-earth':[6,0,'origin'],
  'true-seeing':[6,1],
  'otilukes-freezing-sphere':[6,0],
  'delayed-blast-fireball':[7,0,'center'],
  'divine-word':[7,1],
  'mordenkainens-sword':[7,1,'origin'],
  forcecage:[7,0,'origin'],
  whirlwind:[7,0,'center']
};
const ids=Object.freeze(Object.keys(rules));
const check=x=>{if(!x)throw Error('Unsupported high spell decision.')};
// A separate opt-in isolates each reviewed, earned slot from the original
// base field reader. The host chooses one spell, seat, scene and exact rank.
// Only the original reviewed modes in rules are eligible.
function ranked(library,geometryFor,policy,approvedFor){
  const {id,mode,rank,context,actor}=policy??{};
  check(ids.includes(id)&&mode==='slot'&&['hero','ally'].includes(actor)&&
    ['field','room','board'].includes(context)&&Number.isSafeInteger(rank)&&
    rank>=rules[id][0]+Number(context==='field')&&rank<=7);
  const away=context!=='field'&&id==='banishment';
  check(away?policy.nativeAbsence===true:policy.nativeAbsence===undefined);
  const step=context!=='field'&&id==='far-step';
  check(step?policy.earnedFarStep===true:policy.earnedFarStep===undefined);
  const selected=factory(library,geometryFor,[id],approvedFor,{id,rank,context,actor});
  if(away)return Object.freeze({...selected,nativeAbsence:true});
  return step?Object.freeze({...selected,worldArrivals:true,earnedFarStep:true}):selected;
}
function create(library,geometryFor,selection,approvedFor){
  return factory(library,geometryFor,selection,approvedFor);
}
function factory(library,geometryFor,selection,approvedFor,policy){
  function current(s,k){
    if(!policy)return s.context==='field';
    if(policy.actor!==k||s.turn.active!==k||s.context!==policy.context)return false;
    if(s.context==='field')return !s.encounter&&s.fieldHost?.actor===k;
    const f=s.encounter;
    return !s.fieldHost&&f?.actor===k&&f.mode===s.context&&
      f.revision===s.revision&&f.stamp===s.sceneStamp&&f.actions===s.turn.actions;
  }
  check(library?.edition===edition&&Array.isArray(selection)&&selection.length&&
    new Set(selection).size===selection.length&&typeof approvedFor==='function');
  const eligibleIds=Object.freeze([...selection]);
  for(const id of eligibleIds){
    check(ids.includes(id)&&library.lookup(id).level===rules[id][0]);
  }
  const access=ledger(library,geometryFor,eligibleIds);
  function approved(s,k,id){
    const g=geometryFor(s,k),[level,count,point,table]=rules[id];
    if(!s.spellLedger||!current(s,k)||g?.mode!==s.context||g.actor!==k||
       g.stamp!==s.sceneStamp||!g.permitted?.[k]?.includes(id)||
       g.revision!==undefined&&g.revision!==s.revision)return [];
    const rows=approvedFor(s,k,id);
    if(!Array.isArray(rows)||rows.length!==1)return [];
    const a=rows[0]?.record;
    if(a?.rank!==(policy?.rank??level)||a.actor!==k||a.spell!==id||a.place!==g.id||
       a.stamp!==s.sceneStamp||a.revision!==s.revision||a.reviewed!==true||
       !Array.isArray(a.subjects)||a.subjects.length!==count||new Set(a.subjects).size!==count)return [];
    const frame=scene(s,k,g);
    if(point&&(!a[point]||!frame.knownPoint(k,a[point])))return [];
    if(policy&&id==='banishment'&&policy.context!=='field'&&
       !require('../../spell-world/absence.cjs').eligible(s,k,a,frame))return [];
    if(policy&&id==='far-step'&&policy.context!=='field'&&
       (a.kind!=='destination'||a.landAllowed!==true||a.arrivalReviewed!==true||a.contactFree!==true))return [];
    if(table){
      const evidence=s[table]?.[k];
      if(!evidence||!Object.hasOwn(evidence,a.token)||!equal(evidence[a.token],a))return [];
      if(table==='meteorOffers'&&(!Array.isArray(a.points)||a.points.some(p=>!frame.knownPoint(k,p))))return [];
    }
    if(id==='otilukes-freezing-sphere'&&a.mode!=='hold')return [];
    if(id==='true-seeing'&&a.subjects[0]!==k&&
       (!g.observers[k]?.willing?.includes(a.subjects[0])||!s.units[a.subjects[0]]?.willing))return [];
    return rows;
  }
  const native=selector.create(library,geometryFor,eligibleIds,approved);
  function plans(s){
    if(!s.spellLedger?.records||!s.spellLedger.balances||!current(s,s.turn.active)||s.review||
       s.pending||s.interrupt||s.focusSave||s.triggerPending||s.legacyPending)return [];
    if(policy&&!access.routes(s,policy.id).some(r=>
      r.mode==='slot'&&r.provider==='class'&&r.rank===policy.rank))return [];
    return native.plans(s).filter(plan=>access.routes(s,plan.id).some(r=>
      r.mode==='slot'&&r.rank===plan.rank&&(!policy||r.provider==='class')));
  }
  // Constrain the command as well as its displayed plan. The ordinary
  // options layer can expand one offer into several funding methods.
  const handlers=native.handlers.map(h=>Object.freeze({...h,bind(s,q,...args){
    check(q.mode==='slot'&&q.rank===(policy?.rank??rules[h.id][0])&&
      (!policy||q.provider==='class'&&q.id===policy.id&&current(s,q.actor)));
    return h.bind(s,q,...args);
  }}));
  return Object.freeze({library,geometryFor,eligibleIds,plans,handlers:Object.freeze(handlers)});
}
function open({library,geometryFor,selection,approvedFor,items,store,play,rules:pin,state,house,draw,ledger:history}){
  check(state?.context==='field'&&history&&house);
  const options=create(library,geometryFor,selection,approvedFor);
  return connect({store,play,rules:pin,state,house,draw,ledger:history,options:{...options,items}});
}
module.exports=Object.freeze({ids,create,open,ranked});
