'use strict';
// Bounded host adapter for the three cards that call a spell. Use only a
// witnessed sole focus, fixed location and confirmed senses in one place.
// The card owns the duration and charge. No spell slots or components.
const {check,integer}=require('../rules-expansion/record.cjs');
const {graph,distance,key}=require('../spell-world/geometry.cjs');
const R=require('../spell-engine/rolls.cjs');
const names=['exile','thief','witch'].map(id=>'exp-card-'+id);
const events=['end-card-focus','witness-cast','card-sight'];
const current=s=>s.buffs.find(b=>names.includes(b.id));
const release=(s,b)=>{s.buffs=s.buffs.filter(x=>x!==b);return {ended:b.id}};
function play(s,o,row,dc,draw,legal){
  check(!s.buffs.length&&o.focusApproved===true&&o.caster===s.owner&&o.noOtherFocus===true&&row.duration===60);
  const b={id:row.id,spell:row.effect.spell,caster:s.owner,until:s.clock+row.duration};
  const owner=s.units[s.owner],result={};
  if(b.spell==='darkness'){
    // Fixed-point subset of spell-levels/2/darkness.cjs. No objects or
    // other magical light sources. Spread requires reviewed map links.
    check(o.centerApproved===true&&o.lightClear===true&&row.effect.blocksRanged);
    const g=graph(o.geometry);
    check(distance(owner.position,o.center)<=60);
    b.cells=g.burst(o.center,15).map(key);
    const known=new Set(o.geometry.cells.map(key));
    check(Object.values(s.units).every(u=>known.has(key(u.position))));
  }else{
    const u=legal(s,o);b.target=o.target;
    const feet=distance(owner.position,u.position);
    if(b.spell==='invisibility'){
      check(o.touchApproved===true&&feet<=5);
    }else{
      // spell-build/integration/combat.cjs, Tasha's Hideous Laughter
      check(b.spell==='tashas-hideous-laughter'&&s.owner!==o.target&&o.visible===true&&feet<=30&&
        integer(u.scores?.int,1,30)&&Array.isArray(u.conditionImmune));
      if(u.scores.int<=4||u.conditionImmune.includes('incapacitated'))return {immune:true};
      result.save=R.resolve({kind:'save',mod:u.saves.wis,dc},draw);
      if(result.save.passes)return result;
      if(!u.conditionImmune.includes('prone')&&!u.conditions?.includes('prone'))(u.conditions??=[]).push('prone');
      b.incapacitated=true;
    }
  }
  s.buffs.push(b);
  return {...result,status:structuredClone(b)};
}
function observe(s,o){
  const b=current(s);check(b);
  if(o.kind==='end-card-focus'){check(o.source===b.caster&&o.ended===true);return release(s,b)}
  if(o.kind==='witness-cast'){
    check(b.spell==='invisibility'&&o.source===b.target&&o.castConfirmed===true);
    return release(s,b);
  }
  check(o.kind==='card-sight'&&o.ordinarySight===true&&s.units[o.target]?.hp>0);
  if(b.cells){
    const shaded=b.cells.includes(key(s.units[o.target].position));
    return {obscured:shaded,blocksRanged:shaded};
  }
  check(b.spell==='invisibility'&&o.target===b.target);
  return {invisible:true};
}
function guard(s,o){
  const b=current(s);if(!b)return;
  check(o.kind!=='play'&&o.kind!=='move');
  if(o.kind==='hit'){
    check(o.source!==b.target||b.spell!=='invisibility'&&!b.incapacitated);
    if(b.cells)check(o.melee===true&&o.sensesApproved===true);
  }
  if(['beam','thrust','power'].includes(o.kind)){
    // Damage resolution and repeat saves need a single adjudicated hit.
    check(o.mode==='mend-wounds'||o.mode==='restore-health'||o.mode==='frozen-sanctuary');
  }
}
function attack(s,o,mod){
  const b=current(s);if(!b||o.type!=='attack')return;
  if(b.cells){
    // Hold a crossing segment even if neither endpoint is shaded.
    check(typeof o.ranged==='boolean'&&o.ordinarySight===true);
    const inside=id=>b.cells.includes(key(s.units[id].position));
    const a=inside(o.source),d=inside(o.target);
    if(o.ranged)check(!a&&!d&&o.clearOfShade===true);
    if(a||d){mod.advantage++;mod.disadvantage++}
  }else if(b.spell==='invisibility'&&[o.target,o.source].includes(b.target)){
    check(o.ordinarySight===true);
    if(b.target===o.source){mod.advantage++;release(s,b)}
    else mod.disadvantage++;
  }else if(b.incapacitated){
    check(o.source!==b.target);
    if(o.target===b.target&&s.units[b.target].conditions?.includes('prone')){
      if(distance(s.units[o.source].position,s.units[b.target].position)<=5)mod.advantage++;
      else mod.disadvantage++;
    }
  }
}
function after(s,o,out,dc,draw,floor){
  const b=current(s);if(!b)return;
  const amount=out.hit?.damage??0;
  if(amount&&o.target===b.caster){
    const caster=s.units[b.caster];
    if(caster.hp){
      out.focus=R.resolve({kind:'save',mod:caster.saves.con,dc:Math.max(10,Math.floor(amount/2))},n=>floor(draw(n),'save'));
      if(out.focus.passes)return;
    }
    Object.assign(out,release(s,b));return;
  }
  if(b.incapacitated&&o.target===b.target&&(amount||o.kind==='tick')){
    const v=s.units[b.target];
    if(v.hp){
      out.repeat=R.resolve({kind:'save',mod:v.saves.wis,dc,advantage:Number(amount>0)},draw);
      if(!out.repeat.passes)return;
    }
    Object.assign(out,release(s,b));
  }
}
module.exports={names,events,play,guard,observe,attack,after,current};
