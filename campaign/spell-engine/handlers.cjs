'use strict';
// Register trusted modules supplied by a reader. No dynamic imports from data.
const Support=require('../spell-support.cjs');
const {damageFlat}=require('./rolls.cjs');
const nightmare=require('../spell-levels/4/phantasmal-killer.cjs');
const immolation=require('../spell-levels/5/immolation.cjs');
const ongoing=new Map([[nightmare.id,nightmare],[immolation.id,immolation]]);
const {isDeepStrictEqual:equal}=require('node:util');
const abilities={str:'strength',dex:'dexterity',con:'constitution',int:'intelligence',wis:'wisdom',cha:'charisma'};
function check(ok){if(!ok)throw Error('Invalid spell handler.')}
function handlers(library,list){
  const byId=new Map();
  for(const h of list){
    const row=library.lookup(h.id);
    check(row&&row.id===h.id&&row.level===h.level&&!byId.has(h.id)&&typeof h.spec==='function');
    check(h.bind===undefined||typeof h.bind==='function');
    check(ongoing.has(row.id)||['hold-person','hold-monster','fly'].includes(row.id)||(row.duration[0][0]==='instant'&&!row.tags.includes('concentration')));
    check(h.id==='goodberry'?typeof h.apply==='function':
      (['fly','mass-cure-wounds'].includes(row.id)||row.attack?.includes('R')||row.saves)&&!h.apply);
    byId.set(h.id,{spec:h.spec,apply:h.apply,bind:h.bind});
  }
  return (row,grant,p,boost)=>{
    if(!byId.has(row.id))return Support.spec(row,grant);
    const h=byId.get(row.id);
    const descriptor=h.spec({rank:grant.rank,characterLevel:p.characterLevel,boost});
    const {target,hit,material,damage,save,hold,flight,heal,repeat}=descriptor;
    const component={verbal:row.components.includes('V'),somatic:row.components.includes('S')};
    check(row.components.includes('M')===!!material);
    if(material){
      check((material.minCopper??0)===(row.costCp??0)&&(material.consume??false)===(row.consumes??false));
      component.material=material;
    }
    if(ongoing.has(row.id)){
      check(!h.bind&&boost===undefined&&equal(descriptor,ongoing.get(row.id).spec(grant))&&row.tags.includes('concentration')&&
        row.range[2]===target.range&&equal(row.duration,[['timed','minute',1]])&&
        row.saves.includes(abilities[save.ability])&&row.damageTypes.includes(repeat.damage.type));
      return {...descriptor,component,selected:true,focus:true,seconds:repeat.seconds,dc:grant.dc};
    }
    check(repeat===undefined);
    if(h.apply){
      check(!hit&&!save&&target.kind==='creature'&&target.range===0&&material?.id==='mistletoe');
      return {target,component,focus:false,seconds:0,apply:h.apply};
    }
    if(flight){
      check(row.id==='fly'&&flight.speed===60&&flight.seconds===600&&h.bind&&
        row.tags.includes('concentration')&&target.range===5&&target.max===grant.rank-2);
      return {target,component,flight,focus:true,seconds:flight.seconds,bind:h.bind};
    }
    if(hold){
      check(row.id==='hold-person'?hold.type==='humanoid'&&!hold.exclude:
        row.id==='hold-monster'&&hold.exclude==='undead'&&!hold.type);
      check(hold.condition==='paralyzed'&&save.ability==='wis'&&target.kind==='creature'&&target.sight&&
        target.max===grant.rank-row.level+1&&
        row.tags.includes('concentration')&&hold.seconds===60&&row.range[2]===target.range&&h.bind);
      return {hold,save,target,focus:true,seconds:hold.seconds,dc:grant.dc,component,bind:h.bind};
    }
    check(row.range[1]==='feet'&&target.range===row.range[2]);
    if(row.id==='mass-cure-wounds'){
      check(h.bind&&target.kind==='point'&&heal.count===grant.rank-2&&heal.sides===8&&heal.flat===null&&
        !hit&&!damage&&!save&&Number.isSafeInteger(grant.attack));
      return {target,component,heal:{...heal},selected:true,seconds:0,focus:false,bind:h.bind};
    }
    const packets=Array.isArray(damage)?damage:[hit??damage];
    if(row.id==='disintegrate')check(!hit&&target.kind==='creature'&&target.sight===true&&
      (target.max??1)===1&&save?.ability==='dex'&&save.half===false);
    if(row.id==='ice-storm'||row.id==='blight'){
      check(Number.isSafeInteger(grant.rank)&&grant.rank>=4&&grant.rank<=7&&
        boost===undefined&&!hit&&!heal&&save?.half===true);
      if(row.id==='ice-storm'){
        const [hail,cold]=packets;
        check(target.kind==='point'&&target.area?.shape==='cylinder'&&target.area.size===20&&
          target.area.height===40&&(target.area.kind??'creature')==='creature'&&
          save.ability==='dex'&&packets.length===2&&hail.type==='bludgeoning'&&
          hail.count===grant.rank-2&&hail.sides===8&&cold.type==='cold'&&cold.count===4&&cold.sides===6);
      }else{
        check(target.kind==='creature'&&target.sight===true&&(target.min??1)===1&&(target.max??1)===1&&
          save.ability==='con'&&damage?.type==='necrotic'&&damage.count===grant.rank+4&&damage.sides===8);
      }
    }else if(Array.isArray(damage)){
      check(row.id==='flame-strike'&&packets.length===2&&packets[0].type==='fire'&&packets[1].type==='radiant');
      for(const d of packets)check(d.sides===6&&d.count===4+(d.type===boost?grant.rank-row.level:0));
    }else check(row.id!=='flame-strike');
    for(const d of packets){
      check(row.damageTypes.includes(d.type)&&Number.isSafeInteger(d.count)&&
        d.count>0&&d.count<=1000&&Number.isSafeInteger(d.sides)&&d.sides>1);
      damageFlat(row.id,grant.rank,d);
    }
    if(hit){
      check(row.attack?.includes('R')&&!save&&!damage);
      return {hit,target,focus:false,seconds:0,attack:grant.attack,component};
    }
    check(row.saves.includes(abilities[save.ability])&&typeof save.half==='boolean');
    const effect={damage,save,target,focus:false,seconds:0,dc:grant.dc,component,bind:h.bind};
    // Bind the reviewed creature type through confirmation. The private
    // target classification determines both the dice and the save.
    if(row.id==='blight')effect.selected=true;
    return effect;
  };
}
module.exports={handlers};
