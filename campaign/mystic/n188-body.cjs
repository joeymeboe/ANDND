'use strict';
const {check,integer}=require('../rules-expansion/record.cjs');
const R=require('../spell-engine/rolls.cjs'),F=require('../mystic10/n75-focus.cjs');
const physical=['bludgeoning','piercing','slashing'];
const rows=(s,k)=>s.school.rows.filter(r=>r.targets.includes(k)),get=(s,k,m)=>rows(s,k).find(r=>r.mode===m);
const focus=(s,k)=>s.seats[k]?.focus;
function body(s,k){
 const u=s.units[k],f=focus(s,k),all=rows(s,k),traits=all.find(x=>x.traits)?.traits??{};
 const pick=m=>all.find(x=>x.mode===m),tiny=pick('miniature-form'),ogre=pick('ogre-form');
 const baseWalk=(s.school.stepBonus===k?10:0)+(u.speed??0)+(f==='celerity'?10:0)+(pick('rapid-step')?.cost??0)*10;
 const density=pick('exp-density-shift')?.density;
 const walk=Math.max(0,Math.floor((baseWalk+(density==='light'?10:density==='heavy'?-10:0))/
   (pick('ice-spike')||pick('exp-crushing-force')||pick('exp-thorny-briars')?2:1)));
 const resist=new Set(u.resist??[]);
 if(pick('inertial-armor'))resist.add('force');
 if(f==='exp-mastery-of-stars')resist.add('radiant');
 if(f==='exp-mastery-of-sound')resist.add('thunder');
 for(const r of all){
  if(r.mode==='steel-hide')physical.forEach(t=>resist.add(t));
  if(r.mode==='energy-adaptation'||r.mode==='adaptive-shield')resist.add(r.type);
 }
 if(f==='exp-crimson-harvest')resist.add('necrotic');
 const surge=pick('surge-of-speed'),rapid=(pick('rapid-step')?.cost??0)*10;
 const water=f==='mastery-of-water';
 return {...(s.school.elemental?{jumpRatio:[(f==='exp-mastery-of-gravity'?3:2)*(density==='light'?2:1),density==='heavy'?4:2],
  instruments:f==='exp-mastery-of-sound'}:{}),
  ac:(pick('warp-armor')?10+u.dexMod:pick('inertial-armor')?.ac??u.ac??0)+(f==='mastery-of-wood-and-earth'?1:0)+(traits.acBonus??0)+(f==='iron-durability'?1:0)+(pick('iron-hide')?.cost??0),
  walk,climb:traits.climb||surge?walk:u.climb?u.climb+rapid:0,fly:pick('wind-form')?60:traits.fly?walk:u.fly??0,
  swim:water||traits.swim?walk:u.swim?u.swim+rapid:0,breathe:water||pick('water-breathing')?[...new Set([...(traits.breathe??['air']),'water'])]:traits.breathe??[],seeInvisible:traits.seeInvisible??0,
  perception:!!traits.advantage,noOpportunity:!!surge,dodge:!!pick('agile-defense'),
  ...(s.school.travel?{darkvision:f==='third-eye'?(u.darkvision>=60?u.darkvision+10:60):u.darkvision??0}:{}),
  size:tiny?'tiny':ogre?'large':u.size??null,gapInches:tiny?6:null,reach:5+(pick('exp-blessing-of-the-winds')?15:0)+(ogre?5:0)+(f==='giant-growth'?5:0),
  ...(pick('dishonor-stop')?{walk:0,climb:0,fly:0,swim:0}:{}),
  resist:[...resist],adapted:!!pick('environmental-adaptation'),needs:f==='adaptive-body'?{food:false,breath:false,sleep:false}:null};
}
function adjust(s,k,spec,mods,target){
 const b=body(s,k);
 if(spec.kind==='check'){
  if(target==='Stealth'&&b.size==='tiny'&&get(s,k,'miniature-form'))spec.mod+=5;
  if(target==='Athletics'&&get(s,k,'feat-of-strength'))spec.mod+=5;
  if(b.perception&&target==='Perception')mods.advantage++;
 }
 if(spec.kind==='save'&&target==='dex'&&b.dodge)mods.advantage++;
 if(['attack','check'].includes(spec.kind)&&get(s,k,'venom-strike'))mods.disadvantage++;
}
function hurt(s,t,entries,half=false){
 const u=s.units[t],b=body(s,t),f=focus(s,t),resist=new Set(b.resist);
 for(const {type} of entries)if(F.resists(f,type)||type==='psychic'&&get(s,t,'psychic-redoubt'))resist.add(type);
 const hits=entries.map(({type,sum})=>({type,sum:Math.max(0,sum-(physical.includes(type)&&f==='exp-draconic-might'?1:0))}));
 const damage=R.damage({...u,resist:[...resist]},hits,{savedHalf:half},require('./n214-impact.cjs').extra(s,u,hits,half));
 u.hp=damage.afterHP;u.temp=damage.afterTemp;
 if(s.school.awake)require('./n231-delirium.cjs').hit(s,u,damage);
 return damage;
}
function held(ctx,s,k,id){
 const a=s.seats[k],p=ctx.learned(s,k).profile;
 check(!a.bow?.held&&!a.arsenal&&!a.knives&&!s.units[k].disarmed);
 const weapon=p.equipment.inventory.find(i=>i.owner===k&&i.equipped&&i.quantity===1&&['mace','spear'].includes(i.type));
 check(weapon&&(!id||weapon.id===id));return weapon;
}
function weapon(ctx,s,k,t,draw,thrown=false){
 return prepareWeapon(ctx,s,k,t,thrown,null)(draw);
}
function claws(ctx,s,k,t,d){
 const run=prepareWeapon(ctx,s,k,t,false,d);
 return {choice:{attack:'melee-weapon',feet:5,count:1,damage:d},run};
}
function prepareWeapon(ctx,s,k,t,thrown,claw){
 const {X}=require('./n184-avatar.cjs'),E=require('./effects.cjs'),a=s.seats[k],p=ctx.learned(s,k).profile;
 const item=claw?null:held(ctx,s,k),u=s.units[k],v=s.units[t],b=body(s,k),buff=m=>get(s,k,m),f=focus(s,k);
 check(X.active(s,k)&&v?.hp&&!v.dead&&!v.controller&&!v.native&&!v.concentration&&!v.nonmagicalResist&&
  !s.seats[t]?.spiritWard&&!Object.values(s.seats).some(x=>x.concentration?.target===k)&&
  u.side&&v.side&&!X.ally(s,k,t)&&X.seeing(s,ctx.P,k,t,claw?5:thrown?20:b.reach)&&E.allowedAttack(s,k,t)&&
  !s.talentEffects?.some(r=>r.id==='mystic-charm'&&r.owner===t&&r.target===k)&&
  !rows(s,k).some(r=>r.mode==='charming-presence'&&r.owner===t)&&integer(v.ac,1,100));
 if(thrown)check(item.type==='spear'&&buff('exp-psychic-bond')?.item===item.id&&!X.near(s,k,t,5)&&
   !s.talentEffects?.some(r=>r.id==='blade-meld'&&r.owner===k)&&!buff('ethereal-weapon'));
 // The transient claws never inherit an equipped item's enchantments.
 if(claw)check(!buff('ethereal-weapon')&&!buff('exp-energy-infusion')&&!buff('warp-weapon')&&
    !buff('exp-singing-weapon')&&!s.talentEffects?.some(r=>r.id==='blade-meld'&&r.owner===k));
 const psychic=!claw&&f==='psionic-weapon'&&a.psionicItem===item.id;
 const type=claw?claw.type:psychic?'psychic':item.type==='spear'?'piercing':'bludgeoning';
 const augment=!claw&&buff('augmented-weapon')?.item===item.id?3:0,precision=thrown&&buff('exp-deadly-precision')?p.mods.int:0;
 const ethereal=buff('ethereal-weapon'),boost=buff('lethal-strike'),brute=buff('brute-strike');
 const consume=r=>s.school.rows=s.school.rows.filter(x=>x!==r);
 const flat=(psychic?0:p.mods.str)+augment+precision;
 const dc=body(s,t).ac-(get(s,t,'exp-vendetta')?4:0);
 return function resolve(draw){
 const hit=ethereal?X.roll(s,t,{kind:'save',mod:v.saves.dex,dc:a.dc},'dex',ctx.P,draw):
  X.roll(s,k,{kind:'attack',dc,mod:p.mods.str+p.proficiency+augment+precision},t,ctx.P,draw);
 const result={hit,returned:thrown};
 if(ethereal)consume(ethereal);
 if(!ethereal&&!hit.passes)return result;
 const half=!!ethereal&&hit.passes,crit=!ethereal&&hit.crit;
 const dice=result.weapon=[claw?R.dice(draw,claw.sides,claw.count,0,crit):R.dice(draw,6,1,flat,crit)];
 if(thrown&&f==='exp-psionic-throwing')dice.push(R.dice(draw,6,1,flat,crit));
 const entries=[{type,sum:Math.max(0,...dice.map(x=>x.sum))}];
 const plus=(type,die,n)=>{const roll=R.dice(draw,die,n,0,crit);(result.extras??=[]).push({type,roll});entries.push({type,sum:roll.sum})};
 if(!half){
  if(boost){plus('psychic',10,boost.cost);consume(boost)}
  if(!thrown&&brute){plus(type,6,brute.cost);consume(brute)}
  if(!thrown&&buff('ogre-form'))plus('bludgeoning',4,1);
  if(!thrown&&buff('incite-fury'))plus(type,4,1);
  if(buff('exp-blessing-of-the-winds'))plus('psychic',6,1);
  if(buff('exp-energy-infusion'))plus(buff('exp-energy-infusion').type,6,1);
  const ire=rows(s,t).find(r=>r.owner===k&&r.mode==='exp-seething-ire');
  if(ire)entries[0].sum+=2*ire.cost;
 }
 check(!buff('exp-incite-apathy')||entries.length===1);
 if(buff('exp-incite-apathy'))entries[0].sum=Math.floor(entries[0].sum/2);
 result.damage=hurt(s,t,entries,half);
 const con=ctx.checkFocus(s,t,result.damage,draw);if(con)result.concentration=con;
 if(f==='exp-soul-reaper'&&!v.hp)result.healed=R.healTarget(s,k,p.mods.int);
 return result;
 };
}
module.exports={claws,rows,get,focus,body,adjust,hurt,held,weapon};
