'use strict';
// Opt-in host menu filter. Intersect the current actor and scene with the
// existing history and payment readers. A candidate is still subject to the
// real SpellDecision quote, private approval, components and target checks.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,stamp}=require('../../spell-rulings/host.cjs');
const {present}=require('../../spell-rulings/knowledge.cjs');
const {ordinary}=require('../../spell-world/pending.cjs');
const C=require('../../spell-engine/conditions.cjs');
const Eligibility=require('../../dm-spell-eligibility.cjs');
const Ledger=require('../../spell-ledger.cjs');
const {describe,edition}=require('../bind.cjs');
const allowed=(s,row,r)=>{
  if(r.actor!==s.turn.active||r.revision!==s.revision||r.id!==row.id||
    !Number.isSafeInteger(r.rank)||r.rank<row.level||r.rank>(row.level?7:0)||
    r.count!==null&&(!Number.isSafeInteger(r.count)||r.count<r.cost))return false;
  if(r.mode==='ritual'&&(!row.tags.includes('ritual')||r.rank!==row.level||s.context!=='field'&&!(r.provider==='class'&&
      s.encounter?.castingRounds===row.id&&s.encounter.mode===s.context&&
      require('../../spell-world/pending.cjs').minuteAllowed(row.id,r.mode,r.rank,s.context))))return false;
  return row.casting.some(([,unit])=>{
    const kind=r.activation??unit;
    if(kind==='reaction')return false; // host prompt, never an ordinary menu
    if(kind==='bonus')return s.turn.bonus===true&&!s.turn.otherCast;
    if(!['minute','hour','action'].includes(kind)||s.turn.actions<1||s.turn.bonusCast&&r.rank!==0)return false;
    return kind==='action'||s.context==='field'||
      (kind==='minute'||kind==='hour')&&require('../../spell-world/pending.cjs').minuteAllowed(row.id,r.mode,r.rank,s.context)&&r.provider==='class'&&
      s.encounter?.castingRounds===row.id&&s.encounter.mode===s.context;
  });
};
function ledger(library,geometryFor,ids){
  check(library.edition===edition&&typeof geometryFor==='function'&&Array.isArray(ids)&&new Set(ids).size===ids.length);
  const table=new Map(),base=Ledger.ledger(library);
  for(const id of ids){
    const row=library.lookup(id);
    check(row?.id===id&&describe(row).route!=='held');
    table.set(id,row);
  }
  function snapshot(s,id){
    const actor=s.turn.active,row=table.get(id);
    if(!row||!['hero','ally'].includes(actor)||!present(s,actor)||s.pending||s.interrupt||s.review||
      s.focusSave||s.pendingContacts||s.pendingFall||s.pendingFortune||s.travelPending||s.spellPath||
      s.turn.prompt||s.triggerPending||s.legacyPending||!ordinary(s)||!C.traits(s,actor).canAct||
      s.units[actor].mayCast===false||s.units[actor].hidden)return null;
    const g=geometryFor(s,actor);
    if(!stamp(s.sceneStamp)||g?.stamp!==s.sceneStamp||g.mode!==s.context||
      g.id!==s.units[actor].place||s.places?.[g.id]?.authorized!==true||
      !Array.isArray(g.permitted?.[actor])||!g.permitted[actor].includes(id)||
      !Array.isArray(g.observers?.[actor]?.ids)||!g.observers[actor].ids.includes(actor)||
      !['field','room','board','rest','dialogue','travel'].includes(s.context)||
      !['board','room'].includes(g.mode)&&g.actor!==actor||
      g.mode==='rest'&&!g.allowedDuringRest?.includes(id))return null;
    const {records,balances}=s.spellLedger;
    const host={...s,records,balances};
    const current=Eligibility.query(library,host,actor,id);
    // The active ledger must also be able to settle this route. A separate
    // scroll, card, trigger or exceptional activation cannot become a slot.
    const payable=base.routes(s,id);
    return {host,routes:current.routes.filter(r=>allowed(s,row,r)&&payable.some(p=>equal(p,r)))};
  }
  function routes(s,id){return snapshot(s,id)?.routes??[]}
  function select(s,q){
    check(q.revision===s.revision&&q.actor===s.turn.active);
    const live=snapshot(s,q.id);
    check(live);
    const matches=live.routes.filter(r=>r.provider===q.provider&&r.rank===q.rank&&r.mode===q.mode);
    check(matches.length===1);
    const approved=Eligibility.resolve(library,live.host,q.actor,q.id,matches[0]);
    check(approved.channel==='reader');
    return approved.caster;
  }
  function project(s,q){
    const expected=select(s,q),out=base.project(s,q);
    const {components,...caster}=out.casters[q.actor];
    check(components&&equal(caster,expected));
    return out;
  }
  function pay(staged,paid,q,draw,before){
    check(before&&equal(project(before,q),staged));
    return base.pay(staged,paid,q,draw,before);
  }
  return Object.freeze({...base,routes,project,pay});
}
module.exports=Object.freeze({ledger});
