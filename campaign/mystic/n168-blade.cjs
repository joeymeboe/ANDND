'use strict';
// Isolated host adapter. Only a verified equipment event can replace the
// held item. The projection does not choose a Smite trigger or cone size.
const {check,key,integer,fields}=require('../rules-expansion/record.cjs');
const G=require('../spell-world/geometry.cjs');
const {point}=require('./n147-footprint.cjs');
const E=require('./effects.cjs'),R=require('../spell-engine/rolls.cjs');
const great='exp-great-weapon-fighting',duel='exp-dueling',bow='exp-archery',thrown='exp-thrown-weapon-fighting';
// Reviewed one-mode subset of CreatorGear, normal range only. Versatile
// weapons here use a one-handed grip. Loading weapons are not bows.
const weapons={
  greatclub:[great,1,8,'bludgeoning',5],greatsword:[great,2,6,'slashing',5],
  mace:[duel,1,6,'bludgeoning',5],spear:[duel,1,6,'piercing',5],
  shortbow:[bow,1,6,'piercing',80],longbow:[bow,1,8,'piercing',150],
  javelin:[duel,1,6,'piercing',5],handaxe:[duel,1,6,'slashing',5]
};
const throwable={javelin:30,spear:20,handaxe:20};
function verify(sheet){
  const p=sheet?.profile,b=p?.orderBenefits;
  check(sheet?.order==='blade'&&p.order==='blade'&&b.actor===sheet.actor&&p.level===sheet.level&&
    p.training.weapons.includes('martial')&&['medium','heavy','shields'].every(t=>p.training.armor.includes(t)));
  return p;
}
function initial(sheet){
  const p=verify(sheet),gear=p.equipment;
  const items=gear.inventory.filter(x=>x.owner===p.actor&&Object.hasOwn(weapons,x.type));
  const held=items.filter(x=>x.equipped);
  check(held.length<=1);
  return {weapon:held[0]?.type??null,style:null,arrows:gear.ammoMax.arrows??0,
    stock:Object.fromEntries(items.map(x=>[x.type,x.quantity]))};
}
function get(s,k,sheet){
  check(sheet?.actor===k&&s.seats[k]?.level===sheet.level);
  const p=verify(sheet),a=s.seats[k],u=s.units[k],b=a.arsenal;
  check(b&&u.hp>0&&!u.dead&&!u.incapacitated&&!u.controller&&!u.strain);
  return {p,a,u,b};
}
function equip(s,o,sheet){
  fields(o,['verified','event','kind','actor','revision','accepted','before','weapon']);
  const {p,b}=get(s,o.actor,sheet);
  check(o.event===true&&o.accepted===true&&!s.active&&!s.pending&&o.before===b.weapon&&o.weapon!==b.weapon&&
    key(o.weapon)&&Object.hasOwn(weapons,o.weapon)&&b.stock[o.weapon]>0&&
    (!p.equipment.shield||![great,bow].includes(weapons[o.weapon][0])));
  b.weapon=o.weapon;
  return {weapon:b.weapon};
}
function profile(p,b,style,policy){
  const w=b.weapon;
  check(key(w)&&Object.hasOwn(weapons,w)&&b.stock[w]>0&&b.style===style&&p.orderBenefits.styles.includes(style));
  const [group,dice,die,type,feet]=weapons[w],toss=style===thrown;
  check(toss?Object.hasOwn(throwable,w):group===style);
  check(!(p.equipment.shield&&[great,bow].includes(style)));
  const ability=p.level>=3?'int':style===bow?'dex':'str',mod=p.mods[ability];
  if(toss)check(policy.thrownDamage===2);
  return {weapon:w,ability,bonus:mod+p.proficiency+(style===bow?2:0),
    damage:mod+(style===duel?2:toss?policy.thrownDamage:0),
    dice,die,type,feet:toss?throwable[w]:feet};
}
function targets(s,o,placement,layout,stats,tech,policy){
  const k=o.actor,u=s.units[k],ids=o.targets,style=o.style;
  check(o.targetApproved===true&&o.clear===true&&o.visible===true&&Array.isArray(ids)&&
    integer(ids.length,1,64)&&ids.every(key)&&new Set(ids).size===ids.length);
  const area=tech&&(style===duel||style===thrown);
  const range=area&&style===thrown?stats.feet+tech.radius:area?policy.coneFeet:stats.feet;
  const fp=placement.footprint(s,k,range);
  check(fp&&ids.every(id=>fp.creatures.includes(id)&&id!==k));
  for(const id of ids){
    const v=s.units[id];
    check(v.side==='enemy'&&!s.seats[id]&&!v.controller&&!v.concentration&&!v.native&&!v.regrowth&&
      !v.invisible&&!v.nonmagicalResist?.length&&integer(v.ac,1,100)&&integer(v.maxHp,1,1000000)&&
      integer(v.hp,1,v.maxHp)&&integer(v.temp??0,0,1000000)&&!v.dead&&E.allowedAttack(s,k,id));
  }
  const first=s.units[ids[0]].position;
  check(G.distance(u.position,first)>0&&G.distance(u.position,first)<=(area&&style===duel?range:stats.feet));
  if(style===bow||style===thrown){
    // No guessing the effect of an adjacent opponent or long range.
    check(!Object.values(s.units).some(t=>t.place===u.place&&t.side==='enemy'&&t.hp&&
      (!point(t.position)||G.distance(t.position,u.position)<=5)));
  }
  if(!area){
    check(o.cone===undefined&&ids.length<=(tech?.maxShots?.[o.cost]??1));
    return;
  }
  const room=layout.rooms.find(r=>r.id===u.place);
  let cells;
  if(style===duel){
    // A measured, owner-approved cone is required. Never infer a cone
    // aperture from a weapon range or ask a client to enumerate actors.
    check(Array.isArray(o.cone)&&o.cone.length&&o.cone.every(point)&&o.coneApproved===true);
    cells=o.cone;
    check(new Set(cells.map(G.key)).size===cells.length&&cells.every(c=>G.key(c)!==G.key(u.position)));
  }else{
    check(o.cone===undefined&&tech.radius===15&&tech.miss==='half');
    cells=G.graph({cells:room.cells.map(c=>c.position),links:room.links??[]}).burst(first,tech.radius);
  }
  const known=new Set(fp.cells.map(G.key)),inside=new Set(cells.map(G.key));
  check(cells.every(c=>known.has(G.key(c))));
  for(const [id,v] of Object.entries(s.units)){
    if(v.place!==u.place||v.kind==='object'||!v.hp||v.dead)continue;
    check(point(v.position)&&inside.has(G.key(v.position))===ids.includes(id));
  }
}
function action(s,o,sheet,placement,layout,policy){
  const k=o.actor,{p,a,u,b}=get(s,k,sheet);
  check(s.active===k&&!s.pending&&o.verified===true&&o.allowed===true&&!a.used.includes('action')&&
    p.orderBenefits.styles.includes(o.style));
  const common=['actor','kind','revision','verified','allowed','style','dice'];
  const style=o.style,switching=o.kind==='blade-style';
  let stats,tech,paid=0;
  if(switching){
    fields(o,common,['event']);
    check(style!==b.style);
  }else{
    fields(o,[...common,'weapon','id','cost','targets','visible','clear','targetApproved'],['event','cone','coneApproved','reroll']);
    check(o.kind==='blade-attack'&&o.weapon===b.weapon&&!u.blinded&&u.canSee!==false&&
      !Object.values(s.seats).some(x=>x.concentration?.target===k));
    stats=profile(p,b,style,policy);
    if(o.reroll!==undefined)check(style===great&&typeof o.reroll==='boolean');
    if(o.id==='strike')check(o.cost===0);
    else{
      tech=p.orderBenefits.techniques.find(t=>t.style===style&&t.id===o.id);
      check(p.level>=3&&tech&&tech.costs.includes(o.cost)&&o.cost<=sheet.limit&&a.psi>=o.cost);
      paid=o.cost;
      if(style===great)check(policy.smite==='action');
      if(style!==bow)check(policy.extra==='psychic');
      if(style===duel)check(integer(policy.coneFeet,5,60)&&policy.flourish==='strike-each'&&
        integer(u.ac,1,100)&&integer(u.speed,0,1000)&&!b.flourish);
      if(style===thrown)check(policy.shockwave==='impact-strike-each');
    }
    targets(s,o,placement,layout,stats,tech,policy);
    if(style===bow)check(b.arrows>=o.targets.length);
  }
  const buff=tech?.byCost?.[paid];
  const blade={style,previous:b.style,weapon:b.weapon,count:o.targets?.length??0,
    ...(stats?{stats,reroll:o.reroll===true}:{}),...(style===bow?{arrows:b.arrows}:{}),
    ...(style===thrown?{copies:b.stock[b.weapon]??0}:{}),
    ...(tech?.extraDiePerPsi?{extra:{dice:paid,die:tech.extraDiePerPsi,type:policy.extra}}:{}),
    ...(buff?{untilOwnStart:buff}:{})};
  const quote={actor:k,id:switching?'exp-mystic-arsenal':o.id,mode:style,timing:'action',
    paid,asPsi:0,before:a.psi,after:a.psi-paid,recovery:false,replacing:null,blade};
  return {quote,apply(draw){
    a.used.push('action');
    if(switching){b.style=style;return {quote,result:{style}}}
    a.psi-=paid;
    if(style===bow)b.arrows-=o.targets.length;
    if(style===thrown){b.stock[b.weapon]--;b.weapon=null}
    const hits=o.targets.map(id=>{
      const v=s.units[id],attack=R.resolve({kind:'attack',dc:v.ac,mod:stats.bonus,...E.modifiers(s,'attack',k,id)},draw);
      if(!attack.passes&&!(tech&&style===thrown))return {id,attack};
      const weapon=R.dice(draw,stats.die,stats.dice,stats.damage,attack.crit);
      const rolls=weapon.values.map(n=>o.reroll&&n<=2?draw(stats.die):n);
      const parts=[{type:stats.type,sum:Math.max(0,rolls.reduce((m,n)=>m+n,stats.damage))}];
      const extra=tech?.extraDiePerPsi?R.dice(draw,tech.extraDiePerPsi,paid,0,attack.crit):null;
      if(extra)parts.push({type:policy.extra,sum:extra.sum});
      const damage=R.damage(v,parts,{savedHalf:!attack.passes},require('./n214-impact.cjs').extra(s,v,parts,!attack.passes));
      v.hp=damage.afterHP;v.temp=damage.afterTemp;
      return {id,attack,weapon,rolls,extra,damage};
    });
    if(buff){
      b.flourish={...buff};u.ac+=buff.ac;u.speed+=buff.speed;
    }
    return {quote,result:{hits,...(paid?{orderSpent:{actor:k,amount:paid,id:o.id}}:{}),
      ...(style===bow?{arrows:b.arrows}:{}),...(style===thrown?{copies:b.stock[o.weapon]}:{})}};
  }};
}
function start(a,u){
  const buff=a?.arsenal?.flourish;
  if(buff){u.speed-=buff.speed;u.ac-=buff.ac;delete a.arsenal.flourish}
}
module.exports={initial,equip,action,start};
