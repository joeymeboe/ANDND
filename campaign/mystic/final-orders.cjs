'use strict';
// Desktop only. Use the reviewed builder inputs. The host owns the frozen
// scene, complete outcome tapes, turn events, target evidence and journal
// head. Never manufacture a deck distribution or retry an unknown result.
const {check,key,integer,fields,plain,journal}=require('../rules-expansion/record.cjs');
const nested=require('./n61-grants.cjs');
const spells=require('./n61-card-spells.cjs');
const extra=require('./n54-events.cjs');
const M=require('../character-build/mystic/index.cjs');
const {cards,surges}=require('../character-build/mystic/expansion/tables.cjs');
const UA=require('../character-build/mystic/ua-powers/index.cjs');
const R=require('../spell-engine/rolls.cjs');
const space=require('../spell-world/geometry.cjs');
const {drawStream}=require('./effects.cjs');
const {isDeepStrictEqual:same}=require('node:util');
const own=(v,k)=>key(k)&&Object.hasOwn(v,k);
const hold=why=>{throw Error('Order held: '+why)};
function open(config){
  plain(config);
  const {context,units,offers,deck:oldDeck=[],drawReceipts,wild:legacy=[],wildReceipts}=structuredClone(config);
  const sheet=M.rebuild(context),{actor,level,order,maxPsi,profile}=sheet;
  const clair=order==='clairvoyant',g=profile.orderBenefits;
  check((clair||order==='unbound')&&level===context.level&&g.order===order&&g.actor===actor);
  check(own(units,actor)&&units[actor].maxHp===profile.maxHp&&units[actor].side==='ally');
  for(const [id,u] of Object.entries(units)){
    check(key(id)&&['ally','enemy'].includes(u.side)&&integer(u.maxHp,1,1000000)&&
      integer(u.hp,1,u.maxHp)&&!u.dead&&!u.native&&!u.concentration&&integer(u.temp??0,0,100000));
  }
  const reader=drawReceipts===undefined?null:require('./n176-deck.cjs');
  if(reader)check(clair&&!Object.hasOwn(config,'deck'));
  const deck=reader?reader.bind(drawReceipts,actor,g):oldDeck;
  const audit=wildReceipts===undefined?null:require('./n176-wild.cjs');
  if(audit)check(!clair&&!Object.hasOwn(config,'wild'));
  const wild=audit?audit.bind(wildReceipts,g,actor):legacy;
  check(Array.isArray(deck)&&Array.isArray(wild)&&deck.every(id=>g.cards?.includes(id)));
  const initial=()=>({owner:actor,maxPsi,claimed:[],reaction:false,units:structuredClone(units),psi:maxPsi,turn:0,active:false,clock:0,
    actions:0,bonus:false,index:0,buffs:[],day:0,...(clair?{omens:g.omensPerDay,held:null}:
    {chaos:'stable',brainRot:false,surged:false})});
  function legal(s,o){
    check(nested.live(s,o.target)&&o.targetApproved===true);
    return s.units[o.target];
  }
  function floor(n,kind){
    if(!g.dieFloor||n>=g.dieFloor)return n;
    if(!['attack','save','check','damage'].includes(kind))return n;
    return g.dieFloor;
  }
  function save(s,id,mod,dc,draw){
    const oracle=s.buffs.find(b=>b.target===id&&b.guaranteedSaveUses===1);
    if(!oracle)return R.resolve({kind:'save',mod,dc},n=>id===actor?floor(draw(n),'save'):draw(n));
    s.buffs=s.buffs.filter(b=>b!==oracle);
    return {passes:true,automatic:true,card:oracle.id};
  }
  function use(s,o,draw){
    const row=cards.find(c=>c.id===s.held?.id);
    check(row&&o.card===row.id);
    const immediate=s.held.next===s.revision;
    if(!immediate){check(s.bonus);s.bonus=false}
    s.held=null;
    const result={card:row.id,timing:immediate?'free':'bonus'},e=row.effect;
    if(spells.names.includes(row.id))return {...result,...spells.play(s,o,row,profile.dc,draw,legal)};
    if(row.id==='exp-card-coin'&&o.redraw===true){
      check(e.mayDrawAgain&&s.index<deck.length);
      s.omens=g.omensPerDay;
      s.held={id:deck[s.index++],next:s.revision+1};
      return {...result,omens:s.omens,redraw:s.held.id};
    }
    if(row.id==='exp-card-reaper'){
      legal(s,o);
      check(!extra.find(s,o.target,'card-reaper'));
      // N61 house ruling for this otherwise unspecified lifetime.
      const status={id:row.id,target:o.target,until:s.clock+60,...e};
      s.buffs.push(status);
      return {...result,status};
    }
    if(extra.extraCards.includes(row.id))return {...result,...extra.card(s,o,row,actor,g,legal)};
    if(row.name==='The Wanderer'){
      const v=legal(s,o),to=o.to;
      check(o.destinationApproved===true&&o.singleCell===true&&o.sameArea===true);
      const point=p=>{fields(p,['q','r','z']);check(Object.values(p).every(Number.isSafeInteger))};
      point(to);
      for(const unit of Object.values(s.units)){
        point(unit.position);
        check(space.distance(unit.position,to)>0);
      }
      const feet=space.distance(v.position,to);
      check(feet<=e.teleport);
      v.position=structuredClone(to);
      return {...result,feet,to};
    }
    if(['The Scroll','The Warrior','The Warden','The Oracle','The Slayer'].includes(row.name)){
      legal(s,o);
      check(!s.buffs.some(b=>b.id===row.id&&b.target===o.target));
      const buff={id:row.id,target:o.target,until:s.clock+row.duration,...e};
      s.buffs.push(buff);
      return {...result,buff};
    }
    if(!['The Moon','The Sun'].includes(row.name))hold(row.name);
    // Only a complete, measured group. No selected subset, mixed saves,
    // reactions, healing exceptions or unsupported damage riders.
    const sun=!!e.damage,side=sun?'enemy':'ally';
    const group=Object.keys(s.units).filter(k=>s.units[k].side===side&&s.units[k].hp);
    check(o.groupApproved===true&&group.length&&same(group,o.targets));
    const d=e.damage??e.heal;
    const roll=R.dice(sun?n=>floor(draw(n),'damage'):draw,d.sides,d.count,level);
    const outcomes=group.map(id=>{
      const v=s.units[id];
      if(!sun)return {id,healed:extra.find(s,id,'card-reaper')?0:R.heal(v,roll.sum)};
      const saved=save(s,id,v.saves[e.save],profile.dc,draw);
      const hit=R.damage(v,[{type:d.type,sum:roll.sum}],{savedHalf:saved.passes});
      v.hp=hit.afterHP;v.temp=hit.afterTemp;
      return {id,save:saved,hit};
    });
    return {...result,roll,outcomes};
  }
  function surge(s,forced=false){
    if(!forced&&s.surged)return {limited:true};
    check(s.index<wild.length);
    if(audit)audit.verify(wildReceipts[s.index],s,forced);
    const event=wild[s.index++],minimum=g.minimumD20ByState[s.chaos];
    if(forced)check(event.forced===true&&event.roll!==1);
    else check(integer(event.d20,1,20)&&!Object.hasOwn(event,'forced'));
    if(!forced&&event.d20<minimum){
      fields(event,['d20']);s.surged=true; // At most one initial check in this turn.
      return {d20:event.d20,minimum};
    }
    fields(event,[forced?'forced':'d20','roll'],['dice','targets','responses','reactionsApproved','noDueSaves','sightApproved','groupApproved','center','centerApproved',
      'spaceApproved','paths','pathsApproved','noRecentAcidOrFire','choice']);
    check(integer(event.roll,1,50));
    const row=surges[event.roll-1],e=row.effect,u=s.units[actor],stream=drawStream(event);
    const result=forced?{forced:true,surge:row.id}:{d20:event.d20,minimum,surge:row.id};
    if(nested.ids.includes(row.roll))
      Object.assign(result,nested.resolve(s,row,event,stream.draw,profile.dc));
    else if(extra.extraSurges.includes(row.roll))
      Object.assign(result,extra.surge(s,actor,row,event,stream.draw,profile.dc));
    else switch(row.roll){
      case 5:s.actions+=e.actions;break;
      case 35:check(!s.heightened);s.heightened=true;break;
      case 40:check(!s.brainRot);s.brainRot=true;break;
      case 47:{
        const roll=R.dice(stream.draw,e.heal.sides,e.heal.count);
        result.healed=R.heal(u,roll.sum);
        const before=u.conditions??[];
        result.removed=before.filter(k=>e.remove.includes(k));
        u.conditions=before.filter(k=>!e.remove.includes(k));
        break;
      }
      default:hold(row.name);
    }
    stream.done();if(!forced)s.surged=true;
    result.battery=Math.min(maxPsi-s.psi,g.psiPerSurge);s.psi+=result.battery;
    return result;
  }
  function step(s,cmd){
    fields(cmd,['actor','offer','request','revision']);
    check(cmd.actor===actor&&own(offers,cmd.offer));
    const o=offers[cmd.offer],u=s.units[actor],stream=drawStream(o);
    check(o.verified===true&&o.actor===actor&&o.revision===s.revision);
    const index=s.index,drawn=reader&&reader.prepare(s,o,drawReceipts[index]);
    const result=perform(s,o,u,stream.draw);
    if(reader){
      check(s.index===index+(drawn?1:0));
      if(drawn)result.draw={index,d20:drawReceipts[index].d20,card:deck[index]};
    }
    if(audit&&s.index!==index){
      const e=wild[index];
      result.trigger={index,turn:s.turn,mode:s.chaos,forced:!!e.forced,d20:e.d20??null,roll:e.roll??null};
    }
    stream.done();
    if(clair&&g.dieFloor&&o.dice)result.rawDice=o.dice.slice();
    return result;
  }
  function perform(s,o,u,draw){
    const kind=o.kind;
    const active=id=>extra.find(s,actor,id);
    if(spells.events.includes(kind))return spells.observe(s,o);
    spells.guard(s,o);
    if(nested.events.includes(kind))return nested.observe(s,o,draw,profile.dc,level);
    if(extra.events.includes(kind)){
      const expired=kind==='tick'?nested.tick(s,o,draw,profile.dc):[];
      if(kind==='move')check(!nested.incapacitated(s,o.target));
      const result=extra.observe(s,o,actor,draw,floor);
      spells.after(s,o,result,profile.dc,draw,floor);
      if(expired.length)nested.afterTick(s,o,expired);
      return result;
    }
    if(kind==='start'){
      check(!s.active&&o.turn===s.turn+1&&integer(o.clock,s.clock,1000000000));
      s.turn++;s.clock=o.clock;s.active=true;s.actions=1;s.bonus=true;
      s.buffs=s.buffs.filter(b=>b.until===undefined||b.until>s.clock);
      const skipped=active('surge-truant');
      if(skipped){s.actions=0;s.bonus=false;extra.remove(s,skipped)}
      s.reaction=!skipped;
      if(!clair){s.surged=false;nested.mood(s,o)}
      const loss=s.brainRot?Math.min(s.psi,surges[39].effect.turnStartPsiLoss):0;
      s.psi-=loss;
      if(!clair&&s.repeat){
        s.repeat--;
        return {loss,forced:surge(s,true)};
      }
      return {loss};
    }
    if(kind==='end'){
      check(s.active);nested.end(s,o);s.active=false;s.actions=0;s.bonus=false;return {};
    }
    if(kind==='combat-end'){
      check(!clair&&!s.active);s.brainRot=false;
      s.buffs=s.buffs.filter(b=>b.mode!=='exp-hubris');return {};
    }
    if(kind==='day'){
      check(clair&&!s.active&&o.day===s.day+1);
      s.day++;s.omens=g.omensPerDay;return {omens:s.omens};
    }
    if(kind==='chaos'){
      // Already adjudicated host transition only. No assumed action price.
      check(!clair&&level>=3&&s.active&&!s.surged&&!nested.incapacitated(s,actor)&&o.adjudicated===true&&own(g.minimumD20ByState,o.state));
      s.chaos=o.state;return {minimum:g.minimumD20ByState[o.state]};
    }
    if(kind==='roll'){
      check(s.active&&own(s.units,o.source)&&s.units[o.source].hp&&
        ['attack','save','check'].includes(o.type)&&o.plain===true);
      const modifiers=nested.roll(s,o);
      spells.attack(s,o,modifiers);
      const buffs=s.buffs.filter(b=>b.target===o.source);
      const field={check:'checkBonus',attack:'attackBonus'}[o.type];
      const bonus=buffs.reduce((sum,b)=>sum+(b[field]??0),0);
      if(o.type==='attack')legal(s,o);
      const ac=o.type==='attack'?s.buffs.filter(b=>b.target===o.target).reduce((sum,b)=>sum+(b.ac??0),0):0;
      check(Number.isSafeInteger(o.mod)&&Number.isSafeInteger(o.dc));
      if(o.type==='save'){
        const blocked=extra.find(s,o.source,'surge-amnesia');
        if(blocked){check(key(o.ability));if(blocked.autoFailSaves.includes(o.ability))return {automatic:true,passes:false}}
        if(!clair)return R.resolve({kind:'save',mod:o.mod+modifiers.mod,dc:o.dc,disadvantage:modifiers.disadvantage,advantage:modifiers.advantage,bonus:modifiers.bonus},draw);
        return save(s,o.source,o.mod,o.dc,draw);
      }
      if(o.type==='attack'){
        check(!extra.find(s,o.source,'card-tyrant')&&!extra.find(s,o.source,'surge-panic')&&
          !extra.find(s,o.source,'surge-narcolepsy')&&!extra.find(s,o.target,'surge-narcolepsy'));
        if(extra.find(s,o.target,'surge-return-to-earth'))check(o.dc===10);
      }
      const attack=o.type==='attack';
      const unseen=attack&&extra.find(s,o.source,'surge-step-from-sight');
      const hidden=attack&&extra.find(s,o.target,'surge-step-from-sight');
      const reaped=attack&&extra.find(s,o.source,'card-reaper');
      if(reaped)check(typeof s.units[o.source].undead==='boolean');
      if(unseen||hidden)check(o.ordinarySight===true);
      const roll=R.resolve({kind:o.type,mod:o.mod+bonus+modifiers.mod,dc:o.dc+ac+modifiers.ac,
        advantage:Number(!!unseen)+modifiers.advantage,bonus:modifiers.bonus,
        disadvantage:Number(!!hidden)+modifiers.disadvantage+Number(!!reaped&&s.units[o.source].undead)},n=>o.source===actor?floor(draw(n),o.type):draw(n));
      if(modifiers.crit)nested.critical(s,o.source,roll);
      if(attack&&!roll.passes&&o.melee===true&&nested.get(s,o.target,'cloak-of-air'))
        roll.wind={source:o.source,target:o.target,mod:o.mod+bonus+modifiers.mod};
      if(unseen)extra.remove(s,unseen);
      const slayer=buffs.find(b=>b.criticalThreshold);
      if(o.type==='attack'&&slayer&&roll.kept>=20+slayer.criticalThreshold)roll.passes=roll.crit=true;
      return roll;
    }
    check(s.active&&u.hp&&!nested.incapacitated(s,actor)&&!u.incapacitated&&o.allowed===true&&!active('surge-narcolepsy')&&
      !active('surge-amnesia'));
    if(kind==='keep'){
      check(clair&&s.held?.next===s.revision);
      return {held:s.held.id};
    }
    if(kind==='draw'){
      check(clair&&s.bonus&&s.index<deck.length);
      if(o.pay==='omen'){check(s.omens>0);s.omens--}
      else{check(o.pay==='psi'&&s.psi>=2&&!active('card-archwizard'));s.psi-=2}
      s.bonus=false;
      const replaced=s.held?.id??null;
      s.held={id:deck[s.index++],next:s.revision+1};
      return {card:s.held.id,replaced,pay:o.pay};
    }
    if(kind==='play'){check(clair);return use(s,o,draw)}
    const talent=kind==='beam'||kind==='thrust';
    check(talent||kind==='power');
    const p=M.powers.preview(sheet,talent?{id:kind==='beam'?'energy-beam':'mind-thrust'}:o);
    check(!p.reasons.length&&!p.dependencies.length&&!p.concentration&&!p.requires.length&&!p.requiresMode);
    if(nested.paidModes.includes(p.mode)){
      const result=nested.paid(s,p,o,draw,profile.dc);
      if(!clair)result.wild=surge(s);
      result.remaining=s.psi;
      return result;
    }
    const ward=p.mode==='frozen-sanctuary',heal=p.mode==='mend-wounds',touch=p.mode==='corrosive-touch';
    check(talent?p.kind==='talent':p.kind==='discipline'&&p.cost>0);
    const v=legal(s,o);
    if(ward)check(o.target===actor&&!v.temp&&p.timing==='bonus'&&s.bonus);
    else{
      check(p.timing==='action'&&s.actions>0);
      if(heal||touch)check(o.inReach===true);
      else check((talent||p.mode==='psionic-blast')&&o.visible===true&&o.target!==actor&&
        integer(o.feet,0,p.info.target.range));
    }
    const free=!!(active('card-archwizard')||active('surge-eureka'));
    const paid=free?0:p.cost;
    check(s.psi>=paid);
    if(ward)s.bonus=false;else s.actions--;
    s.psi-=paid;
    if(heal)check(!extra.find(s,o.target,'card-reaper'));
    const damaging=!heal&&!ward;
    if(damaging){
      // These combinations require the single hit/redirect adapter.
      check(!extra.find(s,o.target,'card-martyr')&&!extra.find(s,o.target,'card-balance')&&
        !extra.find(s,o.target,'surge-narcolepsy'));
    }
    if(p.info.effect.save)check(!nested.get(s,o.target,'comforting-aura')&&!nested.get(s,o.target,'exp-twist-of-fate')&&!nested.get(s,o.target,'precognitive-hunch'));
    const opts={disadvantage:!!s.heightened&&v.side==='enemy'};
    if(kind==='beam')opts.type=o.type;
    const {target,record,...out}=UA.resolve({id:p.id,mode:p.mode,cost:p.cost,level,intelligence:profile.scores.int},
      v,n=>!damaging||n===20?draw(n):active('surge-devastating-psionics')?n:floor(draw(n),'damage'),opts);
    Object.assign(v,target);
    delete s.heightened;
    if(damaging&&active('surge-step-from-sight'))extra.remove(s,active('surge-step-from-sight'));
    if(!clair&&!talent)out.wild=surge(s);
    return {...out,paid,remaining:s.psi};
  }
  const book=journal({version:3,pin:M.revision,context,units,offers,deck,wild,...(reader?{drawReceipts}:{}),...(audit?{wildReceipts}:{})},initial,step);
  // Host observations cannot be submitted as player actions.
  function submit(state,cmd,event){
    plain(cmd);fields(cmd,['actor','offer','revision','request']);
    check(own(offers,cmd.offer)&&['start','end','day','combat-end','chaos','roll',...extra.events,...nested.events,...spells.events].includes(offers[cmd.offer].kind)===event);
    return book.send(state,cmd);
  }
  return Object.freeze({...book,...(reader?{cardChoices(state,seat){
    const s=JSON.parse(book.checkpoint(state).text);
    if(seat!==actor||!s.active||!s.units[actor].hp||s.units[actor].incapacitated)return [];
    const available=drawReceipts[s.index]?.revision===s.revision;
    return require('./n54-controls.cjs').choices(s,seat)
      .filter(c=>available||c.kind!=='draw'&&!c.redraw)
      .map(c=>c.kind==='draw'?{...c,replacing:s.held?.id??null}:c);
  }}:{}),powerChoices(state,seat){
    book.checkpoint(state);
    return nested.choices(state,seat,sheet,offers);
  },send:(s,c)=>submit(s,c,false),observe:(s,c)=>submit(s,c,true)});
}
module.exports={open};
