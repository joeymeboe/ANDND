'use strict';
// Desktop-only transitions between a shared tactical board, room time
// and the validated permanent sheets. No count is supplied by a client.
const {Characters:C,combatCost,Tactics,Pugilist44,TarocchiDeck44:D,ExpandedClasses44:X}=require('./game-runtime.cjs');
const {check,integer}=require('./rules-expansion/record.cjs');
const T=require('./dm-house-crossings43.cjs');
const aid=require('./session-aid43.cjs');
const psiWards=()=>Object.hasOwn(C.creator2.classes,'mystic')?require('./mystic10/powers-rules.cjs').titles:{};
const K=C.creator2;
const timed=['inspirations','concentrations','buffs'];
function cost(id){
  if(/^(plain-)?offhand-/.test(id))return 'Bonus action';
  return combatCost?.(id)||null;
}
function save(s,name,values){
  if(values.length)s[name]=values;
  else delete s[name];
}
function elapsed(s,seconds){
  require('./session-extended-buffs.cjs').advance(s,seconds);
  for(const [id,a] of Object.entries(s.sheets||{})){
    if(!seconds||s.fight?.board?.units?.[id])continue;
    if(a.pugilist){
      const prior=s.aid?.sources.some(r=>r.target===id)&&aid.read(s,id);
      Pugilist44.elapsed(a.pugilist,seconds);
      K.setFatigue(a,a.pugilist.exhaustion);
      if(prior)aid.write(s,id,prior.hp);
      else if(s.members[id]?.drain&&a.pugilist.exhaustion>=4)a.hp=Math.min(a.hp,Math.max(0,C.profile(a).maxHp-s.members[id].drain));
      if(s.members[id])s.members[id].exhaustion=Math.max(s.members[id].exhaustion||0,a.pugilist.exhaustion);
    }
    if(a.cards?.stacked&&Math.floor((s.clock+seconds)/86400)>Math.floor(s.clock/86400))
      a.cards=D.step(a.cards,X.profile(C.profile(a)),{kind:'day'}).state;
    if(a.cards?.blackjack)
      a.cards=D.step(a.cards,X.profile(C.profile(a)),{kind:'tick',seconds}).state;
    if(!a.cards?.blackjack&&s.members?.[id])delete s.members[id].nextBlackjack;
  }
  for(const name of timed){
    const effects=s[name];
    if(!effects)continue;
    const next=[];
    for(const effect of effects){
      if(name==='concentrations'&&effect.waiting===1||
         name==='buffs'&&(effect.waiting===1||effect.spell==='dark-ones-blessing'||Object.hasOwn(psiWards(),effect.spell))){
        next.push(effect);
        continue;
      }
      const {left,seconds:part=0,...other}=effect;
      const remaining=left*6-part-seconds;
      if(remaining<=0){
        if(name==='inspirations')delete s.members[effect.target].bardUse;
        continue;
      }
      const span=Math.ceil(remaining/6),extra=span*6-remaining;
      next.push({...other,left:span,...(extra?{seconds:extra}:{})});
    }
    save(s,name,next);
  }
}
function tidesReady(s,f){
  return f.party.filter(id=>s.members[id].tidesReady===true&&!(s.members[id].barbsUntil>s.clock)&&
    s.members[id].status==='alive'&&s.sheets[id].hp>0&&s.sheets[id].resources?.['tides-of-chaos']===1);
}
function enter(s,f){
  const input={};
  const present=id=>f.party.includes(id);
  for(const k of f.party){
    const a=s.sheets[k],m=s.members[k];
    if(a.cards){
      delete m.cardMenu;
      if(a.cards.choice.length)a.cards=D.step(a.cards,X.profile(C.profile(a)),{kind:'close'}).state;
      if(a.subclass==='mau'&&m.exhaustion){
        const prior=s.aid?.sources.some(r=>r.target===k)&&aid.read(s,k);
        K.setFatigue(a,m.exhaustion);
        if(prior)aid.write(s,k,prior.hp);
      }
    }
    if(s.aid){
      // Keep the exact caster and deadlines in the House. A board only
      // needs each present target's last deadline at each strength.
      const ranks=new Map();
      for(const r of s.aid.sources)if(r.target===k)
        ranks.set(r.rank,Math.max(r.until-s.clock,ranks.get(r.rank)??0));
      if(ranks.size)(input.fieldAid??={})[k]={drain:m.drain||0,extra:s.aid.extra[k]||0,
        sources:Array.from(ranks,([rank,seconds])=>({rank,seconds}))};
    }
  }
  const ready=tidesReady(s,f);
  if(ready.length)input.tidesReady=ready;
  for(const k of f.party)if(s.members[k].barbsUntil>s.clock){
    (input.barbsReady??=[]).push(k);
    delete s.members[k].barbsUntil;
  }
  for(const name of timed){
    const effects=s[name];
    if(!effects)continue;
    const here=[],away=[];
    for(const e of effects){
      if(name==='inspirations'||name==='buffs'){
        // A waiting caster can attest a personal spell. Never bring the
        // waiting target onto the board or spend its remaining duration twice.
        (present(e.target)?here:away).push(e);
        if(name==='inspirations'&&present(e.target))delete s.members[e.target].bardUse;
      }else if([e.caster,...e.targets].every(present))here.push(e);
      // A paid field ward keeps its exact clock here when one party
      // member waits outside. Preserve the old unmarked tactical replay.
      else if(e.wardSlot!==undefined||![e.caster,...e.targets].some(present))away.push(e);
    }
    if(here.length)input[name]=here;
    save(s,name,away);
  }
  return input;
}
function sync(a,u,member,s){
  check(a.id===u.id);
  const carried=s?.aid?.sources.some(r=>r.target===a.id);
  a.hp=carried?Math.min(u.hp,u.profile.maxHp):u.hp;
  a.slots=u.slots.slice();a.wind=u.wind;a.surge=u.surge;
  if(u.resources)a.resources={...u.resources};
  if(member?.tidesReady&&u.resources?.['tides-of-chaos']===0)delete member.tidesReady;
  K.syncClass?.(a,u);
  if(carried)aid.write(s,a.id,u.hp);
  if(member&&(a.pugilist||a.cards))member.exhaustion=Math.max(member.exhaustion||0,u.fatigue||0);
  if(K.syncAmmo)K.syncAmmo(a,u);
  if(K.syncLoadout)K.syncLoadout(a,u);
}
function exit(s,f){
  const b=f.board;
  if(!b.result)return;
  // The shared engine returns the remaining duration after the last
  // tactical round and any recovery. Waiting targets aged via E.tick.
  const effects=Tactics.buffs?.(b)||[];
  if(effects.length)(s.buffs??=[]).push(...effects);
  if(!b.recoveryHours&&b.result!=='defeat'){
    for(const k of f.party){
      const u=b.units[k],inspired=u.inspiration;
      if(u.barbs&&!u.dead&&u.barbs.until>b.round+1)
        s.members[k].barbsUntil=s.clock+6*(u.barbs.until-b.round-1);
      if(inspired&&inspired.left>1&&!u.dead)
        (s.inspirations??=[]).push({...inspired,target:k,left:inspired.left-1});
      const left=u.expires-b.round-1;
      if(!u.focus||!u.hp||left<=0||['bane','faerie-fire','witch-bolt','hex','hunters-mark'].includes(u.focus))continue;
      const targets=[u.focusTarget,u.focusSecond].filter(v=>f.party.includes(v)&&b.units[v]?.hp);
      if(targets.length)(s.concentrations??=[]).push({caster:k,spell:u.focus,targets,left,
        ...(u.wardSlot!==undefined?{wardSlot:u.wardSlot}:{}),
        ...(u.focusCard?{focusCard:{...u.focusCard}}:{}),...(u.pokerFocus?{pokerFocus:u.pokerFocus}:{}),
        ...(u.focusSeconds?{seconds:u.focusSeconds}:{})});
    }
  }
  authorize(s,f,b);
}
function debit(s,k,type){
  const a=s.sheets[k],profile=C.profile(a),counts={...(a.ammo??profile.ammoMax)};
  check(K.syncAmmo&&integer(counts[type],1,Number.MAX_SAFE_INTEGER));
  counts[type]--;
  K.syncAmmo(a,{id:k,profile,ammo:counts});
  const spent=(s.fight.spentAmmo??={})[k]??={};
  spent[type]=(spent[type]||0)+1;
}
function authorize(s,f,b){
  if(b.result!=='victory'||!K.ammoRecovery||!K.recoverAmmo)return;
  const counts=K.ammoRecovery(b);
  for(const id of Object.keys(counts)){
    const u=b.units[id];
    // A connected battle can end with a shooter still on another floor.
    // Only the battleground can offer ammunition recovery.
    check(f.party.includes(id)&&(f.spatial||f.field||s.members[id].place===f.place));
    if((f.spatial||f.field)&&s.members[id].place!==f.place){delete counts[id];continue}
    if(u.dead||!u.hp||s.members[id].status!=='alive')delete counts[id];
  }
  if(Object.keys(counts).length){
    s.ammoSearch={place:f.place,slot:f.slot,party:f.party.slice(),counts};
  }
}
function localVictory(s,f){
  if(!f.spentAmmo)return;
  const units={};
  for(const k of f.party){
    const a=s.sheets[k];
    units[k]={id:k,hp:a.hp,dead:s.members[k].status!=='alive',profile:C.profile(a),
      ammo:a.ammo,ammoSpent:f.spentAmmo[k]};
  }
  authorize(s,f,{result:'victory',units});
}
function quiet(s){
  const m=s.members[s.actor];
  return m.status==='alive'&&s.sheets[s.actor].hp>0&&!m.fallen&&!m.emerged&&!s.pending&&
    !s.fight&&!s.ending&&!s.withdrawn&&!s.world.returning&&!s.pursuit&&!s.world.rider&&
    !(s.world.dais&&!s.resolution)&&!Object.entries(s.npc).some(([name,row])=>
      name.startsWith('active.')&&row.place===m.place);
}
// Co-location grants rest independently of follow mode or grid position.
function restAllowed(s,kind){
  return (kind==='short'||kind==='long')&&!s.pending&&!s.fight&&!s.ending&&!s.withdrawn&&
    !!s.members.hero.place&&s.members.hero.place===s.members.ally.place;
}
function canSearch(s){
  const q=s.ammoSearch;
  if(!q||!quiet(s)||!q.party.includes(s.actor)||!s.cleared[q.slot])return false;
  const present=T.here(s,q.place);
  return present.includes(s.actor)&&Object.keys(q.counts).every(k=>present.includes(k)&&s.sheets[k].hp>0);
}
function invalidate(s){
  const q=s.ammoSearch;
  if(!q)return;
  if(s.fight||s.ending||s.world.returning||Object.keys(q.counts).some(k=>
    s.members[k].place!==q.place||s.members[k].status!=='alive'))delete s.ammoSearch;
}
function search(s,rows,E){
  check(canSearch(s)&&E.canSee(s,s.actor));
  const {slot,counts}=s.ammoSearch;
  delete s.ammoSearch;
  E.tick(s,60,rows);
  for(const [k,found]of Object.entries(counts)){
    K.recoverAmmo(s.sheets[k],found);
    C.profile(s.sheets[k]);
    const n=Object.values(found).reduce((a,b)=>a+b,0);
    E.effect(rows,'search.ammo',k,[k],'Ammunition recovered · '+n+'.',{slot,found});
  }
}
module.exports={cost,elapsed,tidesReady,enter,sync,exit,debit,localVictory,canSearch,invalidate,search,quiet,restAllowed};
