'use strict';
// XGE p. 150. The fire line originates at the caster and affects
// creatures only. There is no object ignition or persistent ground effect.
const {isDeepStrictEqual:equal}=require('node:util');
const {instant}=require('../../spell-rulings/instant.cjs');
const {check,stamp}=require('../../spell-rulings/host.cjs');
const {measured,directed,victims}=require('../../spell-rulings/bursts.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const Saves=require('../../spell-engine/saves.cjs');
// These three second-level areas share payment, upcasting, private shape
// selection and one simultaneous hit. Shatter adds its object rules below.
function areaSpell({id,range,radius,materials,ability,type,sides,review,resolve}){
  function formula(rank,dc){
    return {dc,save:{ability,half:true},damage:{type,count:rank+1,sides}};
  }
  function inspect(s,q,scene,a){
    let origin,cells;
    if(radius){
      measured(s,q,scene,a);
      const area={shape:'sphere',size:radius};
      const frame=bind(scene,q.actor,{kind:'point',range,sight:false,area},[],a.center);
      origin=frame.point;cells=frame.result.cells;
    }else{
      origin=s.units[q.actor].position;
      cells=directed(s,q,scene,a,'line',range);
    }
    const rows=victims(s,scene,a,origin,cells,ability);
    if(s.order){
      check(Array.isArray(s.order)&&rows.every(r=>s.order.includes(r.id)));
      rows.sort((x,y)=>s.order.indexOf(x.id)-s.order.indexOf(y.id));
    }
    const plan=review?review(s,scene,a,origin,cells,rows):{rows};
    const selection={ids:plan.rows.map(r=>r.id),cover:plan.rows.map(r=>r.cover)};
    const effect=formula(q.rank);
    Saves.validate(s,q,effect,selection);
    return {origin,cells,...plan,selection,auras:Saves.hasAuras(s)?Saves.measure(s,effect,selection,scene):null};
  }
  function apply(s,c,plan,dc,die,scene){
    const effect=formula(c.rank,dc);
    if(resolve)return resolve(s,plan,effect,die,scene);
    return {events:plan.rows.length?Saves.apply(s,s.last.choice,effect,plan.selection,die,scene):[]};
  }
  function handler(lookup,material=materials[0]){
    check(materials.includes(material));
    const h=instant({id,level:2,range,components:'VSM',material:{id:material},save:true,inspect,apply},lookup);
    return Object.freeze({...h,spec(row){
      check(equal(row.saves,[ability==='dex'?'dexterity':'constitution'])&&
        equal(row.damageTypes,[type])&&row.tags.includes('higher-slot'));
      return h.spec(row);
    }});
  }
  const direct=handler(s=>{
    const a=s.localChoice,prior=s.interrupt?.choice;
    check(a&&stamp(a.token));
    if(prior)check(prior.id===id&&prior.decision===a.token&&prior.revision===a.revision);
    return {[a.token]:prior?{...a,revision:s.revision}:a};
  });
  return {...direct,handler};
}
module.exports=Object.freeze({...areaSpell({id:'aganazzars-scorcher',range:30,
  materials:['red-dragon-scale'],ability:'dex',type:'fire',sides:8}),areaSpell});
