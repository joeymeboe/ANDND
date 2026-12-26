'use strict';
// Only validated scene actions can produce a clickable geometry anchor.
// Reuse the floor reader's ordinary walk attachment for all surveyed maps.
const {catalog}=require('./index.cjs');
const {check}=require('../rules-expansion/record.cjs');
const {unitsPerSquare:U,inSquares}=require('../room-build/placement/coordinates.cjs');
const {attach}=require('../room-walk.cjs');
const cache=new WeakMap();
function registration(src,id){
  const node=src.nodes[id];
  if(!cache.has(node)){
    const samples=src.places[id].cells.map(c=>({...c,point:node.xy(c.at).map(n=>(n+.5)*U)}));
    const [h,w]=src.floors[src.places[id].floor].fit.extent;
    const left=(node.env.land?.bounds?.[0]??0)*U;
    cache.set(node,{registered:{id,samples,contacts:[]},visible:{loops:[[[left,0],[w*U,0],[w*U,h*U],[left,h*U]]]}});
  }
  return cache.get(node);
}
function project(dm,state,session,width,compact=false){
  const src=catalog(),s=state.play,areaId=s.members[s.actor].place,node=src.nodes[areaId];
  if(!node||!s.journey||s.journey.revision!==(s.campaign?src.adventure.revision:src.identity))return null;
  const o=dm.observe(state,'map'),scene=dm.scene(state);
  const stamp={actor:s.actor,play:s.play,revision:s.revision,head:o.head};
  check(scene.head===o.head&&session.actor===s.actor);
  const center=node.xy(o.position),actors=[0],anchors=[[...center.map(n=>(n+.5)*U),0]];
  const reg=registration(src,areaId),result={actors,anchors,visible:reg.visible,portals:[]};
  const offer=(op,target,verb)=>scene.actions.find(a=>a.op===op&&a.verb===verb&&String(a.target)===String(target));
  const binding=a=>a.op==='subject'?a.target:a.op==='go'?dm.linkAnchor(a.target):null;
  const priority=scene.actions.flatMap(a=>{
    const q=node.env.anchors[binding(a)];
    return q?[String(node.at(q.at))]:[];
  });
  attach({state,dm,registered:reg.registered,stamp},result,{o,scene,offer,priority,exits:[],stride:compact});
  const points=anchors.map(p=>inSquares(p)),walk=result.walk;
  if(node.env.land?.tiles)for(const p of points)p[2]=node.env.land.tiles[[p[0]-.5,p[1]-.5]]?.z??0;
  // A stride omits the terrain mesh. Keep its coordinate convention so
  // the next landing still matches the altitude of the tapped world cell.
  if(compact)return {points,actors,walk,terrainHeights:true};
  const visible=[];
  for(const a of scene.actions){
    const id=binding(a);
    const anchor=id&&node.env.anchors[id];
    if(!anchor)continue;
    const at=anchor.at,point=points.push([at[0]+.5,at[1]+.5,node.env.land?.tiles?.[at]?.z??0])-1;
    const path=walk.routes.find(r=>String(points[r.path.at(-1)])===String(points[point]))?.path??[];
    visible.push({id,at,kind:anchor.kind,choice:a.id,verb:a.verb,label:a.label,point,path});
  }
  const sceneProps=s.campaign?src.adventure.areas.find(q=>q.id===areaId).props.map(p=>({...p,
    spent:!!s.journey.flags[p.id]||p.base==='keg'&&!!s.journey.flags.burnt,open:!!s.journey.flags[p.gate]})):undefined;
  const frame=require('../terrain53.cjs').frame({data:src.data,areaId,center,visible,walk,points,actors,session,width,sceneProps});
  frame.approaches=visible.filter(a=>a.path.length).map(a=>({choice:a.choice,
    via:walk.routes.find(r=>r.path===a.path).choice,path:a.path}));
  return frame;
}
// A historical named exterior has no saved grid point. Render the
// registered frontage and witnessed party without granting movement on
// the far map or writing provisional coordinates into the checkpoint.
function frontage(dm,state,session,width,join){
  const src=catalog(),s=state.play,node=src.nodes[join.id];
  const center=node.xy(join.at),points=[],actors=[],party=[];
  const traveler=[s.actor,...join.party.filter(k=>k!==s.actor)];
  for(const [i,slot] of traveler.entries()){
    if(!require('../creature-sight.cjs').partyVisible(s,s.actor,slot))continue;
    const at=node.xy(i===0?join.at:join.other);
    const point=points.push([...at.map(n=>n+.5),0])-1;
    actors.push(point);party.push({slot,point,facing:[1,0]});
  }
  const entry=dm.scene(state).actions.find(a=>a.op==='go'&&a.target===join.entry);
  const visible=entry?[{id:join.anchor,at:center,choice:entry.id,label:entry.label,verb:'go',point:0}]:[];
  const key=require('../dm-house-events43.cjs').tag([s.play,s.actor,join.id]).slice(0,16);
  return require('../terrain53.cjs').frame({data:src.data,areaId:join.id,center,visible,points,actors,session,width,
    walk:{v:1,key,party,routes:[]}});
}
module.exports={project,frontage};
