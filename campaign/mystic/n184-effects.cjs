'use strict';
// Shared measured-event calculus. Counts do not stack duplicate sources of one effect.
const {check,integer,key}=require('../rules-expansion/record.cjs');
const G=require('../spell-world/geometry.cjs'),R=require('../spell-engine/rolls.cjs'),E=require('./effects.cjs');
const {same,point,pos}=require('./n147-footprint.cjs');
const active=(s,k)=>s.units[k]?.hp>0&&!s.units[k].dead&&!s.units[k].incapacitated;
const ally=(s,k,t)=>k===t||!!s.units[k].side&&s.units[k].side===s.units[t]?.side;
const near=(s,k,t,n)=>s.units[k].place===s.units[t]?.place&&point(s.units[k].position)&&point(s.units[t].position)&&
  G.distance(s.units[k].position,s.units[t].position)<=n;
const focus=(s,k)=>s.seats[k]?.focus;
const has=(s,k,m)=>s.school.rows.some(r=>r.targets.includes(k)&&r.mode===m);
const rows=(s,k)=>s.school.rows.filter(r=>r.targets.includes(k));
const seeing=(s,P,k,t,n=10000)=>k===t||!s.units[k].blinded&&s.units[k].canSee!==false&&
  !s.units[t].concealed&&P.footprint(s,k,n)?.creatures.includes(t);
const immune=(s,k,c)=>{
  const u=s.units[k],f=focus(s,k);
  if(s.school.physical&&f==='exp-titanic-presence'&&['prone','restrained'].includes(c))return true;
  if(s.school.travel&&has(s,k,'exp-panacea')&&['blinded','poisoned','paralyzed','petrified','disease'].includes(c))return true;
  if(s.school.awake&&(f==='exp-mantle-of-insanity'&&['confusion','domination'].includes(c)||
    f==='exp-psychic-distortion'&&c==='blinded'||c==='surprised'&&has(s,k,'danger-sense')))return true;
  return u.conditionImmune?.includes(c)||u.conditionImmunities?.includes(c)||
    ['charmed','frightened'].includes(c)&&(f==='exp-crown-of-apathy'||has(s,k,'exp-abate'))||
    c==='rage'&&has(s,k,'exp-abate')||c==='asleep'&&f==='exp-mantle-of-serenity'||
    c==='surprised'&&f==='exp-crown-of-suffering';
};
function modifiers(s,k,kind,target,P){
  const base=E.modifiers(s,kind,k,target),bonus=[];
  const f=focus(s,k);
  if(kind==='check'&&['Investigation','Perception'].includes(target)&&s.school.rows.some(r=>
      r.mode==='aura-of-jubilation'&&near(s,k,r.owner,60)&&seeing(s,P,k,r.owner)))base.disadvantage++;
  if(kind==='save'&&target==='concentration'&&f==='exp-crown-of-regret')base.advantage++;
  if(kind==='save'&&target==='paralyzed'&&f==='exp-mantle-of-serenity')base.advantage++;
  if(kind==='save'&&target==='frightened'&&Object.keys(s.seats).some(t=>focus(s,t)==='mantle-of-courage'&&
    ally(s,k,t)&&near(s,k,t,10)&&seeing(s,P,k,t)))base.advantage++;
  if(kind==='save'&&has(s,k,'comforting-aura'))bonus.push(4);
  if(kind==='attack'){
    if(has(s,target,'exp-delirium')){
      if(near(s,k,target,5))base.advantage++;else base.disadvantage++;
    }
    if(s.school.rows.some(r=>r.mode==='commanders-sight'&&r.targets.includes(target)&&k!==r.owner&&ally(s,k,r.owner)||
      r.mode==='aura-of-bloodletting'&&near(s,r.owner,k,60)))base.advantage++;
    if(Object.keys(s.seats).some(t=>t!==target&&focus(s,t)==='crown-of-rage'&&
      !ally(s,t,k)&&near(s,k,t,5)))base.disadvantage++;
  }
  return {...base,bonus};
}
function roll(s,k,spec,target,P,draw){
  const mods=modifiers(s,k,spec.kind,target,P);
  if(s.school.elemental){
    if(spec.kind==='check'&&focus(s,k)==='mastery-of-force'&&target==='Athletics')mods.advantage++;
    if(spec.kind==='attack'){
      if(has(s,k,'radiant-beam'))mods.disadvantage++;
      if(has(s,target,'light')||has(s,target,'radiant-beam'))mods.advantage++;
      for(const r of rows(s,target))if(r.nextAttack&&!r.spent){r.spent=true;mods.advantage++}
    }
  }
  if(s.school.travel&&spec.kind==='check'&&has(s,k,'unwavering-eye')&&
    ['Animal Handling','Insight','Medicine','Perception','Survival'].includes(target))mods.advantage++;
  if(s.school.awake){
    if(has(s,k,'precognitive-hunch'))mods.bonus.push(4);
    if(spec.kind!=='attack'&&has(s,k,'exp-introspection'))mods.bonus.push(8);
    if(spec.kind==='save'){
      if(has(s,k,'mind-storm'))mods.disadvantage++;
      if(['int','wis','cha'].includes(target)&&has(s,k,'psychic-redoubt'))mods.advantage++;
      if(target==='wis')for(const r of rows(s,k))if(r.mode==='hammer-of-inquisition'&&!r.spent){
        mods.disadvantage++;r.spent=true;
      }
    }
    if(spec.kind==='attack'&&!spec.ranged&&has(s,target,'distracting-figment'))mods.advantage++;
  }
  if(s.school.physical)require('./n188-body.cjs').adjust(s,k,spec,mods,target);
  if(s.school.travel&&spec.ranged&&!spec.spell&&spec.kind==='attack'&&focus(s,k)==='nomadic-arrow'&&
    (mods.disadvantage||spec.disadvantage)){mods.disadvantage=0;mods.advantage=0;spec={...spec,advantage:0,disadvantage:0}}
  const out=R.resolve({...spec,...mods,advantage:mods.advantage+(spec.advantage??0),
    disadvantage:mods.disadvantage+(spec.disadvantage??0)},draw);
  if(out.kept<10&&has(s,k,'exp-redoubled-effort')){
    out.raw=out.kept;out.total+=10-out.kept;out.kept=10;out.passes=out.total>=out.dc;
  }
  if(s.school.awake&&spec.kind==='attack'&&focus(s,k)==='exp-transcendent-form'&&out.kept===19){
    out.crit=true;out.passes=true;
  }
  if(s.school.elemental&&spec.kind==='attack'&&out.crit&&focus(s,target)==='exp-mastery-of-metal')out.crit=false;
  return out;
}
function guard(s,o){
  const k=o.actor;
  if(o.event!==true||['school-step','school-attack'].includes(o.kind)){
    check(!has(s,k,'dolorous-mind'));
    if(has(s,k,'overwhelming-fury'))check(o.kind==='school-attack');
    if(has(s,k,'exp-lassitude'))check(!s.seats[k]?.used.some(a=>a!=='reaction')&&!s.school.moved.includes(k));
    if(has(s,k,'exp-crowned-in-shame'))check(!o.canSpeak&&!o.verbal);
  }
  if(o.kind==='nomad-hit'&&o.target&&has(s,o.target,'crowned-in-sorrow'))check(false);
  if(['nomad-step','school-step','school-traverse'].includes(o.kind))check(!has(s,k,'dishonor-stop'));
  if(o.kind==='nomad-step')check(!rows(s,k).some(r=>['visions-of-despair','eye-of-horror','exp-lassitude'].includes(r.mode)));
}
function available(s,k){
  if(s.school.awake&&['daze','phantom-foe','distracting-figment'].some(m=>has(s,k,m)))return false;
  return active(s,k)&&s.seats[k]&&!s.seats[k].used.includes('reaction')&&
    !['crowned-in-sorrow','exp-lassitude','dolorous-mind','overwhelming-fury'].some(m=>has(s,k,m));
}
function harm(s,k,t,type,sum,half,draw,checkFocus){
  const v=s.units[t];
  check(!v.native&&!v.controller&&!v.concentration&&!s.seats[t]?.spiritWard&&
    !Object.values(s.seats).some(a=>a.concentration?.target===k));
  const redoubt=s.school.awake&&type==='psychic'&&has(s,t,'psychic-redoubt');
  const damage=s.school.physical?require('./n188-body.cjs').hurt(s,t,[{type,sum}],half):
    E.harm(v,type,sum,half,redoubt?'intellect-fortress':focus(s,t));
  const concentration=checkFocus(s,t,damage,draw);
  return {damage,...(concentration?{concentration}:{})};
}
function attack(s,k,t,P,learned,draw,checkFocus){
  if(s.school.physical)return require('./n188-body.cjs').weapon({P,learned,checkFocus},s,k,t,draw);
  const a=s.seats[k],v=s.units[t],p=learned(s,k).profile;
  const held=p.equipment.inventory.find(i=>i.equipped&&i.owner===k&&['mace','spear'].includes(i.type));
  check(key(s.units[k].side)&&key(v.side)&&active(s,k)&&!a.knives&&!a.arsenal&&held&&v.hp&&!v.dead&&integer(v.ac,1,100)&&
    !ally(s,k,t)&&seeing(s,P,k,t,5)&&E.allowedAttack(s,k,t)&&!s.talentEffects?.some(r=>
      r.id==='mystic-charm'&&r.owner===t&&r.target===k));
  check(!rows(s,k).some(r=>r.mode==='charming-presence'&&r.owner===t));
  const ac=v.ac-(has(s,t,'exp-vendetta')?4:0);
  const hit=roll(s,k,{kind:'attack',dc:ac,mod:p.mods.str+p.proficiency},t,P,draw);
  if(!hit.passes)return {hit};
  const dice=R.dice(draw,6,1,p.mods.str,hit.crit),bonus=has(s,k,'incite-fury')?R.dice(draw,4,1,0,hit.crit):null;
  const extra=Math.max(0,...rows(s,t).filter(r=>r.mode==='exp-seething-ire'&&r.owner===k).map(r=>r.cost*2));
  const total=Math.max(0,dice.sum+(bonus?.sum??0)+extra);
  const sum=has(s,k,'exp-incite-apathy')?Math.floor(total/2):total;
  return {hit,dice,bonus,...harm(s,k,t,held.type==='spear'?'piercing':'bludgeoning',sum,false,draw,checkFocus)};
}
function speed(s,k){
  if(has(s,k,'dishonor-stop'))return 0;
  if(s.school.elemental&&(has(s,k,'frozen-rain')||has(s,k,'grasp')))return 0;
  if(s.school.travel&&(has(s,k,'step-of-a-dozen-paces')||has(s,k,'transposition')))return 0;
  if(has(s,k,'visions-of-despair')||has(s,k,'dolorous-mind')||s.units[k].immobilized)return 0;
  const n=s.units[k].speed;check(integer(n,0,1000));
  const speed=s.school.physical?require('./n188-body.cjs').body(s,k).walk:n;
  return speed+(s.school.fast===k?5:0);
}
function path(s,k,points,limit,layout,P,charge=false){
  const u=s.units[k],room=layout.rooms.find(r=>r.id===u.place);
  check(!u.prone&&room&&Array.isArray(points)&&integer(points.length,1,Math.floor(limit/5)));
  const open=P.footprint(s,k,limit)?.empty,graph=G.graph({cells:room.cells.map(c=>c.position),links:room.links});
  const out=[];let from=u.position,cost=0,direction;
  const foes=Object.keys(s.units).filter(t=>s.units[t].hp&&!ally(s,k,t)&&s.units[t].place===u.place);
  let nearest;
  if(charge){
    check(foes.length&&foes.every(t=>seeing(s,P,k,t)));
    nearest=Math.min(...foes.map(t=>G.distance(from,s.units[t].position)));
    check(foes.filter(t=>G.distance(from,s.units[t].position)===nearest).length===1);
  }
  let iceFeet=0,iceSave;
  for(const to of points){
    check(point(to)&&open?.some(p=>same(p,to))&&!out.some(p=>same(p,to))&&(to.z??0)===(from.z??0));
    const edge=graph.edge(from,to);check(edge?.walk);
    const closer=t=>G.distance(to,s.units[t].position)<G.distance(from,s.units[t].position);
    if(charge){
      const d=[to.q-from.q,to.r-from.r].join(',');
      check(!direction||direction===d);direction=d;
      check(foes.some(t=>G.distance(u.position,s.units[t].position)===nearest&&closer(t)));
    }
    check(!rows(s,k).some(r=>r.mode==='eye-of-horror'&&s.units[r.owner].place===u.place&&closer(r.owner)));
    const difficult=foes.some(t=>focus(s,t)==='crown-of-disgust'&&G.distance(to,s.units[t].position)<=5&&!immune(s,k,'frightened'));
    const aura=s.school.rows.some(r=>r.mode==='unsettling-aura'&&foes.includes(r.owner)&&
      G.distance(from,s.units[r.owner].position)<=60&&closer(r.owner)&&seeing(s,P,k,r.owner)&&!immune(s,k,'frightened'));
    const ice=s.school.elemental?s.school.rows.filter(r=>r.mode==='ice-sheet'&&r.place===u.place&&r.zone.some(p=>same(p,to))):[];
    if(ice.length){
      check(!charge&&ice.length===1);
      iceFeet+=edge.feet;
      if(iceFeet>10&&!iceSave)iceSave={index:out.length,owner:ice[0].owner,dc:ice[0].dc};
    }
    const ignore=s.school.elemental&&focus(s,k)==='mastery-of-air';
    cost+=edge.feet+5*(Number(!ignore&&(difficult||ice.length>0))+Number(aura));check(cost<=limit);
    from=to;out.push(pos(to));
  }
  return {points:out,cost,...(iceSave?{iceSave}:{})};
}
module.exports={active,ally,near,focus,has,rows,seeing,immune,modifiers,roll,guard,available,harm,attack,speed,path};
