'use strict';
// Desktop-only joins. The lookup supplies pins, the DM supplies sight and
// live choices, and a placement supplies only a position for such a choice.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const v1=require('../../../room-build/visibility/index.cjs');
const {inward}=require('../../../room-build/placement/coordinates.cjs');
const pilot='362bf4893e9366e45d4b875818c08f3a047d04736dc265c2b04c5ebb1b98f927';
const one=list=>list.length===1?list[0]:null;
const check=ok=>{if(!ok)throw Error('Room projection unavailable')};
const text=(v,max=128)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\0-\x1f\x7f]/.test(v);
const verbs=new Set(['inspect','check','take','place','signal']);
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');

function observe({dm,state,stamp,scene,registered:r,canSee,session,walk}){
  const {actor,head,play,revision}=stamp,s=state.play,member=s.members[actor];
  const bound=x=>x.actor===actor&&x.head===head;
  check(text(play)&&text(head)&&['hero','ally'].includes(actor)&&Number.isSafeInteger(revision)&&
    revision>=0&&s.play===play&&s.actor===actor&&s.revision===revision&&dm.head(state)===head&&
    scene.version===1&&scene.room===r.id&&r.status==='measured'&&!r.hold&&
    member.status==='alive'&&member.place===r.id&&canSee(s,actor)===true);
  const o=dm.observe(state,walk===true?'map':undefined),v=dm.view(state),c=dm.scene(state);
  check(bound(o)&&bound(v)&&bound(c)&&o.play===play&&c.play===play&&
    ['paused','pending','combat','concluded'].every(key=>o[key]===false)&&
    !v.paused&&!v.pending&&!v.outcome&&o.floor===r.registration.floor&&
    o.place===r.id&&c.place===r.id&&equal(o.position,member.position)&&equal(c.position,o.position)&&
    o.visited.includes(r.id)&&Object.hasOwn(o.trail.visits,r.id)&&text(o.trail.visits[r.id],256)&&
    o.cells.some(at=>equal(at,o.position)));
  if(session)check(equal(v.actions.map(({id,label,verb,exterior})=>({id,label,verb,...(exterior?{exterior:true}:{})})),session.actions));
  // Capture one set of authenticated observations per synchronous frame.
  // v1 and the partial reader recheck their own contracts against this set.
  function offer(op,key,verb){
    const a=one(c.actions.filter(x=>x.op===op&&(op==='step'?equal(x.target,key):x.target===key)));
    if(!a||a.verb!==verb||!text(a.label,256)||!text(a.id))return null;
    const b=one(v.actions.filter(x=>x.id===a.id));
    return b&&a.label===b.label&&b.verb===a.verb?{id:a.id,label:a.label,key}:null;
  }
  const exits=[];
  for(const {token,id,path} of o.exits){
    const a=offer('go',token,'go');
    if(a&&id===a.id&&o.known.includes(token)&&o.trail.exits[token]===a.label)
      exits.push({token,id,label:a.label,path});
  }
  return {o,offer,exits,scene:c,reader:{head:state=>dm.head(state),observe:()=>o,view:()=>v,scene:()=>c}};
}

// This condition can only remove a normal visible prop. It cannot reveal a
// secret, supply an offer, or send an encounter identifier to the viewer.
function beforeEncounter(s,slot){
  return !!s.cleared&&!!s.npc&&!s.fight&&!s.cleared[slot]&&!s.npc['active.'+slot];
}
function authorize({state,scene,registered:r,review},live){
  const {o,offer,exits}=live,{bindings,conditions=[]}=review;
  check(review.version===1&&review.room===r.id&&review.revision===scene.revision&&
    Array.isArray(bindings)&&bindings.every(b=>text(b.id)&&text(b.action))&&
    Array.isArray(conditions)&&new Set(conditions.map(x=>x.id)).size===conditions.length&&
    (!Object.hasOwn(review,'finish')||['earth','stone'].includes(review.finish)));
  const s=state.play,member=s.members[o.actor];
  const local=key=>one(r.actions.filter(a=>a.key===key&&a.visual===true&&verbs.has(a.op)));
  const current=key=>{
    const action=local(key);
    return action&&offer('interact',key,action.op);
  };
  const witnessed=key=>member.facts?.includes(key)===true;
  const spent=key=>witnessed(key)||s.completed?.includes(key)===true;
  const rows=new Map(scene.placements.map(m=>[m.id,m]));
  check(rows.size===scene.placements.length&&conditions.every(c=>rows.has(c.id)&&
    Object.keys(c).every(k=>['id','offered','witnessed','until','beforeEncounter'].includes(k))&&
    (!Object.hasOwn(c,'beforeEncounter')||text(c.beforeEncounter)&&/^[a-z][a-z0-9.-]*$/.test(c.beforeEncounter))&&
    ['offered','witnessed','until'].every(k=>!Object.hasOwn(c,k)||text(c[k])&&local(c[k]))));
  function admitted(m){
    if(!text(m.id)||m.hidden||m.secret||m.removed||m.visible===false||m.discovered===false)return false;
    const rule=conditions.find(x=>x.id===m.id);
    if(m.visibility!=='when-visible'&&
       !(m.visibility==='when-revealed'&&(rule?.offered||rule?.witnessed)))return false;
    if(rule?.offered&&!current(rule.offered)||rule?.witnessed&&!witnessed(rule.witnessed)||
       rule?.until&&spent(rule.until)||rule?.beforeEncounter&&!beforeEncounter(s,rule.beforeEncounter))return false;
    // A take target can be removed by a companion. A spent inspection
    // merely loses its marker. Its support and unclaimed contents remain.
    return local(m.action)?.op!=='take'||!spent(m.action)&&!!current(m.action);
  }
  const allowed=new Set(scene.placements.filter(admitted).map(m=>m.id));
  const visible=[...allowed].sort().filter(id=>{
    const chain=new Set();
    while(id!=null){
      if(chain.has(id)||!allowed.has(id))return false;
      chain.add(id);id=rows.get(id).parent;
    }
    return true;
  });
  const choices=[];
  for(const id of visible){
    const m=rows.get(id);
    if(!Array.isArray(m.access)||!m.access.length||!local(m.action)||
       !one(bindings.filter(b=>b.id===id&&b.action===m.action)))continue;
    // Extra keys on the same object need their own independent review and
    // live offer. A single key on two different objects is ambiguous.
    for(const b of bindings.filter(b=>b.id===id)){
      if(!one(bindings.filter(x=>x.action===b.action)))continue;
      const a=current(b.action);
      if(a)choices.push({...a,placement:id});
    }
  }
  const lit=scene.lights.filter(l=>visible.includes(l.owner)).map(l=>l.owner);
  return {place:o.place,position:o.position,cells:o.cells,current:true,canSee:true,
    paused:false,pending:false,combat:false,visible,lit,choices,exits,finish:review.finish};
}

function whole(request,observation){
  const {review,scene}=request;
  // Preserve v1's original fingerprint and geometry checks. Let it produce
  // only witnessed movement targets so no removed prop leaves a stale point.
  const projection=v1.project({...request,review:{...review,bindings:[]}});
  check(projection);
  const {visible,anchors,portals}=projection;
  visible.pieces=observation.visible.map(id=>{
    check(Object.hasOwn(scene.pieces,id));
    return {faces:scene.pieces[id].faces.map(({points,material})=>
      ({points:points.map(p=>p.slice()),material}))};
  });
  visible.lights=scene.lights.filter(l=>observation.lit.includes(l.owner))
    .map(({at,tone,radius})=>({at:at.slice(),tone,radius}))
    .sort((a,b)=>a.at[0]-b.at[0]||a.at[1]-b.at[1]||a.at[2]-b.at[2]||a.radius-b.radius||
      (a.tone<b.tone?-1:a.tone>b.tone?1:0));
  const points=new Map();
  for(const {id,label,placement} of observation.choices){
    const m=scene.placements.find(m=>m.id===placement);
    const side=m.wall??({north:'south',south:'north',west:'east',east:'west'})[m.face];
    const [x,y,z]=m.at,[dx,dy,dz]=m.offset,[,,width,depth]=m.rect,[nx,ny]=inward[side];
    check(width>0&&depth>0&&m.height>0);
    if(!points.has(placement))points.set(placement,anchors.push([
      x+dx+nx*width/2,y+dy+ny*depth/2,z+dz+m.height*.55])-1);
    portals.push({choice:id,label,point:points.get(placement),at:null,steps:[],available:true});
  }
  Object.defineProperty(projection,'pieceIds',{value:observation.visible});
  return projection;
}

// A narrow threshold can have no visible furnishings. Surface the existing
// step into the open part of this room, without disclosing the room beyond
// the current slice or creating a passage. Do not move on arrival.
function approach(input,projection,live){
  const {dm,state}=input,r=require('../../../dm-house-crossings43.cjs').registeredFloor(input.registered);
  const here=one(r.samples.filter(s=>!s.solid&&equal(s.at,live.o.position)));
  const loop=r.outline.loops[0],actions=dm.scene(state).actions,view=dm.view(state);
  const steps=[];
  for(const c of actions){
    if(!['step','climb'].includes(c.op)||c.verb!==c.op||!here.neighbors.some(a=>equal(a,c.target)))continue;
    const next=one(r.samples.filter(s=>!s.solid&&equal(s.at,c.target)));
    if(!next||!one(view.actions.filter(a=>a.id===c.id&&a.label===c.label&&a.verb===c.verb)))continue;
    const [x,y]=next.point,[u,v]=here.point;
    if(Math.abs(x-u)+Math.abs(y-v)!==10||!loop.every(([a,b],i)=>{
      const [p,q]=loop[(i+1)%loop.length];
      return (p-a)*(y-b)>(q-b)*(x-a);
    }))continue;
    const point=projection.anchors.push([(x+u)/2,(y+v)/2,2])-1;
    projection.portals.push({choice:c.id,label:c.label,point,at:null,steps:[],available:true});
    steps.push(c);
  }
  return steps;
}

// A registered rail or exterior replaces only its surveyed stock wall.
// The floor and all movement/offer decisions still belong to the reader.
function relief({visible,anchors,actors,portals},review,r){
  const runs=[...(review.lowEdges??[])];
  if(review.frontage)runs.push(review.frontage);
  if(runs.length){
    check(r.outline.loops.length===1&&!r.outline.internal.length);
    const loop=r.outline.loops[0],omit=new Set();
    for(const [a,b] of runs){
      const start=loop.findIndex(p=>equal(a,p));
      const direction=b.map((n,k)=>Math.sign(n-a[k]));
      check(start>=0&&direction.length===2&&direction.filter(Boolean).length===1);
      let j=start;
      for(let n=0;!equal(loop[j],b);n++){
        check(n<loop.length);
        const p=loop[j],q=loop[(j+1)%loop.length];
        check(q.every((v,k)=>Math.sign(v-p[k])===direction[k]));
        const edge=one(visible.walls.filter(w=>equal(w,[p,q])));
        check(edge&&!omit.has(edge)&&!visible.openings.some(c=>equal(c.edge,edge)));
        omit.add(edge);j=(j+1)%loop.length;
      }
    }
    visible.walls=visible.walls.filter(w=>!omit.has(w));
  }
  if(review.elevation){
    const heights=new Map();
    for(const {point,z} of review.elevation){
      check(one(r.samples.filter(s=>!s.solid&&equal(s.point,point)))&&
        Number.isFinite(z)&&z>=0&&z<=18&&!heights.has(String(point)));
      heights.set(String(point),z);
    }
    // Anchors are shared. Lift each occupied or walked point once.
    const travel=new Set([...actors,...portals.flatMap(p=>p.steps.map(s=>s.point))]);
    for(const i of travel){
      const [x,y,z]=anchors[i];
      anchors[i]=[x,y,z+(heights.get(String([x,y]))??0)];
    }
  }
}

function project(request){
  try{
    const {scene,registered:r,review,stamp,dm,state}=request;
    const live=observe(request),input={...request,dm:live.reader};
    if(review===null){
      check(v1.fingerprint(r,scene)===pilot);
      const reference=v1.project({...input,review:undefined});
      if(reference&&request.walk===true)require('../../../room-walk.cjs').attach(request,reference,live);
      return reference;
    }
    const observation=authorize(request,live);
    // Connected exploration reveals the registered room on entry. Keep
    // viewpoint clipping and the threshold prompt for legacy views only.
    let projection=null,steps=[];
    if(review.sight==='open-room')projection=whole(input,observation);
    else if(review.sight==='partial-room'){
      const kernel=request.walk!==true&&review.kernel===true&&r.outline.loops.length===1&&
        !r.outline.internal.length&&!r.outline.preview;
      if(kernel){
        const trial={...input,review:{...review,sight:'open-room'}};
        if(v1.project({...trial,review:{...trial.review,bindings:[]}}))
          projection=whole(trial,observation);
      }
      if(!projection){
        projection=require('../space/project.cjs').project({...input,observation});
        if(projection&&kernel)steps=approach(input,projection,live);
      }
    }
    check(projection&&dm.head(state)===stamp.head);
    if(review.lowEdges||review.frontage||review.elevation)relief(projection,review,r);
    if(state.play.fight&&request.walk===true){
      const {walls,openings}=projection.visible;
      for(const token of live.o.apertures||[]){
        const c=one(r.contacts.filter(c=>c.token===token&&c.origin===r.id&&c.permission==='reader-only'));
        if(c?.measure.kind!=='cardinal'||!c.measure.aperture)continue;
        const {edge,aperture:{center,span}}=c.measure;
        if(walls.some(w=>equal(w,edge))&&!openings.some(o=>equal(o.edge,edge)))
          openings.push({edge,center,span});
      }
    }
    const actions=[...observation.choices,...observation.exits,...steps];
    for(const p of projection.portals)check(one(actions.filter(a=>a.id===p.choice&&a.label===p.label)));
    const active=observation.choices.filter(c=>projection.portals.some(p=>p.choice===c.id));
    Object.defineProperty(projection,'activePieces',{value:new Set(active.map(c=>c.placement))});
    if(active.length)Object.defineProperty(projection,'surfaces',{value:{ids:projection.pieceIds,choices:active}});
    projection.scene=digest(projection.visible);
    if(request.walk===true)require('../../../room-walk.cjs').attach(request,projection,live);
    return projection;
  }catch{return null}
}

// Public nouns for visible shapes only. Never serialize a model, placement,
// authoring key or hidden condition. Unknown shapes keep their text offers.
const labels=Object.freeze({
  table:'Dining table',shelf:'Shelf',hat:'Hat',cabinet:'Cabinet',hearth:'Fireplace',
  portrait:'Painting',panel:'Paneling',tapestry:'Tapestry',shield:'Shield',
  'coffin-small':'Small coffin',coffin:'Coffin',chains:'Chains',footlocker:'Footlocker',
  chest:'Chest',niche:'Niche',relic:'Relic','jewelry-box':'Jewelry box','toy-chest':'Toy chest',
  altar:'Altar',carving:'Carving',sphere:'Sphere',well:'Well','wall-panel':'Wall panel',
  'stair-edge':'Stairs',jamb:'Doorframe',tap:'Tap','service-lift':'Service lift',
  harpsichord:'Harpsichord','pantry-set':'Pantry supplies',button:'Button',
  'uniform-set':'Uniforms','door-trim':'Doorframe'
});

// Join the freshly admitted choices to the *final* portal order. Only the
// numeric piece boundaries can come from the geometry cache. Each child of
// a dining service shares its table, including the visible plates. A
// painting on a mantel, for example, remains separate from the fireplace.
function picks({surfaces,visible},scene,{orbit,portals},starts){
  if(!surfaces||!orbit)return;
  const {ids,choices}=surfaces;
  if(ids.length!==visible.pieces.length||starts.length!==ids.length+1||
     starts.at(-1)!==orbit.tri.length||portals.length>64||
     !starts.every((n,i)=>Number.isInteger(n)&&n>=0&&(!i||n>=starts[i-1])))return;
  const allowed=new Set(ids),rows=new Map(scene.placements.filter(m=>allowed.has(m.id)).map(m=>[m.id,m]));
  if(rows.size!==ids.length)return;
  const groups=new Map();
  function owner(id){
    const m=rows.get(id),parent=rows.get(m.parent);
    return m.kind==='service-place'&&parent?.kind==='table'?parent:m;
  }
  for(const [index,p] of portals.entries()){
    if(!p.available||p.disabled||p.at!==null)continue;
    const action=one(choices.filter(a=>a.id===p.choice&&a.label===p.label));
    if(!action||!allowed.has(action.placement))continue;
    const m=owner(action.placement);
    if(!Object.hasOwn(labels,m.kind))continue;
    if(!groups.has(m))groups.set(m,{label:labels[m.kind],portals:[],ranges:[]});
    groups.get(m).portals.push(index);
  }
  for(const [i,id] of ids.entries()){
    const ranges=groups.get(owner(id))?.ranges;
    const start=starts[i],count=starts[i+1]-start;
    if(!ranges||!count)continue;
    const last=ranges.at(-1);
    if(last&&last[0]+last[1]===start)last[1]+=count;
    else ranges.push([start,count]);
  }
  const admitted=[...groups.values()].filter(g=>g.ranges.length>0&&g.ranges.length<=256);
  if(admitted.length)return admitted;
}
module.exports=Object.freeze({project,digest,beforeEncounter,picks});
