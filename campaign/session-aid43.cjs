'use strict';
// PHB 211. Field casts only. The House owns time, party geometry and
// command replay. A permanent Creator2 sheet cannot store over-cap HP.
const {Characters:C}=require('./game-runtime.cjs');
const {check,integer}=require('./rules-expansion/record.cjs');
const {endFocus}=require('./session-senses43.cjs');
const id='aid',seconds=8*3600,party=['hero','ally'];
const increase=rank=>5*(rank-1);

// Same-spell increases never add. If a shorter, stronger source lapses,
// a weaker source can resume for the balance of its own eight hours.
function strongest(s,k){
  let bonus=0,until=null,waiting=false;
  for(const row of s.aid?.sources||[]){
    if(row.target!==k)continue;
    const n=increase(row.rank);
    if(n>bonus||n===bonus&&(row.until>until||row.until===until&&row.waiting===1)){
      bonus=n;until=row.until;waiting=row.waiting===1;
    }
  }
  return {bonus,until,...(waiting?{waiting:1}:{})};
}
// Call expire at every House clock advance before any subsequent HP work.
// The extra field is only a representation of current HP. Damage, healing,
// unconsciousness and instant death all operate on the reconstructed sum.
function read(s,k){
  const a=s.sheets[k],{bonus,until,waiting}=strongest(s,k);
  const maxHp=Math.max(0,C.profile(a).maxHp+bonus-(s.members[k].drain||0));
  return {hp:a.hp+(s.aid?.extra[k]||0),maxHp,bonus,until,...(waiting?{waiting}:{})};
}
function write(s,k,hp){
  check(integer(hp,0,Number.MAX_SAFE_INTEGER));
  const a=s.sheets[k],{maxHp,bonus}=read(s,k);
  const current=Math.min(hp,maxHp),base=Math.min(current,C.profile(a).maxHp);
  check(current-base<=bonus);
  a.hp=base;
  if(current>base)s.aid.extra[k]=current-base;
  else if(s.aid)delete s.aid.extra[k];
}
function heal(s,k,n){
  check(integer(n,0,Number.MAX_SAFE_INTEGER));
  if(s.members[k].status!=='alive')return 0;
  const {hp,maxHp}=read(s,k),amount=Math.min(n,Math.max(0,maxHp-hp));
  if(amount){
    write(s,k,hp+amount);
    const e=s.fight?.effects?.[k];
    if(!hp&&e)e.fail=e.pass=0;
  }
  return amount;
}
// Host still handles concentration checks (including damage absorbed by
// temporary HP), death saves, reappearance and loss. Supply net damage.
function damage(s,k,n){
  check(integer(n,0,Number.MAX_SAFE_INTEGER));
  const {hp,maxHp}=read(s,k);
  if(n>=hp+maxHp)s.members[k].status='lost';
  write(s,k,Math.max(0,hp-n));
}
function grant(s,k,t,rank,until){
  const prior=strongest(s,t).bonus;
  (s.aid??={sources:[],extra:{}}).sources.push(
    require('./session-extended-buffs.cjs').arm(s,'aid',{caster:k,target:t,rank,until}));
  const delta=strongest(s,t).bonus-prior;
  if(delta)heal(s,t,delta);
  return {target:t,delta};
}
function expire(E,s,rows){
  const down=[];
  if(!s.aid)return down;
  const due=[...new Set(s.aid.sources.map(r=>r.until).filter(at=>at<=s.clock))].sort((a,b)=>a-b);
  for(const at of due){
    const before=party.map(k=>read(s,k));
    s.aid.sources=s.aid.sources.filter(r=>r.until!==at);
    for(const [i,k] of party.entries()){
      const {hp,bonus}=before[i],left=strongest(s,k).bonus,drop=bonus-left;
      if(!drop)continue;
      // Expiry subtracts the actual decrease from both values, without
      // damage, new death failures, temporary HP absorption or another roll.
      const living=s.members[k].status==='alive';
      const unit=s.fight?.board?.units[k],applied=unit&&at<=s.fight.aidThrough;
      if(!applied)write(s,k,living?Math.max(0,hp-drop):0);
      const after=read(s,k);
      if(unit&&!applied){
        // An exit interval or recovery hour can outlast the active board.
        // Keep the outgoing snapshot consistent for focus and recovery.
        unit.hp=after.hp;unit.maxHp=after.maxHp;
        if(!left)delete unit.fieldAid;
        if(!unit.hp)delete unit.fieldFocus;
        if(!unit.maxHp)unit.dead=true;
      }
      if(living&&!after.maxHp)s.members[k].status='lost';
      if(living&&(!after.maxHp||hp&&!after.hp)){
        endFocus(s,k);
        if(!down.includes(k))down.push(k);
      }
      E.effect(rows,'aid.expired.'+at,k,living?[k]:[],
        (left?'Aid decreases':'Aid ends')+' · −'+drop+' maximum HP · '+after.hp+' HP left.',{at,drop,bonus:left});
    }
  }
  // Dig Deep can expire in the same clock advance. A new fatigue cap
  // below existing drain can exhaust the maximum even with Aid active.
  for(const k of party)if(s.members[k].drain&&s.members[k].status==='alive'&&
    s.aid.sources.some(r=>r.target===k)&&!read(s,k).maxHp){
    write(s,k,0);endFocus(s,k);s.members[k].status='lost';
    if(!down.includes(k))down.push(k);
  }
  if(!s.aid.sources.length)delete s.aid;
  return down;
}
function collect(E,s,emit,inRange){
  const k=s.actor,a=s.sheets[k],m=s.members[k],until=s.clock+seconds;
  if(!require('./dm-house-lifecycle43.cjs').quiet(s)||a.creator!==2||a.cls!=='cleric'||
    !a.prepared.includes(id)||!Number.isSafeInteger(until))return;
  const p=C.profile(a);
  if(!p.prepared.includes(id)||!a.inventory.some(i=>i.owner===k&&i.id!==m.spentGrant&&
    i.quantity>0&&['components','amulet','emblem','reliquary'].includes(i.type)))return;
  // No line of sight required. The host must prove clear range to another
  // creature. An adjacent measured edge is a conservative subset of 30 ft.
  const local=party.filter(t=>{
    const q=s.members[t];
    if(q.status!=='alive'||q.fallen||q.emerged||q.place!==m.place||!read(s,t).maxHp)return false;
    if(k===t)return true;
    const from=m.position,to=q.position;
    return from&&to&&from[0]===to[0]&&Math.max(Math.abs(from[1]-to[1]),Math.abs(from[2]-to[2]))<=6&&
      inRange?.(s,k,t)===true;
  });
  for(const target of local.length===2?[...local,'both']:local){
    const ids=target==='both'?local:[target];
    const who=target==='both'?'Both characters':target===k?'Yourself':s.sheets[target].name;
    a.slots.forEach((n,i)=>{
      const rank=i+1;
      if(rank<2||rank>7||!integer(n,1,p.maxSlots[i]))return;
      const bonus=increase(rank);
      const gains=ids.map(t=>Math.max(0,bonus-strongest(s,t).bonus));
      const result=gains.every(delta=>delta===bonus)?'+'+bonus+' current and maximum HP':
        'Strongest Aid only · '+ids.map((t,j)=>s.sheets[t].name+' +'+gains[j]+' HP now').join(', ');
      const label='Aid · '+who+' · '+result+' · 8 hours · Action · Slot '+rank;
      // session-powers43.perform regenerates and compares the key and
      // label before invoking the captured handler on the staged state.
      emit('ability',{id,target,amount:rank},label,'ability',{run(rows){
        a.slots[i]--;
        const changes=ids.map(t=>grant(s,k,t,rank,until));
        E.effect(rows,'personal.aid',target==='both'?k:target,[...new Set([k,...ids])],label+'.',
          {id,actor:k,target,amount:rank,changes,until});
        E.tick(s,6,rows);
      }});
    });
  }
}
module.exports=Object.freeze({collect,read,write,heal,damage,expire});
