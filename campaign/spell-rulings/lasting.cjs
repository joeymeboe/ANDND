// Private permanent effects. The caller resolves the dispelling spell
// and supplies the actual approved target, never a client success flag.
'use strict';
const {check}=require('./host.cjs');
const {reviewed}=require('./influence.cjs');
const {inTime}=require('../spell-engine/conditions.cjs');
const routes=require('./routes.cjs');
const entries=new Map([
  ['programmed-illusion',()=>require('../spell-levels/6/programmed-illusion.cjs')],
  ['drawmijs-instant-summons',()=>require('../spell-levels/6/drawmijs-instant-summons.cjs')]
]);
function handler(id,lookup){
  check(entries.has(id));
  const rule=entries.get(id)().rule;
  return routes.handler(rule,lookup);
}
function get(s,e,id){
  reviewed(s,e);
  check(entries.has(id)&&Number.isSafeInteger(e.instance)&&!s.focusSave);
  const rows=s.effects.filter(r=>r.spell===id&&r.caster===e.caster&&r.instance===e.instance&&
    !r.suppressed&&r.until===null&&inTime(s,r));
  check(rows.length===1);
  return rows[0];
}
function dispel(s,e,id){
  const row=get(s,e,id);
  check(e.kind==='dispel'&&e.succeeded===true&&e.effect===row.target&&e.targetApproved===true);
  const out=structuredClone(s);out.revision++;
  out.effects.splice(s.effects.indexOf(row),1);
  return out;
}
module.exports={handler,get,dispel};
