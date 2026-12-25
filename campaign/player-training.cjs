// Offline class checks over a detached, already committed play. A tool
// proficiency on the rules sheet alone does not prove access to a set.
'use strict';
const {Area:A,AreaStore:V,Characters:C,DMRules:R}=require('./game-runtime.cjs');
const {createRules}=require('./production-rules.cjs');
const {fields,key,check,plain}=require('./rules-expansion/record.cjs');
const host=createRules(C);
function training(actor,scope){
  const p=C.profile(actor);
  check(p.id==='hero'&&p.cls==='pugilist'&&actor.hp>0&&!actor.dead&&actor.fatigue<6);
  const kit=C.study.resolveKit(p.kit),tools=C.toolSet(actor);
  const leather=kit.item==='leather';
  const item=actor.inventory.find(x=>x.owner===p.id&&x.type===kit.item);
  check(item&&item.equipped===leather&&actor.inventory.every(i=>i===item||!i.equipped));
  check(p.ac===actor.custom.options[0].defense+R.mod(actor.scores.con));
  const sheet=host.sheet(actor);
  check(sheet.tools.length===1&&sheet.tools[0]===tools.training);
  const gear=Object.freeze({armor:leather?'light':'none',proficient:true,ac:p.ac,owned:tools.tool,trained:tools.training});
  const basis='t'+A.hash(A.canonical(scope));
  function session(decision){
    plain(decision);fields(decision,['id','tool','ability','dc']);
    const {id,tool,ability,dc}=decision;
    check(key(id)&&tool===gear.owned&&tool===gear.trained);
    const effects=actor.fatigue?{exhaustion:actor.fatigue}:{};
    const request={kind:'ability',tool,ability,dc,effects};
    // The ordinary 2014 host validates the complete request, journals
    // immutable faces and prevents replay under a different play or build.
    return host.session({version:R.version,id:basis,actors:[actor],grants:[],
      decisions:[{id,actor:actor.id,request,grants:[]}]});
  }
  return Object.freeze({gear,session});
}
function bell(save){
  const state=require('./player-migration.cjs').decode(save);
  return training(state.actors.hero,['bell',save]);
}
function adventure(input){
  const slot=V.inspect(A.copy(input),true),s=slot.play,b=slot.board;
  check(s.writer==='app'&&s.actor==='hero'&&!s.pending&&!s.trip&&!s.ending&&!slot.reserved&&
    !slot.draft&&!slot.tacticalDraft&&b?.selected==='hero'&&!V.readerLocked(slot));
  return training(b.actors.hero,['adventure',slot]);
}
module.exports={bell,adventure};
