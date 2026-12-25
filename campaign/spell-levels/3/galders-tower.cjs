// LLK p. 57. The host supplies an approved volume, door, safe landing
// cells and ordinary movement payment. No furniture becomes inventory.
'use strict';
const {check,subject}=require('../../spell-rulings/host.cjs');
const {traits}=require('../../spell-engine/conditions.cjs');
const {land}=require('../../spell-world/space.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const W=require('../../spell-world/wards.cjs');
const S=require('../../spell-world/surfaces.cjs');
const id='galders-tower';
const rooms={
  bedroom:['bed','chairs','chest','fireplace'],
  study:['desks','books','shelves','paper','ink','pens'],
  dining:['table','chairs','fireplace','containers','cookware'],
  lounge:['couches','armchairs','tables','footstools'],
  washroom:['toilets','tubs','brazier','benches'],
  observatory:['telescope','maps'],empty:[]
};
function inspect(s,a,f){
  check(['round','square'].includes(a.shape)&&['stone','wood'].includes(a.fabric)&&
    Array.isArray(a.stories)&&a.stories.length>=2&&a.stories.length<=a.rank-1&&
    a.stories.every(name=>typeof name==='string'&&Object.hasOwn(rooms,name))&&
    a.volumeApproved===true&&Number.isSafeInteger(a.clearance)&&a.clearance>=a.stories.length*10);
  const door=f.aim(a.door),outside=f.cell(a.outside),floor=W.cells(a.floor,f,4);
  check([1,4].includes(floor.length)&&S.has(floor,door)&&!S.has(floor,outside)&&
    floor.every(p=>p.z===door.z&&floor.every(q=>distance(p,q)<=5))&&
    outside.z===door.z&&f.map.edge(outside,door)?.walk&&f.map.edge(door,outside)?.walk);
  floor.sort((p,q)=>p.q-q.q||p.r-q.r);
  const config={place:f.place,door,outside,floor,shape:a.shape,fabric:a.fabric,stories:a.stories};
  const identity=[id,config],signature=S.hash(identity),seq=W.sequence(s,identity);
  const existing=Object.values(s.wards??{}).filter(t=>t.spell===id&&t.place===f.place&&
    t.floor.some(p=>S.has(floor,p)));
  if(existing.length){
    const [old]=existing;
    check(existing.length===1&&old.signature===signature&&old.caster===a.actor&&W.live(s,old)&&
      old.until!==null&&a.maintain===old.instance);
    return {maintain:old.instance,seq};
  }
  check(a.maintain===undefined&&!Object.values(s.units).some(u=>u.place===f.place&&
    u.occupies!==false&&W.inside({floor,height:a.stories.length*10},u.position)));
  return {config,signature,seq};
}
function apply(s,row,{config,signature,seq,maintain}){
  if(maintain){
    const old=s.wards[W.ref(maintain)];
    old.until=row.until;W.record(s,old,seq);s.last.local.maintained=old.instance;
    return;
  }
  const {door,outside,floor,stories}=config;
  const levels=stories.map((name,i)=>{
    const place='tower-'+row.instance+'-'+i;
    check(!Object.hasOwn(s.places,place));
    const lift=p=>({...p,z:p.z+2*i});
    const cells=floor.map(lift),links=[];
    for(const from of cells)for(const to of cells)
      if(Math.abs(from.q-to.q)+Math.abs(from.r-to.r)===1)
        links.push({from,to,feet:5,walk:true,spread:true});
    s.places[place]={authorized:true,plane:s.places[row.place].plane,cells,links,warm:true,dry:true};
    return {name,place,hatch:lift(door),furnishings:rooms[name].slice()};
  });
  W.install(s,row,{floor,height:levels.length*10,signature,levels,outside,shape:config.shape,fabric:config.fabric});
  W.record(s,row,seq);
}
function cross(s,e){
  const row=W.get(s,e,id),k=e.actor,u=subject(s,k);
  const i=row.levels.findIndex(l=>l.place===u.place);
  check(s.turn.active===k&&traits(s,k).canMove&&e.paidMovement===true&&
    (i===-1?u.place===row.place&&S.same(u.position,row.outside):S.same(u.position,row.levels[i].hatch)));
  const j=e.kind==='enter'&&i===-1?0:e.kind==='leave'&&i===0?-1:
    e.kind==='up'&&i>=0?i+1:e.kind==='down'&&i>=1?i-1:NaN;
  check(j>=-1&&j<row.levels.length);
  const target=row.levels[j];
  const {state,arrived}=land(s,s.revision,target?.place??row.place,[{id:k,position:target?.hatch??row.outside}]);
  check(arrived);return state;
}
// Furnishings stay scoped to the tower instance. A removed item dissipates.
function remove(s,e){
  const n=structuredClone(s),row=W.get(n,e,id),u=subject(n,e.actor);
  const l=row.levels.find(t=>t.place===u.place);
  check(l&&e.outsideApproved===true&&l.furnishings.includes(e.item));
  l.furnishings.splice(l.furnishings.indexOf(e.item),1);n.revision++;return n;
}
function expire(s,e){
  const row=W.get(s,e,id,true);
  const places=row.levels.map(x=>x.place);
  const ids=Object.keys(s.units).filter(k=>places.includes(s.units[k].place));
  check(e.groundApproved===true&&Array.isArray(e.arrivals)&&e.arrivals.length===ids.length&&
    e.arrivals.every(a=>ids.includes(a.id)&&!S.has(row.floor,a.position)));
  let n;
  if(ids.length){
    const result=land(s,s.revision,row.place,e.arrivals);
    check(result.arrived);n=result.state;
  }else{n=structuredClone(s);n.revision++}
  for(const p of places)delete n.places[p];
  delete n.wards[W.ref(row.instance)];return n;
}
module.exports={...W.rule({id,level:3,source:'llk',range:30,minutes:10,material:{id:'building-fragment'},inspect,apply}),
  cross,remove,expire};
