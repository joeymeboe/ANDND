'use strict';
const aid=require('./session-aid43.cjs');
// PHB 267. Only the native House party in quiet play. The parent collects
// again at confirmation and matches the whole key and label before run().
const {Characters:C}=require('./game-runtime.cjs');
const senses=require('./session-senses43.cjs');
const id='prayer-of-healing',seconds=600;
function collect(E,s,emit,adjacent){
  const k=s.actor,a=s.sheets[k],end=s.clock+seconds;
  if(a.cls!=='cleric'||!a.prepared.includes(id)||s.fight||s.pending||s.pursuit||
    s.ending||s.withdrawn||s.world.returning||s.world.rider||s.delays.some(d=>d.at<=end))return;
  const known=t=>s.members[t].status==='alive'&&!s.members[t].emerged&&!s.members[t].fallen&&s.sheets[t].hp>0;
  if(!known(k)||!E.canSee(s,k))return;
  // Use the House visibility rule at completion too. Project only the
  // resources it reads, without advancing the live clock or running events.
  if(!E.canSee({...s,clock:end,buffs:s.buffs?.filter(b=>b.waiting===1||b.left*6-(b.seconds||0)>seconds)},k))return;
  // A timed loss of Aid can incapacitate someone before the prayer
  // completes. Leave a collapse to the ordinary expiry handler.
  if(s.aid){
    const after={...s,aid:{...s.aid,sources:s.aid.sources.filter(r=>r.until>end)}};
    for(const t of ['hero','ally']){
      const {hp,bonus}=aid.read(s,t);
      if(hp&&hp<=bonus-aid.read(after,t).bonus)return;
    }
  }
  const injured=t=>{const {hp,maxHp}=aid.read(s,t);return hp<maxHp};
  const hurt=['hero','ally'].filter(t=>known(t)&&(k===t||adjacent(s,k,t))&&injured(t));
  const p=C.profile(a),life=p.features.includes('disciple-of-life');
  for(const target of hurt.length===2?[...hurt,'both']:hurt){
    const targets=target==='both'?hurt:[target];
    const who=target==='both'?'Both characters':target===k?'Yourself':s.sheets[target].name;
    a.slots.forEach((n,i)=>{
      const rank=i+1;
      if(rank<2||!n)return;
      const bonus=p.mods[p.casting]+(life?2+rank:0);
      const label='Prayer of Healing · '+who+' · '+rank+'d8'+(bonus>=0?'+':'')+bonus+
        ' HP · Slot '+rank+' · 10 minutes'+(senses.focused(s,k)?' · Ends current concentration':'');
      emit('ability',{id,target,amount:rank},label,'ability',{run(rows){
        senses.endFocus(s,k);
        E.tick(s,seconds,rows);
        a.slots[i]--;
        const rolls=Array.from({length:rank},()=>E.die(s,8));
        const total=Math.max(0,rolls.reduce((v,r)=>v+r,bonus));
        const restored=targets.map(t=>{
          const healed=aid.heal(s,t,total);
          return {target:t,healed};
        });
        const result=restored.map(r=>s.sheets[r.target].name+' +'+r.healed+' HP').join(', ');
        E.effect(rows,'personal.'+id,target==='both'?k:target,[...new Set([k,...targets])],
          'Prayer of Healing · '+result+'.',{actor:k,id,target,amount:rank,rolls,bonus,restored});
      }});
    });
  }
}
module.exports={collect};
