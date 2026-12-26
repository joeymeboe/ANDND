'use strict';
const omens=require('./n134-omens.cjs');
const expansion=require('./n127-orders.cjs');
// Local room battle only. The native reader regenerates every command,
// owns turn and target identities and decides the encounter outcome.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,integer}=require('../rules-expansion/record.cjs');

const rules=require('./powers-rules.cjs');
const stacks=require('./n61-resonance.cjs');
// A new positive-HP turn can refresh the same pool. Never overwrite
// another source or add two shields together without a replacement choice.
function turn(C,E,s,k,rows){
  const a=s.sheets[k];
  if(a.cls!=='mystic'||a.subclass!=='immortal'||!integer(a.level,3,5)||a.dead||!a.hp||
     s.members[k].status!=='alive'||s.fight.board)return;
  const spell='psionic-resilience',hp=C.profile(a).mods.int;
  const prior=s.buffs?.find(x=>x.target===k&&x.hp>0);
  if(hp<=0||prior&&(prior.spell!==spell||prior.hp>=hp))return;
  if(prior)prior.hp=hp;
  else (s.buffs??=[]).push({spell,caster:k,target:k,hp});
  E.effect(rows,'personal.'+spell,k,[k],'Psionic Resilience · '+hp+' temporary HP.',{actor:k,hp});
}
const turns=require('../encounter-turns.cjs');
const unified=require('../unified-combat.cjs');
// 2014 House roster. Never infer a missing save from another stat.
const charisma={ambush:-3,armor:-5,broom:-5,children:3,copy:-1,mound:-3,pack:-2,parents:-1,rats:-4,shadows:-1,spirit:0,swarm:-5};
const constitution={ambush:0,armor:1,broom:0,children:0,copy:2,mound:3,pack:0,parents:0,rats:-1,shadows:1,spirit:0,swarm:0};
function conSave(f,foe,i){
  // Match field-casting.cjs. A supplied save outranks the standard ability
  // modifier. House encounters have a separate table keyed by group.
  const target=unified.profile(f,foe,i),score=target.scores?.con;
  return target.conSave??(integer(score,1,30)?Math.floor((score-10)/2):constitution[unified.group(f,i)?.id??f.id]);
}
function future(C,E,s,target){
  const f=s.fight;
  if(f.board||f.effects[target].twist)return;
  for(const k of f.party){
    const a=s.sheets[k],e=f.effects[k];
    if(a.cls!=='mystic'||!a.hp||a.dead||e.reacted||e.frozen||e.surprised||e.lethargic||
       a.resources.psi<3||!turns.sees(s,k,target)||s.members[k].status!=='alive')continue;
    const sheet=rules.profile(C,a);
    if(sheet.limit<3||!sheet.learning.disciplines.includes('exp-mastery-of-time'))continue;
    if(target!==k&&(!f.field||!integer(turns.partyFeet(s,k,target),1,60)))continue;
    return k;
  }
}
function react(C,E,s,rows){
  const k=s.actor;
  rules.spend(C,E,s,rows,3,false,expansion.control(s.sheets[k],3)?.chaos);
  s.fight.effects[k].reacted=true;
  E.effect(rows,'mystic.future',k,s.fight.party,'Future Sight · Disadvantage on the incoming attack.');
}
function plans(api,s,foe){
  const {C,E,feet,zone,foeName}=api,f=s.fight,k=s.actor,a=s.sheets[k],m=s.members[k];
  if(a?.cls!=='mystic'||!f||f.board||f.reaction||s.pending||f.order?.[f.index]!==k||
     !f.party.includes(k)||!a.hp||a.dead||m.status!=='alive'||m.emerged||m.fallen||
     s.ending||s.withdrawn||!f.hp.some(n=>n>0)||f.effects[k].frozen||
     f.effects[k].grab&&foe.special==='engulf'||
     f.effects[k].surprised||m.place!==f.place)return [];
  const out=[],sheet=rules.profile(C,a),free=omens.turns(s,k)>0,budget=free?sheet.limit:a.resources.psi;
  function add(mode,key,cost,label,timing,run,params={}){
    if(free&&cost&&!params.fate){
      params={...params,tier:cost,waiver:'archwizard'};
      label=omens.waive(cost,label);
      cost=0;
    }
    const control=expansion.control(a,cost);
    if(!control)return;
    if(control.chaos){params={...params,...control};label='Inert · '+label}
    const reserve=!params.attune&&rules.recovery(C,s,timing,cost,mode,key);
    for(const recover of reserve?[false,true]:[false]){
      const cmd={action:'mystic',mode,key,cost,...params,...(recover?{recover:true}:{})};
      out.push({cmd,label:label+(recover?' · Recover up to '+cost+' HP · Bonus action':''),
        perform(rows){
          // A conditional Wu Jen activation reserves enough for the
          // maximum before any dice. Its hit resolver settles once.
          if(cmd.attune){
            check(a.subclass==='wu-jen'&&integer(a.level,3,5)&&!recover&&!free&&cost>0);
            require('./n109-pools.cjs').price(a.level,a.resources.psi,cost+1,a);
          }else rules.spend(C,E,s,rows,cost,recover,cmd.chaos);
          if(timing==='bonus'||recover)f.bonus=true;
          if(timing==='action')f.used=true;
          run(rows);
        }});
    }
  }
  function adjacent(state,actor,other){
    if(state.fight?.field)return require('../session-restoration43.cjs').touch(state,actor,other,zone);
    const v=state.members[other];
    if(v.place!==m.place||!m.position||!v.position||m.position[0]!==v.position[0]||
       Math.abs(m.position[1]-v.position[1])+Math.abs(m.position[2]-v.position[2])!==1)return false;
    const g=zone(m.place);
    const edge=(x,y)=>g?.status==='measured'&&g.cells.some(c=>!c.solid&&equal(c.at,x)&&c.neighbors.some(p=>equal(p,y)));
    return edge(m.position,v.position)&&edge(v.position,m.position);
  }
  omens.house(C,E,s,adjacent,(mode,cost,timing,label,params,run)=>
    add(mode,k,cost,label,timing,run,params),true);
  const focus=require('./n75-focus.cjs');
  focus.room(C,E,s,zone,add);
  const aura=require('./n109-aura.cjs');
  aura.collect(C,E,s,adjacent,(target,label,replacing,apply)=>
    add(aura.id,target,aura.cost,label,'bonus',apply,{replacing}));
  rules.support(C,E,s,adjacent,true,add);
  // UA Mystic 3 p.23. Reuse native touch geometry and living room effects.
  if(!f.used&&sheet.learning.disciplines.includes('psionic-restoration')&&sheet.limit>=3&&budget>=3){
    const {touch}=require('../session-restoration43.cjs');
    for(const t of f.party){
      const other=s.members[t],status=f.effects[t];
      if(!status||other.status!=='alive'||other.place!==f.place||other.emerged||other.fallen||
        !s.sheets[t].hp||s.sheets[t].dead||!touch(s,k,t,zone))continue;
      const conditions=[];
      if(status.poisoned===true)conditions.push('poisoned');
      if(Number.isInteger(status.frozen)&&status.frozen>0)conditions.push('paralyzed');
      for(const condition of conditions){
        const name=condition==='poisoned'?'poisoning':'paralysis';
        const label='Restore Health · '+s.sheets[t].name+' · End '+name+' · 3 psi · Action';
        add('restore-health',t,3,label,'action',rows=>{
          if(condition==='poisoned')status.poisoned=false;
          else status.frozen=0;
          E.effect(rows,'mystic.restore-health',t,t===k?[k]:[k,t],
            'Restore Health ends '+name+' for '+s.sheets[t].name+'.',{actor:k,target:t,condition,cost:free?0:3,...(free?{tier:3}:{})});
        },{condition});
      }
    }
  }
  const resonance=stacks.current(a,m);
  const self=f.effects[k],u=C.profile(a);
  if(a.subclass==='ascetic'&&a.kit==='unarmored'&&!u.shield&&
     u.mystic.features.includes('exp-psionic-fists')&&sheet.learning.disciplines.includes('brute-force')&&
     Number.isInteger(foe.ac)&&Array.isArray(foe.resist)&&Array.isArray(foe.immune)&&turns.sees(s,k)){
    const bonus=f.used&&self.fists&&!f.bonus;
    if(!f.used||bonus)for(const [i,hp] of f.hp.entries()){
      if(!integer(hp,1,foe.hp)||feet(s,i,zone)!==5)continue;
      for(const type of ['bludgeoning','force','psychic']){
        const label='Psionic Fists · '+foeName(f,foe,i)+' · 1d'+stacks.die(a)+' '+type+
          (resonance?' + '+resonance+' Resonance · Heal up to '+resonance+' HP':'')+(self.brute?' + '+self.brute+'d6':'')+(bonus?' · Bonus action':' · Action')+
          (api.ward(s,k)?' · Ends Sanctuary':'');
        add('exp-psionic-fists',i,0,label,bonus?'bonus':'action',rows=>{
          if(!bonus)self.fists=true;
          api.fist(s,foe,i,type,rows);
        },{element:type,...(bonus?{follow:true}:{})});
      }
    }
    if(!f.used&&!f.bonus&&!self.brute)
      for(let cost=1;cost<=Math.min(sheet.limit,a.resources.psi);cost++)
        add('brute-strike',k,cost,'Brute Strike · Next melee hit this turn +'+cost+'d6 · '+cost+' psi · Bonus action',
          'bonus',rows=>{
            self.brute=cost;
            E.effect(rows,'mystic.brute',k,[k],'Brute Strike · +'+cost+'d6 on your next melee hit this turn.',{actor:k,cost});
          });
  }
  const known=sheet.learning,limit=Math.min(3,sheet.limit,budget);
  if(!f.bonus)rules.beacons(sheet,s,k,(choice,timing,label)=>
    add('beacon',k,0,label,timing,rows=>rules.applyBeacon(E,s,k,choice,rows),choice));
  if(known.talents.includes('light-step')&&f.field&&f.turns&&!f.bonus&&!f.turns.lightStep&&turns.speed(s,k)>0){
    const {bonus,timing,label}=rules.lightStep(sheet,a.name);
    add('light-step',k,0,label,timing,rows=>{
      const before=turns.speed(s,k),t=f.turns;
      t.lightStep=bonus;
      const now=turns.speed(s,k);
      if(t.lightDashes)t.extra=(t.extra||0)+t.lightDashes*(now-before);
      delete t.lightDashes;
      E.effect(rows,'mystic.light-step',k,f.party,'Light Step · '+a.name+' · '+now+' ft speed this turn.',
        {actor:k,speed:now,remaining:turns.remaining(s,k)});
    });
  }
  const time=known.disciplines.includes('exp-mastery-of-time'),soul=known.disciplines.includes('exp-soul-reaper');
  const say=(rows,line,data)=>E.effect(rows,'mystic.time-soul',k,f.party,line,data);
  function grip(t,name,save){
    if(f.bonus||limit<3||!f.field||!turns.pull(s,foe,t))return;
    add('exp-soul-grip',t,3,'Soul Grip · '+name+' · Pull up to 10 ft · 3 psi · Bonus action','bonus',rows=>{
      const enemy=Number.isInteger(t);
      if(enemy)api.endSanctuary(s,k,rows);
      const face=enemy?E.die(s):0,total=enemy?face+save:0,saved=enemy&&total>=sheet.dc;
      const moved=saved?0:turns.pull(s,foe,t,true);
      say(rows,'Soul Grip · '+name+(enemy?' · CHA '+total+' vs DC '+sheet.dc:'')+(saved?' · Saved':' · Pulled '+moved+' ft'),{face,total,saved,moved});
    });
  }
  if(!f.bonus&&(time||soul))for(const t of f.party){
    const e=f.effects[t],name=s.sheets[t].name;
    if(!s.sheets[t].hp||s.members[t].status!=='alive'||t!==k&&(!turns.sees(s,k,t)||!(f.field?integer(turns.partyFeet(s,k,t),1,60):adjacent(s,k,t))))continue;
    if(soul&&t!==k)grip(t,name);
    if(!time)continue;
    if(limit>=1&&!e.borrowed&&!e.lethargic&&!f.effects[k].debt)
      add('exp-borrowed-time',t,1,'Borrowed Time · '+name+' · Haste 1 turn, skip your next turn · 1 psi · Bonus action','bonus',rows=>{
        e.borrowed=true;e.extraTime=true;f.effects[k].debt=true;
        if(t===k&&f.used){f.used=false;delete e.extraTime}
        say(rows,'Borrowed Time · '+name+' gains Haste for one turn.',{target:t});
      });
    if(limit>=3&&!e.twist&&!e.twistImmune)
      add('exp-twist-of-fate',t,3,'Twist of Fate · '+name+' · 3 psi · Bonus action','bonus',rows=>{
        e.twist=true;say(rows,'Twist of Fate · '+name+' gains save advantage and evasion. Attacks against them have disadvantage.',{target:t});
      });
  }
  if(!turns.sees(s,k)||!integer(foe.hp,1,1000000)||!Array.isArray(foe.resist)||!Array.isArray(foe.immune))return out;
  if(known.disciplines.some(id=>['exp-mastery-of-stars','exp-mastery-of-life-and-death'].includes(id))){
    const targets=[],roll=(n,d)=>Array.from({length:n},()=>E.die(s,d)).reduce((a,b)=>a+b,0);
    const log=(r,line)=>E.effect(r,'mystic.celestial.'+r.length,k,f.party,line);
    const near=at=>v=>!at||!v.at?v.id===k:at[0]===v.at[0]&&Math.max(Math.abs(at[1]-v.at[1]),Math.abs(at[2]-v.at[2]))<=2;
    for(const id of f.party){
      const peer=s.sheets[id],member=s.members[id],at=member.position;
      if(member.status!=='alive'||peer.dead||member.emerged||member.fallen)continue;
      const max=C.profile(peer).maxHp-(member.drain||0),e=f.effects[id];
      targets.push({id,at,near:near(at),name:peer.name,friend:true,max,hp:()=>peer.hp,set:n=>peer.hp=n,
        inRange:id===k||turns.sees(s,k,id)&&(f.field?integer(turns.partyFeet(s,k,id),1,60):adjacent(s,k,id)),
        heal(n){const gain=Math.min(n,max-peer.hp);if(!peer.hp&&gain){e.pass=e.fail=0;e.stable=false}peer.hp+=gain;return gain},
        save:(stat,dc,rows)=>!!peer.hp&&E.test(s,id,stat,dc,{save:true,rows}).success,
        damage:(n,type,r)=>api.hurt(s,id,n,type,r),blind:until=>e.solarBlind=until});
    }
    const individual=rules.individual(s)&&rules.mixed(s);
    // Mine bindings use animated armor and Small animated objects. Resolve
    // the registered role by index, never by its display name or by flight.
    const roster=individual&&f.profiles&&require('../shared-world/index.cjs').catalog()?.encounters[f.id]?.roster;
    for(const [i,hp] of f.hp.entries()){
      if(!hp)continue;
      const at=f.origins?.[i],range=feet(s,i,zone),con=conSave(f,foe,i);
      const profile=individual?unified.profile(f,foe,i):foe;
      const group=individual?(unified.group(f,i)?.id??f.id):f.id;
      const role=roster?.[i]?.cls;
      const construct=['armor','broom'].includes(group)||role==='armor'||role==='tool'&&roster[i].flying;
      targets.push({id:i,at,near:near(at),name:foeName(f,foe,i),hp:()=>f.hp[i],inRange:turns.sees(s,k,i)&&integer(range,1,60),
        conReady:Number.isSafeInteger(con),dexReady:Number.isSafeInteger(profile.dex),acReady:Number.isSafeInteger(profile.ac),
        construct,undead:['children','pack','parents','shadows','spirit'].includes(group),
        sun:['spirit','shadows'].includes(group),
        shield(n){const pool=f.tempHp??={};return pool[i]=Math.max(pool[i]||0,n)},
        heal(n){const gain=Math.min(n,profile.hp-f.hp[i]);f.hp[i]+=gain;return gain},
        blind(until){if(!(individual&&profile.blindImmune)&&!['armor','broom','mound','swarm','rats'].includes(group))(f.solarBlind??={})[i]=until},
        mark(){(f.mote??={})[i]=true},
        save(stat,dc,r,dis){
          const face=dis?Math.min(E.die(s),E.die(s)):E.die(s);
          const total=face+(stat==='dex'?profile.dex:rules.rosterCon(s,constitution[f.id],con));
          log(r,foeName(f,foe,i)+' · '+stat.toUpperCase()+' '+total+' vs DC '+dc);
          return total>=dc;
        },
        attack(r){
          const adv=f.mote?.[i]||f.solarBlind?.[i]>f.round,dis=f.field&&turns.disadvantaged(s,k,i,null);
          if(f.mote)delete f.mote[i];
          let face=E.die(s);
          if(!!adv!==!!dis)face=(adv?Math.max:Math.min)(face,E.die(s));
          const total=face+sheet.dc-8;
          log(r,'Astral Mote · Attack '+face+' + '+(sheet.dc-8)+' = '+total);
          return face===20?2:face!==1&&total>=profile.ac+(f.field?turns.cover(s,k,i):0)?1:0;
        },
        damage(n,type,r){
          if(profile.immune.includes(type))return 0;
          if(profile.resist.includes(type))n=Math.floor(n/2);
          if(profile.vulnerable?.includes(type))n*=2;
          n=Math.min(f.hp[i],rules.absorbFoe(f,i,n));f.hp[i]-=n;
          if(n)api.fallenFoe(s,f,i,k,r);
          return n;
        }});
    }
    const caster=targets.find(t=>t.id===k);
    if(caster)rules.celestial({known:known.disciplines,limit:Math.min(sheet.limit,budget),action:!f.used,bonus:!f.bonus,
      round:f.round,dc:sheet.dc,roll,log,targets,self:caster,offer:add,begin:r=>api.endSanctuary(s,k,r),
      drain:{...self.energyDrain,start(tier,until){api.focus.endFocus(s,k);self.energyDrain={tier,until}}},
      moon(){self.moonlight=f.round+10}});
  }
  if(soul)for(let i=0;i<f.hp.length;i++){
    if(!f.hp[i]||self.charmedBy===i||!turns.sees(s,k,i))continue;
    const range=feet(s,i,zone),target=turns.observer(f,foe,i);
    if(!integer(range,1,60)||!Array.isArray(target.immune)||!Array.isArray(target.resist))continue;
    const name=foeName(f,target,i),save=target.chaSave??charisma[unified.group(f,i)?.id??f.id];
    if(Number.isInteger(save))grip(i,name,save);
    if(f.used)continue;
    const nearby=Number.isInteger(target.ac)&&!(f.field&&require('../field-effects.cjs').focused(s,'Levitation')?.target===k);
    rules.soulActions({sheet,budget,range,hp:f.hp[i],max:target.hp,name,ward:api.ward(s,k),
      harvest:Number.isInteger(save)&&((n,sides)=>{
        // Preserve the wording of existing prices. It is part of a saved offer ID.
        add('exp-soul-harvest',i,n,'Soul Harvest · '+name+' · '+n+'d'+sides+' necrotic · '+n+' psi · Action','action',rows=>{
          api.endSanctuary(s,k,rows);
          const face=E.die(s),total=face+save,saved=total>=sheet.dc;
          const dice=Array.from({length:n},()=>E.die(s,sides));
          let amount=dice.reduce((a,b)=>a+b,0);
          if(saved)amount=Math.floor(amount/2);
          if(target.resist.includes('necrotic'))amount=Math.floor(amount/2);
          if(target.vulnerable?.includes('necrotic'))amount*=2;
          if(target.immune.includes('necrotic'))amount=0;
          amount=Math.min(rules.absorbFoe(f,i,amount),f.hp[i]);f.hp[i]-=amount;
          say(rows,'Soul Harvest · '+name+' · CHA '+total+' vs DC '+sheet.dc+(saved?' saved':' failed')+' · '+dice.join('+')+' → '+amount+' necrotic',{face,total,saved,dice,amount});
          if(amount)api.fallenFoe(s,f,i,k,rows);
        });
      }),
      melee:nearby&&((mode,cost,label,recipe)=>add(mode,i,cost,label,'action',rows=>{
        const before=f.hp[i];
        api.melee(s,foe,i,recipe,rows);
        const refund=rules.soulRefund({mode,cost},before,f.hp[i]);
        a.resources.psi+=refund;
        rules.reportRefund(E,rows,k,refund,a.resources.psi);
      }))
    });
  }
  if(f.used)return out;
  const baseProfile=foe;
  for(let i=0;i<f.hp.length;i++){
    const foe=f.field?.unified?turns.observer(f,baseProfile,i):baseProfile;
    if(!integer(f.hp[i],1,foe.hp))continue;
    const range=feet(s,i,zone);
    if(!range)continue;
    const target=foeName(f,foe,i);
    function offer(id,mode,cost,type){
      const p=rules.power(sheet,id,mode,cost),{target:spec,effect,dc,name}=p.info;
      const maximum=spec.range==='reach'?5:spec.range;
      if(!integer(maximum,1,120)||!integer(range,1,maximum))return;
      const ability=effect.save;
      // House records use dex for the native Dex save. No implied INT
      // modifier when only an ability score (or no score) exists.
      const saveMod=ability==='dex'?foe.dex:ability==='con'?conSave(f,baseProfile,i):foe.intSave;
      if(ability&&!Number.isSafeInteger(saveMod))return;
      const damageType=type??effect.damage.type;
      const knock=effect.prone?rules.knockdown(foe):false;
      if(effect.prone&&(knock===undefined||self.charmedBy===i||!turns.sees(s,k,i)))return;
      const boost=focus.extra(focus.active(s,k),damageType,mode===null);
      const text=name+' · '+target+' · '+effect.damage.count+'d'+effect.damage.sides+(boost?' + '+boost:'')+' '+damageType+
        (knock&&!foe.immune.includes(damageType)&&!f.prone?.[i]?' · Prone on damage':'')+
        (ability?' · '+ability.toUpperCase()+' save':'')+' · '+cost+' psi · Action'+
        (api.ward(s,k)?' · Ends Sanctuary':'');
      const allowed=a.subclass==='wu-jen'&&integer(a.level,3,5)&&cost>0&&cost<Math.min(a.resources.psi,sheet.limit);
      for(const attune of allowed?[false,true]:[false]){
        const shown=text+(attune?' · +1 psi if resisted to bypass resistance':'');
        add(mode??id,i,cost,shown,p.timing,rows=>{
        api.endSanctuary(s,k,rows);
        const before=f.hp[i];
        // Only the reviewed immediate damage and optional save subset.
        const rolls=[];
        function die(n){const face=E.die(s,n);rolls.push(face);return face}
        const saved=!!ability&&die(20)+saveMod>=dc;
        let amount=0,extra=0;
        if(!saved||effect.onSave==='half'){
          for(let j=0;j<effect.damage.count;j++)amount+=expansion.luck(a,die(effect.damage.sides));
          amount+=boost;
          if(saved)amount=Math.floor(amount/2);
          if(foe.resist.includes(damageType)){
            if(attune&&amount>0&&!foe.immune.includes(damageType)){
              extra=1;
            }else amount=Math.floor(amount/2);
          }
          if(foe.immune.includes(damageType))amount=0;
          if(foe.vulnerable?.includes(damageType))amount*=2;
        }
        if(attune)rules.spend(C,E,s,rows,cost+extra,false);
        const falls=knock&&amount>0&&!f.prone?.[i];
        amount=Math.min(before,rules.absorbFoe(f,i,amount));
        f.hp[i]=before-amount;
        if(falls&&f.hp[i])(f.prone??={})[i]=true;
        E.effect(rows,'mystic.attack',k,f.party,name+' · '+target+' loses '+amount+' HP.'+
          (effect.prone?' CON '+(rolls[0]+saveMod)+' vs DC '+dc+(saved?' saved.':' failed.'):'')+
          (falls&&f.hp[i]?' Falls prone.':'')+
          (extra?' Elemental Attunement · 1 extra psi.':''),
          {actor:k,target:i,mode:mode??id,cost:free?0:cost+extra,...(attune?{tier:cost,surcharge:extra}:free&&cost?{tier:cost}:{}),type:damageType,rolls,amount,...(ability?{saved}:{})});
        if(amount)api.fallenFoe(s,f,i,k,rows);
        },attune?{attune:true}:type?{element:type}:{});
      }
    }
    if(known.talents.includes('energy-beam')){
      const p=rules.power(sheet,'energy-beam',null,0);
      for(const element of p.info.effect.damage.type)offer('energy-beam',null,0,element);
    }
    if(known.talents.includes('mind-thrust'))offer('mind-thrust',null,0);
    if(known.talents.includes('mind-slam'))offer('mind-slam',null,0);
    for(let n=1;n<=Math.min(sheet.limit,budget);n++){
      if(known.disciplines.includes('psychic-assault'))offer('psychic-assault','psionic-blast',n);
      if(known.disciplines.includes('corrosive-metabolism'))offer('corrosive-metabolism','corrosive-touch',n);
    }
  }
  return out;
}
function options(api,s,p,choice){
  for(const {cmd,label} of plans(api,s,p)){
    const {action,key,...params}=cmd;
    choice(action,key,label,params);
  }
}
function advance(api,s,f,p,cmd,rows){
  check(s.fight===f);
  const found=plans(api,s,p).find(plan=>equal(plan.cmd,cmd));
  check(found);
  found.perform(rows);
  return f.hp.every(n=>n===0)?'victory':null;
}
module.exports={options,advance,turn,future,react};
