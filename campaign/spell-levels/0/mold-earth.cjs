'use strict';
// XGE 162. Work only on measured, isolated portions. A deposit relocates
// the actual volume. It cannot dig a passage or infer a structural change.
const {define}=require('../../spell-world/elements.cjs');
const {check,choice,valid}=require('../../spell-rulings/host.cjs');
const {key,graph,distance}=require('../../spell-world/geometry.cjs');
const {area}=require('../../spell-world/movement.cjs');
const {blocked}=require('../../spell-world/space.cjs');
const {location,empty}=require('../../spell-world/relocation.cjs');
const id='mold-earth',layer='mold-earth-ground';
const same=(a,b)=>key(a)===key(b);
function ground(s,place,token,t){
  const row=t.area?choice(s.areas,t.area):null;
  if(row)check(row.place===place&&row.natural===true&&row.soil===token&&row.cells.length===1&&
    same(t.position,row.cells[0])&&!row.barrier&&!row.onEntry&&!row.onStart&&typeof row.difficult==='boolean');
  return !!row?.difficult;
}
function inspect(s,q,scene,o){
  const {place,token,mode}=o,site=location(s,place),t=choice(site.soil,token);
  check(t.approved===true&&t.exposed===true&&t.cubeFeet>0&&Number.isFinite(t.cubeFeet)&&t.cubeFeet<=5&&
    ['earth','stone'].includes(t.material)&&same(q.point,t.position)&&Number.isSafeInteger(t.instance)&&
    Number.isSafeInteger(t.revision)&&o.revisionOfSoil===t.revision&&t.instance===o.subjectInstance);
  const data={mode,place,token,instance:t.instance,revision:t.revision,timed:mode!=='excavate'};
  const live=rule.active(s,place,token).filter(r=>r.element.instance===t.instance);
  if(mode==='excavate'){
    check(t.material==='earth'&&t.loose===true&&t.ground===true&&!t.area&&live.length===0&&
      !s.effects.some(r=>r.spell===id&&r.element?.place===place&&r.element.token===token&&r.until>s.clock));
    const plan=choice(site.deposits,o.deposit),p=graph(site).position(plan.position);
    check(plan.approved===true&&plan.token===token&&plan.revision===t.revision&&plan.alongGround===true&&
      plan.contactFree===true&&plan.nonstructural===true&&plan.validSupport===true&&plan.footingUnchanged===true&&
      distance(t.position,p)===5&&(p.z??0)===(t.position.z??0)&&graph(site).edge(t.position,p)?.walk&&
      !blocked(s,place,t.position,p)&&empty(s,place,p)&&empty(s,place,t.position)&&
      !Object.values(site.soil).some(x=>same(x.position,p)));
    return {...data,deposit:o.deposit,position:p};
  }
  if(mode==='pattern'){
    const design=choice(site.soilPatterns,o.pattern);
    check(design.approved===true&&design.artist===q.actor&&design.token===token&&
      ['color','shape','both'].includes(design.kind)&&valid(design.appearance)&&
      !live.some(t=>t.element.mode==='pattern'));
    return {...data,appearance:design.appearance};
  }
  check(mode==='terrain'&&t.ground===true&&typeof o.difficult==='boolean'&&
    ground(s,place,token,t)!==o.difficult&&!live.some(t=>t.element.mode==='terrain'));
  return {...data,difficult:o.difficult};
}
function apply(s,c,d,link){
  if(link){
    Object.assign(link.element,{instance:d.instance,revision:d.revision,mode:d.mode},
      d.mode==='terrain'?{difficult:d.difficult}:{appearance:d.appearance});
    return;
  }
  const site=s.places[d.place],t=site.soil[d.token];
  t.position=d.position;t.revision++;delete site.deposits[d.deposit];
}
const rule=define({id,range:30,cap:2,inspect,apply});
function project(s,place,to){
  const rows=rule.active(s,place).filter(r=>r.element.mode==='terrain'&&same(r.element.position,to));
  if(!rows.length)return s.areas;
  check(rows.length===1&&!Object.hasOwn(s.areas,layer));
  const e=rows[0].element,t=choice(location(s,place).soil,e.token);
  check(t.instance===e.instance&&t.revision===e.revision&&same(t.position,to)&&
    t.ground===true&&ground(s,place,e.token,t)!==e.difficult);
  const areas={...s.areas};
  if(e.difficult)areas[layer]={...area([to],{difficult:true}),place};
  else areas[t.area]={...areas[t.area],difficult:false};
  return areas;
}
module.exports=Object.freeze({...rule,project,layer});

