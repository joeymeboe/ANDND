'use strict';
const omens=require('./n134-omens.cjs');
const expansion=require('./n127-orders.cjs');
// Host-only whitelist. The full development builder remains separate.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,integer}=require('../rules-expansion/record.cjs');
const pool=require('./n109-pools.cjs');
// One reviewed instant mode per source in the compact reader. The price
// list belongs to the mode, independently of the character's psi limit.
const variable=[1,2,3,4,5],visible=(range,max=1)=>({kind:'creature',range,max,sight:true});
const catalog={
  'energy-beam':{mode:null,costs:[0],timing:'action',name:'Energy Beam',target:visible(90),
    effect:(_,level)=>({save:'dex',damage:{type:['acid','cold','fire','lightning','thunder'],sides:8,count:level===5?2:1}})},
  'mind-thrust':{mode:null,costs:[0],timing:'action',name:'Mind Thrust',target:visible(120),
    effect:(_,level)=>({save:'int',damage:{type:'psychic',sides:10,count:level===5?2:1}})},
  'mind-slam':{mode:null,costs:[0],timing:'action',name:'Mind Slam',target:visible(60),
    effect:(_,level)=>({save:'con',damage:{type:'force',sides:6,count:level===5?2:1},prone:'damage-and-large-or-smaller'})},
  'light-step':{mode:null,costs:[0],timing:'bonus',name:'Light Step',target:{kind:'self'},
    effect:()=>({walkBonus:10,freeStand:'first-with-positive-speed'})},
  beacon:{mode:null,costs:[0],timing:'bonus',name:'Beacon',target:{kind:'self'},duration:3600,
    effect:()=>({bright:20,dimBeyond:20,color:'choice',dismiss:'bonus'})},
  'mantle-of-joy':{mode:'soothing-presence',costs:variable,timing:'bonus',name:'Soothing Presence',target:visible(60,3),
    effect:cost=>({temp:3*cost})},
  'psychic-assault':{mode:'psionic-blast',costs:variable,timing:'action',name:'Psionic Blast',target:visible(60),
    effect:count=>({damage:{type:'psychic',sides:8,count}})},
  'corrosive-metabolism':{mode:'corrosive-touch',costs:variable,timing:'action',name:'Corrosive Touch',
    target:{kind:'creature',range:'reach',max:1},
    effect:count=>({save:'dex',damage:{type:'acid',sides:10,count},onSave:'half'})},
  'psionic-restoration':{mode:'mend-wounds',costs:variable,timing:'action',name:'Mend Wounds',
    target:{kind:'creature',range:'touch',max:1},effect:count=>({heal:{sides:8,count}})},
  'mastery-of-ice':{mode:'frozen-sanctuary',costs:[3],timing:'bonus',name:'Frozen Sanctuary',
    target:{kind:'self'},effect:()=>({temp:20})},
  'exp-mantle-of-pride':{mode:'exp-exaltation',costs:variable,timing:'action',name:'Exaltation',
    target:{kind:'creature'},effect:cost=>({temp:6*cost})},
  'exp-nomadic-legend':{mode:'exp-restore-memory',costs:[2,3,5],timing:'action',name:'Restore Memory',
    target:{kind:'ally',spellcaster:true},effect:cost=>({restoreSlot:({2:1,3:2,5:3})[cost]})}
};
const orders=["avatar","faceless","blade","awakened","immortal","nomad","soul-knife","wu-jen","ascetic","exorcist","clairvoyant","unbound"];
const wards=['exp-mantle-of-pride','mantle-of-joy'];
const core=['psionic-restoration','psychic-assault','corrosive-metabolism','exp-nomadic-legend','exp-mastery-of-time','exp-soul-reaper','exp-mastery-of-life-and-death','exp-mastery-of-stars'];
const permit=new Set([...core,...wards,'mastery-of-ice','nomadic-step']);
const protection={
  'exp-exaltation':{id:wards[0],name:'Exaltation'},
  'soothing-presence':{id:wards[1],name:'Soothing Presence'},
  'frozen-sanctuary':{id:'mastery-of-ice',name:'Frozen Sanctuary'}
};
const titles=Object.freeze({'psionic-resilience':'Psionic Resilience',...Object.fromEntries(Object.entries(protection).map(([k,v])=>[k,v.name]))});
function starter(C,name='Sage',{order='avatar',discipline=core[0],bonus=wards[0]}={}){
  check(orders.includes(order)&&core.includes(discipline)&&permit.has(bonus)&&discipline!==bonus);
  const K=C.house43.creator,d=K.defaults('mystic');
  return K.adjust({...d,name,picks:{...d.picks,'mystic-order':[order],...(order==='ascetic'?{'gear-wear':['none']}:{}),
    'mystic-disciplines':[discipline],'mystic-talents':['energy-beam'],
    'mystic-bonus':order==='avatar'?wards:['faceless','exorcist','clairvoyant'].includes(order)?[bonus]:[]}});
}
function party(C,draft){
  C.house43.checkParty(draft);
  const {ally,...hero}=draft;
  for(const d of [hero,ally])if(d.cls==='mystic'){
    const [order]=d.picks['mystic-order'],[discipline]=d.picks['mystic-disciplines'];
    const bonus=['faceless','exorcist','clairvoyant'].includes(order)?d.picks['mystic-bonus']?.[0]:undefined;
    const base=starter(C,d.name,{order,discipline,bonus});
    base.origin=d.origin;
    base.background=d.background;
    base.ability=d.ability;
    for(const key of Object.keys(base.picks))if(/^(origin-|bg-|note-|replacement-)/.test(key))delete base.picks[key];
    for(const key of Object.keys(d.picks))if(/^(origin-|bg-|note-|replacement-)/.test(key))base.picks[key]=d.picks[key];
    // Reconstruct from the same restricted talent and skill pools. Never
    // accept arbitrary additional pick keys, scores or derived training.
    for(const key of ['mystic-talents','class-skills','mystic-skills'])
      if(Object.hasOwn(d.picks,key))base.picks[key]=d.picks[key];
    const gear=Object.fromEntries(Object.entries(d.picks).filter(([k])=>k.startsWith('gear-')));
    for(const k of Object.keys(base.picks))if(k.startsWith('gear-'))delete base.picks[k];
    Object.assign(base.picks,gear);
    const expected=C.house43.creator.adjust(base);
    if(d.origin!=='Human'&&!Object.keys(d.picks).some(k=>k.startsWith('note-')))
      for(const key of Object.keys(expected.picks))if(key.startsWith('note-'))delete expected.picks[key];
    check(equal(d,expected));
  }
}
function choices(C,s,step){
  const a=s.sheets[s.actor];
  C.house43.checkAdvance(a,step);
  if(a.cls!=='mystic')return;
  const member=s.awards.members[s.actor];
  check(member.level===a.level&&member.queue[0]?.level===step.level&&step.level<=pool.levelCap(a));
  approvedStep(step,a);
}
function approvedStep(step,a){
  const picks=step.picks;
  const from=picks['mystic-from']?.[0];
  check(from==='none'?!picks['mystic-to']:permit.has(from)&&permit.has(picks['mystic-to']?.[0]));
  if(step.level===3||step.level===5)check(permit.has(picks['mystic-disciplines']?.[0]));
  if(step.level===3){
    const first=a.picks['mystic-talents'][0],second=picks['mystic-talents'];
    const legal=id=>id==='energy-beam'||id==='mind-thrust'||a.subclass!=='clairvoyant'&&['mind-slam','light-step','beacon'].includes(id);
    check(legal(first)&&Array.isArray(second)&&second.length===1&&second[0]!==first&&legal(second[0]));
  }
}
// The rider depends on taking damage, including loss of temporary HP.
// A missing size or defense cannot be treated as a failed immunity check.
function knockdown(target){
  if(target.proneImmune===true||['huge','gargantuan'].includes(target.size))return false;
  if(target.proneImmune===false&&['tiny','small','medium','large'].includes(target.size))return true;
}
function lightStep(sheet,name,stood=false){
  const {timing,info}=power(sheet,'light-step',null,0);
  const bonus=info.effect.walkBonus;
  return {bonus,timing,label:info.name+' · '+name+' · +'+bonus+' ft walking speed this turn'+
    (stood?'':' · First stand free')+' · 0 psi · Bonus action'};
}
// UA Mystic p.27. The House clock owns the duration in and out of combat.
// This self light needs neither a hand nor concentration. A new color
// replaces only this owner's previous Beacon.
const beaconColors=['white','red','orange','yellow','green','blue','violet'];
function beacons(sheet,s,k,offer){
  if(!sheet.learning.talents.includes('beacon'))return;
  const {info,timing}=power(sheet,'beacon',null,0),e=info.effect;
  const prior=s.members[k].beacon,name=s.sheets[k].name;
  const add=(choice,label,when)=>offer(choice,when,info.name+' · '+name+' · '+label+' · 0 psi · Bonus action');
  if(prior?.until>s.clock)add({dismiss:true},'Dismiss '+prior.color+' light',e.dismiss);
  for(const color of beaconColors)add({color},color[0].toUpperCase()+color.slice(1)+' · '+e.bright+
    ' ft bright + '+e.dimBeyond+' ft dim · 1 hour · Sight needs full room coverage',timing);
}
function applyBeacon(E,s,k,{color,dismiss},rows){
  const m=s.members[k];
  if(dismiss===true){
    check(color===undefined&&m.beacon?.until>s.clock);
    const previous=m.beacon.color;
    delete m.beacon;
    E.effect(rows,'mystic.beacon-dismiss',k,[k],'Beacon · You dismiss the '+previous+' light.');
  }else{
    check(dismiss===undefined&&beaconColors.includes(color));
    const {bright,dimBeyond}=catalog.beacon.effect();
    m.beacon={color,bright,dimBeyond,until:s.clock+catalog.beacon.duration};
    E.effect(rows,'mystic.beacon',k,[k],'Beacon · '+color+' light for 1 hour. Only fully lit rooms grant sight.',
      {actor:k,...m.beacon});
  }
}
function profile(C,a){
  const p=C.profile(a);
  check(a.cls==='mystic'&&orders.includes(a.subclass)&&integer(a.level,1,pool.levelCap(a))&&p.mystic.pin==="mystic.2017.1"&&
    integer(a.resources.psi,0,p.mystic.maxPsi));
  return {level:a.level,learning:p.mystic.learning,limit:p.mystic.limit,dc:p.mystic.dc,profile:{scores:a.scores}};
}
function power(sheet,id,mode,cost){
  const known=mode===null?sheet.learning.talents:sheet.learning.disciplines;
  const row=Object.hasOwn(catalog,id)&&catalog[id];
  check(row&&row.mode===mode&&row.costs.includes(cost)&&known.includes(id)&&integer(cost,0,sheet.limit));
  pool.checkTier(sheet.level,cost);
  const int=sheet.profile.scores.int;
  check(integer(int,3,20));
  const dc=8+(sheet.level===5?3:2)+Math.floor((int-10)/2);
  check(sheet.dc===undefined||sheet.dc===dc);
  return {timing:row.timing,info:{name:row.name,...(id.startsWith('exp-')?{}:{dc}),
    target:{...row.target},effect:row.effect(cost,sheet.level)}};
}
function clear(s,k){
  const a=s.sheets[k],m=s.members[k];
  return m?.status==='alive'&&a.hp>0&&!a.dead&&!m.emerged&&!m.fallen;
}
function available(s,k){
  const a=s.sheets[k];
  const pools=(s.buffs||[]).filter(t=>t.target===k&&t.hp);
  return clear(s,k)&&!a.cardTemp&&!a.pugilist?.tempHp&&(!pools.length||
    pools.length===1&&k===s.actor&&pools[0].caster===k&&Object.hasOwn(titles,pools[0].spell));
}
function support(C,E,s,adjacent,combat,emit){
  const k=s.actor,a=s.sheets[k],other=k==='hero'?'ally':'hero';
  const free=combat&&omens.turns(s,k)>0;
  if((!a?.resources?.psi&&!free)||a.cls!=='mystic'||!clear(s,k))return;
  const sheet=profile(C,a),targets=[k],budget=free?sheet.limit:a.resources.psi;
  if(clear(s,other)&&(!combat||s.fight.party.includes(other))&&adjacent(s,k,other))targets.push(other);
  const sight=require('../creature-sight.cjs');
  function sees(t){
    if(combat&&s.fight?.board)return E.canSee(s,k,t);
    if(!sight.enabled())return E.canSee(s,k);
    if(combat)return require('../encounter-turns.cjs').sees(s,k,t);
    return t?sight.partyVisible(s,k,t):sight.canObserve(s,k);
  }
  const visible=sees();
  if(!combat&&sheet.limit>=3&&budget>=3){
    const member=id=>{
      const unit=s.sheets[id];
      return {id,name:unit.name,friend:true,inRange:true,max:C.profile(unit).maxHp-(s.members[id].drain||0),
        hp:()=>unit.hp,set:n=>unit.hp=n};
    };
    const group=targets.map(member);
    celestial({known:sheet.learning.disciplines,limit:3,action:false,bonus:true,targets:group,self:group[0],
      offer:emit,moon:()=>s.members[k].moonUntil=s.clock+60,
      log:(rows,line)=>E.effect(rows,'mystic.celestial',k,targets,line)});
    if(sheet.limit>=5&&budget>=5&&sheet.learning.disciplines.includes('exp-mastery-of-life-and-death')&&
       group.some(v=>v.hp()<v.max)&&!s.aid)
      emit('exp-energy-burst-positive',k,5,'Energy Burst · Positive · Heal nearby allies 4d6 · 5 psi · Action','action',rows=>{
        const n=Array.from({length:4},()=>E.die(s,6)).reduce((a,b)=>a+b,0);
        for(const t of group){
          const gain=Math.min(n,t.max-t.hp());t.set(t.hp()+gain);
          E.effect(rows,'mystic.burst.'+t.id,k,targets,t.name+' · Energy Burst · '+gain+' HP restored.');
        }
      });
  }
  for(const [mode,{id,name}] of Object.entries(protection)){
    if(!sheet.learning.disciplines.includes(id)||mode==='soothing-presence'&&!visible)continue;
    const possible=targets.filter(t=>available(s,t)&&(t===k||mode!=='frozen-sanctuary'&&sees(t)));
    const groups=possible.map(t=>[t]);
    if(mode==='soothing-presence'&&possible.length===2)groups.push(possible);
    for(const cost of catalog[id].costs){
      if(cost>budget||cost>sheet.limit)continue;
      const p=power(sheet,id,mode,cost),hp=p.info.effect.temp;
      if(combat&&(p.timing==='bonus'?s.fight.bonus:s.fight.used))continue;
      for(const group of groups){
        const target=group.length===2?'both':group[0];
        const prior=s.buffs?.find(t=>group.includes(t.target)&&t.hp);
        if(prior&&(target!==k||prior.hp>=hp))continue;
        const replacing=prior?{replaceWard:{spell:prior.spell,hp:prior.hp}}:{};
        const label=name+' · '+(target==='both'?'Both':s.sheets[target].name)+' · '+hp+' temp HP · '+
          cost+' psi · '+(p.timing==='bonus'?'Bonus action':'Action')+
          (prior?' · Replaces '+titles[prior.spell]+' ('+prior.hp+' temp HP)':'');
        emit(mode,target,cost,label,p.timing,rows=>{
          if(prior)s.buffs=s.buffs.filter(t=>t!==prior);
          for(const t of group){
            check(available(s,t));
            (s.buffs??=[]).push({spell:mode,caster:k,target:t,psi:cost,hp});
          }
          E.effect(rows,'personal.'+mode,target==='both'?k:target,[...new Set([k,...group])],(free?omens.waive(cost,label):label)+'.',
            {id:mode,actor:k,target,amount:free?0:cost,...(free?{tier:cost}:{}),hp,...replacing});
        },replacing);
      }
    }
  }
  // Restore only a missing ordinary slot of exactly the published rank.
  // No inferred Pact Magic, card casting, innate uses or rank exchange.
  if(sheet.learning.disciplines.includes('exp-nomadic-legend')&&(!combat||!s.fight.used)&&
     targets.includes(other)&&sees(other)){
    const ally=s.sheets[other],mode='exp-restore-memory';
    if(['bard','cleric','druid','sorcerer','wizard'].includes(ally.cls)){
      const max=C.profile(ally).maxSlots;
      for(const cost of catalog['exp-nomadic-legend'].costs){
        if(cost>budget||cost>sheet.limit)continue;
        const p=power(sheet,'exp-nomadic-legend',mode,cost),rank=p.info.effect.restoreSlot;
        if(!integer(ally.slots[rank-1],0,max[rank-1]-1))continue;
        const label='Restore Memory · '+ally.name+' · Level '+rank+' slot · '+cost+' psi · Action';
        emit(mode,other,cost,label,p.timing,rows=>{
          ally.slots[rank-1]++;
          C.validate(ally);
          E.effect(rows,'personal.'+mode,other,[k,other],(free?omens.waive(cost,label):label)+'.',{actor:k,target:other,amount:free?0:cost,...(free?{tier:cost}:{}),rank});
        });
      }
    }
  }
  if(!sheet.learning.disciplines.includes(core[0])||combat&&s.fight.used||s.aid)return;
  for(const target of targets){
    const t=s.sheets[target];
    if(s.members[target].drain||t.hp>=C.profile(t).maxHp)continue;
    for(let cost=1;cost<=Math.min(budget,sheet.limit);cost++){
      const mode='mend-wounds',p=power(sheet,core[0],mode,cost),heal=p.info.effect.heal;
      const label='Mend Wounds · '+t.name+' · Action · '+cost+' psi · '+heal.count+'d'+heal.sides+' HP';
      emit(mode,target,cost,label,p.timing,rows=>{
        const rolls=Array.from({length:heal.count},()=>E.die(s,heal.sides));
        const healed=Math.min(C.profile(t).maxHp-t.hp,rolls.reduce((n,x)=>n+x,0));
        t.hp+=healed;
        C.validate(t);
        E.effect(rows,'personal.'+mode,target,[...new Set([k,target])],(free?omens.waive(cost,label):label)+' · '+healed+' HP restored.',
          {actor:k,id:mode,target,amount:free?0:cost,...(free?{tier:cost}:{}),rolls,healed});
      });
    }
  }
}
function recovery(C,s,timing,cost,mode,target){
  const a=s.sheets[s.actor];
  return cost>0&&a.level>=2&&timing==='action'&&!s.fight?.bonus&&!s.aid&&
    !s.members[s.actor].drain&&a.hp+(mode==='mend-wounds'&&target===s.actor?cost:0)<C.profile(a).maxHp;
}
function spend(C,E,s,rows,cost,heal,chaos){
  const a=s.sheets[s.actor];
  const payment=pool.price(a.level,a.resources.psi,cost,a);
  if(heal)check(recovery(C,s,'action',cost));
  expansion.field(E,s,rows,cost,chaos);
  a.resources.psi=payment.after;
  pool.report(E,rows,s.actor,payment);
  require('./n61-resonance.cjs').spend(a,s.members[s.actor],cost);
  if(heal){
    const n=Math.min(C.profile(a).maxHp-a.hp,cost);
    a.hp+=n;
    E.effect(rows,'personal.mystical-recovery',s.actor,[s.actor],'Mystical Recovery · '+n+' HP restored.',
      {actor:s.actor,healed:n});
  }
  C.validate(a);
}
function collect(C,E,s,emit,adjacent){
  const k=s.actor;
  beacons(profile(C,s.sheets[k]),s,k,(choice,_timing,label)=>{
    emit('ability',{id:'beacon',target:k,cost:0,...choice},label,'ability',{run(rows){
      applyBeacon(E,s,k,choice,rows);
      E.tick(s,6,rows);
    }});
  });
  omens.house(C,E,s,adjacent,(id,cost,timing,label,params,run)=>{
    emit('ability',{id,target:s.actor,cost,...params},label,'ability',{run(rows){
      if(cost)spend(C,E,s,rows,cost,false);
      run(rows);
      if(timing!=='free')E.tick(s,6,rows);
    }});
  });
  const control=expansion.control(s.sheets[s.actor],1);
  require('./n75-focus.cjs').field(C,E,s,emit);
  if(!control)return;
  const prefix=control.chaos?'Inert · ':'';
  const aura=require('./n109-aura.cjs');
  aura.collect(C,E,s,adjacent,(target,label,replacing,apply)=>{
    emit('ability',{id:aura.id,target,cost:aura.cost,replacing,...control},prefix+label,'ability',{run(rows){
      spend(C,E,s,rows,aura.cost,false,control.chaos);apply(rows);E.tick(s,6,rows);
    }});
  });
  support(C,E,s,adjacent,false,(id,target,cost,label,timing,apply,replacing={})=>{
    const recover=recovery(C,s,timing,cost,id,target);
    for(const heal of recover?[false,true]:[false]){
      const text=label+(heal?' · Recover up to '+cost+' HP · Bonus action':'');
      emit('ability',{id,target,cost,...replacing,...control,...(heal?{recover:true}:{})},prefix+text,'ability',{run(rows){
        spend(C,E,s,rows,cost,heal,control.chaos);apply(rows);E.tick(s,6,rows);
      }});
    }
  });
}
module.exports={starter,party,choices,profile,power,collect,support,recovery,spend,titles,knockdown,lightStep,beacons,applyBeacon};

// Expansion, Immortal / Soul Reaper. Both fight writers own their dice and
// commit the same paid melee effect. A refund cannot fund the initial offer.
const souleater={mode:'exp-souleater',cost:5,count:13,sides:4,type:'necrotic',reach:5};
function soulActions({sheet,budget,range,hp,max,name,ward,harvest,melee}){
  if(!sheet.learning.disciplines.includes('exp-soul-reaper')||
     !integer(hp,1,max)||!integer(range,1,60))return;
  const available=Math.min(sheet.limit,budget),sides=hp*2<=max?12:8;
  if(harvest)for(let cost=1;cost<=available;cost++)harvest(cost,sides);
  const {mode,cost,count,sides:die,type,reach}=souleater;
  if(available<cost||range>reach||!melee)return;
  const label='Souleater · '+name+' · Melee · '+count+'d'+die+' '+type+' · '+cost+
    ' psi · Action · Refunded on kill'+(ward?' · Ends Sanctuary':'');
  melee(mode,cost,label,souleater);
}
function soulRefund(cmd,before,after){
  return cmd.mode===souleater.mode&&cmd.cost===souleater.cost&&before>0&&after===0?cmd.cost:0;
}
function reportRefund(E,rows,k,amount,remaining){
  if(amount)E.effect(rows,'mystic.refund',k,[k],'Souleater · '+amount+' psi refunded · '+remaining+' remaining.',
    {actor:k,amount,remaining});
}
Object.assign(module.exports,{soulActions,soulRefund,reportRefund});

// The original House table had no entries for other campaigns. Preserve
// that outcome only for an unmarked historical roll. Mark the command
// when its actual save differs, never when browsing or canceling.
const conCommands=new WeakMap();
function trackCon(s,cmd){
  if(cmd===undefined){conCommands.delete(s);priorTargets.delete(s)}
  else conCommands.set(s,cmd);
}
function rosterCon(s,prior,current){
  const cmd=conCommands.get(s);
  if(cmd===null)return prior;
  check(Number.isSafeInteger(current));
  if(cmd&&prior!==current)cmd.rosterCon=1;
  return current;
}
Object.assign(module.exports,{trackCon,rosterCon});

// Historical room choices used the lead profile for a whole mixed group.
// Keep that selection local to a reader-created state, outside the save.
const priorTargets=new WeakSet();
function previousTargets(s){priorTargets.add(s);return s}
function individual(s){return !priorTargets.has(s)}
function mixed(s){
  const f=s.fight;
  if(!f||f.board||s.sheets[s.actor]?.cls!=='mystic')return false;
  return !!f.groups?.length||!!f.profiles?.some(p=>p.ac!==f.profiles[0].ac||p.dex!==f.profiles[0].dex||
    p.hp!==f.profiles[0].hp||p.blindImmune!==f.profiles[0].blindImmune);
}
const celestialAttacks=new Set(['exp-energy-drain','exp-repeat-energy-drain','exp-energy-burst-positive',
  'exp-energy-burst-negative','exp-astral-mote','exp-solar-flare']);
function targeting(s,key){return key?.action==='mystic'&&celestialAttacks.has(key.mode)&&mixed(s)}
Object.assign(module.exports,{mixed,targeting,individual,previousTargets});

// Both fight readers supply their own legal targets, dice and resource debits.
// Areas are centered on visible combatants, including the caster.
function celestial({known,limit,action,bonus,round,drain,targets,self,offer,roll,dc,begin,moon,log}){
  const life=known.includes('exp-mastery-of-life-and-death'),stars=known.includes('exp-mastery-of-stars');
  if(!life&&!stars)return;
  const pick=(id,t,cost,name,timing,fn)=>offer('exp-'+id,t.id,cost,name+' · '+t.name+' · '+cost+' psi · '+
    (timing==='action'?'Action':'Bonus action'),timing,fn);
  if(bonus&&limit>=3){
    if(stars)pick('moonlight',self,3,'Moonlight','bonus',r=>{moon();log(r,'Moonlight · Reveal invisible creatures within 30 ft for 10 rounds.')});
    if(life)for(const t of targets)if(t.friend&&t!==self&&t.inRange&&t.hp()>0)
      pick('vitality-transfer',t,3,'Vitality Transfer','bonus',r=>{
        const swap=(a,b)=>Math.max(1,Math.min(a.max,Math.floor(a.max*b.hp()/b.max)));
        const hp=swap(self,t),other=swap(t,self);
        self.set(hp);t.set(other);
        log(r,'Vitality Transfer · '+self.name+' '+hp+' HP · '+t.name+' '+other+' HP');
      });
  }
  if(!action)return;
  for(const t of targets){
    if(!t.inRange)continue;
    if(!t.friend){
      const sap=(n,repeat)=>pick(repeat?'repeat-energy-drain':'energy-drain',t,repeat?0:n,
        (repeat?'Repeat ':'')+'Energy Drain · '+n+'d8 necrotic','action',r=>{
          begin(r);
          if(!repeat)drain.start(n,round+10);
          const saved=t.save('con',dc,r);
          const amount=saved?0:t.damage(roll(n,8),'necrotic',r);
          log(r,'Energy Drain · '+t.name+(saved?' saved':' failed')+' · '+amount+' necrotic');
        });
      const canDrain=life&&t.conReady!==false;
      if(canDrain&&drain.until>round)sap(drain.tier,true);
      for(let n=1;n<=Math.min(5,limit);n++){
        if(canDrain)sap(n,false);
        if(stars&&t.acReady!==false)pick('astral-mote',t,n,'Astral Mote · '+n+'d8 radiant','action',r=>{
          begin(r);
          const hit=t.attack(r);
          if(!hit)return log(r,'Astral Mote · Miss');
          const amount=t.damage(roll(n*hit,8),'radiant',r);
          if(t.hp())t.mark();
          log(r,'Astral Mote · '+t.name+' · '+amount+' radiant · '+(hit===2?'Critical':'Hit'));
        });
      }
    }
    if(limit<5)continue;
    const area=targets.filter(v=>t.near(v));
    function burst(kind){
      const solar=kind==='Solar Flare',positive=kind==='Positive';
      const affected=area.filter(v=>solar||!v.construct);
      if(!affected.length)return;
      if(solar&&affected.some(v=>v.dexReady===false))return;
      if(!solar&&!positive&&affected.some(v=>!v.undead&&v.conReady===false))return;
      const name=solar?kind:'Energy Burst · '+kind;
      pick(solar?'solar-flare':'energy-burst-'+kind.toLowerCase(),t,5,name+' · 10 ft','action',r=>{
        begin(r);
        const damage=roll(6,6),restore=solar?0:roll(4,6);
        for(const v of affected){
          if(!solar&&positive!==!!v.undead){
            const temp=!positive;
            const amount=temp?v.shield(restore):v.heal(restore);
            log(r,name+' · '+v.name+' · '+amount+(temp?' temporary HP':' HP restored'));
            continue;
          }
          const type=solar?'fire':positive?'radiant':'necrotic';
          const saved=!positive&&v.save(solar?'dex':'con',dc,r,solar&&v.sun);
          const raw=damage+(solar&&v.sun?roll(2,6):0);
          const loss=v.damage(saved?Math.floor(raw/2):raw,type,r);
          if(solar&&!saved&&v.hp())v.blind(round+1);
          log(r,name+' · '+v.name+' · '+loss+' '+type+(saved?' · saved':''));
        }
      });
    }
    if(life){burst('Positive');burst('Negative')}
    if(stars)burst('Solar Flare');
  }
}
module.exports.celestial=celestial;
module.exports.absorbFoe=(f,i,n)=>{
  const take=Math.min(f.tempHp?.[i]||0,n);
  if(take)f.tempHp[i]-=take;
  return n-take;
};
