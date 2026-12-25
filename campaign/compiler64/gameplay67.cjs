'use strict';
const {compile}=require('../consequences/core.cjs');
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const unique=a=>Array.isArray(a)&&a.length>0&&new Set(a).size===a.length;
const stat=id=>['str','dex','con','int','wis','cha'].includes(id);
const die=n=>[4,6,8,10,12,20].includes(n);

// Removing one-shot vertices and delayed edges leaves precisely the graph
// that could keep scheduling repeats without a clock advance. Fail closed
// even for value guards. A guard is not a proof of termination.
function checkCycles(events,sources,problem){
  const seen=new Set(),stack=new Set();
  function visit(id){
    if(events[id].once||events[id].auto||seen.has(id))return;
    if(stack.has(id))problem(sources[id],'immediate repeating trigger cycle '+[...stack,id].join(' -> '));
    stack.add(id);
    for(const e of events[id].effects)if(e.event&&!e.delay)visit(e.event);
    stack.delete(id);
    seen.add(id);
  }
  for(const id of Object.keys(events))visit(id);
}

function validateGameplay(p,{fields,problem,slug,readable,between}){
  const g=p.gameplay,{facts,events={}}=p.rules;
  fields(g,'gameplay','version actions sources inventory');
  if(g.version!==1||!Array.isArray(g.actions)||!g.actions.length)problem('gameplay','expected gameplay version 1 with actions');
  if(!record(facts)||!record(events))problem('rules','expected facts and optional events tables');
  const {sources={},inventory={}}=g;
  if(!record(sources)||!record(inventory))problem('gameplay','expected source and inventory tables');
  for(const id of Object.keys(sources))if(!Object.hasOwn(events,id))problem('gameplay.sources','unknown trigger '+id);
  for(const id of Object.keys(events)){
    const at=sources[id];
    if(!slug(id)||!readable(at)||!/^\w+:[1-9]\d*$/.test(at)||!p.sources.some(s=>s.id===at.split(':')[0]))
      problem('gameplay.sources.'+id,'invalid trigger ID or missing source');
  }
  for(const [id,label] of Object.entries(inventory)){
    if(!Object.hasOwn(facts,id)||!(typeof facts[id]==='boolean'||between(facts[id],0,Number.MAX_SAFE_INTEGER))||!readable(label))
      problem('gameplay.inventory.'+id,'expected boolean or quantity fact and a label');
  }
  let core;
  try{core=compile(p.rules)}
  catch(error){
    // On error only, isolate the faulty definition while keeping all targets.
    const stubs=Object.fromEntries(Object.keys(events).map(id=>[id,events[id]?.auto?
      {auto:true,when:false,effects:[]}:{effects:[]}]));
    compile({...p.rules,events:stubs});
    for(const [id,event] of Object.entries(events)){
      try{compile({...p.rules,events:{...stubs,[id]:event}})}
      catch{problem(sources[id],'invalid trigger or effect in '+id+' — '+error.message)}
    }
    throw error;
  }
  checkCycles(events,sources,problem);
  const rows=new Map([...p.items,...p.npcs,...p.events].map(row=>[row.id,row]));
  const used=new Set();
  for(const [index,a] of g.actions.entries()){
    const row=rows.get(a?.id);
    if(!row)problem('gameplay.actions.'+index,'unknown action target '+a?.id);
    const at=row.source;
    const fail=reason=>problem(at,a.id+' — '+reason);
    fields(a,at,'id actor repeat visible cost check effects failure');
    if(used.has(a.id)||Object.hasOwn(row,'effects'))fail('duplicate action or competing row effects');
    used.add(a.id);
    if(!['hero','ally','active'].includes(a.actor))fail('unknown actor');
    if(!['once','repeat'].includes(a.repeat))fail('expected once or repeat');
    if(Object.hasOwn(a,'visible')){
      try{core.checkCondition(a.visible)}catch{fail('invalid visibility condition')}
    }
    const quantity=id=>typeof id==='string'&&Object.hasOwn(facts,id)&&Number.isSafeInteger(facts[id])&&facts[id]>=0;
    if(Object.hasOwn(a,'cost')){
      const c=a.cost;
      if(c?.slots){
        fields(c,at,'slots classes');
        if(!unique(c.slots)||!c.slots.every(n=>between(n,1,3))||!unique(c.classes)||
           !c.classes.every(k=>['wizard','bard','sorcerer'].includes(k)))fail('invalid spell slot cost');
      }else{
        fields(c,at,'fact amount');
        if(!quantity(c.fact)||!between(c.amount,1,Number.MAX_SAFE_INTEGER))fail('invalid quantity cost');
      }
    }
    if(Object.hasOwn(a,'check')!==Object.hasOwn(a,'failure'))fail('check requires a failure branch and vice versa');
    if(Object.hasOwn(a,'check')){
      const c=a.check;
      if(c?.stat){
        fields(c,at,'stat dc tool skill');
        if('skill' in c){
          const abilities=require('../game-runtime.cjs').Characters.skillAbilities;
          if('tool' in c||typeof c.skill!=='string'||!Object.hasOwn(abilities,c.skill)||abilities[c.skill]!==c.stat)fail('invalid skill check');
        }
        if(!stat(c.stat)||!between(c.dc,1,40)||('tool' in c&&c.tool!=='thieves'))fail('invalid ability check');
      }else{
        fields(c,at,'sides dc bonus');
        if(!die(c.sides)||!between(c.dc,1,40)||!between(c.bonus,-20,20))fail('invalid die check');
      }
    }
    for(const branch of a.check?['effects','failure']:['effects']){
      if(!Array.isArray(a[branch]))fail(branch+' must be an effect list');
      for(const e of a[branch]){
        if(!record(e))fail('expected effect record');
        if('counter' in e){
          fields(e,at,'counter add');
          if(!quantity(e.counter)||!Number.isSafeInteger(e.add)||!e.add)fail('invalid counter');
        }else if('pour' in e){
          fields(e,at,'pour into capacity');
          if(!quantity(e.pour)||!quantity(e.into)||e.pour===e.into||!between(e.capacity,1,Number.MAX_SAFE_INTEGER)||
             facts[e.into]>e.capacity)fail('invalid transfer');
        }else if('damage' in e){
          fields(e,at,'damage type target save');
          fields(e.save,at,'stat dc');
          if(!Array.isArray(e.damage)||e.damage.length!==2||!between(e.damage[0],1,20)||!die(e.damage[1])||
             e.type!=='fire'||e.target!=='party'||!stat(e.save.stat)||!between(e.save.dc,1,40))fail('invalid damage or save');
        }else if('ammo' in e){
          fields(e,at,'ammo');
          if(!between(e.ammo,1,100))fail('invalid ammunition grant');
        }else{
          try{core.checkEffects([e])}catch{fail('unknown or invalid '+branch+' effect or trigger')}
        }
      }
    }
  }
  return core;
}
module.exports={validateGameplay};
