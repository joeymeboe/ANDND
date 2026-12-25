'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {check,fields,strings,unique,name,plain,object}=require('../validate.cjs');
const core=require('./ua-class/index.cjs');
const extra=require('./expansion/index.cjs');
const powers=require('./powers.cjs');
const revision='mystic.2017.1';
const orderIds=['avatar','awakened','immortal','nomad','soul-knife','wu-jen',
  'ascetic','blade','unbound','exorcist','faceless','clairvoyant'];
const sourceFor=id=>orderIds.slice(6).includes(id)?extra.source:core.source;
const initial=()=>({talents:[],disciplines:[],origins:[]});
function table(level){
  check(Number.isInteger(level)&&level>=1&&level<=5,'Mystic supports levels 1–5');
  return core.levels[level-1];
}
function menu(level,order,prior,approved){
  const r=table(level),old=prior?.learning??initial();
  const available=powers.options(approved,[...old.talents,...old.disciplines],order,level);
  const fixed=level===1?available.fixed:[];
  const bonus=level===1?order.bonus-fixed.length:0;
  const groups=[
    {id:'bonus',count:bonus,options:available.bonus.filter(id=>!fixed.includes(id))},
    {id:'disciplines',count:r.disciplines-(prior?table(level-1).disciplines:0),
      options:available.disciplines.filter(id=>!fixed.includes(id))},
    {id:'talents',count:r.talents-old.talents.length,options:available.talents}
  ];
  const replaceable=old.origins.filter(t=>!['fixed','talents'].includes(t.via)).map(t=>t.id);
  return {fixed,groups,replace:level===1?null:{from:replaceable,to:available.disciplines}};
}
function learn(level,order,prior,choices,picks){
  const learned=structuredClone(prior?.learning??initial());
  const add=(id,via,replaces=null)=>{
    const bucket=via==='talents'?learned.talents:learned.disciplines;
    check(!bucket.includes(id),'Duplicate learned power '+id);
    bucket.push(id);
    learned.origins.push({id,level,via,replaces});
  };
  for(const id of choices.fixed)add(id,'fixed');
  for(const {id,count,options} of choices.groups){
    const values=picks[id];
    check(strings(values)&&unique(values)&&values.length===count&&values.every(x=>options.includes(x)),
      'Invalid '+id+' picks');
    for(const item of values)add(item,id);
  }
  if(picks.replace!==null){
    // UA p.3 permits one known discipline to be exchanged on gaining
    // a level. Only the original bonus selection is family-restricted.
    fields(picks.replace,['from','to']);
    const {from,to}=picks.replace;
    check(choices.replace?.from.includes(from)&&choices.replace.to.includes(to),'Cannot replace that discipline');
    learned.disciplines.splice(learned.disciplines.indexOf(from),1);
    learned.origins=learned.origins.filter(t=>t.id!==from);
    add(to,'replacement',from);
  }
  const r=table(level);
  check(learned.disciplines.length===r.disciplines+order.bonus&&learned.talents.length===r.talents,
    'Unexpected learning count');
  return learned;
}
function starter(order,level,prior,approved){
  const rule=powers.orderById.get(order);
  check(rule&&rule.bonus!==null,'Unverified Order');
  const choices=menu(level,rule,prior,approved);
  const picks={order,build:core.defaults(order,level),
    orderPicks:sourceFor(order)===extra.source?extra.defaults(order,level):{},replace:null};
  if(prior){
    const {asi,...start}=prior.history[0].picks.build;
    picks.build={...structuredClone(start),...(level>=4?{asi:prior.history[3]?.picks.build.asi??picks.build.asi}:{})};
    picks.orderPicks=structuredClone(prior.history[0].picks.orderPicks);
  }
  const taken=new Set(choices.fixed);
  for(const {id,count,options} of choices.groups){
    picks[id]=options.filter(x=>!taken.has(x)).slice(0,count);
    for(const x of picks[id])taken.add(x);
  }
  return picks;
}
function validateStep(actor,approved,prior,entry,offers=[]){
  fields(entry,['actor','acquisition','award','picks']);
  check(entry.actor===actor,'Foreign Mystic history');
  const {acquisition,award,picks}=entry;
  const level=(prior?.level??0)+1,r=table(level);
  check(name(acquisition)&&!prior?.history.some(x=>x.acquisition===acquisition),'Repeated opportunity');
  if(level===1)check(award===null,'No advancement at creation');
  else{
    fields(award,['actor','kind','level','source','id','verified']);
    check(award.kind==='level'&&award.actor===actor&&award.level===level&&award.id===acquisition&&
      award.verified===true&&(award.source==='fixture'||award.source==='house'&&level<=3),'Unverified advance');
  }
  fields(picks,['order','build','orderPicks','disciplines','bonus','talents','replace']);
  const {order,build,orderPicks}=picks;
  const def=powers.orderById.get(order);
  check(def&&def.bonus!==null&&approved.includes(sourceFor(order).digest),'Unapproved Mystic Order');
  if(prior){
    const start=prior.history[0].picks;
    const {asi,...original}=build;
    check(start.order===order&&equal(original,start.build)&&equal(orderPicks,start.orderPicks),
      'Changed original choices');
    if(level===5)check(equal(asi,prior.history[3].picks.build.asi),'Changed ability increase');
  }
  const choices=menu(level,def,prior,approved);
  check(choices.fixed.every(id=>powers.options(approved,[],def,level).disciplines.includes(id)),
    'Unapproved fixed power');
  offers.push(...choices.groups,{id:'fixed',values:choices.fixed},{id:'replace',options:choices.replace});
  const learning=learn(level,def,prior,choices,picks);
  const benefits=sourceFor(order)===extra.source?extra.profile({actor,level,order,picks:orderPicks}):null;
  // Training matters while fitting starting equipment, before final AC.
  const profile=core.profile({actor,level,order,picks:build},benefits?.training);
  if(benefits){
    profile.orderBenefits=benefits;
    profile.features.push(...def.features.filter(f=>f.level<=level).map(f=>f.id));
    extra.apply(profile);
  }else fields(orderPicks,[]);
  check(profile.proficiency===r.proficiency&&profile.attack===r.proficiency+profile.mods.int&&
    profile.dc===8+profile.attack,'Unexpected Mystic casting stat');
  return {actor,level,order,profile,learning,maxPsi:r.psi,limit:r.limit,
    history:[...prior?.history??[],structuredClone(entry)]};
}
function rebuild({actor,seat,pin,approved,history}){
  check(['hero','ally'].includes(actor)&&seat===actor&&pin===revision&&strings(approved)&&
    approved.includes(core.source.digest)&&Array.isArray(history)&&history.length<=5,'Wrong Mystic owner or pin');
  plain(history);
  return history.reduce((prior,entry)=>validateStep(actor,approved,prior,entry),null);
}
function next(context,picks,offers){
  const prior=rebuild({...context,history:context.history??[]});
  check(context.level===(prior?.level??0)+1&&(!context.cls||context.cls==='mystic'),'Advance one level at a time');
  if(prior)check(prior.history.every(e=>context.spent.includes(e.acquisition)),'Missing earned history');
  if(context.level===1){
    const available=orderIds.filter(id=>context.approved.includes(sourceFor(id).digest));
    offers.push({id:'order',count:1,options:available});
    if(context.startingRolls!==undefined||picks.build?.gear?.mode==='funds'||picks.build?.ability?.method==='roll'){
      check(object(context.startingRolls)&&equal(context.startingRolls.gear??[],picks.build.gear.dice??[])&&
        equal(context.startingRolls.ability??[],picks.build.ability.rolls??[]),'Unverified starting rolls');
    }
  }
  return validateStep(context.actor,context.approved,prior,
    {actor:context.actor,acquisition:context.acquisition,award:context.award??null,picks},offers);
}
module.exports={revision,orderIds,sourceFor,starter,rebuild,next,table,menu};
