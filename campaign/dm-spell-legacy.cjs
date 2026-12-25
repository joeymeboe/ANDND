'use strict';
// Optional *host* record, from a verified character acquisition. Neither a
// request nor a new class grant. Rebuild before restoring personal balances.
const {isDeepStrictEqual:equal}=require('node:util');
const L=require('./dm-spell-lists.cjs'),R=require('./dm-spell-rights.cjs');
const Lineage=require('./dm-spell-lineage.cjs');
const Parts=require('../game/spell-components.js'),P=require('../game/spell-progression.js');
const Timing=require('../game/spell-timing.js'),Focus=require('./spell-focus.cjs');
const C=require('./spell-engine/conditions.cjs'),Links=require('./spell-engine/links.cjs');
const {sync,stamp}=require('./spell-rulings/host.cjs');
const template='race-dmg-aasimar',parent='race-vgm-aasimar',astral='race-aag-astral-elf';
const npc='race-dmg-gnome-deep',duergar='race-mtf-dwarf-duergar',baseTiefling='race-phb-tiefling';
const fire='race-scag-tiefling-variant-hellfire',infernal='race-scag-tiefling-variant-infernal-legacy';
const number=(v,min=0,max=Number.MAX_SAFE_INTEGER-1)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
function need(ok,why){if(!ok)throw Error('Legacy ancestry: '+why)}
function fields(o,...keys){
  need(equal(Object.keys(o).sort(),['actor','group','since','verified',...keys].sort()),'selection');
}
function selection(lib,p,r){
  const o=r.legacy,h=r.policy,k=o?.group;
  need(o&&Object.getPrototypeOf(o)===Object.prototype&&['hero','ally'].includes(o.actor)&&
    o.actor===h.actor&&h.actor===p.actor&&h.level===p.characterLevel&&h.level===p.level&&
    number(h.level,1,20)&&h.cls===p.cls&&o.verified===true&&o.since===1&&
    r.edition===lib.edition&&p.edition===lib.edition&&r.revision===L.digest,'authority');
  const g=L.get(k);
  need(g.kind==='ancestry'&&g.scope==='conditional'&&Array.isArray(h.books)&&
    h.books.includes(g.source)&&g.gate===(k===parent?'inherited-by-variant':'exact-lineage-and-variant'),'source');
  need(!r.ancestry&&!h.mark&&!r.origins?.some(v=>L.get(v.group).kind==='ancestry')&&
    !r.insignia?.some(f=>f.group==='feat-mtf-svirfneblin-magic')&&
    !r.additionalFeats?.some(f=>f.group==='feat-xge-wood-elf-magic'),'conflicting ancestry');
  need(k!==npc,'NPC only');
  if(k===template){
    fields(o,'approvedTemplate');
    need(o.approvedTemplate===true,'optional template');
  }else if(k===parent){
    fields(o,'variant','lightBearer');
    const v=L.get(o.variant);
    need(o.lightBearer===true&&Lineage.supports(v.id)&&v.inherits===g.id&&
      v.source===g.source&&equal(v.routes,g.routes),'inherited trait');
    return v;
  }else if(k===astral){
    fields(o,'cantrip','ability');
    g.routes=g.routes.filter(t=>t.spells.includes(o.cantrip));
    need(g.routes.length===1&&g.routes[0].ability.choose.includes(o.ability),'Astral Fire');
    g.routes[0].ability=o.ability;
  }else if(k===duergar)fields(o);
  else if(k===fire||k===infernal){
    if(k===infernal){
      fields(o,'approvedVariant','variant');
      need(['feral','appearance','feral-appearance'].includes(o.variant),'retained legacy');
      // The SCAG record inherits the PHB trait unchanged. Its compact
      // spell list omits the reaction rank. Require the exact matching
      // PHB route before using the original rank.
      const t=g.routes.find(t=>t.spells[0]==='hellish-rebuke');
      const phb=L.get(baseTiefling).routes.find(t=>t.spells[0]==='hellish-rebuke');
      need(t&&phb?.castRank===2&&equal({...t,castRank:phb.castRank},phb),'inherited rank');
      t.castRank=phb.castRank;
    }else fields(o,'approvedVariant');
    need(o.approvedVariant===true,'optional variant');
  }else need(false,'unreviewed origin');
  return g;
}
function bind(lib,base,r){
  if(r.legacy===undefined)return base;
  const g=selection(lib,base,r),p=structuredClone(base);
  need(!p.grants.some(t=>t.provider.startsWith('race-'))&&
    !Object.keys(p.pools).some(k=>k.startsWith('race-')),'duplicate ancestry');
  for(const t of g.routes){
    if(t.min>p.characterLevel)continue;
    const [id]=t.spells,s=lib.lookup(id),stat=t.ability;
    need(t.spells.length===1&&s?.id===id&&L.hasSource(s,r.policy.books)&&!s.tags.includes('restricted')&&
      number(r.mods[stat],-5,10),'trait spell');
    const rank=t.castRank??s.level,attack=p.proficiency+r.mods[stat];
    let pool=null;
    if(rank){
      need(t.access==='special-use'&&equal(t.usage,['daily','1'])&&
        s.level>0&&number(rank,s.level,3),'fixed use');
      const inherited=(g.id===fire||g.id===infernal)&&id!=='burning-hands';
      pool=(inherited?baseTiefling:g.id)+'-'+id;
      need(!Object.hasOwn(p.pools,pool),'duplicate use');
      p.pools[pool]={max:1,remaining:1,reset:'long',spell:id,rank};
    }else need(t.access==='known'&&s.level===0,'cantrip');
    // A general payment would bypass mode, sunlight and target checks.
    if(g.id!==duergar)p.grants.push({provider:g.id,id,stat,attack,dc:8+attack,
      mode:rank?'use':'cantrip',pool,rank});
  }
  return p;
}

// MTF p. 81. The host measures current direct sunlight, reviews the
// self-effect and issues a private plan binding. A post-cast change of
// lighting is not a dismissal. Never route this through ordinary funding.
function quote(lib,s,e){
  sync(s,e);
  const k=e.actor,r=s.records[k],p=s.casters[k],h=s.balances[k];
  const mode=e.id==='enlarge-reduce'?'enlarge':e.id==='invisibility'?'invisible':null;
  need(mode&&e.mode===mode&&e.rank===2&&equal(e.targets,[k])&&e.reviewed===true&&
    e.directSunlight===false&&e.lightingReviewed===true&&stamp(e.binding)&&
    number(s.turnNo)&&e.turn===s.turnNo&&number(s.revision)&&e.serial===h.serial&&
    s.turn.active===k&&!s.pending&&!s.interrupt&&!s.review&&!s.focusSave&&!s.turn.prompt&&
    !s.triggerPending&&!s.legacyPending&&s.units[k].mayCast!==false&&C.traits(s,k).canAct&&
    !C.active(s,k,'gaseous-form')&&!C.active(s,k,'tensers-transformation'),'self window');
  need(r.legacy?.group===duergar&&!p.grants.some(t=>t.provider===duergar),'origin');
  // Rebuild only this source's dedicated counters from the actor's verified
  // acquisition and use history. Do not accept a refreshed profile balance.
  const earned=R.restore(bind(lib,{...p,grants:[],pools:{}},r),h);
  const pool=duergar+'-'+e.id,b=earned.pools[pool];
  need(b?.remaining===1&&b.rank===2&&equal(p.pools[pool],b),'unavailable use');
  Timing.use(s.turn,k,'action',2);
  const parts=Parts.plan(p,{verbal:true,somatic:true});
  const attack=p.proficiency+r.mods.int;
  return {actor:k,id:e.id,mode,rank:2,targets:[k],provider:duergar,pool,stat:'int',
    attack,dc:8+attack,action:'action',parts,concentration:true,
    replace:Focus.current(s,k)?.instance??null,binding:e.binding,stamp:e.stamp,
    revision:s.revision,serial:h.serial,turn:s.turnNo};
}
// Pay on a fresh, confirmed match only. Persist this private pending event
// atomically. The spell dispatcher still owns counters and effect resolution.
function commit(lib,s,e,confirmed){
  const q=quote(lib,s,e),k=q.actor;
  need(equal(confirmed,q)&&e.replace===q.replace&&!C.active(s,k,'power-word-pain'),'stale confirmation');
  const after=P.debit(s.casters[k],q.pool,q.id,q.rank);
  const out=structuredClone(s);
  out.casters[k].pools=structuredClone(after.pools);
  out.balances[k]=R.record(s.balances[k],after,q.serial);
  out.turn=Timing.use(s.turn,k,'action',2);
  if(q.replace!==null)Focus.release(out,k);
  require('./spell-engine/attacks.cjs').reveal(out,k,'cast');
  out.legacyPending={instance:++out.revision,choice:q};
  return Links.reconcile(s,out);
}
// Compatibility for already paid host decisions. A receipt cannot create
// an effect, waive a save, reacquire a grant or start a new action.
function receipt(lib,s,e){
  sync(s,e);
  const k=e.actor,paid=s.legacyPending,q=paid?.choice,h=s.balances[k],p=s.casters[k];
  need(q&&q.actor===k&&q.provider===duergar&&e.reviewed===true&&e.kind==='receipt'&&
    !s.pending&&!s.interrupt&&!s.review&&!s.focusSave&&!s.turn.prompt&&!s.triggerPending&&
    e.turn===s.turnNo&&e.turn===q.turn&&q.stamp===s.sceneStamp&&q.binding===e.binding&&
    q.id===e.id&&q.mode===e.mode&&q.rank===2&&equal(q.targets,[k])&&
    ((q.id==='invisibility'&&q.mode==='invisible')||(q.id==='enlarge-reduce'&&q.mode==='enlarge'))&&
    q.pool===duergar+'-'+q.id&&paid.instance===q.revision+1&&paid.instance===e.instance&&
    e.instance<=s.revision&&q.serial+1===h.serial&&h.serial===e.serial&&
    ['countered','failed','resolved'].includes(e.outcome),'receipt');
  const earned=R.restore(bind(lib,{...p,grants:[],pools:{}},s.records[k]),h);
  need(earned.pools[q.pool]?.remaining===0&&equal(p.pools[q.pool],earned.pools[q.pool]),'payment');
  const focus=Focus.current(s,k);
  if(e.outcome==='resolved'){
    const rows=s.effects.filter(x=>x.caster===k&&x.instance===paid.instance);
    const row=rows[0],veil=q.id==='invisibility';
    need(rows.length===1&&focus?.spell===q.id&&focus.instance===paid.instance&&
      row.spell===q.id&&row.rank===2&&row.target===k&&row.concentration===true&&
      row.until-row.start===(veil?3600:60)&&(veil?row.condition==='invisible':row.mode==='enlarge'),'effect');
  }else need(!focus&&!s.effects.some(x=>x.caster===k&&x.instance===paid.instance),'unexpected effect');
  const out=structuredClone(s);
  delete out.legacyPending;
  out.lastLegacy={actor:k,id:q.id,instance:e.instance,outcome:e.outcome};
  out.revision++;
  return out;
}
module.exports=Object.freeze({bind,quote,commit,receipt});
