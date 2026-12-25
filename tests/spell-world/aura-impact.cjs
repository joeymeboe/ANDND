'use strict';
const assert=require('node:assert/strict');
const {fixture,pay,none}=require('./authority.cjs');
const {hash}=require('./knowledge.cjs');
const {p}=require('./travel.cjs');
const {setup}=require('./bursts-paid.cjs');
const harm=require('../../campaign/spell-levels/6/harm.cjs');
const life=require('../../campaign/spell-levels/3/life-transference.cjs');
const wave=require('../../campaign/spell-levels/3/tidal-wave.cjs');
function run(actor,mode){
  const h=mode==='wave'?wave:mode==='self'?life:harm;
  const f=h===wave?setup(h,actor,3):fixture(actor,h.id,h.level,{build:h.handler});
  const {other,s,a}=f;
  const t=s.units[other],u=s.units[actor];
  Object.assign(t,{maxHp:100,hp:h===life?5:100});t.saves.con=t.conSave=0;
  Object.assign(u,{maxHp:100,hp:100});
  const spell=mode==='purity'?'aura-of-purity':mode==='wave'||mode==='circle'?'circle-of-power':'aura-of-life';
  s.effects.push({spell,caster:other,target:other,rank:spell==='circle-of-power'?5:4,concentration:true,
    instance:8,start:90,until:690,suppressed:mode==='suppressed'});
  if(h===wave)Object.assign(a,{flatGround:true,point:p(4,0),length:10,width:10,height:10});
  let count=0;
  const {next,rec}=pay(f,mode==='purity'?none:d=>d===20?(++count===2&&mode!=='life'?20:1):2);
  const b=next.units[other],v=next.units[actor];
  if(mode==='life'){
    assert.equal(next.effects.some(x=>x.spell==='aura-of-life'),false);
    assert(next.last.local.report.event.focus.ended);
  }
  if(mode==='wave'||mode==='circle'){
    assert(next.last.local.report.negated||next.last.local.report.events[0].negated);
    assert.equal(b.hp,100);
    if(mode==='wave')assert.equal(next.units.watcher.hp,92);
  }else if(mode==='self')assert.deepEqual([v.hp,b.hp],[92,21]);
  else if(mode==='purity')assert.deepEqual([b.hp,b.maxHp,count],[100,100,0]);
  else if(mode==='suppressed')assert.deepEqual([b.hp,b.maxHp],[72,72]);
  else assert.deepEqual([b.hp,b.maxHp,b.conditions.length],[86,100,0]);
  return {actor,mode,digest:hash(rec)};
}
console.log(JSON.stringify(['hero','ally'].flatMap(k=>['life','suppressed','circle','wave','purity','self'].map(m=>run(k,m)))));
