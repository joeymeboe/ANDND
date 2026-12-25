'use strict';
// Private comparison evidence only. No player projection, encounter cleanup,
// awards or ordinary writes. Reconstruct both sides of the final confirmation
// in the isolated reader under the original host inputs and pinned edition.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const Timing=require('../../../game/spell-timing.js');
const {state:changes}=require('../../spell-world/continuity.cjs');
const {spend}=require('../../spell-access.cjs');
const Focus=require('../../spell-focus.cjs');
const check=ok=>{if(!ok)throw Error('No verified combat victory.')};
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const party=['hero','ally'];
function freeze(x){
  if(x&&typeof x==='object'&&!Object.isFrozen(x)){
    for(const value of Object.values(x))freeze(value);
    Object.freeze(x);
  }
  return x;
}

// This read-only store is created only by terminal(). The extra observation
// stays outside the persisted state and does not change the journal pin.
class Archive{
  constructor(play,entry){this.play=play;this.entry=entry}
  read(play){check(play===this.play);return structuredClone(this.entry)}
}
function observe(store,projection){
  if(!(store instanceof Archive))return projection;
  return {...projection,sync(before,next,command,tick){
    const out=projection.sync(before,next,command,tick);
    if(command.kind==='cast'&&out.roomHost.fight.hp[0]===0){
      check(!store.final);
      store.final=structuredClone({before,command});
    }
    return out;
  }};
}

function remaining(s,id){
  const h=s.roomHost,f=h.fight,u=s.units[id];
  return {revision:s.revision,clock:s.clock,dice:h.dice,turnNo:s.turnNo,turn:s.turn,
    round:f.round,index:f.index,order:f.order,used:f.used,bonus:f.bonus,
    foe:{id,hp:u.hp,dead:!!u.dead,position:u.position},effects:s.effects,
    saveTurns:s.saveTurns??{},lastRepeat:s.lastRepeat??null,lastFocus:s.lastFocus??null,
    party:Object.fromEntries(party.map(k=>[k,{hp:h.sheets[k].hp,slots:h.sheets[k].slots,
      position:s.units[k].position,conditions:s.units[k].conditions,battle:f.effects[k],
      focus:Focus.current(s,k)}]))};
}
function payment(before,s,q,a){
  const {actor,mode,rank}=q,pool=a.pool;
  check(a.kind==='action'&&a.seconds===0&&a.material===null&&a.replace===null&&
    q.provider==='class'&&q.trigger===null&&!q.ready&&
    equal(s.turn,Timing.use(before.turn,actor,'action',rank)));
  const expected=structuredClone(before.roomHost),caster=before.casters[actor];
  expected.fight.used=true;
  expected.fight.hp=[0];
  const balances=expected.sheets[actor].slots;
  if(mode==='slot'){
    check(rank>0&&pool===(caster.pactRank===rank?'pact':'slot-'+rank)&&
      balances[rank-1]>0&&balances[rank-1]===caster.pools[pool].remaining);
    balances[rank-1]--;
  }else check(mode==='cantrip'&&rank===0&&pool===null);
  // This also checks both members, all other resources, the House cursor,
  // positions, active actor, initiative, prior history and world clock.
  check(equal(expected,s.roomHost)&&equal({...before.casters,[actor]:spend(caster,q)},s.casters));
  return {mode,rank,pool,action:a.kind,units:mode==='slot'?1:0,
    before:pool?caster.pools[pool].remaining:null,after:pool?s.casters[actor].pools[pool].remaining:null};
}
function impact(last,id,hp){
  const checks=[],damage=[];
  for(const event of last.events){
    check(event.id===id);
    for(const kind of ['attack','save'])if(event[kind])checks.push({kind,result:event[kind]});
    for(const part of event.darts??[event]){
      check(part.id===id);
      if(!part.delta)continue;
      const {delta}=part;
      check(!part.ward&&Number.isSafeInteger(delta.damage)&&delta.damage>=0&&
        delta.afterTemp===0&&delta.afterHP===Math.max(0,hp-delta.damage)&&part.hp===delta.afterHP);
      damage.push({before:hp,damage:delta.damage,after:part.hp,entries:delta.entries});
      hp=part.hp;
    }
  }
  check(hp===0&&damage.length>0);
  return {checks,damage};
}
function terminal(options,receipt){
  const {play,house,store,roomRounds,roomCombat}=options;
  const {revision,operation}=receipt;
  check(roomRounds===true&&roomCombat===true&&play===house.play&&
    Number.isSafeInteger(revision)&&revision>=2&&typeof operation==='string'&&/^[a-f0-9]{32}$/.test(operation));
  const entry=structuredClone(store.read(play)),{origin,operations,record}=entry.snapshot;
  const event=record.events.at(-1),review=record.events.at(-2);
  check(entry.revision===revision&&operations.at(-1)===operation&&event?.resolved?.kind==='cast'&&
    review?.resolved?.kind==='review'&&equal(review.resolved.ticket,event.resolved.ticket));
  const archive=new Archive(play,entry);
  const reader=require('../../spell-house.cjs').open({...options,store:archive,draw:()=>check(false)});
  const {state:s,changes:result,revision:count}=reader.snapshot();
  check(count===revision&&archive.final&&!result.held&&result.used&&equal(result.hp,[0]));
  const {before,command}=archive.final,{review:pending,...clean}=before;
  const {choice:q,ticket}=pending,{actor,id:spell,targets}=q;
  const target=before.encounter.foeIds[0],prior=changes(clean);
  check(equal(command,event.resolved)&&equal(review.resolved.choice,q)&&equal(ticket,command.ticket)&&
    !prior.held&&!prior.used&&prior.hp.length===1&&prior.hp[0]>0&&
    equal(s.encounter.foeIds,[target])&&targets.length&&targets.every(k=>k===target)&&
    s.units[target].hp===0&&!s.units[target].temp&&!s.units[target].deathSaves&&
    party.includes(actor)&&prior.actor===actor&&result.actor===actor&&
    party.every(k=>s.units[k].hp>0&&!s.units[k].dead&&equal(before.units[k],s.units[k]))&&
    s.revision===before.revision+1&&q.revision===before.revision&&
    s.clock===before.clock&&s.clock===s.roomHost.clock&&s.turnNo===before.turnNo&&
    equal(s.last.choice,q)&&equal(s.last.rolls,event.rolls)&&!s.last.countered&&!s.last.wasted);
  const cost=payment(before,s,q,ticket.approval);
  const proof={version:1,result:'victory',source:{play,rules:options.rules,stamp:s.sceneStamp,
    houseDigest:digest(house),revision:house.revision,clock:house.clock,dice:house.dice,origin},
    journal:{revision,operation,review:operations.at(-2),digest:digest(entry.snapshot)},
    actor,spell,target,targets,cost,rolls:event.rolls,...impact(s.last,target,prior.hp[0]),
    before:remaining(before,target),after:remaining(s,target)};
  // An isolated journal can advance while the coordinator is preparing a
  // native comparison. The caller must also revalidate its own ordinary head.
  check(equal(entry,store.read(play)));
  return freeze(structuredClone(proof));
}
module.exports={observe,terminal};
