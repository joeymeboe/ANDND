// PHB p. 243 and petrified, p. 291. Keep both counts across intervening
// successes and failures. The first failed save is against this same spell.
'use strict';
const {subject,check,valid}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const {condition}=require('../../spell-rulings/upper-influence.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const Links=require('../../spell-engine/links.cjs');
const Focus=require('../../spell-focus.cjs');
const id='flesh-to-stone',level=6;
function inspect(s,k){
  const t=subject(s,k);
  check(typeof t.flesh==='boolean'&&(!t.flesh||Number.isSafeInteger(t.saves?.con)));
  return {flesh:t.flesh,free:Conditions.immunities(s,k).has('restrained')||Conditions.prevents(s,k,'restrained',true)};
}
function apply(s,r,facts,draw){
  const k=r.target;
  if(!facts.flesh)return {id:k,immune:true};
  const test=save(s,k,'con',r.dc,0,draw);
  if(!test.passes&&!facts.free){
    condition(r,'restrained');r.failures=1;r.successes=0;
    s.effects.push(r);
  }
  return {id:k,save:test};
}
function stone(s,r){
  if(Conditions.immunities(s,r.target).has('petrified')){H.remove(s,r);return}
  condition(r,'petrified');
  if(s.casters[r.target])Focus.release(s,r.target);
}
function endTurn(s,e,draw){
  const {out,row}=H.stage(s,id,e);
  check(e.kind==='end-turn'&&s.turn.active===e.actor&&Number.isSafeInteger(e.turn)&&e.turn===s.turnNo&&
    e.turn>(row.lastTurn??-1)&&row.condition==='restrained'&&!s.units[e.actor].dead);
  const rolls=[],test=save(out,e.actor,'con',row.dc,0,H.die(draw,rolls));
  row.lastTurn=e.turn;
  if(test.passes)row.successes++;else row.failures++;
  out.lastInfluence={target:e.actor,instance:e.instance,save:test,rolls,successes:row.successes,failures:row.failures};
  if(row.successes===3)H.remove(out,row);
  else if(row.failures===3)stone(out,row);
  return Links.reconcile(s,out);
}
// The clock owner must split at the full-duration endpoint. Commit the
// enduring condition before generic expiry removes the concentrating link.
function maintain(s,e){
  const {out,row}=H.stage(s,id,e,e.target);
  check(e.kind==='maintain'&&e.actor===row.caster&&row.concentration&&e.uninterrupted===true&&
    e.until===row.until&&row.until===row.start+60&&s.clock<row.until);
  row.until=null;row.concentration=false;
  if(row.condition!=='petrified')stone(out,row);
  out.revision=s.revision;
  return Links.advance(out,e.until-s.clock);
}
function traits(s,k){
  const r=H.live(s,id,k);
  if(!r)return null;
  if(r.condition==='restrained')return {canMove:false,advantageAgainst:true,attackDisadvantage:true,dexDisadvantage:true};
  return {weightFactor:10,aging:false,aware:false,canMove:false,canAct:false,canSpeak:false,
    advantageAgainst:true,resistAll:true,failedSaves:['str','dex'],suspend:['poison','disease'],
    transformedGear:'nonmagical'};
}
// The injury reference stays with the subject, not the removable effect.
// No automatic damage or arbitrary body modification follows from a hit.
function fracture(s,e){
  const {out,row}=H.stage(s,id,e);
  check(e.kind==='fracture'&&row.condition==='petrified'&&valid(e.injury));
  const records=subject(out,e.actor).stoneInjuries??=[];
  check(!records.some(x=>x.instance===e.instance&&x.injury===e.injury));
  records.push({instance:e.instance,injury:e.injury});
  return out;
}
module.exports=Object.freeze({id,level,feet:60,components:'VSM',material:'lime-water-earth',save:'constitution',
  inspect,apply,endTurn,maintain,traits,fracture});
