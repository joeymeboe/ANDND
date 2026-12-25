// Optional boundary for a two-seat House room. Battle owns initiative,
// armor, attack rolls and HP. Keep the spell ledger authoritative for
// durations and concentration, including Bless on the caster's own save.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C}=require('./game-runtime.cjs');
const Battle=require('./dm-house-battle43.cjs');
const House=require('./dm-house-events43.cjs');
const Timing=require('../game/spell-timing.js');
const Support=require('./spell-support.cjs');
const Focus=require('./spell-focus.cjs');
const encounter=require('./spell-world/encounter.cjs');
const continuity=require('./spell-world/continuity.cjs');
const Riders=require('./spell-build/pilot/attacks-riders.cjs');
const Hold=require('./spell-build/integration/overnight-combat-hold.cjs');
const check=ok=>{if(!ok)throw Error('Room turn unavailable.')};
const integer=Number.isSafeInteger;
const seats=['hero','ally'];
const timed=['guidance','resistance','bless','shield-of-faith','detect-magic'];
const enemyRiders=['guiding-bolt','ray-of-frost','shocking-grasp','chill-touch','vicious-mockery','frostbite'];
const flags=['surprised','dodge','frozen','poisoned','immune','grab','fail','pass','shield','reacted'];
const types=['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing',
  'poison','psychic','radiant','slashing','thunder'];

// Only ordinary attacks. A single source is important here. An earlier
// failed save could drop a ward before the next attack in a multiattack.
function profile(p,foes){
  check(p&&p.special==null&&typeof p.label==='string'&&p.label.trim()&&p.multi===1&&
    integer(p.dex)&&integer(p.attack)&&integer(p.attack+20)&&integer(p.ac)&&p.ac>0&&
    types.includes(p.type)&&Array.isArray(p.damage)&&p.damage.length===3&&
    p.damage.every(integer)&&foes.length===1);
  const [foe]=foes,[count,die,mod]=p.damage;
  check(foe.reviewed===true&&!foe.conditions?.length&&foe.ac===p.ac&&integer(foe.maxHp)&&foe.maxHp>0&&
    (p.hp===undefined||p.hp===foe.maxHp)&&count>0&&die>=2&&die<=100&&
    integer(2*count*die)&&integer(2*count*die+mod)&&count<=1000);
  for(const key of ['immune','resist'])check(Array.isArray(p[key])&&
    p[key].every(type=>types.includes(type))&&equal(p[key],foe[key]??[]));
  return Math.max(0,2*count*die+mod);
}
function turnNumber(f){
  const number=3*(f.round-1)+f.index;
  check(integer(number)&&number>=0&&integer(number+3));
  return number;
}
function concentrations(s){
  const rows=[];
  // Instant attacks can leave a rider on the opponent. Keep these out of
  // Battle's party concentration projection. No other timed attack is safe
  // here without additional enemy behaviour or a save.
  for(const e of s.effects)if(!e.concentration){
    check(s.turnNo===turnNumber(s.roomHost.fight)&&enemyRiders.includes(e.spell)&&
      e.concentration===false&&e.target===s.encounter.foeIds[0]&&e.until===null&&
      integer(e.start)&&e.start<=s.clock&&integer(e.instance)&&e.instance>0&&e.instance<=s.revision&&
      !e.suppressed&&!e.condition&&!e.linkMask&&integer(e.through)&&
      e.through>=s.turnNo&&e.through<=s.turnNo+3);
    if(e.spell==='chill-touch')check(e.undead===(s.units[e.target].type==='undead')&&integer(e.blockBefore));
  }
  for(const k of seats){
    const focus=Focus.current(s,k);
    const effects=s.effects.filter(e=>e.caster===k&&e.concentration);
    if(!effects.length)continue;
    const {spell,instance,until,start}=effects[0];
    const targets=effects.map(e=>e.target),seconds=until-s.clock;
    check((timed.includes(spell)||Hold.ids.includes(spell))&&focus?.instance===instance&&integer(instance)&&instance>0&&instance<=s.revision&&
      integer(start)&&start>=0&&start<=s.clock&&integer(until)&&seconds>0&&
      until-start===(['detect-magic','shield-of-faith'].includes(spell)?600:60)&&
      (spell!=='detect-magic'||targets[0]===k)&&
      new Set(targets).size===targets.length&&(spell==='bless'||targets.length===1));
    if(Hold.ids.includes(spell)){
      Hold.validate(s,effects[0]);
      continue;
    }
    for(const e of effects)check(seats.includes(e.target)&&e.concentration===true&&
      !e.suppressed&&!e.condition&&!e.linkMask&&e.start===start&&e.until===until);
    const left=Math.ceil(seconds/6);
    rows.push({caster:k,spell,targets,left,seconds:6*left-seconds});
  }
  check(s.effects.every(e=>seats.includes(e.caster)));
  return rows;
}
function scene(n,actor,geometryFor){
  const g=geometryFor(n,actor);
  check(g?.mode==='room'&&g.stamp===n.sceneStamp&&g.observers?.[actor]?.ids.includes(actor)&&
    (g.actor===undefined||g.actor===actor));
}
// Menu availability must be identical for every possible attack roll.
// Never run Battle on a preview, even on a copied dice cursor.
function current(n,{library,foes,anchor,opponent}){
  const h=n.roomHost,f=h.fight,frame=n.encounter;
  const bound=profile(opponent,foes);
  const projection=continuity.state(n);
  check(n.context==='room'&&!projection.held&&!n.turn.prompt&&!Object.keys(n.turn.held).length&&
    !h.ending&&!h.withdrawn&&!h.pursuit&&!h.world.returning&&!h.world.rider&&
    !h.buffs?.length&&!h.concentrations?.length&&!h.inspirations?.length&&
    !h.senses?.length&&!h.checkAids?.length&&!f.help&&f.id!=='mound'&&
    h.clock===n.clock&&integer(h.clock)&&h.clock>=0&&integer(h.dice)&&h.dice>=0&&
    integer(h.seed)&&typeof h.play==='string'&&/^[0-9a-f]{32}$/.test(h.play)&&
    f.party.length===2&&seats.every(k=>f.party.includes(k))&&
    f.order.length===3&&[...seats,'enemies'].every(k=>f.order.includes(k))&&
    f.order[f.index]===h.actor&&h.actor===n.turn.active&&integer(f.index)&&
    integer(f.round)&&f.round>0&&f.round===frame.round&&f.place===frame.source&&
    f.used===projection.used&&f.bonus===!n.turn.bonus&&[0,1].includes(n.turn.actions));
  const measured=encounter.room({...h,fight:{...f,used:false}},foes,anchor);
  check(equal(measured.units,frame.units)&&equal(measured.foeIds,frame.foeIds));
  const foe=foes[0],unit=n.units[foe.id];
  check(unit.reviewed===true&&unit.maxHp===foe.maxHp&&unit.type===foe.type&&
    equal(unit.resist,foe.resist)&&equal(unit.immune,foe.immune));
  for(const u of Object.values(n.units))check(integer(u.hp)&&u.hp>0&&u.hp<=u.maxHp&&
    !u.dead&&!u.incapacitated&&!u.temp&&!u.tempHp&&!u.exhaustion&&!u.conditions.length);
  for(const k of seats){
    const a=h.sheets[k],m=h.members[k],e=f.effects[k],p=C.profile(a),u=n.units[k];
    check(n.casters[k].edition===library.edition&&!a.cards&&!a.pugilist&&!a.cardTemp&&
      !m.fallen&&!m.emerged&&!m.bound&&!m.exhaustion&&!m.useInspiration&&!m.injured&&!m.strain&&
      Object.keys(e).every(key=>flags.includes(key))&&
      !e.frozen&&!e.poisoned&&!e.grab&&!e.surprised&&!e.shield&&!e.fail&&!e.pass&&
      n.turn.reactions[k]===!e.reacted&&p.ac===u.ac&&p.conSave===u.conSave&&
      !u.saveModifiers&&equal(p.resistances,u.resist)&&p.maxHp-m.drain===u.maxHp);
  }
  if(n.turnNo!==undefined){
    check(n.turnNo===turnNumber(f));
    if(n.effects.some(e=>e.spell==='frostbite'))check(typeof opponent.weapon==='boolean');
    for(const key of ['saves','saveModifiers','autoFailSaves','conditionImmunities','metalArmor','size'])
      check(equal(unit[key],foe[key]));
  }
  return {bound,active:concentrations(n)};
}
function plan(n,options){
  const {opponent}=options,h=n.roomHost,f=h.fight;
  const {bound,active}=current(n,options);
  const enemy=f.order[(f.index+1)%3]==='enemies',step=f.index+(enemy?2:1);
  const actor=f.order[step%3],wrap=step>=3,early=enemy&&f.index===2;
  if(wrap){
    const stop=h.clock+6;
    check(integer(stop)&&!h.delays.some(d=>d.at<=stop)&&seats.every(k=>{
      const m=h.members[k];
      return (!m.light||m.light.until>stop)&&!m.immune.some(at=>at>h.clock&&at<=stop);
    }));
  }
  // Battle always attacks the first standing party member. Admit the
  // crossing only when even a critical hit cannot change that roster.
  const target=f.party[0],a=h.sheets[target],skip=enemy&&Hold.skipped(n,early);
  if(enemy&&!skip){
    const max=n.units[target].resist.includes(opponent.type)?Math.floor(bound/2):bound;
    // The House save resolver accepts DCs through 30.
    check(max<a.hp&&Math.floor(max/2)<=30&&!Focus.canOffer(n,target));
    if(n.turn.reactions[target])check(!(a.prepared.includes('shield')&&a.slots[0])&&
      !(a.cls==='rogue'&&a.subclass==='mastermind'));
  }
  return {actor,enemy,wrap,early,target,active,skip};
}
function preview(s,options){
  const n=structuredClone(s),{actor}=plan(n,options);
  scene(n,actor,options.geometryFor);
  return actor;
}
// Battle rolled the actual House CON save, including any Lucky reroll.
// Reuse its face. A live Bless adds just its d4 from the same cursor.
// No other attack or save can intervene in this narrowly admitted turn.
function concentration(n,target,loss,rows){
  const h=n.roomHost,focus=Focus.current(n,target);
  const saves=rows.filter(r=>r.cause.startsWith('concentration.'));
  check(saves.length===Number(!!loss&&!!focus));
  if(!saves.length){n.revision++;return n}
  const [row]=saves,save=row.data.save;
  check(row.target===target&&save.skill==='con'&&save.faces.length===1&&
    save.total===save.faces[0]+n.units[target].conSave);
  const out=Focus.resolve(n,{actor:target,instance:focus.instance,revision:n.revision,
    reason:'damage',damage:loss},(sides,i)=>{
    if(!i){check(sides===20);return save.faces[0]}
    check(i===1&&sides===4);
    return House.die(h,4);
  });
  check(out.lastFocus.dc===save.dc);
  row.line=out.lastFocus.ended?'Your concentration ends.':'You maintain concentration.';
  out.roomHost=h;
  return out;
}
function change(s,options){
  let n=structuredClone(s);
  const {actor,enemy,wrap,early,target,active,skip}=plan(n,options);
  const h=n.roomHost,f=h.fight,rows=[],round=f.round;
  // Battle ticks its own timed projection at the actual round boundary.
  // Let the spell clock cross on the same side of the enemy action.
  if(active.length)h.concentrations=active;
  // Battle has one disadvantage input for this single, ordinary swing.
  // Project a penalty only during that roll, preserving any real Dodge.
  // An expired penalty, missed attack or skipped turn cannot carry over.
  const penalty=enemy&&!skip&&n.turnNo!==undefined&&(
    Riders.modifiers({...n,turnNo:n.turnNo+1},n.encounter.foeIds[0],target).disadvantage||
    n.effects.some(e=>e.through>=n.turnNo+1&&
      (e.spell==='vicious-mockery'||e.spell==='frostbite'&&options.opponent.weapon)));
  const projected=penalty&&!f.effects[target].dodge;
  if(projected)f.effects[target].dodge=true;
  const advance=skip?Hold.advance:Battle.advance;
  const result=advance(h,f,options.opponent,{action:'end',key:h.actor},rows);
  if(projected)f.effects[target].dodge=false;
  if(active.length)delete h.concentrations;
  check(!result&&!f.reaction&&h.actor===actor&&f.round===round+Number(wrap)&&integer(h.dice)&&
    h.clock===s.clock+6*Number(wrap)&&!f.used&&!f.bonus);
  const strikes=rows.filter(r=>r.cause.startsWith('foe.'));
  check(strikes.length===Number(enemy&&!skip)&&rows.every(r=>r.cause==='round.'+f.round||
    r.cause.startsWith('foe.')||r.cause.startsWith('concentration.')));
  if(early)Support.advance(n,6);
  const loss=n.units[target].hp-h.sheets[target].hp;
  if(enemy&&!skip){
    const [hit]=strikes;
    check(hit.target===target&&hit.data.loss===loss&&h.sheets[target].hp>0);
    // A stat block label is private. Keep only the witnessed HP outcome.
    hit.line=h.sheets[target].name+(loss?' lost '+loss+' HP.':' took no damage.');
    n.units[target].hp=h.sheets[target].hp;
  }else check(!loss&&h.dice===s.roomHost.dice);
  n=skip?Hold.repeat(n):concentration(n,target,loss,rows);
  if(wrap&&!early)Support.advance(n,6);
  check(n.clock===h.clock);
  House.saveLines(h,rows);
  const text=rows.filter(r=>r.audience.includes(actor)).map(r=>r.line).join(' ');
  if(skip)n.houseResult='The opponent lost its turn to paralysis.';
  else if(text)n.houseResult=text;
  else delete n.houseResult;
  n.turn=Timing.next(n.turn,actor);
  if(n.turnNo!==undefined){
    n.turnNo=turnNumber(f);
    Riders.clean(n);
    // This opponent has no reaction path. Its next initiative, even when
    // crossed inside Battle.advance, ends the Grasp restriction.
    n.effects=n.effects.filter(e=>!['shocking-grasp','vicious-mockery','frostbite'].includes(e.spell)||e.through>=n.turnNo);
  }
  for(const k of seats)check(n.turn.reactions[k]===!f.effects[k].reacted);
  delete n.encounter;
  n=encounter.attach(n,encounter.room(h,options.foes,options.anchor));
  scene(n,actor,options.geometryFor);
  return n;
}
function combat(options){
  return require('./spell-build/integration/overnight-combat.cjs').create(options,current,turnNumber);
}
function terminal(options,receipt){
  return require('./spell-build/integration/overnight-combat-terminal.cjs').terminal(options,receipt);
}
module.exports={preview,change,combat,terminal};
