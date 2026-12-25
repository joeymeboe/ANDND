'use strict';
// Field concentration in native House combat. Only the room engine uses
// the ordinary check and damage stream. A tactical board has its own tape.
const powers=require('./session-powers43.cjs');
const focus=require('./session-senses43.cjs');
const {check}=require('./rules-expansion/record.cjs');

// Keep the original absolute deadline, including the time spent casting.
// A waiting caster still owns a spell. Never copy it into a second pool.
function expire(s){
  for(const name of ['checkAids','senses']){
    if(!s[name])continue;
    const keep=s[name].filter(({until,caster,target})=>until>s.clock&&s.sheets[caster].hp>0&&
      s.members[caster].status==='alive'&&!s.fight?.effects?.[caster]?.frozen&&
      (!target||s.members[target].status==='alive'));
    if(keep.length)s[name]=keep;
    else delete s[name];
  }
}

function aid(s,k,q){
  if(!s.fight||s.fight.board||!s.fight.party.includes(k))return;
  const id=q.kind==='save'?'resistance':['ability','skill'].includes(q.kind)?'guidance':null;
  if(id)return powers.aids(s).find(row=>row.target===k&&row.id===id);
}
function consume(s,row,die){
  const n=die(s,4);
  const left=s.checkAids.filter(x=>x!==row);
  if(left.length)s.checkAids=left;
  else delete s.checkAids;
  return n;
}
// Use the existing two-phase E.test interface. No die on passive or
// automatic checks, no attack bonus, no other field-only benefits.
function prepareCheck(s,k,q){
  if(!s.fight)return powers.prepareCheck(s,k,q);
  const row=aid(s,k,q);
  if(row)q.effects[row.id]=true;
}
function bonuses(s,k,q,die){
  if(!s.fight)return powers.bonuses(s,k,q,die);
  const row=aid(s,k,q);
  return row&&q.effects[row.id]?{[row.id]:consume(s,row,die)}:{};
}

// Run after the native initiative d20s (including Lucky and Tides) and
// before sorting. Guidance is reserved for the next active check.
function initiative(s,order,E,rows){
  check(s.fight&&!s.fight.board);
  expire(s);
  for(const entry of order){
    const row=aid(s,entry.id,{kind:'ability'});
    if(!row)continue;
    const n=consume(s,row,E.die);
    entry.score+=n;
    E.effect(rows,'guidance.initiative',entry.id,[entry.id],'Guidance · +'+n+' initiative.',
      {caster:row.caster,bonus:n});
  }
}

// A downed character still rolls death saves. The ordinary active-aid
// list intentionally requires positive HP, so inspect just this recipient's
// existing grant. A conscious ally must still be maintaining the spell.
function deathResistance(s,k,E,rows){
  const f=s.fight;
  if(!f||f.board||!f.party.includes(k)||s.sheets[k].hp!==0||
     s.members[k].status!=='alive'||s.members[k].emerged)return 0;
  const row=s.checkAids?.find(r=>r.id==='resistance'&&r.target===k&&r.until>s.clock&&
    s.sheets[r.caster].hp>0&&s.members[r.caster].status==='alive'&&
    !s.members[r.caster].emerged&&!f.effects[r.caster]?.frozen);
  if(!row)return 0;
  const bonus=consume(s,row,E.die);
  E.effect(rows,'resistance.save',k,[k],'Resistance · +'+bonus+' on your death save.',{bonus});
  return bonus;
}

// Self-cast Resistance can be consumed by the save it helped pass.
function concentrationLine(s,k,save){
  if(save?.bonus?.resistance&&!focus.focused(s,k)&&save.success)
    return 'Resistance used. Your concentration ends.';
  return save?.success?'You maintain concentration.':'Your concentration ends.';
}
module.exports={expire,prepareCheck,bonuses,initiative,deathResistance,concentrationLine};
