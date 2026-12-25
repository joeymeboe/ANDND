'use strict';
// Host-only whitelist. The full development builder remains separate.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,integer}=require('../rules-expansion/record.cjs');
const M=require('../character-build/mystic/index.cjs');
const base=require('./host-rules.cjs');
const orders=['avatar','faceless','blade'];
const wards=['exp-mantle-of-pride','mantle-of-joy'];
const core=['psionic-restoration','psychic-assault','corrosive-metabolism','exp-nomadic-legend'];
const permit=new Set([...core,...wards,'mastery-of-ice']);
const protection={
  'exp-exaltation':{id:wards[0],name:'Exaltation'},
  'soothing-presence':{id:wards[1],name:'Soothing Presence'},
  'frozen-sanctuary':{id:'mastery-of-ice',name:'Frozen Sanctuary'}
};
const titles=Object.freeze(Object.fromEntries(Object.entries(protection).map(([k,v])=>[k,v.name])));
function starter(C,name='Sage',{order='avatar',discipline=core[0],bonus=wards[0]}={}){
  check(orders.includes(order)&&core.includes(discipline)&&wards.includes(bonus));
  const K=C.house43.creator,d=K.defaults('mystic');
  return K.adjust({...d,name,picks:{...d.picks,'mystic-order':[order],
    'mystic-disciplines':[discipline],'mystic-talents':['energy-beam'],
    'mystic-bonus':order==='avatar'?wards:order==='faceless'?[bonus]:[]}});
}
function party(C,draft){
  C.house43.checkParty(draft);
  const {ally,...hero}=draft;
  for(const d of [hero,ally])if(d.cls==='mystic'){
    const [order]=d.picks['mystic-order'],[discipline]=d.picks['mystic-disciplines'];
    const bonus=d.picks['mystic-bonus']?.[0];
    check(equal(d,starter(C,d.name,{order,discipline,bonus})));
  }
}
function choices(C,s,step){
  const a=s.sheets[s.actor];
  C.house43.checkAdvance(a,step);
  if(a.cls!=='mystic')return;
  const member=s.awards.members[s.actor];
  check(member.level===a.level&&member.queue[0]?.level===step.level&&step.level<=3);
  approvedStep(step);
}
function approvedStep(step){
  const picks=step.picks;
  check(picks['mystic-from']?.[0]==='none');
  if(step.level===3)check(permit.has(picks['mystic-disciplines']?.[0])&&picks['mystic-talents']?.[0]==='mind-thrust');
}
function profile(C,a){
  const p=C.profile(a);
  check(a.cls==='mystic'&&orders.includes(a.subclass)&&p.mystic.pin===M.revision&&
    integer(a.resources.psi,0,p.mystic.maxPsi));
  return {level:a.level,learning:p.mystic.learning,limit:p.mystic.limit,profile:{scores:a.scores}};
}
function power(sheet,id,mode,cost){
  const p=M.powers.preview(sheet,{id,mode,cost});
  check(supported.has(mode??id)&&!p.reasons.length&&!p.concentration&&!p.dependencies.length&&!p.requiresMode&&
    !p.requires.length&&p.info.duration==='instant'&&['action','bonus'].includes(p.timing));
  return p;
}
function validWard(C,row,u,actors){
  const spec=protection[row.spell],a=actors?.[row.caster];
  if(!spec||!a||a.cls!=='mystic'||!['hero','ally'].includes(row.caster)||a.id!==row.caster||
     u.id!==row.target||Object.keys(row).length!==5||!integer(row.psi,1,5)||
     row.spell==='frozen-sanctuary'&&u.id!==a.id)return false;
  try{
    const p=power(profile(C,a),spec.id,row.spell,row.psi);
    return integer(row.hp,1,p.info.effect.temp);
  }catch{return false}
}
const supported=new Set([...Object.keys(protection),'exp-restore-memory','mend-wounds','psionic-blast','corrosive-touch','energy-beam','mind-thrust']);
function status(row){
  for(const power of row.profile.mystic.powers){
    const modes=[...power.supported,...power.held];
    power.supported=modes.filter(x=>supported.has(x));
    power.held=modes.filter(x=>!supported.has(x));
  }
  return row;
}
function restrict(f,keys){
  f.options=Object.fromEntries(Object.entries(f.options).filter(([k])=>keys.includes(k))
    .map(([k,n])=>[k,n.replace(' · held',' · conditional')]));
  check(Object.keys(f.options).length>=f.count);
}
function binding(){
  const parent=base.binding();
  return Object.freeze({...parent,titles,validWard,
    decorate(...args){return status(parent.decorate(...args))},
    extend(row,step,preparedAt){
      approvedStep(step);
      return status(parent.extend(row,step,preparedAt));
    },
    collect(d,actor,origin){
      // Normalize editor defaults. The native creator still compares the
      // submitted keys and values exactly, before recording a build.
      const picks={...d.picks};
      const allowed={'mystic-order':orders,'mystic-disciplines':core,
        'mystic-talents':['energy-beam'],'mystic-bonus':wards};
      for(const [k,list] of Object.entries(allowed)){
        const v=picks[k]?.[0];
        picks[k]=[list.includes(v)?v:list[0]];
      }
      if(picks['mystic-order'][0]==='avatar')picks['mystic-bonus']=[...wards];
      const r=parent.collect({...d,picks},actor,origin);
      for(const f of r.training.fields)if(Object.hasOwn(allowed,f.id))restrict(f,allowed[f.id]);
      return r;
    },
    options(a,level,picks){
      const r=parent.options(a,level,picks);
      for(const f of r.fields){
        if(f.id==='mystic-from')f.options={none:f.options.none};
        if(f.id==='mystic-talents'||f.id==='mystic-disciplines'){
          restrict(f,f.id==='mystic-talents'?['mind-thrust']:[...permit]);
          if(f.id==='mystic-talents')f.options['mind-thrust']='Mind Thrust · requires a verified INT save';
          if(!Object.hasOwn(f.options,r.picks[f.id][0]))r.picks[f.id]=[Object.keys(f.options)[0]];
        }
      }
      check(r.picks['mystic-from']?.[0]==='none');
      return r;
    }
  });
}
function clear(s,k){
  const a=s.sheets[k],m=s.members[k];
  return m?.status==='alive'&&a.hp>0&&!a.dead&&!m.emerged&&!m.fallen;
}
function available(s,k){
  const a=s.sheets[k];
  return clear(s,k)&&!a.cardTemp&&!a.pugilist?.tempHp&&!s.buffs?.some(t=>t.target===k&&t.hp);
}
function support(C,E,s,adjacent,combat,emit){
  const k=s.actor,a=s.sheets[k],other=k==='hero'?'ally':'hero';
  if(!a?.resources?.psi||a.cls!=='mystic'||!clear(s,k))return;
  const sheet=profile(C,a),targets=[k];
  if(clear(s,other)&&(!combat||s.fight.party.includes(other))&&adjacent(s,k,other))targets.push(other);
  const visible=E.canSee(s,k);
  for(const [mode,{id,name}] of Object.entries(protection)){
    if(!sheet.learning.disciplines.includes(id)||mode==='soothing-presence'&&!visible)continue;
    const possible=targets.filter(t=>available(s,t)&&(t===k||mode!=='frozen-sanctuary'&&visible));
    const groups=possible.map(t=>[t]);
    if(mode==='soothing-presence'&&possible.length===2)groups.push(possible);
    for(let cost=1;cost<=Math.min(a.resources.psi,sheet.limit);cost++){
      if(mode==='frozen-sanctuary'&&cost!==3)continue;
      const p=power(sheet,id,mode,cost),hp=p.info.effect.temp;
      if(combat&&(p.timing==='bonus'?s.fight.bonus:s.fight.used))continue;
      for(const group of groups){
        const target=group.length===2?'both':group[0];
        const label=name+' · '+(target==='both'?'Both':s.sheets[target].name)+' · '+hp+' temp HP · '+
          cost+' psi · '+(p.timing==='bonus'?'Bonus action':'Action');
        emit(mode,target,cost,label,p.timing,rows=>{
          for(const t of group){
            check(available(s,t));
            (s.buffs??=[]).push({spell:mode,caster:k,target:t,psi:cost,hp});
          }
          E.effect(rows,'personal.'+mode,target==='both'?k:target,[...new Set([k,...group])],label+'.',
            {id:mode,actor:k,target,amount:cost,hp});
        });
      }
    }
  }
  // Restore only a missing ordinary slot of exactly the published rank.
  // No inferred Pact Magic, card casting, innate uses or rank exchange.
  if(sheet.learning.disciplines.includes('exp-nomadic-legend')&&(!combat||!s.fight.used)&&
     targets.includes(other)&&visible){
    const ally=s.sheets[other],mode='exp-restore-memory';
    if(['bard','cleric','druid','sorcerer','wizard'].includes(ally.cls)){
      const max=C.profile(ally).maxSlots;
      for(const cost of [2,3,5]){
        if(cost>a.resources.psi||cost>sheet.limit)continue;
        const p=power(sheet,'exp-nomadic-legend',mode,cost),rank=p.info.effect.restoreSlot;
        if(!integer(ally.slots[rank-1],0,max[rank-1]-1))continue;
        const label='Restore Memory · '+ally.name+' · Level '+rank+' slot · '+cost+' psi · Action';
        emit(mode,other,cost,label,p.timing,rows=>{
          ally.slots[rank-1]++;
          C.validate(ally);
          E.effect(rows,'personal.'+mode,other,[k,other],label+'.',{actor:k,target:other,amount:cost,rank});
        });
      }
    }
  }
  if(!sheet.learning.disciplines.includes(core[0])||combat&&s.fight.used||s.aid)return;
  for(const target of targets){
    const t=s.sheets[target];
    if(s.members[target].drain||t.hp>=C.profile(t).maxHp)continue;
    for(let cost=1;cost<=Math.min(a.resources.psi,sheet.limit);cost++){
      const mode='mend-wounds',p=power(sheet,core[0],mode,cost),heal=p.info.effect.heal;
      const label='Mend Wounds · '+t.name+' · Action · '+cost+' psi · '+heal.count+'d'+heal.sides+' HP';
      emit(mode,target,cost,label,p.timing,rows=>{
        const rolls=Array.from({length:heal.count},()=>E.die(s,heal.sides));
        const healed=Math.min(C.profile(t).maxHp-t.hp,rolls.reduce((n,x)=>n+x,0));
        t.hp+=healed;
        C.validate(t);
        E.effect(rows,'personal.'+mode,target,[...new Set([k,target])],label+' · '+healed+' HP restored.',
          {actor:k,id:mode,target,amount:cost,rolls,healed});
      });
    }
  }
}
function recovery(C,s,timing,cost){
  const a=s.sheets[s.actor];
  return cost>0&&a.level>=2&&timing==='action'&&!s.fight?.bonus&&!s.aid&&
    !s.members[s.actor].drain&&a.hp<C.profile(a).maxHp;
}
function spend(C,E,s,rows,cost,heal){
  const a=s.sheets[s.actor];
  check(integer(cost,0,a.resources.psi));
  a.resources.psi-=cost;
  if(heal){
    check(recovery(C,s,'action',cost));
    const n=Math.min(C.profile(a).maxHp-a.hp,cost);
    a.hp+=n;
    E.effect(rows,'personal.mystical-recovery',s.actor,[s.actor],'Mystical Recovery · '+n+' HP restored.',
      {actor:s.actor,healed:n});
  }
  C.validate(a);
}
function collect(C,E,s,emit,adjacent){
  support(C,E,s,adjacent,false,(id,target,cost,label,timing,apply)=>{
    const recover=!(id==='mend-wounds'&&target===s.actor)&&recovery(C,s,timing,cost);
    for(const heal of recover?[false,true]:[false]){
      const text=label+(heal?' · Recover up to '+cost+' HP · Bonus action':'');
      emit('ability',{id,target,cost,...(heal?{recover:true}:{})},text,'ability',{run(rows){
        spend(C,E,s,rows,cost,heal);apply(rows);E.tick(s,6,rows);
      }});
    }
  });
}
module.exports={starter,party,choices,binding,profile,power,collect,support,recovery,spend,titles};
