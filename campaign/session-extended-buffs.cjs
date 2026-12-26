'use strict';
// This marker belongs to a specific effect instance. The normal resource,
// concentration, consumption, replacement and dispel paths keep owning it.
const {check}=require('./rules-expansion/record.cjs');
const rounds=Object.freeze({
  'armor-of-agathys':600,'false-life':600,'longstrider':600,
  'mage-armor':4800,darkvision:4800,jump:10,sanctuary:10
});
// These preparations use the same concentration records and round clock
// as an encounter cast. Only a new field cast can enter the waiting phase.
const armorRounds=Object.freeze({'shield-of-faith':100,barkskin:600});
const checks=['guidance','resistance'];
const senses=['detect-magic','detect-poison-and-disease','detect-evil-and-good'];
const enabled=s=>s.extendedBuffs===1&&!s.fight;
const phase='until combat or rest';
function arm(s,table,row){
  if(!enabled(s))return row;
  if(table==='buffs'||table==='concentrations'){
    const spans=table==='buffs'?rounds:armorRounds;
    if(!Object.hasOwn(spans,row.spell))return row;
    check(row.left===spans[row.spell]&&!row.seconds);
  }else{
    const duration=table==='aid'?28800:table==='checkAids'&&checks.includes(row.id)?60:
      table==='senses'&&senses.includes(row.id)?600:0;
    if(!duration)return row;
    row.until=s.clock+duration;
    check(Number.isSafeInteger(row.until));
  }
  row.waiting=1;
  return row;
}
// Keep exact deadlines usable by the normal readers without sentinel dates.
// Only deadlines move. Relative-duration buffs retain their original left.
function advance(s,seconds){
  for(const rows of [s.checkAids,s.senses,s.aid?.sources]){
    for(const row of rows||[])if(row.waiting===1){
      check(!s.fight&&row.until>s.clock&&Number.isSafeInteger(row.until+seconds));
      row.until+=seconds;
    }
  }
}
// Called after the incident is accepted, before initiative and board transfer.
// The party clock is shared. An absent member ages on the same world clock.
function enter(s){
  for(const rows of [s.buffs,s.concentrations,s.checkAids,s.senses,s.aid?.sources])
    for(const row of rows||[])if(row.waiting===1)delete row.waiting;
}
// The interval reducer has already verified completion. Aid must expire
// through the existing strongest-source, HP reconciliation and recovery path.
function rest(s){
  for(const key of ['buffs','concentrations','checkAids','senses']){
    if(!s[key]?.some(r=>r.waiting===1))continue;
    s[key]=s[key].filter(r=>r.waiting!==1);
    if(!s[key].length)delete s[key];
  }
  let expire=false;
  for(const row of s.aid?.sources||[])if(row.waiting===1){
    delete row.waiting;row.until=s.clock;expire=true;
  }
  return expire;
}
function aidLabel(s,health){
  const title='Aid · +'+health.bonus+' maximum HP · ';
  return title+(health.waiting?phase:Math.ceil((health.until-s.clock)/60)+' min left');
}
module.exports=Object.freeze({arm,advance,enter,rest,phase,aidLabel,armorRounds});
