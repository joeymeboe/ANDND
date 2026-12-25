'use strict';
// Axis-aligned, surveyed volumes. No cell edge, occupant, sight line or
// travel destination is added to the host graph by either effect.
const {check,subject,valid,ceremony,Conditions}=require('./dm-spell-ceremony.cjs');
const {sync}=require('./spell-rulings/host.cjs');
const {distance,key}=require('./spell-world/geometry.cjs');
const {measured}=require('./spell-world/relocation.cjs');
const {abilityCheck}=require('./spell-support.cjs');
const sanctum='mordenkainens-private-sanctum',terrain='hallucinatory-terrain';
const types=['sound','sight','sensors','divination','teleport','planes'];
const coords=p=>[p.q,p.r,p.z??0];
function inside(row,p){
  const base=coords(row.origin),now=coords(p);
  check([...now,...base].every(Number.isSafeInteger));
  return now.every((x,i)=>x>=base[i]&&x-base[i]<row.feet/5);
}
function active(s,id,place){
  return s.effects.filter(t=>t.spell===id&&t.place===place&&!t.suppressed&&Conditions.inTime(s,t));
}
// from=null means a sensor appearing, not an implicit crossing. For actual
// transit the host must also test intermediate segments against surveyed cells.
function blocks(s,place,channel,to,from=null){
  check(types.includes(channel));
  return active(s,sanctum,place).some(r=>{
    if(!r.seals.includes(channel))return false;
    const b=inside(r,to),a=from!==null&&inside(r,from);
    if(channel==='divination')return b;
    if(channel==='planes')return a||b;
    if(channel==='sensors')return b||a;
    return a!==b;
  });
}
function area(id){
  const ward=id===sanctum,range=ward?120:300;
  return ceremony({id,level:4,casting:[10,'minute'],range:['point','feet',range],
    target:{kind:'point',range,sight:false},duration:['timed','hour',24],seconds:86400,
    material:ward?'sanctum-supplies':'terrain-sample',
    inspect(s,q,o){
      const origin=measured(s,o.place,q.point);
      check(o.surveyed===true&&o.clearVolume===true&&valid(o.region)&&key(origin)===key(o.origin)&&
        Number.isSafeInteger(o.feet)&&o.feet>=5&&o.feet%5===0&&
        distance(subject(s,q.actor).position,origin)<=range);
      const out={origin,region:o.region,place:o.place,feet:o.feet};
      for(const t of active(s,id,o.place))check(coords(origin).some((x,i)=>
        x>=coords(t.origin)[i]+t.feet/5||x+o.feet/5<=coords(t.origin)[i]));
      if(ward){
        check(o.feet<=100*(q.rank-3)&&Array.isArray(o.seals)&&o.seals.length>=1&&
          o.seals.every(v=>types.includes(v))&&new Set(o.seals).size===o.seals.length);
        return {...out,seals:o.seals.slice().sort()};
      }
      check(o.feet===150&&o.natural===true&&o.apparentNatural===true&&valid(o.image));
      const grant=s.casters[q.actor].grants.find(t=>t.id===id&&t.provider===q.provider&&
        t.mode===q.mode&&t.rank===q.rank);
      check(Number.isSafeInteger(grant.dc)&&grant.dc>0);
      return {...out,image:o.image,dc:grant.dc,discerned:[]};
    },
    apply(s,c,data){
      s.effects.push({spell:id,caster:c.actor,target:c.actor,concentration:false,rank:c.rank,instance:c.instance,
        start:s.clock,until:s.clock+86400,...data});
    }});
}
function rowFor(s,e){
  sync(s,e);
  const r=active(s,terrain,e.place).find(t=>t.instance===e.instance&&t.caster===e.caster);
  check(r&&e.reviewed===true&&e.region===r.region&&subject(s,e.actor).place===e.place&&
    inside(r,measured(s,e.place,e.at))&&e.perceived===true);
  return r;
}
function project(s,e){
  const r=rowFor(s,e);
  check(['natural','object','structure','creature','equipment'].includes(e.kind)&&
    ['sight','sound','smell','touch'].includes(e.sense));
  if(e.kind!=='natural'||e.sense==='touch')return null;
  const known=r.discerned.includes(e.actor)||e.truesight===true;
  if(known&&e.sense!=='sight')return null;
  return {image:r.image,faint:known};
}
function inspect(s,e,draw){
  const t=rowFor(s,e),u=subject(s,e.actor);
  check(!t.discerned.includes(e.actor)&&!s.pending&&!s.interrupt&&!s.turn.prompt);
  const out=structuredClone(s);
  let test=null;
  if(e.kind==='touch'){
    check(e.obvious===true&&key(u.position)===key(e.at));
  }else{
    check(e.kind==='investigate'&&s.turn.active===e.actor&&s.turn.actions>0&&
      Conditions.traits(s,e.actor).canAct&&Number.isSafeInteger(u.investigation));
    test=abilityCheck(out,e.actor,{ability:'int',mod:u.investigation,dc:t.dc,
      guidance:e.guidance,fearInSight:e.fearInSight},draw);
    out.turn.actions--;
  }
  if(!test||test.passes)out.effects[s.effects.indexOf(t)].discerned.push(e.actor);
  out.revision++;
  return {world:out,test};
}
module.exports=Object.freeze({area,blocks,project,inspect});
