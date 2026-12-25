// Desktop only. Rebuild a scenic pose from authenticated movement receipts.
// The owner retains the model, reader and journal. A projected control invokes
// the exact same single-use reader choice as the corresponding textual action.
'use strict';
const {deflateSync,crc32}=require('node:zlib');
const {Area:A}=require('./game-runtime.cjs');
const {check,digest,fields}=require('./rules-expansion/record.cjs');
const {fit,raster}=require('./room-preview31.cjs');
const {party}=require('./room-party31.cjs');
const {same}=require('./room-survey.cjs');
const actors=['hero','ally'];
const equal=(a,b)=>A.canonical(a)===A.canonical(b);
const sourceRevision='2d5bfb0a281bad544816d3f1dfcb9e1508dcdffab6b43c1645c94c40c78a92c2';
const unavailable=()=>new Error('Room unavailable.');

// Only receipt holders are considered. A partner's separate discovery never
// makes a hidden passage appear. A named arrival has no assumed street tile.
function arrivals(api,s){
 const place=api.area.entry;
 const seats={hero:{place,at:null},ally:{place,at:null}};
 const used={hero:new Set(),ally:new Set()},stairs=new Set();
 let lost=false;
 for(const h of s.history){
   if(h.action.verb==='loss'){
     check(!lost&&s.lostAlly);
     lost=true;
     seats.ally.at=null;
     continue;
   }
   if(h.action.verb!=='go')continue;
   const lead=h.actor,other=lead==='hero'?'ally':'hero',id=h.action.id;
   const [side]=api.available(seats[lead].place,new Set([id]));
   check(side&&h.audience.includes(lead));
   const grouped=h.audience.includes(other);
   check(!lost||lead==='hero'&&!grouped);
   used[lead].add(id);
   if(side.kind==='stairs'){
     stairs.add(lead);
     if(grouped)stairs.add(other);
   }
   const at=side.landing;
   if(grouped){
     check(seats[other].place===side.place);
     used[other].add(id);
     const free=at?api.scene.neighbors(at).sort((p,q)=>p[2]-q[2]||p[1]-q[1]):[];
     // A room-level travel grant never authorizes sharing a single tile.
     // Suppress both poses until a separation yields supported positions.
     seats[lead]={place:side.to,at:free.length?at:null};
     seats[other]={place:side.to,at:free[0]??null};
   }else{
     const waiting=seats[other];
     const occupied=!lost&&at&&waiting.place===side.to&&(!waiting.at||same(at,waiting.at));
     seats[lead]={place:side.to,at:occupied?null:at};
   }
 }
 check(lost===!!s.lostAlly);
 for(const k of actors)check(seats[k].place===s.at[k]);
 return {seats,used,stairs};
}

// A personal stair crossing lets us sort already witnessed names by floor.
// Omit the exterior, raw floor identifiers, room positions and unused levels.
// Keep the five-entry chronological trail intact for older clients.
function floorIndex(api,scene,history,names){
 const who=scene.actor,places=api.scene.places;
 if(!history.stairs.has(who))return null;
 const here=places.get(scene.at[who]).layer;
 if(here===null)return null;
 const seen=new Map();
 for(const id of scene.visited[who]){
   const layer=places.get(id).layer;
   if(layer===null)continue;
   if(!seen.has(layer))seen.set(layer,new Map());
   const visits=seen.get(layer);
   visits.delete(id);visits.set(id,names.get(id));
 }
 if(seen.size!==2)return null;
 const other=[...seen.keys()].find(level=>level!==here);
 return {here:[...seen.get(here).values()],other:[...seen.get(other).values()]};
}

function prepare(api,nav,options,s,history){
 const {seats,used}=history,k=s.actor,here=s.at[k],other=k==='hero'?'ally':'hero';
 const personal=(who,route)=>(route.needs??[]).every(f=>s.known[who].includes(f))||
   (used[who].has(route.id)&&s.sharedRoutes.includes(route.id));
 const allowed=new Map(),visible=new Set();
 for(const action of options){
   if(action.verb!=='go')continue;
   const route=api.area.routes.find(r=>r.id===action.target);
   check(route&&!visible.has(route.id));
   const [side]=api.available(here,new Set([route.id]));
   check(side&&side.to===action.destination);
   if(!personal(k,route))continue;
   const named=['exterior','landing'].includes(side.kind);
   check(named===(action.mode==='reader-only')&&
     (side.kind==='concealed')===(action.mode==='discovery-required'));
   visible.add(route.id);
   let plan=null;
   if(!s.grouped&&(s.lostAlly||seats[other].place!==here)){
     // A separate observer can see the near side only. Simulating a full
     // transfer would reveal when a companion occupies an unseen landing.
     if(seats[k].at||here===api.area.entry){
       const state={actor:k,place:here,at:seats[k].at,revision:s.revision};
       const {path,segment}=api.approach(state,route.id,new Set([route.id]));
       plan={segment,steps:path.slice(1).map(to=>({actor:k,to}))};
     }
   }else if(actors.every(who=>seats[who].at||seats[who].place===api.area.entry)){
     // The party planner supplies only in-room approach steps. If a group
     // does not fit or lacks permission, retain the reader's named choice.
     try{
       plan=nav.prepare({actor:k,party:seats,revision:s.revision},
         {route:route.id,mode:s.grouped?'together':'wait'},
         (who,place)=>new Set(s.at[who]===place&&personal(who,route)?[route.id]:[]));
     }catch(error){
       if(!/No approach|one verified center|directional permission|Overlapping seats|Regroup before travel/i.test(error.message))throw error;
     }
   }
   if(plan)check(!plan.segment.tactical&&plan.segment.crossingFeet===null&&
     (plan.segment.mode==='named')===named);
   allowed.set(route.id,{action,steps:plan?.steps??[],approach:plan?side.at:null});
 }
 return {allowed,visible};
}

// The normal desktop Node 22 launcher does not load editor packages.
// The software renderer uses a small set of opaque shades. Index the exact
// colors in first-use order. This keeps room replies small on the phone link.
// Fall back to RGBA8 if a future room needs transparency or more colors.
function encode(width,height,pixels){
 const chunk=(type,payload)=>{
   const out=Buffer.alloc(12+payload.length);
   out.writeUInt32BE(payload.length);out.write(type,4,4,'ascii');payload.copy(out,8);
   out.writeUInt32BE(crc32(out.subarray(4,-4)),8+payload.length);
   return out;
 };
 const row=width*4,header=Buffer.alloc(13),keys=new Map(),palette=Buffer.alloc(768);
 check(pixels.length===row*height);
 let data=Buffer.alloc((width+1)*height),indexed=true;
 scan:for(let y=0,i=0;y<height;y++)for(let x=1;x<=width;x++,i+=4){
   const color=pixels.readUInt32BE(i);
   let code=keys.get(color);
   if(code===undefined){
     if((color&255)!==255||keys.size===256){indexed=false;break scan}
     code=keys.size;keys.set(color,code);
     palette.writeUIntBE(color>>>8,3*code,3);
   }
   data[y*(width+1)+x]=code;
 }
 if(!indexed){
   data=Buffer.alloc((row+1)*height);
   for(let i=0;i<height;i++)pixels.copy(data,i*(row+1)+1,i*row,(i+1)*row);
 }
 header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=indexed?3:6;
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    ...(indexed?[chunk('PLTE',palette.subarray(0,3*keys.size))]:[]),
    chunk('IDAT',deflateSync(data,{level:9})),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}

// PNG contains only the cropped, original 3D room, including approaches
// admitted above. Screen-space indices cannot name an adjacent place.
function frameFor(mesh,exterior,width,seats,s,allowed){
 const height=276,points=[],seen=new Map();
 function index(v){
   const key=v.join(',');
   if(!seen.has(key)){seen.set(key,points.length);points.push(v)}
   return seen.get(key);
 }
 const tile=p=>p?index([p[1]+.5,p[2]+.5,.03]):null;
 const current=actors.map(k=>seats[k].place===s.at[s.actor]&&!(s.lostAlly&&k==='ally')?tile(seats[k].at):null);
 check(mesh.targets.length===allowed.size);
 const portals=mesh.targets.map(t=>{
   const {action,steps,approach}=allowed.get(t.route);
   check(!approach||same(t.at,approach));
   return {point:index(t.center),at:tile(approach),label:action.label,choice:action.id,
     available:true,steps:steps.map(step=>({actor:Number(step.actor==='ally'),point:tile(step.to)}))};
 });
 const cameras=[.52,.27].map(angle=>fit(mesh,{width,height,pad:32,
    angle:exterior?angle-.38:angle,pitch:exterior?.1:.88}));
 const anchor=current[Number(s.actor==='ally')]??portals[0]?.point;
 // Share the pivot. Reduce both cameras equally if rotation would clip
 // a corner. Stop and arrival never change either projection.
 const pivot=anchor===undefined?null:points[anchor];
 const pin=cameras.map(c=>pivot?c.project(pivot):[width/2,height/2]);
 const base=pin[0];
 let scale=Math.min(...cameras.map(c=>c.scale));
 for(const [i,c] of cameras.entries())for(const face of mesh.faces)for(const vertex of face.points){
   const p=c.project(vertex);
   for(const axis of [0,1]){
     const delta=(p[axis]-pin[i][axis])/c.scale;
     if(!delta)continue;
     const room=delta<0?base[axis]:(axis?height:width)-base[axis];
     scale=Math.min(scale,(room-18)/Math.abs(delta));
   }
 }
 check(Number.isFinite(scale)&&scale>0);
 const views=cameras.map((c,i)=>{
   const project=p=>c.project(p).map((v,k)=>k===2?v:base[k]+(v-pin[i][k])*scale/c.scale);
   const {pixels}=raster(mesh,{...c,project});
   const image='data:image/png;base64,'+encode(width,height,pixels);
   return {image,points:points.map(p=>project(p).slice(0,2).map(n=>Math.round(n*100)/100))};
 });
 return {width,height,views,actors:current,portals};
}

function open(dm){
 try{
   const source=require('../private/campaigns/production-maps/package37.cjs').load('editor');
   check(source.revision===sourceRevision);
   const {api,model}=source,nav=party(api),catalog=dm.catalog(),adapter=dm.revision;
   for(const key of ['campaign','area','entry','places','routes','rooms'])check(equal(catalog[key],api.area[key]));
   const names=new Map(catalog.places.map(p=>[p.id,p.name]));
   const revision=digest(A.canonical(['room-session.4',sourceRevision,adapter,catalog.digest]));
   function present(saved,options={}){
     try{
       fields(options,[],['width']);
       const width=options.width??320;
       check([320,390].includes(width)&&dm.revision===adapter);
       const head=dm.head(saved),state=dm.restore(saved,head);
       const scene=dm.scene(state),v=dm.view(state),s=state.play,actor=v.actor;
       check(v.head===head&&scene.head===head&&scene.actor===actor&&s.actor===actor&&actors.includes(actor));
       check(equal(s.at,scene.at)&&scene.grouped===s.grouped&&scene.pending===v.pending);
       check(equal(scene.actions.map(({id,label,verb})=>({id,label,verb})),v.actions));
       check(new Set(v.actions.map(x=>x.id)).size===v.actions.length);
       check(v.paused===scene.paused);
       if(v.paused){
         check(!v.pending&&!v.actions.length);
         return {head,actor,frame:null,chart:null};
       }
       if(state.battle?.active){
         const chart=require('./room-board40.cjs').chart(dm,state,head);
         return {head,actor,frame:null,chart};
       }
       if(v.pending||s.ending||s.trip||s.pending||s.writer!=='app')return {head,actor,frame:null,chart:null};
       const here=scene.at[actor];
       check(scene.visited[actor].at(-1)===here&&api.scene.places.has(here));
       const history=arrivals(api,s);
       const {visible,allowed}=prepare(api,nav,scene.actions,s,history);
       const mesh=model(api,here,visible);
       const frame=frameFor(mesh,here===catalog.entry,width,history.seats,s,allowed);
       const ids=new Set(frame.portals.map(t=>t.choice));
       check(ids.size===allowed.size);
       const chart=observed(dm,state,head,s.revision,ids);
       const levels=floorIndex(api,scene,history,names);
       if(levels&&chart?.trail)chart.trail.byFloor=levels;
       const output={head,actor,frame,chart};
       check(Buffer.byteLength(JSON.stringify(output))<=170000);
       return output;
     }catch{throw unavailable()}
   }
   return Object.freeze({revision,present});
 }catch{throw unavailable()}
}
function observed(dm,state,head,revision,allowed){
 const mod=require('./room-observation40.cjs');
 const session=mod.open('editor',()=>mod.opening(dm,state,head,revision,allowed));
 try{return session.packet()}finally{session.discard()}
}
module.exports={open};
