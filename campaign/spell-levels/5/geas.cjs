'use strict';
// PHB 244. The host adjudicates a direct contradiction and its calendar
// interval, never a keyword match, an assumed day or an automatic NPC action.
const {mental,charm,H,C,K,check,valid,living,integer,pain}=require('../../dm-spell-minds.cjs');
const id='geas',span=30*86400;
function inspect(s,q,a){
  const [target]=q.targets,unit=living(s,q.actor);
  check(target!==q.actor&&a.approvedOrder===true&&valid(a.order)&&typeof a.certainDeath==='boolean'&&
    typeof a.heard==='boolean'&&valid(a.language)&&unit.languages?.includes(a.language)&&
    ['restraint','service'].includes(a.kind)&&integer(s.units[target].saves?.wis));
  const end=(s.pending?.local?.startedAt??s.clock)+60;
  if(q.rank===7)check(a.calendarReviewed===true&&integer(a.yearEnds)&&a.yearEnds>end+span);
  const understood=a.heard&&K.understands(s,target,a.language,q.actor);
  return {order:a.order,kind:a.kind,certainDeath:a.certainDeath,understood,language:a.language,
    duration:q.rank===7?a.yearEnds-end:span};
}
function apply(s,c,d,roll,scene){
  if(d.certainDeath||!d.understood||!K.understands(s,c.targets[0],d.language,c.actor))return;
  const row=charm(s,c,d.duration,d.dc,roll,scene);
  if(row){row.order=d.order;row.command=d.kind}
}
function violate(s,e,scene,draw){
  const {out,row}=H.stage(s,id,e);
  check(!s.focusSave&&e.kind==='violation'&&e.order===row.order&&e.direct===true&&
    e.calendarReviewed===true&&integer(e.dayStarts)&&integer(e.dayEnds)&&
    e.dayStarts<=s.clock&&e.dayEnds>s.clock&&(!row.nextDay||e.dayStarts>=row.nextDay));
  row.nextDay=e.dayEnds;
  pain(out,e.actor,e.instance,scene,draw,10,5);
  return out;
}
function end(s,e){
  const {out,row}=H.stage(s,id,e,e.target);
  check(!s.focusSave);
  if(e.kind==='dismiss'){
    check(e.actor===row.caster&&s.turn.active===e.actor&&s.turn.actions>0&&C.traits(s,e.actor).canAct);
    out.turn.actions--;
  }else check(['remove-curse','greater-restoration'].includes(e.kind)&&e.paid===true&&e.resolved===true);
  H.remove(out,row);return out;
}
const cast=mental({id,target:{kind:'creature',range:60,sight:true},components:'V',
  minutes:true,duration:['timed','day',30],seconds:span,inspect,apply});
function spec(row,grant){
  const source=cast.spec(row);
  return grant?.rank===7?{...source,calendar:'one-year',seconds:null}:source;
}
module.exports=Object.freeze({...cast,spec,violate,end});
