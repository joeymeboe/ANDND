'use strict';
// These readers also run during condition resolution. Never derive an
// outline by looking up the target's conditions (including invisibility).
const integer=Number.isSafeInteger;
const check=ok=>{if(!ok)throw Error('Unresolved spell effect.')};
const colors=Object.freeze(['blue','green','violet']);
function audit(r){
  check(integer(r.start)&&r.start>=0&&r.concentration===(r.spell==='faerie-fire'));
  if(r.spell==='color-spray'){
    check(r.until===null&&integer(r.through)&&r.through>0&&r.condition==='blinded');
  }else{
    check(r.until===r.start+60);
    if(r.spell==='sleep')check(r.condition==='unconscious');
    else if(r.spell==='faerie-fire')check(colors.includes(r.color)&&r.glow?.reviewed===true&&
      typeof r.glow.place==='string'&&Array.isArray(r.glow.cells)&&!r.condition);
    else check(r.spell==='feather-fall'&&typeof r.occurrence==='string'&&r.occurrence.length>0&&!r.condition);
  }
  if(r.condition)check(r.conditionId===r.spell+'-'+r.instance+'-'+r.target);
  return true;
}
function clean(s){
  const effects=s.effects.filter(r=>{
    if(r.spell!=='color-spray')return true;
    check(integer(s.turnNo)&&integer(r.through));
    return r.through>=s.turnNo;
  });
  let units=s.units;
  for(const [id,u] of Object.entries(s.units)){
    if(u.stable!==true||!u.hp&&!u.dead)continue;
    if(units===s.units)units={...units};
    units[id]={...u,stable:false};
  }
  return {...s,effects,units};
}
// Apply on the staged state after defenses. A hit absorbed by temporary
// hit points still deals damage. Zero damage never wakes a sleeper.
function damage(s,id,amount){
  check(integer(amount)&&amount>=0);
  if(!amount)return;
  if(s.units[id].stable===true)s.units[id].stable=false;
  for(let i=s.effects.length-1;i>=0;i--){
    const r=s.effects[i];
    if(r.spell==='sleep'&&r.target===id&&!r.suppressed&&
        require('../../spell-engine/conditions.cjs').inTime(s,r))s.effects.splice(i,1);
  }
}
function outlined(s,id){
  return s.effects.some(r=>r.spell==='faerie-fire'&&r.target===id&&!r.suppressed&&
    require('../../spell-engine/conditions.cjs').inTime(s,r)&&audit(r)&&
    (r.object===undefined||s.units[id].instance===r.object&&!s.units[id].destroyed));
}
function advantage(s,id,visible){
  if(!outlined(s,id))return 0;
  check(typeof visible==='boolean');
  return Number(visible);
}
module.exports=Object.freeze({audit,clean,damage,outlined,advantage,colors});
