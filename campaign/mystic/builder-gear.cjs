'use strict';
// Use the same reviewed native catalog and equipment calculation as v1.
// The original file is digest-checked by ua-class/starter on load. No
// golden purse, alternate class or duplicate inventory is put on the actor.
const {Origins,simple}=require('../character-build/mystic/ua-class/starter.cjs');
const {readFileSync}=require('node:fs');
const {compileFunction}=require('node:vm');
const {check}=require('../character-build/validate.cjs');
const raw=readFileSync(require.resolve('../../game/creator-gear.js'),'utf8');
const marker='return Object.freeze({itemWeight,resolve,rollFunds,ammoMax,carriedLoad,pugilistAttack});';
check(raw.split(marker).length===2,'Review CreatorGear boundary');
const Gear=compileFunction(raw.replace(marker,'return {resolve,training,equipment};')+'\nreturn CreatorGear;')();
const title=s=>s.replace(/-/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
function menu(input,group){
  const fields=[],picks={};
  function select(id,label,choices,count=1,defaults=[],names=title){
    if(!count)return [];
    const options=Object.fromEntries(choices.map(k=>[k,names(k)]));
    const requested=Array.isArray(input?.[id])?input[id]:[];
    const valid=[...new Set([...requested,...defaults,...choices])].filter(x=>typeof x==='string'&&Object.hasOwn(options,x));
    check(valid.length>=count,'Insufficient options for '+label);
    fields.push({group,id,label,count,options});
    return picks[id]=valid.slice(0,count);
  }
  return {fields,picks,select};
}
function gear(d,k,o,training){
  const x=menu(d.picks,'Equipment');
  const one=(id,label,values)=>x.select('gear-'+id,label,values)[0];
  const mode=one('mode','Starting gear',['kit','funds']);
  if(mode==='funds'){
    // Same shop as the original v1 adapter. Preserve its unarmed initial
    // selection and permit only the reviewed wear/guard choices.
    const shop=Gear.resolve({...d,cls:'tarocchi',picks:{...d.picks,'gear-ready':['unarmed']}},
      {...o,armor:training.armor,weapons:training.weapons},k);
    const purchases=shop.inventory.map(({type,quantity})=>({type,quantity}));
    return {fields:shop.fields.filter(f=>!['gear-ready','gear-grip'].includes(f.id)),
      picks:Object.fromEntries(Object.entries(shop.picks).filter(([id])=>!['gear-ready','gear-grip'].includes(id))),
      value:{mode,dice:shop.dice,purchases,wear:shop.armor??'none',guard:shop.picks['gear-guard']?.[0]??'none'}};
  }
  const primary=one('primary','Primary',['spear','mace']);
  const armor=one('armor','Armor',['studded','leather']);
  const secondary=one('simple','Additional equipment',['crossbow-set',...simple]);
  const pack=one('pack','Pack',['scholar','explorer']);
  const wear=one('wear','Wear armor',[armor,'none'])===armor;
  return {fields:x.fields,picks:x.picks,value:{mode,primary,armor,simple:secondary,pack,wear}};
}
function unpack({weightHundredths,contents,...item}){
  return {...item,weight:weightHundredths===null?null:weightHundredths/100,
    ...(contents?{contents:contents.map(unpack)}:{})};
}
function equipment(d,origin,profile){
  const {equipment:g,training:t,proficiency,scores}=profile;
  const o={...origin,scores,armor:t.armor,weapons:t.weapons};
  const inventory=g.inventory.map(unpack);
  const pick=(k,label,options,preferred)=>k==='ready'&&g.mode==='funds'?'unarmed':
    k==='wear'?g.armor??'none':k==='guard'?d.picks['gear-guard']?.[0]??'none':preferred??Object.keys(options)[0];
  const stats=Gear.equipment(d,o,Gear.training('mystic',d,o),inventory,pick);
  check(stats.armor===g.armor&&stats.shield===g.shield,'Equipment mismatch');
  for(const a of stats.attacks)if(a.proficient)a.bonus+=proficiency-2;
  return {...g,...stats,ac:profile.ac,inventory,load:g.loadHundredths/100,gold:g.copper/100,
    currency:{gp:Math.floor(g.copper/100),sp:Math.floor(g.copper%100/10),cp:g.copper%10},
    overCapacity:g.loadHundredths>g.capacity*100,unknownWeights:[]};
}
module.exports={menu,gear,equipment,title,Origins};
