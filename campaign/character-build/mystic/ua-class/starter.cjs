'use strict';
// CreatorOrigins and CreatorGear expose their readers in the browser bundle.
// Load those same reviewed files in isolation without registering a game class.
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {runInThisContext}=require('node:vm');
const {check,fields,unique}=require('../../validate.cjs');
function reviewed(file,pin){
  const js=readFileSync(file,'utf8');
  check(createHash('sha256').update(js).digest('hex')===pin,'Review changed Creator 2 input');
  return js;
}
const origins=reviewed(require.resolve('../../../../game/creator-origins.js'),
  'cc29e41aacddd6eb70b974f455fadf7287a0c68b01adcdb2f8e0e23f34aba6e2');
const gear=reviewed(require.resolve('../../../../game/creator-gear.js'),
  'e52d5e6e0564cab46fc193292a6dcecbf986cd341636af286f527f86a73ff8d5');
const {Origins,Gear}=runInThisContext('(()=>{'+origins+'\n;'+gear+'\n;return {Origins:CreatorOrigins,Gear:CreatorGear}})()');
const simple=['club','dagger','greatclub','handaxe','javelin','light-hammer','mace','quarterstaff',
  'sickle','spear','crossbow','dart','shortbow','sling'];

// Only the shop is shared. This existing gear route uses the same wealth
// dice, multiplier and base training. No class reader or class kit is called.
function cart(actor,draft,origin,{dice,purchases,wear,guard}){
  check(Array.isArray(dice)&&dice.length===5&&dice.every(n=>Number.isInteger(n)&&n>=1&&n<=4),'Expected five d4 results');
  check(Array.isArray(purchases)&&purchases.length<=20,'Check purchase list');
  check(typeof wear==='string'&&['none','shield','wood-shield'].includes(guard),'Check worn gear');
  const picks={'gear-mode':['funds'],'gear-wear':[wear],'gear-guard':[guard],'gear-ready':['unarmed']};
  dice.forEach((n,i)=>{picks['gear-die-'+(i+1)]=[String(n)]});
  purchases.forEach(({type,quantity},i)=>{
    fields(purchases[i],['type','quantity']);
    check(typeof type==='string'&&Number.isInteger(quantity)&&quantity>0&&quantity<=100,'Check purchase quantity');
    picks['gear-buy-'+(i+1)]=[type];
    picks['gear-count-'+(i+1)]=[String(quantity)];
  });
  check(unique(purchases.map(p=>p.type)),'Use one quantity per item');
  const result=Gear.resolve({cls:'tarocchi',origin:draft.origin,picks},origin,actor);
  check(result.mode==='funds'&&result.startingCopper===dice.reduce((a,b)=>a+b)*1000&&
    result.inventory.length===purchases.length&&result.inventory.every((item,i)=>
      item.type===purchases[i].type&&item.quantity===purchases[i].quantity),
    'Invalid or unaffordable starting purchase');
  check((result.armor??'none')===wear&&(result.picks['gear-guard']?.[0]??'none')===guard,'Armor or shield unavailable');
  return result;
}

// The catalog is private to CreatorGear. Read its 19 relevant rows once
// through a disposable, fully funded shop preview. Discard the test purse.
const catalog=new Map(cart('hero',{origin:'Human'},
  {scores:{str:12,dex:12,con:12,wis:12},speed:30},{
    dice:[4,4,4,4,4],wear:'none',guard:'none',
    purchases:[...simple,'leather','studded','bolts','scholar','explorer'].map(type=>({type,quantity:1}))
  }).inventory.map(i=>[i.type,i]));

function kit(actor,o,g,mods){
  fields(g,['mode','primary','armor','simple','pack','wear']);
  check(['spear','mace'].includes(g.primary)&&['leather','studded'].includes(g.armor)&&
    ['crossbow-set',...simple].includes(g.simple)&&['scholar','explorer'].includes(g.pack)&&
    typeof g.wear==='boolean','Check Mystic equipment choices');
  const armor=g.wear?g.armor:null;
  const ids=[g.primary,g.armor,...(g.simple==='crossbow-set'?['crossbow','bolts']:[g.simple]),g.pack];
  const inventory=[...new Set(ids)].map(type=>({...structuredClone(catalog.get(type)),owner:actor,id:actor+'-'+type,
    quantity:ids.filter(id=>type===id).length,equipped:type===g.primary||type===armor}));
  o.backgroundGear.forEach((row,i)=>{
    const type='background-'+i;
    inventory.push({...row,type,id:actor+'-'+type,owner:actor,equipped:false});
  });
  const ac=(armor==='studded'?12:armor?11:10)+mods.dex;
  return {inventory,armor,shield:false,ac,dice:[],copper:o.gold*100,startingCopper:o.gold*100,currency:{gp:o.gold,sp:0,cp:0}};
}
function packed({weight,contents,...item}){
  return {...item,weightHundredths:weight===null?null:Math.round(100*weight),...(contents?{contents:contents.map(packed)}:{})};
}
function equipment(actor,draft,o,training,g,scores,mods,order){
  let result;
  if(g.mode==='kit')result=kit(actor,o,g,mods);
  else{
    fields(g,['mode','dice','purchases','wear','guard']);
    check(g.mode==='funds','Choose either the kit or starting funds');
    result=cart(actor,draft,{...o,scores,armor:training.armor,weapons:training.weapons},g);
  }
  const {inventory,armor,shield,dice,copper,startingCopper,currency}=result;
  const ac=order==='immortal'&&!armor&&!shield?10+mods.dex+mods.con:result.ac;
  const coins=currency.gp+currency.sp+currency.cp;
  const loadHundredths=Math.round(100*inventory.reduce((sum,i)=>sum+i.weight*i.quantity,coins/50));
  check(loadHundredths<=o.scores.str*1500,'Starting load exceeds carrying capacity');
  return {mode:g.mode,armor,shield,ac,dice,copper,startingCopper,spentCopper:startingCopper-copper,
    inventory:inventory.map(packed),ammoMax:Gear.ammoMax(inventory),loadHundredths,capacity:scores.str*15};
}
module.exports={Origins,equipment,simple};
