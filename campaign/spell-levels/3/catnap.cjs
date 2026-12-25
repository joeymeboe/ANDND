// Xanathar's Guide p. 151. Only an uninterrupted ten minutes earns a rest.
'use strict';
const {subject,check}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Links=require('../../spell-engine/links.cjs');
const {balances}=require('../../../game/spell-progression.js');
const id='catnap',level=3,feet=30,seconds=600;
const selection=(s,q)=>({spec:{kind:'creature',range:feet,sight:true,max:q.rank}});
function eligible(s,k){
  const t=subject(s,k);
  check(t.willing===true&&typeof t.magicSleepImmune==='boolean');
  return true;
}
function immune(s,k){
  return !!s.catnapRests?.[k]||s.units[k].magicSleepImmune||Conditions.immunities(s,k).has('unconscious');
}
function sleeping(s,k){return !!H.live(s,id,k)}
// Trusted clock driver calls this before ordinary expiry would remove the
// source. The ledger owns spending Hit Dice and any optional rest choices.
function complete(s,e){
  H.reviewed(s,e);
  const source=s.effects.find(r=>r.spell===id&&r.instance===e.instance&&r.caster===e.actor);
  check(e.kind==='complete'&&source&&source.until===source.start+seconds&&Conditions.inTime(s,source)&&
    e.until===source.until&&e.durationReviewed===true&&Array.isArray(e.uninterrupted)&&
    !s.effects.some(r=>r.spell===id&&r.until<source.until&&Conditions.inTime(s,r)));
  const affected=s.effects.filter(r=>r.spell===id&&r.until===source.until&&sleeping(s,r.target)&&
    !subject(s,r.target).dead);
  check(new Set(e.uninterrupted).size===e.uninterrupted.length&&e.uninterrupted.every(k=>affected.some(r=>r.target===k)));
  const out=Links.advance(s,source.until-s.clock);
  for(const actor of e.uninterrupted){
    const r=affected.find(x=>x.target===actor);
    const receipt={actor,kind:'short',instance:r.instance,at:out.clock};
    (out.catnapRests??={})[actor]=receipt;
    const p=out.casters[actor];
    if(p){
      const used=balances(p,'short');
      for(const [k,pool] of Object.entries(p.pools))if(pool.reset==='short')pool.remaining=pool.max-used[k];
    }
  }
  return out;
}
function rested(s,e){
  H.reviewed(s,e);
  const r=s.catnapRests?.[e.actor];
  check(e.kind==='long-rest'&&e.complete===true&&r&&r.instance===e.instance&&
    Number.isSafeInteger(e.finished)&&e.finished>r.at&&e.finished<=s.clock);
  const out=structuredClone(s);out.revision++;
  delete out.catnapRests[e.actor];
  return out;
}
module.exports=Object.freeze({id,level,feet,seconds,components:'SM',material:{id:'sand'},
  condition:'unconscious',incapacitates:true,selection,eligible,immune,sleeping,
  wake:(s,e)=>H.wake(s,e,id),complete,rested});
