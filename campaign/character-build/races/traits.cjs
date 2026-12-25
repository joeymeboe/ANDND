'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {library}=require('../spells.cjs');
const {derive}=require('../../spell-access.cjs');
const rights=require('../../dm-spell-rights.cjs');
const traits=require('../../dm-spell-traits.cjs');
const lists=require('../../dm-spell-lists.cjs');
const {innate}=require('./sources.cjs');

// CreatorOrigins shares a result with the background. Keep only the
// proficiencies from the race, even after a background replacement.
const language={Dwarf:'Dwarvish', Elf:'Elvish', Halfling:'Halfling', Dragonborn:'Draconic',
  Gnome:'Gnomish', 'Half-Elf':'Elvish', 'Half-Orc':'Orc', Tiefling:'Infernal'};
const bases={
  Dwarf:{stat:'con',features:['dwarven-resilience','stonecunning','dwarven-speed']},
  Elf:{stat:'dex',features:['keen-senses','fey-ancestry','trance']},
  Halfling:{stat:'dex',features:['lucky','brave','halfling-nimbleness']},
  Gnome:{stat:'int',features:['gnome-cunning']}
};
function check(ok,why){if(!ok)throw Error('Creator ancestry mismatch for '+why)}
function describe({actor,origin:o,profile}){
  const race=actor.origin,child=o.subrace,form=child??race,base=bases[race],grants=[];
  const emit=(owner,type,fields)=>grants.push({owner,type,...fields});
  const fixed=(owner,type,ids)=>ids.forEach(id=>emit(owner,type,{id}));
  const choice=(owner,type,pick,rest={})=>emit(owner,type,{pick,...rest});
  const set=(owner,type,value,op='set')=>emit(owner,type,{op,value});
  set(race,'size',o.size);
  set(race,'speed',race==='Elf'?30:o.speed);
  set(race,'darkvision',race==='Elf'?60:o.darkvision);
  if(child==='Wood')set(child,'speed',o.speed,'replace');
  if(child==='Drow')set(child,'darkvision',o.darkvision,'replace');
  if(o.hpPerLevel)emit(form,'hpPerLevel',{op:'add',amount:o.hpPerLevel});
  const flexible=o.picks['origin-abilities']??[];
  for(const [id,amount] of Object.entries(o.bonuses)){
    if(amount&&!flexible.includes(id))emit(base?.stat===id?race:form,'ability',{id,amount,op:'add'});
  }
  if(flexible.length)choice(race,'ability','origin-abilities',{amount:1,op:'add'});
  fixed(race,'language',language[race]?['Common',language[race]]:['Common']);
  if(o.picks['origin-language'])choice(form,'language','origin-language');
  if(o.picks['origin-skills'])choice(race,'skill','origin-skills');
  if(o.picks['origin-tool'])choice(race,'tool','origin-tool');
  if(race==='Elf')fixed(race,'skill',['Perception']);
  if(race==='Half-Orc')fixed(race,'skill',['Intimidation']);
  if(child==='Rock')fixed(child,'tool',['tinker']);
  fixed(race==='Dwarf'?race:form,'weaponProficiency',o.weaponProficiencies);
  fixed(form,'armorProficiency',o.armorProficiencies);
  if(o.breath){
    choice(race,'breath','origin-ancestry');
    choice(race,'resistance','origin-ancestry');
  }else fixed(race==='Dwarf'?race:form,'resistance',o.resistances);
  for(const id of o.features){
    if(id.startsWith('background-'))continue;
    const owner=base?.features.includes(id)?race:form;
    fixed(owner,'trait',[id]);
    if(['breath-weapon','relentless-endurance'].includes(id)){
      const {max,reset}=profile.resourceLimits[id];
      emit(owner,'resource',{id,max,reset});
    }
  }
  const group=innate.get(form);
  if(group){
    for(const [index,r] of group.routes.entries()){
      const spell=r.count?{pick:'origin-cantrip'}:{id:r.spells[0]};
      const use=r.access==='special-use';
      emit(form,'spell',{...spell,group:group.id,index,min:r.min,stat:r.ability,
        mode:use?'use':'cantrip',rank:r.castRank??library.lookup(r.spells[0]).level,
        recharge:use?{max:1,reset:'long'}:null});
    }
  }
  return grants;
}
// The source list is a ceiling. Read actual modes, rank and recharge from
// the original approved adapters, without exposing their class slots.
function casting({actor,origin:o,profile},level){
  const group=innate.get(o.subrace??actor.origin);
  if(!group){check(o.spells.length===0,'unmapped spell');return []}
  const host={actor:actor.id,edition:library.edition,revision:lists.digest,books:[],mods:profile.mods};
  const base=derive(library,{actor:actor.id,level,cls:actor.cls,mods:profile.mods});
  const selection={actor:actor.id,verified:true,since:1,group:group.id};
  if(o.subrace==='High')selection.picks=o.picks['origin-cantrip'];
  const result=['High','Forest'].includes(o.subrace)
    ?traits.bind(library,base,{...host,origins:[selection]})
    :rights.bind(library,base,{...host,ancestry:group.id});
  const spells=result.grants.map(({provider,mode,pool,id,rank,stat})=>{
    const index=group.routes.findIndex(r=>r.spells.includes(id));
    check(provider===group.id&&index>=0&&['cantrip','use'].includes(mode),'innate provider');
    const counter=pool&&result.pools[pool];
    return {owner:o.subrace??actor.origin,type:'spell',id,group:provider,index,
      min:group.routes[index].min,stat,mode,rank,recharge:counter?{max:counter.max,reset:counter.reset}:null};
  });
  check(equal(spells.filter(s=>s.mode==='cantrip').map(s=>s.id),o.spells),'cantrip');
  return spells;
}
function compose(review,level){
  const {origin:o}=review;
  const output=[],spells=[];
  for(const rule of describe(review)){
    if(rule.op==='replace'){
      const i=output.findIndex(g=>g.type===rule.type&&g.op==='set');
      check(i>=0,'missing inherited '+rule.type);
      output.splice(i,1);
    }
    const {pick,...effect}=rule;
    const resolved=pick?o.picks[pick].map(id=>({...effect,id})):[effect];
    if(rule.type==='spell'){
      if(level>=rule.min)spells.push(...resolved);
    }else if(rule.type==='breath')output.push({...effect,...o.breath});
    else if(rule.type==='resistance'&&pick)output.push({...effect,id:o.breath.damage});
    else output.push(...resolved);
  }
  for(const type of ['language','skill','tool']){
    const ids=output.filter(r=>r.type===type).map(r=>r.id);
    check(equal(ids,o[type+'s'].slice(0,ids.length)),type);
  }
  const approved=casting(review,level);
  check(equal(approved,spells),'spell eligibility');
  return output.concat(approved);
}
module.exports={describe,compose};
