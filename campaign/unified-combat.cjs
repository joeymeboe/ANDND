'use strict';
// Everything returned by context belongs to one decision only. Keep functions,
// remote geometry and unresolved encounters out of the saved initiative log.
const Route=require('./unified-route.cjs');
const same=(a,b)=>String(a)===String(b);
const group=(f,i)=>f.groups?.find(g=>i>=g.start&&i<g.start+g.count);
const field=(f,i)=>group(f,i)?.field??f.field;
const profile=(f,p,i)=>group(f,i)?.profile??f.profiles?.[i]??p;
function roster(f,p,start=0){
  const {footprint=1,behavior='pursue',speed=p.speed,reach=5,fixed,share}=f.field??{};
  return {id:f.id,slot:f.slot,place:f.place,start,count:f.hp.length,profile:p,
    field:{footprint,behavior,speed,reach,...(fixed?{fixed}:{}),...(share?{share}:{})}};
}
function event(s,f,records,at,place){
  if(same(at,records.pit.trigger)&&!s.world.collapse)return 'pit';
  for(const id of ['armor','ambush','pack']){
    if(f.slot===id||f.groups?.some(g=>g.slot===id)||s.cleared[id])continue;
    const active=s.npc['active.'+id];
    if(active){
      if(active.place===place||active.places?.includes(place))return id;
      continue;
    }
    const r=records[id],[layer,i,j]=r.trigger;
    if(r.places.includes(place)&&at[0]===layer&&
        Math.max(Math.abs(i-at[1]),Math.abs(j-at[2]))<=(id==='pack'?0:1))return id;
  }
}
function context(s,f,k,{geo,x,records}){
  const atlas=require('./continuous-space.cjs').index(geo);
  const enemy=!f.party.includes(k),m=s.members[k],admit=Route.access(s,x,k,{enemy});
  const lower=p=>['upper-dungeon','lower-dungeon'].includes(x.rules.rooms[p].level);
  const allow=enemy?admit:edge=>{
    if(m.fallen||m.emerged)return false;
    if(lower(edge.origin)&&!lower(edge.destination)&&(m.bound||s.resolution==='refusal'&&!s.world.returning))return false;
    return admit(edge);
  };
  const physical=Route.access(s,x,k,{enemy:true});
  const pit=records.pit.trigger,blocked=new Set();
  for(const [id,member] of Object.entries(s.members))
    if(!f.party.includes(id)&&member.status==='alive')blocked.add(String(member.position));
  if(enemy||s.world.collapse||m?.facts.includes('gap'))blocked.add(String(pit));
  const known=enemy?()=>true:(at,e)=>{
    const place=atlas.cell(at).place;
    if(e&&s.world.returning&&!lower(e.origin)&&['door','panel'].includes(e.mode))return 'threshold';
    if(place!==m.place&&!m.seen.includes(place))return e?'threshold':false;
    if(event(s,f,records,at,place))return 'threshold';
    return true;
  };
  return {atlas,allow,physical,blocked,known,enemy};
}
function paths(ctx,encode,decode,b,id,stepCost){
  const {atlas,allow,blocked,known}=ctx,from=decode(b.units[id]);
  const tree=Route.query(atlas,{from,allow,known,diagonal:true,occupied:blocked,
    terrain:(at,edge,origin)=>stepCost(b,id,encode(at),encode(origin))-(edge?.costFeet??5)+5});
  const result=new Map();
  for(const [key,cost] of tree.reachable){
    const dest=key.split(',').map(Number),at=encode(dest);
    result.set(at.q+','+at.r,{at,cost,path:tree.route(dest).map(q=>encode(q.at))});
  }
  return result;
}
// An independently measured firing line must name this exact ordered pair.
// A stair's length or a visible destination is insufficient evidence.
function shot(edge){
  if(!edge?.vertical||!Number.isFinite(edge.shotFeet)||edge.shotFeet<=0||
     ![0,2,5].includes(edge.shotCover??0))return null;
  return {feet:edge.shotFeet,cover:edge.shotCover??0};
}
module.exports={context,event,paths,group,profile,field,roster,shot};
