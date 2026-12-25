'use strict';
// Private scene guard for W3. Settlement stays with the source handlers.
// In particular, a suppressed anchor is not proof that a body disappeared.
const {isDeepStrictEqual:equal}=require('node:util');
const beast='summon-beast',flock='flock-of-familiars',celestial='conjure-celestial';
const timed=new Set([beast,flock,celestial]);
const check=ok=>{if(!ok)throw Error('Unresolved spell roster.')};
const same=(a,b)=>a?.caster===b.caster&&a.spell===b.spell&&a.instance===b.instance;
const beasts=s=>Object.entries(s.summons??{}).filter(([,g])=>g.spell===beast);
function ready(s,seconds=0){
  const anchors=(s.effects??[]).filter(e=>timed.has(e.spell));
  const groups=[...beasts(s),...(s.calls??[]).filter(g=>g.spell===flock).map(g=>[null,g]),
    ...(s.conjurations??[]).filter(g=>g.spell===celestial).map(g=>[null,g])];
  const seen=new Set(),owners=new Set();
  check(anchors.length===groups.length);
  for(const [name,g] of groups){
    const a=s.units[g.caster],rows=anchors.filter(e=>same(e,g)),e=rows[0];
    check(a&&!a.dead&&a.hp>0&&!owners.has(g.caster)&&rows.length===1&&e.target===g.caster&&
      e.concentration===true&&!e.suppressed&&e.rank===g.rank&&Number.isSafeInteger(g.instance)&&g.instance>0&&
      Number.isSafeInteger(g.rank)&&g.rank>=(g.spell===celestial?7:2)&&g.rank<=7&&
      Number.isSafeInteger(g.start)&&Number.isSafeInteger(g.until)&&Number.isSafeInteger(s.clock)&&
      Number.isSafeInteger(seconds)&&seconds>=0&&Number.isSafeInteger(s.clock+seconds)&&
      e.start===g.start&&e.until===g.until&&g.start<=s.clock&&s.clock+seconds<g.until&&
      Array.isArray(g.members)&&(g.members.length>0||g.spell===flock));
    owners.add(g.caster);
    if(name!==null)check(e.group===name&&typeof g.place==='string'&&g.place.length);
    if(g.spell===flock){
      // A temporary dismissal removes a body, not the anchor. An entire
      // flock can be in storage while its concentration still runs.
      const F=require('../spell-levels/2/flock-of-familiars.cjs');
      check(F.storage(s,g));
      for(const {id} of g.stored){
        check(F.reserved(s,id)&&!seen.has(id)&&!Object.hasOwn(s.casters??{},id));
        seen.add(id);
      }
    }
    for(const id of g.members){
      const u=s.units[id];
      check(u&&id!==g.caster&&!seen.has(id)&&u.kind==='creature'&&!u.dead&&u.hp>0);
      seen.add(id);
      if(g.spell===beast)check(u.summon===name&&u.place===g.place&&u.species==='bestial-spirit'&&u.rank===g.rank);
      else if(g.spell===flock)check(u.owner===g.caster&&u.called===g.instance&&u.familiar===true);
      else check(u.owner===g.caster&&same(u.origin,g));
    }
  }
  for(const [id,u] of Object.entries(s.units??{})){
    if(u.origin?.spell===celestial||u.called!==undefined&&u.familiar===true||
       u.summon!==undefined&&(u.species==='bestial-spirit'||s.summons?.[u.summon]?.spell===beast))
      check(seen.has(id));
  }
  return true;
}
// Ownership or a friendship with one person alone cannot grant party-wide
// allegiance. The encounter owner may always supply a current explicit team.
function team(s,id){
  const u=s.units[id];
  if(u.team!==undefined&&u.team!==null){
    check(['ally','enemy','neutral'].includes(u.team));
    return u.team;
  }
  const calls=(s.calls??[]).filter(g=>g.spell==='find-steed'&&g.members.includes(id));
  if(calls.length||u.called!==undefined&&u.loyal===true&&s.steedBonds?.[u.owner]?.bond?.spell==='find-steed'){
    const b=s.steedBonds?.[u.owner],g=calls[0];
    check(calls.length===1&&u.loyal===true&&g.caster===u.owner&&g.instance===u.called&&
      b?.instance===u.called&&b.absent===false&&b.bond.spell===g.spell&&b.bond.member===id);
    return 'ally';
  }
  if(u.origin?.spell===celestial){
    check(u.friendly===true&&u.alliedToParty===true&&u.owner===u.origin.caster&&
      s.conjurations?.some(g=>same(u.origin,g)&&g.members.includes(id)&&g.hostile===false));
    return 'ally';
  }
  check(u.replica===undefined&&!(u.summon!==undefined&&u.species==='bestial-spirit')&&
    !(u.called!==undefined&&u.familiar===true));
  return undefined;
}
// After land() has approved the destination and before projecting it.
// Validate all movers on a staged table before changing any group anchor.
function cross(s,next,ids,from,to){
  const rows=beasts(s);
  if(!rows.length&&!beasts(next).length)return next;
  ready(s);
  check(ids instanceof Set&&from!==to&&rows.length===beasts(next).length);
  const groups={...next.summons};
  let moved=false;
  for(const [name,g] of rows){
    const after=groups[name];
    check(equal(g,after));
    const travelling=g.members.filter(k=>ids.has(k));
    if(!travelling.length)continue;
    check(travelling.length===g.members.length&&g.place===from&&
      travelling.every(k=>next.units[k]?.place===to&&next.units[k].summon===name));
    groups[name]={...after,place:to};
    moved=true;
  }
  ready({...next,summons:groups});
  if(moved){check(next!==s);next.summons=groups}
  return next;
}
module.exports=Object.freeze({ready,team,cross});
