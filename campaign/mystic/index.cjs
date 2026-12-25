'use strict';
// N17.2–3. Isolated host adapter. The host supplies decisions and the
// canonical journal head. No client clock, selectors, dice, grants or costs.
const {journal,fields,key,integer,check,plain}=require('../rules-expansion/record.cjs');
const M=require('../character-build/mystic/index.cjs');
const {distance}=require('../spell-world/geometry.cjs');
const Rolls=require('../spell-engine/rolls.cjs');
const E=require('./effects.cjs');
const I=require('./interrupts.cjs');
const F=require('../mystic10/n75-focus.cjs');
const routes=require('./routes.cjs');
const own=(x,k)=>key(k)&&Object.hasOwn(x,k);
const copy=structuredClone;
function unit(s,k){
  check(own(s.units,k));
  const u=s.units[k];
  check(u.kind!=='object'&&integer(u.maxHp,1,1000000)&&integer(u.hp,0,u.maxHp)&&integer(u.temp??0,0,1000000));
  return u;
}
function end(s,k){
  const a=s.seats[k];
  if(!a?.concentration)return;
  for(const id of a.concentration.entities??[])delete s.units[id];
  a.concentration=null;
}
function settle(s){
  for(const [k,a] of Object.entries(s.seats)){
    if(!s.units[k].hp||s.units[k].incapacitated){end(s,k);a.focus=null}
    if(a.concentration?.until<=s.clock)end(s,k);
  }
  for(const v of Object.values(s.units)){
    if(v.hp&&v.stable)delete v.stable;
    if(v.native)v.native.hp=v.hp;
    if(!v.hp||v.regrowth?.until<=s.clock)delete v.regrowth;
  }
  s.spines=s.spines.filter(e=>s.units[e.target]?.hp>0);
  s.effects=s.effects.filter(e=>e.until>s.clock);
}
function checkFocus(s,k,hit,draw){
  const a=s.seats[k],u=s.units[k];
  if(!a?.concentration||!u.hp||!hit.damage)return null;
  if(s.school){
    const roll=require('./n184-effects.cjs').roll(s,k,{kind:'save',mod:u.saves.con,
      dc:Math.max(10,Math.floor(hit.damage/2))},'concentration',null,draw);
    if(!roll.passes)end(s,k);
    return roll;
  }
  const roll=Rolls.resolve({kind:'save',mod:u.saves.con,dc:Math.max(10,Math.floor(hit.damage/2)),
    ...E.modifiers(s,'save',k)},draw);
  if(!roll.passes)end(s,k);
  return roll;
}
function damageEvent(s,o,draw){
  const v=unit(s,o.target),seats=Object.entries(s.seats);
  const marks=seats.filter(([,a])=>a.concentration?.target===o.actor&&a.concentration.mode==='exp-penitence');
  check(unit(s,o.actor).hp>0&&o.actor!==o.target&&o.singleSource===true&&v.hp>0&&integer(o.amount,1,1000000)&&key(o.type));
  const ward=s.seats[o.target]?.spiritWard?require('./n176-exorcist.cjs').applyWard(s,o):0;
  const damage=s.school?.physical?require('./n188-body.cjs').hurt(s,o.target,[{type:o.type,sum:o.amount-ward}]):
    E.harm(v,o.type,o.amount-ward,false,s.seats[o.target]?.focus);
  if(ward)damage.ward=ward;
  if(v.regrowth&&['acid','fire'].includes(o.type)&&damage.damage)v.regrowth.uncertain=true;
  const result={damage};
  function concentration(k,hit){
    const roll=checkFocus(s,k,hit,draw);
    if(roll)(result.checks??=[]).push({actor:k,roll});
  }
  concentration(o.target,damage);
  if(marks.length&&damage.damage){
    const u=unit(s,o.actor);
    // Never invent the order of two interacting feedback chains.
    check(marks.length===1&&u.hp>0&&!seats.some(([,a])=>a.concentration?.target===marks[0][0]));
    result.feedback=E.harm(u,'psychic',damage.damage,false,s.seats[o.actor]?.focus,s);
    concentration(o.actor,result.feedback);
  }
  return result;
}
function observe(s,o,draw){
  const k=o.actor,u=unit(s,k),a=s.seats[k];
  switch(o.kind){
    case 'start':{
      check(!s.active&&integer(o.serial,s.serial+1,1000000)&&integer(o.clock,s.clock,1000000000));
      s.serial=o.serial;s.active=k;s.clock=o.clock;settle(s);
      check(own(s.units,k));
      if(a)a.used=[];
      if(u.regrowth){
        check(!u.regrowth.uncertain);
        return {healed:Rolls.heal(u,15)};
      }
      return {};
    }
    case 'end':
      check(s.active===k);s.active=null;
      s.provoked=s.provoked.filter(e=>e.target!==k);
      s.tables=s.tables.filter(e=>e.source!==k||--e.turns>0);
      return I.onEnd(s,k,u,draw);
    case 'incapacity':
      check(typeof o.value==='boolean');u.incapacitated=o.value;return {};
    case 'damage':return damageEvent(s,o,draw);
    case 'concentration':{
      check(a&&(a.concentration?.ref??null)===o.replacing&&(o.spell===null||key(o.spell)));
      end(s,k);
      if(o.spell)a.concentration={ref:'spell/'+o.spell};
      return {};
    }
    case 'rest':{
      check(!s.active&&['long','short'].includes(o.rest)&&typeof o.complete==='boolean'&&o.authorized===true);
      if(o.complete&&o.rest==='long'){
        delete u.hibernate;delete u.luck;
        if(a){a.psi=a.maxPsi;delete a.face;delete a.elegy}
      }
      return {};
    }
    default:throw Error('Unknown host event');
  }
}
function power(s,o,a,sheet){
  if(o.kind==='stabilize'){
    check(a.focus==='psionic-restoration'&&o.target!==o.actor);
    return {id:'focus-stabilize',kind:'grant',cost:0,timing:'bonus',info:{target:{kind:'creature',range:'touch'},effect:{}}};
  }
  if(o.kind==='drain'){
    const c=a.concentration;
    check(c?.mode==='exp-energy-drain'&&c.recipient===o.target&&c.until>s.clock);
    const p=M.powers.preview(sheet,{id:'exp-mastery-of-life-and-death',mode:c.mode,cost:c.price});
    return {...p,kind:'grant',concentration:false};
  }
  if(o.kind==='disguise'){
    check(a.face===true);
    return {id:'disguise-self',kind:'grant',cost:0,timing:'action',info:{target:{kind:'self'}}};
  }
  if(o.kind==='elegy'){
    check(a.elegy);
    const use=routes.nested(a.elegy,sheet.level);
    check(use);
    return use;
  }
  check(o.kind==='power');
  const p=M.powers.preview(sheet,o);
  // N235 local timing ruling. The UA source remains explicitly unresolved.
  if(s.school?.physical&&p.id==='bestial-form'&&p.mode==='bestial-claws'&&
     p.timing==='unspecified'&&p.reasons.length===1&&p.reasons[0]==='Activation action unspecified in UA')
    Object.assign(p,{timing:'action',reasons:[]});
  if(s.school?.elemental&&p.id==='mastery-of-force'&&['grasp-crush','grasp-move'].includes(p.mode)&&
    p.requiresMode==='grasp'&&a.concentration?.mode==='grasp'&&!p.reasons.length)return p;
  if(s.school?.travel&&p.id==='exp-nomadic-legend'&&p.mode==='exp-bestow-knowledge'&&p.cost===0&&
    a.elegy&&p.requiresMode==='exp-elegy'&&!p.reasons.length)return p;
  check(!p.requires.length&&!p.requiresMode&&(!p.reasons.length||routes.bounded(p.mode)));
  if(p.dependencies.length)check(p.mode==='exp-a-new-face'&&p.dependencies.length===1&&
    p.dependencies[0].id==='disguise-self'&&p.dependencies[0].adapter==='pilot'&&!p.reasons.length);
  return p;
}
function action(s,o,sheet,placement,ascetic,talents,spatial,learned,school,ctx){
  const u=unit(s,o.actor),a=own(s.seats,o.actor)?s.seats[o.actor]:null;
  check(u.hp&&!u.dead&&!u.incapacitated&&o.allowed===true);
  if(ascetic&&o.kind==='ascetic-strike')return ascetic.strike(s,o,sheet,placement);
  if(s.pending||o.kind==='luck'){
    check(!s.pending||o.kind==='keep');
    const run=s.pending?I.choose(s,o):I.luck(s,o);
    const quote={actor:o.actor,id:o.kind,paid:0,luck:o.kind==='luck'?1:0};
    return {quote,apply:draw=>({quote,result:run(draw)})};
  }
  check(a&&sheet);
  const p=power(s,o,a,sheet),{id,mode,timing}=p;
  const paid=p.kind==='grant'?0:p.cost;
  const knock=s.school?.physical&&o.kind==='power'&&mode==='knock-back';
  const motion=s.school?.elemental&&o.kind==='power'&&timing==='movement'&&
    (mode==='mighty-leap'||mode==='wind-step');
  check(a.psi>=paid&&(motion||['action','bonus','reaction'].includes(timing))&&!a.used.includes(timing)&&
    (timing==='reaction'||o.actor===s.active));
  if(o.recovery)check(sheet.level>=2&&p.kind==='discipline'&&paid>0&&timing!=='bonus'&&
    !a.used.includes('bonus')&&s.active===o.actor&&o.recoveryAllowed===true);
  if(p.concentration)check((a.concentration?.ref??null)===(o.replacing??null));
  else check(o.replacing==null);
  if(school&&o.kind==='power'&&!(mode==='brute-strike'&&ascetic&&sheet.order==='ascetic')&&(knock||motion||school.modes.includes(mode)||p.kind==='focus'&&school.focuses.includes(id))){
    const plan=knock?require('./n206-knock.cjs').prepare(ctx,s,o,p):motion?require('./n201-movement.cjs').prepare(ctx,s,o,p):school.prepare(ctx,s,o,p);
    const quote={actor:o.actor,id,mode,timing,paid,asPsi:p.cost,before:a.psi,after:a.psi-paid,
      recovery:!!o.recovery,replacing:p.concentration?a.concentration?.ref??null:null,school:plan.choice};
    return {quote,apply(draw){
      a.psi-=paid;a.used.push(timing);
      if(p.concentration){
        end(s,o.actor);
        a.concentration={ref:'psi/'+id+'/'+mode,mode,school:s.revision,
          ...(Number.isInteger(p.info.duration)?{until:s.clock+p.info.duration}:{})};
      }
      const result=plan.run(draw);
      if(o.recovery){check(u.hp>0);a.used.push('bonus');result.recovered=Rolls.heal(u,paid)}
      if(paid)result.psiSpent={actor:o.actor,offerRevision:o.revision,id,mode,amount:paid};
      return {quote,result};
    }};
  }
  if(talents&&p.kind==='talent')return talents.prepare(s,o,sheet,p,spatial,placement,checkFocus,learned);
  const spec=p.info.target;
  let v;
  if(spec.kind==='self'||spec.kind==='space')check(o.target===undefined);
  else{
    v=unit(s,o.target);
    placement?.target(s,o,spec);
    check(o.targetApproved===true&&v.place===u.place&&u.place&&o.clear===true);
    if(spec.kind==='fallen-creature')check(v.dead===true&&!v.hp);
    else if(o.kind==='stabilize')check(!v.hp&&!v.dead&&!v.stable&&o.dying===true&&
      integer(v.pass,0,2)&&integer(v.fail,0,2)&&distance(u.position,v.position)<=5);
    else check(v.hp&&!v.dead);
    if(spec.sight)check(o.visible===true);
    if(p.info.effect.attack)check(E.allowedAttack(s,o.actor,o.target));
    if(Number.isInteger(spec.range))check(distance(u.position,v.position)<=spec.range);
    if(spec.range==='touch'||spec.range==='reach')check(o.inReach===true);
    if(p.info.effect.save)check(Number.isSafeInteger(v.saves?.[p.info.effect.save]));
  }
  let run;
  if(o.kind==='stabilize'){
    run=()=>{v.stable=true;v.pass=0;v.fail=0;return {stable:true}};
  }else if(p.kind==='focus'){
    check(F.has(id)&&a.focus!==id);
    run=()=>{a.focus=id;return {focus:id}};
  }else if(o.kind==='disguise')run=E.face(s,o);
  else if(['psionic-blast','mend-wounds','corrosive-touch'].includes(mode)||['energy-beam','mind-thrust'].includes(id)){
    if(id==='energy-beam')check(p.info.effect.damage.type.includes(o.type));
    run=draw=>E.direct(s,p,o,sheet,v,s.school?.travel&&mode==='mend-wounds'&&
      school.X.has(s,o.target,'exp-panacea')?sides=>sides:draw);
  }else switch(mode){
    case 'brute-strike':{
      check(ascetic&&sheet.order==='ascetic'&&id==='brute-force'&&timing==='bonus'&&
        !a.brute&&!a.used.includes('action')&&p.info.effect.nextMeleeDamage.damage.sides===6);
      ascetic.profile(sheet,u,'unarmed');
      run=()=>{a.brute=paid;return {brute:paid}};
      break;
    }
    case 'exp-bestow-luck':
      check(o.lucky2014===true&&o.noExistingLucky===true&&v.luck===undefined);
      run=()=>({luck:v.luck=3});break;
    case 'exp-energy-drain':
      check(o.target!==o.actor);
      run=draw=>I.drain(s,o,p,a,v,draw);break;
    case 'exp-toxic-spines':
    case 'exp-breath-of-the-bronze-dragon':
      run=I.projectile(s,o,p,v);break;
    case 'exp-exaltation':
      run=()=>({temp:v.temp=Math.max(v.temp??0,p.info.effect.temp)});break;
    case 'exp-provoke':
      check(p.cost===1&&o.target!==o.actor&&!s.provoked.some(e=>e.target===o.target));
      run=draw=>E.strike(s,p,o,v,draw);break;
    case 'exp-soul-harvest':run=draw=>E.strike(s,p,o,v,draw);break;
    case 'exp-vitality-transfer':
      check(o.willing===true&&o.target!==o.actor);run=E.exchange(u,v);break;
    case 'exp-hibernate':run=E.rest(s,o,v);break;
    case 'exp-turn-the-tables':run=E.reroll(s,o);break;
    case 'exp-regrowth':
      check(!v.regrowth&&o.noAcidOrFire===true);
      run=()=>({until:(v.regrowth={until:s.clock+p.info.duration}).until});break;
    case 'exp-a-new-face':
      check(!a.face);run=()=>({face:a.face=true});break;
    case 'exp-elegy':{
      const grant=p.info.effect.byCreatureType[v.type];
      check(!a.elegy&&routes.nested(grant,sheet.level));
      run=()=>({grant:a.elegy=grant});break;
    }
    case 'exp-penitence':
      check(o.actor!==o.target&&!Object.values(s.seats).some(b=>b.concentration?.target===o.target||
        b.concentration?.target===o.actor));
      run=draw=>{
        const save=E.save(s,o,'cha',draw);
        if(save.passes)end(s,o.actor);
        else a.concentration.target=o.target;
        return {save};
      };break;
    case 'shadow-beasts':{
      const pair=E.shadows(s,o);
      run=draw=>{
        const initiative=Rolls.dice(draw,20,1,2);
        for(const e of pair)s.units[e.id]={...e,initiative:initiative.sum};
        a.concentration.entities=pair.map(e=>e.id);
        return {initiative,entities:a.concentration.entities};
      };break;
    }
    default:throw Error('Mystic effect held');
  }
  const quote={actor:o.actor,id,mode:mode??null,target:o.target??null,timing,paid,asPsi:p.cost,
    before:a.psi,after:a.psi-paid,recovery:!!o.recovery,replacing:p.concentration?a.concentration?.ref??null:null};
  return {quote,apply(draw){
    a.psi-=paid;
    a.used.push(timing);
    if(o.kind==='elegy')delete a.elegy;
    if(p.concentration){
      end(s,o.actor);
      a.concentration={ref:'psi/'+id+'/'+mode,mode,until:s.clock+p.info.duration};
    }
    const result=run(draw);
    if(result.damage?.damage){
      // A second marked source or save must never be silently bypassed.
      check(!Object.values(s.seats).some(b=>b.concentration?.target===o.actor));
      const roll=checkFocus(s,o.target,result.damage,draw);
      if(roll)result.concentration=roll;
      if(v.regrowth&&['acid','fire'].includes(o.type??p.info.effect.damage.type))v.regrowth.uncertain=true;
    }
    if(o.recovery){check(u.hp>0);a.used.push('bonus');result.recovered=Rolls.heal(u,paid)}
    if(paid>0&&p.kind==='discipline')
      result.psiSpent={actor:o.actor,offerRevision:o.revision,id,mode,amount:paid};
    return {quote,result};
  }};
}
function open(config){
  const {roster,units,offers,clock=0,spatial}=copy(config);
  const scope=spatial===undefined?{}:{spatial};
  if(config.observations===true)scope.observations=true;
  const common=config.common===true?require('./n156-common.cjs'):null;
  if(common)scope.common=true;
  if(config.immortal===true){check(common);scope.immortal=true}
  const ascetic=config.ascetic===true?require('./n165-ascetic.cjs'):null;
  if(ascetic){check(common&&spatial);scope.ascetic=true}
  const placement=spatial===undefined?null:require('./n117-placement.cjs').bind(spatial);
  const talents=config.talents===true?require('./n181-talents.cjs'):null;
  if(talents){check(common&&placement);scope.talents=true}
  const awake=config.awakenedPowers===true;
  if(awake){check(config.avatarPowers===true&&scope.observations);scope.awakenedPowers=true}
  const physical=config.immortalPowers===true;
  if(physical){check(awake);scope.immortalPowers=true}
  const travel=config.nomadPowers===true;
  if(travel){check(physical);scope.nomadPowers=true}
  const elemental=config.wuPowers===true;
  if(elemental){check(travel);scope.wuPowers=true}
  const school=elemental?require('./n194-wu.cjs'):travel?require('./n188-nomad.cjs'):physical?require('./n188-immortal.cjs'):awake?require('./n184-awakened.cjs'):config.avatarPowers===true?require('./n184-avatar.cjs'):null;
  if(school){check(common&&placement);scope.avatarPowers=true}
  const faceless=config.faceless===true?require('./n176-faceless.cjs'):null;
  if(faceless){check(common);scope.faceless=true}
  const exorcist=config.exorcist===true?require('./n176-exorcist.cjs'):null;
  if(exorcist){
    check(common&&placement&&scope.observations);
    scope.exorcist=true;scope.spiritBook=copy(config.spiritBook??{life:{}});
    plain(scope.spiritBook);
  }
  const wu=config.wuJen===true?require('./n172-attunement.cjs'):null;
  if(wu){check(common&&placement);scope.wuJen=true}
  const knives=config.soulKnife===true?require('./n172-knives.cjs'):null;
  if(knives){
    check(common&&placement);scope.soulKnife=true;
    if(config.honeTiming!==undefined){
      check(['action','bonus'].includes(config.honeTiming));scope.honeTiming=config.honeTiming;
    }
  }
  const nomad=config.nomad===true?require('./n172-nomad.cjs'):null;
  if(nomad){check(common&&placement);scope.nomad=true}
  const blade=config.blade===true?require('./n168-blade.cjs'):null;
  if(blade){
    check(common&&placement);
    scope.blade=true;
    scope.bladeDecisions=copy(config.bladeDecisions??{});
    plain(scope.bladeDecisions);
  }
  const ctx={P:placement,layout:spatial,offers,learned,checkFocus,end,nomad};
  plain(units);
  check(Object.keys(offers).length<=1024);
  for(const [name,row] of Object.entries(offers)){check(key(name));plain(row)}
  const sheets={},seats={};
  check(integer(clock,0,1000000000));
  for(const [k,c] of Object.entries(roster)){
    const sheet=M.rebuild(c),u=unit({units},k);
    check(sheet?.actor===k&&u.maxHp===sheet.profile.maxHp&&!u.native);
    sheets[k]=sheet;
    seats[k]={level:sheet.level,psi:sheet.maxPsi,maxPsi:sheet.maxPsi,dc:sheet.profile.dc,
      used:[],focus:null,concentration:null};
    common?.refresh(seats[k],u,sheet.profile,true);
    if(blade&&sheet.order==='blade')seats[k].arsenal=blade.initial(sheet);
  }
  check(Object.keys(seats).length>0);
  const initial=()=>copy({units,seats,clock,serial:0,active:null,effects:[],...(school?{school:{...(elemental?{elemental:true}:{}),...(travel?{travel:true}:{}),...(physical?{physical:true}:{}),rows:[],moved:[],fast:null,...(awake?{awake:true,initiative:[],blocks:[],parries:[]}:{} )}}:{}),...(talents?{talentEffects:[]}:{}),tables:[],provoked:[],spines:[],luckUsed:[]});
  function learned(s,k){
    const ref=s.seats[k]?.advance;
    return ref?M.rebuild(offers[ref].context):sheets[k];
  }
  function witnessed(s,o,offer,draw){
    const k=o.actor,a=s.seats[k],u=s.units[k];
    if(elemental&&o.kind==='school-escape'&&o.contest===true)
      return require('./n201-grasp.cjs').start(ctx,s,o,school.guard);
    if(school&&o.kind.startsWith('school-'))return school.witness(ctx,s,o,draw);
    if(talents&&o.kind==='talent-witness')return talents.witness(s,o);
    if(faceless&&o.kind==='allure')return faceless.resolve(s,o,learned(s,k),draw);
    if(exorcist&&o.kind==='spirit-question')return exorcist.ask(s,o,learned(s,k),placement,scope.spiritBook);
    if(blade&&o.kind==='blade-loadout')return blade.equip(s,o,learned(s,k));
    if(common&&o.kind==='telepathy')return common.signal(s,o,learned,placement);
    if(scope.observations&&o.kind==='psionic-investigation')
      return require('./n117-observation.cjs').observe(s,o,learned(s,k));
    if(placement&&o.kind==='arrived'){
      const result=placement.arrive(s,o);
      if(nomad&&a)delete a.trail;
      return result;
    }
    if(nomad&&o.kind==='nomad-step')return nomad.step(s,o,learned(s,k),spatial,placement);
    if(nomad&&o.kind==='nomad-hit')return nomad.hit(s,o,learned(s,o.target),placement,draw,damageEvent,offers);
    if(placement&&u?.controller&&o.kind!=='end')check(u.hp&&s.units[u.controller]?.place===u.place);
    if(placement&&u?.controller&&o.kind==='start')u.lastRound=o.round;
    if(placement&&o.kind==='damage')check(u.place===s.units[o.target]?.place);
    if(o.kind==='skill'){
      const sheet=learned(s,k),base=sheet?.profile.skillBonuses[o.skill];
      const mod=nomad&&a?.temporary?.skills.includes(o.skill)?base+sheet.profile.proficiency:base;
      check(a&&u.hp&&!u.incapacitated&&o.allowed===true&&o.ordinary===true&&
        Number.isSafeInteger(mod)&&Number.isSafeInteger(o.dc));
      const modifiers=school?school.X.modifiers(s,k,'check',o.skill,placement):E.modifiers(s,'check',k,o.skill);
      if(talents&&o.socialTarget!==undefined){
        check(o.socialApproved===true&&['Deception','Intimidation','Performance','Persuasion'].includes(o.skill)&&
          own(s.units,o.socialTarget)&&s.units[o.socialTarget].place===u.place);
        if(talents.affects(s,'mystic-charm',k,o.socialTarget))modifiers.advantage=1;
      }
      if(school){
        const social=['Deception','Performance','Persuasion','Intimidation'].includes(o.skill);
        let bonus=0;
        if(travel){
          if(a.focus==='nomadic-mind'&&a.mindSkill===o.skill&&!sheet.profile.training.skills.includes(o.skill)&&
            !a.temporary?.skills.includes(o.skill))bonus+=sheet.profile.proficiency;
          if(o.skill==='Sleight of Hand'&&school.X.has(s,k,'exp-nimble-fingers'))bonus+=10;
          if(o.socialApproved===true&&o.socialTarget&&school.X.rows(s,o.socialTarget).some(r=>
            r.owner===k&&r.mode==='exp-friend-of-the-forest')&&social)modifiers.advantage=1;
        }
        if(awake&&social&&a.focus==='mantle-of-awe')bonus=Math.max(1,Math.floor(sheet.profile.mods.int/2));
        if(awake&&(social||o.skill==='Insight')&&o.subjectApproved===true&&o.subject&&
          s.school.rows.some(r=>r.owner===k&&r.mode==='view-aura'&&r.targets.includes(o.subject))&&
          school.X.seeing(s,placement,k,o.subject))modifiers.advantage=1;
        if(awake&&social&&o.socialApproved===true&&o.socialTarget&&
          school.X.rows(s,o.socialTarget).some(r=>r.owner===k&&r.mode==='charming-presence'))modifiers.advantage=1;
        return school.X.roll(s,k,{kind:'check',dc:o.dc,mod:mod+bonus,advantage:modifiers.advantage},o.skill,placement,draw);
      }
      return Rolls.resolve({kind:'check',dc:o.dc,mod,...modifiers},draw);
    }
    if(o.kind!=='earned-step'){
      const result=observe(s,o,draw);
      if(scope.immortal&&o.kind==='start'&&a&&u.hp&&!u.dead){
        const p=learned(s,k).profile;
        if(p.order==='immortal'&&p.features.includes('psionic-resilience')){
          const ua=require('../character-build/mystic/ua-class/index.cjs');
          const order=ua.orders.find(x=>x.id===p.order);
          const f=order.features.find(x=>x.id==='psionic-resilience');
          const prior=u.temp??0;
          const {temporaryHp}=require('../character-build/mystic/ua-class/features.cjs').preview(
            p,f,{turnStart:true,hp:u.hp,temporaryHp:prior},ua.levels[p.level-1]);
          if(temporaryHp>prior)u.temp=temporaryHp;
          result.resilience={before:prior,after:temporaryHp};
        }
      }
      if(nomad&&a&&o.kind==='start'&&learned(s,k).order==='nomad')nomad.start(s,k);
      if(blade&&o.kind==='start')blade.start(a,u);
      if(ascetic&&a&&o.kind==='end'){delete a.fistTurn;delete a.brute}
      if(common&&a&&o.kind==='rest'){
        const choice=common.rest(s,o,learned(s,k).profile);
        if(exorcist)exorcist.rest(s,o);
        if(choice)result.strengthOfMind=choice;
        if(nomad){
          const trained=nomad.rest(s,o,learned(s,k));
          if(trained)result.breadth=trained;
        }
      }
      if(scope.observations&&a&&o.kind==='rest'&&o.complete)delete a.investigated;
      return result;
    }
    // Desktop only. An independently verified, consumed advance must
    // extend exactly this history. It cannot replace any earlier grant.
    check(a&&o.accepted===true&&o.quiet===true&&!s.active&&!a.concentration&&
      !u.incapacitated&&u.hp&&!u.dead&&!u.native&&!s.effects.length&&!s.tables.length&&
      !s.spines.length&&!s.provoked.length&&Object.values(s.seats).every(x=>!x.concentration));
    const prior=learned(s,k),next=M.rebuild(o.context);
    const same=require('node:util').isDeepStrictEqual;
    check(next?.actor===k&&next.level===prior.level+1&&next.level<=5&&u.maxHp===prior.profile.maxHp&&
      same(o.context.approved,roster[k].approved)&&same(next.history.slice(0,-1),prior.history)&&
      next.history.at(-1).award.id===o.consumed);
    const lost=a.focus&&!next.learning.disciplines.includes(a.focus)?a.focus:null;
    if(lost)a.focus=null;
    a.advance=offer;a.level=next.level;a.dc=next.profile.dc;
    a.psi+=next.maxPsi-a.maxPsi;a.maxPsi=next.maxPsi;
    u.hp+=next.profile.maxHp-u.maxHp;u.maxHp=next.profile.maxHp;
    if(common)common.refresh(a,u,next.profile);
    else for(const stat of Object.keys(u.saves??{})){
      check(Number.isSafeInteger(u.saves[stat])&&Object.hasOwn(next.profile.saves,stat));
      u.saves[stat]+=next.profile.saves[stat]-prior.profile.saves[stat];
    }
    return {actor:k,level:a.level,psi:a.psi,lostFocus:lost};
  }
  function plan(s,o){
    if(elemental&&(s.pending?.kind==='grasp'||o.kind==='grasp-answer'))
      return require('./n201-grasp.cjs').answer(ctx,s,o);
    if(school&&(s.pending?.kind==='school'||o.kind==='school-answer'))return school.answer(ctx,s,o);
    if(exorcist&&o.kind==='spirit')return exorcist.action(s,o,learned(s,o.actor),placement);
    if(wu&&(s.pending?.kind==='wu-jen'||o.kind==='wu-jen-answer'))
      return wu.answer(s,o,learned(s,o.actor));
    if(knives&&o.kind==='knife')return knives.action(s,o,learned(s,o.actor),placement,scope.honeTiming);
    if(nomad&&(s.pending?.kind==='nomad'||o.kind==='nomad-answer'))
      return nomad.answer(s,o,learned(s,o.actor),placement,damageEvent);
    const sheet=learned(s,o.actor);
    if(blade&&(o.kind==='blade-style'||o.kind==='blade-attack'))
      return blade.action(s,o,sheet,placement,spatial,scope.bladeDecisions);
    const planned=action(s,o,sheet,placement,ascetic,talents,spatial,learned,school,ctx);
    return wu?wu.direct(s,o,sheet,planned,offers):planned;
  }
  function decision(s,cmd){
    fields(cmd,['actor','offer','revision','request']);
    check(own(offers,cmd.offer)&&key(cmd.request)&&cmd.revision===s.revision);
    const o=offers[cmd.offer];
    check(o.verified===true&&key(cmd.actor)&&o.actor===cmd.actor&&o.revision===cmd.revision);
    if(common){
      if(Object.hasOwn(o,'strengthOfMind'))check(o.kind==='rest'&&o.event===true&&own(s.seats,o.actor));
      if(Object.hasOwn(o,'recovery')){
        check(typeof o.recovery==='boolean');
        if(o.recovery)check(o.kind==='power'&&o.event!==true&&!s.units[o.actor].noHealing);
      }
    }
    school?.guard(s,o);
    talents?.guard(s,o);
    placement?.verify(s,o);
    return o;
  }
  const book=journal({version:2,pin:M.revision,roster,units,offers,clock,...scope},initial,(s,cmd)=>{
    const o=decision(s,cmd),stream=E.drawStream(o);
    check(!s.pending||o.event!==true);
    const delirium=awake&&require('./n231-delirium.cjs');
    const prior=delirium&&delirium.watch(s);
    const mark=school&&require('./n225-mark.cjs');
    const marked=mark&&mark.watch(ctx,s);
    const impacts=school&&require('./n214-impact.cjs').watch(s);
    const victory=school&&s.school.rows.some(r=>r.mode==='aura-of-victory')?
      require('./n208-avatar.cjs').watch(ctx,s):null;
    const receipt=o.event===true?witnessed(s,o,cmd.offer,stream.draw):plan(s,o).apply(stream.draw);
    if(ascetic&&receipt.result?.psiSpent)ascetic.payment(s.seats[o.actor],learned(s,o.actor),receipt);
    if(school){settle(s);school.finish(ctx,s,o,receipt,stream.draw)}
    if(school&&s.school.rows.some(r=>r.mode==='visions-of-disgust'||r.mode==='exp-singing-weapon'))
      require('./n211-nearby.cjs').finish(ctx,s,o,receipt,stream.draw);
    if(impacts?.length)require('./n214-impact.cjs').finish(ctx,s,o,impacts,receipt,stream.draw);
    if(marked)mark.finish(ctx,s,o,marked,receipt,stream.draw);
    if(prior?.length){settle(s);delirium.finish(ctx,s,o,prior,receipt,stream.draw)}
    stream.done();settle(s);placement?.reconcile(s);
    talents?.expire(s,o);
    knives?.expire(s,o);
    if(victory?.length)require('./n208-avatar.cjs').award(s,victory,receipt);
    return receipt;
  });
  function send(state,cmd,event){
    plain(cmd);fields(cmd,['actor','offer','revision','request']);
    check(own(offers,cmd.offer)&&(offers[cmd.offer].event===true)===event);
    return book.send(state,cmd);
  }
  // Add newly measured alternatives without allowing any revision, request
  // or previously committed decision to change. Keep both pins host-side.
  function extend(state,added){
    plain(added);
    const prior=JSON.parse(book.checkpoint(state).text);
    for(const [id,o] of Object.entries(added)){
      check(key(id)&&!own(offers,id)&&o.verified===true&&o.revision===prior.revision);
    }
    const host=open({roster,units,clock,...scope,offers:{...offers,...added}});
    prior.basis=host.start().basis;
    const {text,head}=host.checkpoint(prior);
    return {host,state:prior,text,head};
  }
  return Object.freeze({...book,extend,
    ...(physical?{body(state,k){
      const s=JSON.parse(book.checkpoint(state).text);check(own(s.seats,k));return school.body(s,k);
    }}:{}),
    ...(awake?{auras(state,k){
      const s=JSON.parse(book.checkpoint(state).text);
      check(own(s.seats,k));
      return school.aura(ctx,s,k);
    }}:{}),
    ...(talents?{talents(state,k){
      const s=JSON.parse(book.checkpoint(state).text),choices=[];
      check(own(s.seats,k));
      for(const [offer,o] of Object.entries(offers)){
        if(s.revision>=512||o.actor!==k||o.event||o.revision!==s.revision||o.kind!=='power'||!talents.ids.has(o.id))continue;
        try{
          decision(s,{actor:k,offer,request:'talent-view',revision:s.revision});
          const {quote}=plan(s,o);
          choices.push({offer,id:quote.id,cost:0,timing:quote.timing,talent:quote.talent});
        }catch{/* No hints for unavailable choices. */}
      }
      return {actor:k,revision:s.revision,choices,...talents.view(s,k,spatial,placement)};
    }}:{}),
    ...(nomad?{nomad(state,k){
      const s=JSON.parse(book.checkpoint(state).text),sheet=learned(s,k);
      check(own(s.seats,k)&&sheet.order==='nomad');
      const reply=s.pending?.kind==='nomad'&&s.pending.actor===k;
      const destinations=reply?nomad.choices(s,k,sheet,placement).map(v=>v.position):[];
      return {actor:k,revision:s.revision,temporary:s.seats[k].temporary??null,reply,destinations};
    }}:{}),
    ...(blade?{arsenal(state,k){
      const s=JSON.parse(book.checkpoint(state).text);
      check(own(s.seats,k)&&s.seats[k].arsenal);
      const choices=[];
      for(const [offer,o] of Object.entries(offers)){
        if(o.actor!==k||o.event||!['blade-style','blade-attack'].includes(o.kind)||o.revision!==s.revision)continue;
        try{
          const {quote}=plan(s,o);
          choices.push({offer,id:quote.id,cost:quote.paid,...quote.blade});
        }catch{/* Omit unavailable or unwitnessed alternatives. */}
      }
      return {actor:k,revision:s.revision,...s.seats[k].arsenal,choices};
    }}:{}),
    ...(ascetic?{strikes(state,k){
      const s=JSON.parse(book.checkpoint(state).text);
      check(own(s.seats,k));
      const sheet=learned(s,k),rows=[];
      for(const [offer,o] of Object.entries(offers)){
        if(o.actor!==k||o.event||o.kind!=='ascetic-strike'||o.revision!==s.revision)continue;
        try{
          const {quote}=ascetic.strike(s,o,sheet,placement);
          rows.push({actor:k,revision:s.revision,offer,mode:o.mode,timing:o.timing,...quote.strike});
        }catch{/* Only currently witnessed and eligible alternatives. */}
      }
      return rows;
    }}:{}),
    ...(common?{common(state,k){
      const s=JSON.parse(book.checkpoint(state).text);
      check(own(s.seats,k));
      return common.view(s,k,offers,learned,placement);
    }}:{}),
    ...(scope.observations&&placement?{perception(state,viewer){
      const s=JSON.parse(book.checkpoint(state).text);
      return require('./n149-perception.cjs').project(s,viewer,spatial,placement);
    }}:{}),
    ...(scope.observations?{memories(state,viewer){
      const s=JSON.parse(book.checkpoint(state).text);
      check(own(s.seats,viewer));
      return require('../spell-rulings/knowledge.cjs').view(s,viewer);
    }}:{}),
    ...(elemental?{grasp(state,k){
      const s=JSON.parse(book.checkpoint(state).text),choices=[];
      check(own(s.seats,k));
      if(s.pending?.kind!=='grasp'||s.pending.actor!==k)return choices;
      for(const [offer,o] of Object.entries(offers)){
        if(o.kind!=='grasp-answer'||o.actor!==k||o.revision!==s.revision)continue;
        try{
          decision(s,{actor:k,offer,revision:s.revision,request:"grasp-view"});
          const {quote}=plan(s,o);
          choices.push({offer,cost:quote.paid,bonus:quote.school.bonus});
        }catch{/* No hints for invalid answers. */}
      }
      return choices;
    },light(state,k){
      const s=JSON.parse(book.checkpoint(state).text);
      check(own(s.seats,k));
      return school.light(ctx,s,k);
    }}:{}),
    ...(placement?{footprint(state,actor,feet){
      const s=JSON.parse(book.checkpoint(state).text);
      return placement.footprint(s,actor,feet);
    },placements(state,actor){
      const s=JSON.parse(book.checkpoint(state).text),a=s.seats[actor];
      if(!own(s.seats,actor)||s.active!==actor||s.pending||a.level<3||a.psi<3||a.used.includes('action')||
         !learned(s,actor).learning.disciplines.includes('mastery-of-light-and-darkness'))return [];
      return placement.available(s,actor);
    }}:{}),
    send:(s,c)=>send(s,c,false),observe:(s,c)=>send(s,c,true),
    quote(state,cmd){
      plain(cmd);
      const s=JSON.parse(book.checkpoint(state).text),o=decision(s,cmd);
      check(o.event!==true&&!s.entries.some(e=>e.command.request===cmd.request));
      return plan(s,o).quote;
    }});
}
module.exports={open,review:routes.review,modifiers:E.modifiers,allowedAttack:E.allowedAttack,appearance:E.appearance};
