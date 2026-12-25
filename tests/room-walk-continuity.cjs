'use strict';
// Structural regression. Use registered geometry, synthetic offers and a
// deliberately severe single-cell slice. No player histories or renderer.
const assert=require('node:assert/strict');
const catalog=require('../campaign/mapmaking/v2/release/catalog.cjs');
const {unitsPerSquare:U}=require('../campaign/room-build/placement/coordinates.cjs');
const {attach}=require('../campaign/room-walk.cjs');
const sight=require('../campaign/mapmaking/v2/space/sight.cjs');
const floor=require('../campaign/connected-floors.cjs');
const shell=require('../campaign/room-build/render/shell/surfaces.cjs');
const travel=require('../game/room-travel.js');
const key=p=>p.join();
const stats={rooms:0,kernels:0,steps:0,continuations:0,edgeOnly:0,dining:false,partialRooms:0,entryPositions:0};

// Every valid starting position must expose exactly the registered room
// on its first observation, even with no earlier footsteps.
function retention(row){
  const {registered:r,review}=row;
  const prepared=sight.geometry(r,review.scenic,true);
  const samples=r.samples.filter(p=>!p.solid);
  const expected=new Set([...floor.geometry(r,review).cells.values()].map(c=>key(c.map(n=>(n+.5)*U))));
  const steps=new Set(samples.map(p=>key(p.point)));
  for(const p of samples){
    const entry={place:r.id,position:p.at,cells:[p.at],current:true,canSee:true,paused:false,pending:false,combat:false};
    const layout=sight.slice(prepared,entry);
    assert.deepEqual(layout.visible.loops,r.outline.loops);
    assert.deepEqual(layout.visible.partitions,r.outline.internal);
    assert.deepEqual(new Set(layout.display.map(key)),expected);
    assert.deepEqual(new Set(layout.points.map(key)),steps);
    assert.equal(sight.slice(prepared,{...entry,canSee:false}),null);
    assert.equal(sight.slice(prepared,{...entry,cells:[]}),null);
    const {contains}=shell.read(layout.visible,{});
    for(const [x,y] of layout.display)assert(contains([x/U,y/U]));
    stats.entryPositions++;
  }
  stats.partialRooms++;
}

async function exercise({registered:r,review},dining){
  const samples=r.samples.filter(s=>!s.solid),loop=r.outline.loops[0];
  const inside=({point:[x,y]})=>loop.every(([a,b],i)=>{
    const [p,q]=loop[(i+1)%loop.length];
    return (p-a)*(y-b)>(q-b)*(x-a);
  });
  const byCell=new Map(samples.map(s=>[key(s.at),s]));
  const point=s=>[...s.point,review.elevation?.find(e=>key(e.point)===key(s.point))?.z??0];
  const units=p=>p.map(x=>x/U);
  const byPoint=new Map(samples.map(s=>[key(units(point(s))),s]));
  function frame(here,history,narrow,revoked){
    const revision=history.length,head='fixture-'+revision;
    const o={place:r.id,position:here.at,cells:history,visited:[r.id],known:[],facing:null};
    const state={play:{members:{hero:o}}},stamp={play:'fixture',actor:'hero',head};
    const dm={head:()=>head,walkGraph:()=>({cells:samples})};
    const actions=here.neighbors.filter(p=>byCell.has(key(p))).map((target,i)=>({
      op:'step',verb:'step',target,label:'Walk',id:head+'-'+i
    }));
    const scene={at:{hero:r.id},positions:{hero:here.at},actions};
    // Withhold a single live offer while leaving the old scene entry intact.
    const offer=(_,p)=>actions.find(a=>key(a.target)===key(p)&&byCell.get(key(p))!==revoked);
    const [x,y]=here.point,h=U/2;
    const loops=narrow?[[[x-h,y-h],[x+h,y-h],[x+h,y+h],[x-h,y+h]]]:r.outline.loops;
    const result={anchors:[point(here)],actors:[0],visible:{loops},portals:[]};
    attach({dm,state,registered:r,review,stamp},result,{o,scene,exits:[],offer});
    const {actors,walk,anchors}=result;
    if(narrow&&walk.routes.length){
      // These coordinates are valid for navigation but outside the flat
      // camera. An off-board rejection used to remove the whole room HUD.
      const expected=anchors.map(p=>p.slice());
      let flat;
      const adapter=require('../campaign/room-orbit-furnished.cjs').create({
        frame(request){flat=request.anchors;return null}
      });
      adapter.frame(result,true);
      assert.deepEqual(anchors,expected);
      assert.equal(flat.length,anchors.length);
      assert(flat.every(p=>key(p)===key(anchors[actors[0]])));
    }
    const view={actor:'hero',revision,stamp:head,actions,frame:{actors,walk,orbit:{points:anchors.map(units)}}};
    const steps=travel.read(view);
    assert(steps,'client rejected a projected route');
    for(const route of steps.targets.values()){
      assert(route.path.every(i=>byPoint.has(key(steps.points[i]))),'route leaves walkable samples');
    }
    return {steps,view};
  }
  const starts=samples.filter(inside);
  assert(starts.length,'approved kernel lacks a walkable sample');
  for(const start of starts){
    let history=[start.at],current=frame(start,history,false),n=0;
    const initial=current.steps;
    const longest=[...initial.targets.values()].sort((a,b)=>b.path.length-a.path.length)[0];
    assert(longest,'no preview from kernel');
    const path=longest.path.map(i=>initial.points[i]),target=path.at(-1);
    if(path.length>1)assert.equal(travel.nextStep(initial,target),null,'multi-hop choice used as a step');
    const first=byPoint.get(key(path[0]));
    assert(!frame(start,history,true,first).steps.targets.has(key(path[0])),'stale offer survived');
    const done=await travel.follow(current.view,initial,longest,{
      stopped:()=>false,animate:()=>{},submit(view,choice){
        const next=byPoint.get(key(path[n++])),action=view.actions.find(a=>a.id===choice);
        assert(action&&byCell.get(key(action.target))===next,'unauthorized or stale step');
        history=[...history,next.at];
        current=frame(next,history,true);
        if(n<path.length){
          assert(current.steps.targets.has(key(target)),'paint change erased remembered target');
          stats.continuations++;
        }
        return current.view;
      }
    });
    assert.equal(n,path.length,'walk stopped before destination');
    assert.deepEqual(travel.read(done).here,target);
    stats.kernels++;stats.steps+=n;
    if(dining&&n>1)stats.dining=true;
  }
  // A new observer without a kernel witness may take offered neighboring
  // steps, but cannot use those points to discover a further route.
  const edge=samples.find(s=>!inside(s)&&s.neighbors.length);
  if(edge){
    const {steps,view}=frame(edge,[edge.at],true);
    assert.equal(steps.targets.size,view.actions.length);
    for(const route of steps.targets.values()){
      assert.equal(route.path.length,1);
      assert(view.frame.walk.edges.includes(route.path[0]));
    }
    stats.edgeOnly++;
  }
  stats.rooms++;
}
async function run(){
  assert(travel.markerInRange([.5,.5,1],[3.95,.95,4]));
  assert(!travel.markerInRange([.5,.5,1],[4.01,.5,1]));
  assert(travel.markerInRange([-.5,-.5],[1.5,1.5]));
  assert(!travel.markerInRange([-.5,-.5],[2.5,2.5]));
  const get=catalog.lookup(),ids=Object.keys(catalog.current().rooms);
  const {rules}=require('../campaign/dm-house-sources43.cjs').sources();
  assert.equal(ids.length,65);
  for(const id of ids){
    const row=get(id),a=row.registered.outline;
    if(row.review?.sight==='partial-room')retention(row);
    if(row.review?.sight==='partial-room'&&row.review.kernel===true&&
       a.loops.length===1&&!a.internal.length&&!a.preview)
      await exercise(row,rules.rooms[id].name.toLowerCase()==='dining room');
  }
  assert(stats.dining,'Dining room must exercise a multi-step walk');
  console.log(JSON.stringify(stats));
}
run().catch(error=>{console.error(error);process.exitCode=1});
