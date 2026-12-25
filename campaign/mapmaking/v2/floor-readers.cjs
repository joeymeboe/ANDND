'use strict';
// Offline, private evidence only. Keep layer in every key. A projected point
// or either battle board's q,r pair cannot identify a world cell by itself.
const space=require('../../combat-space.cjs'),placement=require('../../encounter-placement.cjs');
const travel=require('../../dm-house-crossings43.cjs'),turns=require('../../encounter-turns.cjs');
const key=String, same=(a,b)=>key(a)===key(b);
const nodes=rows=>rows.filter(r=>!r.solid).map(({at,neighbors})=>({at,neighbors}));

// Derive intra-room links independently of either reader's neighbor lists.
// A wall blocks both directions. A diagonal needs both complete L paths.
function topology(points,barriers=[],diagonal=false,source){
  const index=new Map(points.map(at=>[key(at),{at,neighbors:[]}]));
  const wall=new Set();
  for(const [a,b] of barriers){
    wall.add(a+'/'+b);wall.add(b+'/'+a);
  }
  for(const {at,neighbors} of index.values()){
    const [l,x,y]=at;
    for(const b of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){
      const dest=index.get(key([l,...b]));
      if(dest&&!wall.has([x,y]+'/'+b)&&(!source||!travel.furnitureEdge(source,at,dest.at)))neighbors.push(dest.at);
    }
  }
  if(diagonal)for(const {at:[l,x,y],neighbors} of index.values()){
    for(const u of [-1,1])for(const v of [-1,1]){
      const dest=index.get(key([l,x+u,y+v]));
      if(dest&&[[l,x+u,y],[l,x,y+v]].every(p=>neighbors.includes(index.get(key(p))?.at)&&
        index.get(key(p)).neighbors.includes(dest.at)))neighbors.push(dest.at);
    }
  }
  return [...index.values()];
}

// Probe each inbound token directly. A reverse token or neighboring cell
// alone is never sufficient. Simulate conditions locally, never edit a save.
function entrances(id,{geo,x,world},issues){
  const entries=[];
  for(const [token,e] of Object.entries(geo.endpoints)){
    if(e.destination!==id||!e.landing||e.status==='held')continue;
    const gate=x.rules.gates[e.route].mode;
    function plan(open){
      const hero={place:e.origin,status:'alive',position:e.at,discoveries:open?[e.route]:[]};
      return world.plan({actor:'hero',members:{hero,ally:{status:'absent'}},
        doors:{[e.route]:{open,supported:open}},support:open?e.route:null,
        enabled:open?[true]:[],cleared:{copy:open,spirit:open}},token);
    }
    const initial=plan(false),admitted=plan(true);
    if(!same(admitted?.seats[0],e.landing)||!!initial!==['free','trap'].includes(gate)){
      issues.push({mode:'exploration',reason:'landing',at:e.landing,entry:token});
    }
    if(admitted)entries.push({id:token,at:e.landing,gate,state:initial?'initial':'admitted'});
  }
  return entries;
}
function combatNodes(id,encounter){
  const field={places:[id],links:[]},f={place:id,spatial:field,field};
  const map=encounter?placement.grid(f):space.grid(f,{id,links:[]});
  const decode=encounter?placement.world:p=>space.world(f,p);
  return map.cells.filter(p=>encounter?map.fits(p):map.walkable(p)).map(p=>({
    at:decode(p),neighbors:map.neighbors(p).map(decode)
  }));
}
function compare(record,data=space.read(),audit){
  const {diff,audit:inspect}=require('./floor-coverage.cjs');
  const registered=travel.registeredFloor(record.registered),id=registered.id;
  const room=data.geo.places[id],issues=[],advisory=[],modes={};
  if(!room)throw Error('Missing survey room');
  audit??=inspect({...record,registered});
  if(audit.id!==id)throw Error('Wrong room audit');
  const result={id,revision:audit.revision,entries:[],modes,issues,advisory};
  if(!room.cells.length&&room.status!=='measured')return {...result,reason:room.status};
  const entries=result.entries=entrances(id,data,issues);
  if(!entries.length)advisory.push({reason:'no-entrance'});
  for(const at of audit.review)advisory.push({reason:'review',at});
  // Treat disputed surfaces as existing survey baseline only. They cannot
  // authorize a repair. New verified floor and confirmed conflicts override it.
  const baseline=nodes(room.cells),expected=new Map(baseline.map(({at})=>[key(at),at]));
  for(const c of audit.cells)if(c.kind==='floor')expected.set(key(c.at),c.at);
  for(const at of audit.conflicts)expected.delete(key(at));
  const local=topology([...expected.values()],room.barriers,false,room.source);
  const tactical=topology([...expected.values()],room.barriers,true,room.source);
  function check(mode,actual,want=local){
    const d=diff(want,actual,entries);
    modes[mode]={nodes:actual,...d};
    for(const reason of ['missing','extra']){
      for(const at of d[reason])issues.push({mode,reason,at});
      for(const [at,to] of d[reason+'Edges'])issues.push({mode,reason:reason+'-edge',at,to});
    }
  }
  check('registered',nodes(registered.samples));
  check('exploration',baseline.map(({at})=>({at,neighbors:data.world.steps({
    actor:'hero',members:{hero:{place:id,position:at},ally:{status:'absent'}}
  })})));
  const {entries:approaches,nodes:cells}=modes.exploration;
  for(const visit of approaches){
    if(!cells.some(c=>same(c.at,visit.at)))continue;
    visit.routes=walkRoutes(registered,cells,visit.at);
    for(const at of visit.actual)if(!same(at,visit.at)&&!visit.routes.some(p=>same(p,at)))
      issues.push({mode:'exploration',reason:'walk-route',at,entry:visit.id});
  }
  check('combat',combatNodes(id,false),tactical);
  check('encounter',combatNodes(id,true),tactical);
  return result;
}

// Exercise the real route builder and phone decoder with the whole surveyed
// room remembered, a single traveler and no transient restrictions.
function walkRoutes(registered,cells,position){
  const {id,samples}=registered,here=samples.find(p=>same(p.at,position)&&!p.solid);
  if(!here)return [];
  const points=new Map(samples.map(s=>[key(s.point),s.at]));
  const m={place:id,position,cells:cells.map(c=>c.at),known:[],visited:[id],facing:null};
  const actions=cells.find(c=>same(c.at,position)).neighbors.map((target,i)=>
    ({op:'step',verb:'step',target,id:String(i),label:'Step'}));
  const dm={head:()=>1,walkGraph:()=>({cells})};
  const state={play:{members:{hero:m}}},stamp={actor:'hero',play:'fixture',head:1};
  const result={actors:[0],anchors:[[...here.point,0]],visible:{loops:[]},portals:[]};
  const live={o:m,scene:{at:{hero:id},positions:{hero:position},actions},exits:[],
    offer:(_,at)=>actions.find(a=>same(a.target,at))};
  // Use the registered extent, including separated loops. Visibility is a
  // separate gate from the fully witnessed movement test.
  const xs=samples.map(p=>p.point[0]),ys=samples.map(p=>p.point[1]);
  const l=Math.min(...xs)-1,r=Math.max(...xs)+1,t=Math.min(...ys)-1,b=Math.max(...ys)+1;
  result.visible.loops.push([[l,t],[r,t],[r,b],[l,b]]);
  require('../../room-walk.cjs').attach({state,dm,registered,stamp},result,live);
  const frame={actors:result.actors,walk:result.walk,orbit:{points:result.anchors.map(([x,y,z])=>[x/10,y/10,z])}};
  const read=require('../../../game/room-travel.js').read({actor:'hero',frame,actions});
  return read?[...read.targets.values()].map(({path})=>points.get(key(result.anchors[path.at(-1)].slice(0,2)))):[];
}

// Compare the actual turn offers with the field and occupied movement costs.
// This adapter takes a disposable encounter, never a live player record.
function turn(s){
  const {fight:f,actor}=s,g=placement.grid(f),units={},offered=new Set();
  for(const id of f.party){
    const m=s.members[id];
    if(m.status==='alive'&&m.position)units[id]={id,...placement.pos(m.position)};
  }
  f.origins.forEach((at,i)=>{
    if(!at||!f.hp[i])return;
    g.footprint(placement.pos(at),f.field.footprint).forEach((p,j)=>{
      const id='foe'+i+'_'+j;
      units[id]={id,...p,cls:'wolf'};
    });
  });
  const board={units},costs=g.paths(board,actor),remaining=turns.remaining(s,actor);
  turns.movement(s,(op,at)=>{if(op==='move')offered.add(key(at))});
  const rows=f.field.places.flatMap(id=>nodes(space.read().geo.places[id].cells)).map(({at})=>{
    const p=placement.pos(at),cost=costs.get(p.q+','+p.r)?.cost??null,unit=g.occupied(board,p);
    const reason=!g.walkable(p)?'encounter':unit?.id===actor?'origin':unit?'occupied':
      cost===null?'disconnected':cost>remaining?'budget':null;
    return {at,cost,reason,offered:offered.has(key(at))};
  });
  return {remaining,rows,issues:rows.filter(r=>r.offered!==(r.reason===null))};
}

// Run in a disposable browser page with the production renderer and overlay.
// Match the expected offer to its highlight before invoking the hit tester.
function pick({combat,orbit,width,id,suppress=false}){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=320;
  const camera=RoomOrbit.create(orbit,width,canvas.height,null,null,false,true);
  try{
    const view=suppress?{...combat,moves:combat.moves.filter(m=>m.id!==id)}:combat;
    const move=combat.moves.find(m=>m.id===id);
    if(!move?.point)return {reason:'projection'};
    camera.track(move.point);
    const hits=CombatOverlay.draw(canvas.getContext('2d'),camera,view);
    const center=camera.project([move.point[0],move.point[1],.02]);
    const highlighted=hits.some(h=>h.choice===id);
    const choice=CombatOverlay.pick(hits,...center)?.choice;
    return {center,highlighted,choice,reason:highlighted&&choice===id?null:'input-loss'};
  }finally{camera.dispose()}
}
module.exports={compare,topology,entrances,combatNodes,walkRoutes,turn,pick};
