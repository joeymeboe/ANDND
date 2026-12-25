// Real private reader and original scene assets. Disposable state only, never
// print labels, routes, rolls, screenshots, history entries or private errors.
'use strict';
const a=require('node:assert/strict');
const {createHash}=require('node:crypto'),{gunzipSync,gzipSync,inflateSync,crc32}=require('node:zlib');
const digest=b=>createHash('sha256').update(b).digest('hex');
const clone=v=>JSON.parse(JSON.stringify(v));
const {open}=require('../campaign/room-session40.cjs');
function decoded(raw,width,height){
 const chunks=new Map();
 for(let i=8;i<raw.length;i+=raw.readUInt32BE(i)+12){
   const len=raw.readUInt32BE(i),name=raw.toString('ascii',i+4,i+8);
   a(!chunks.has(name));
   a.equal(crc32(raw.subarray(i+4,i+len+8)),raw.readUInt32BE(i+len+8));
   chunks.set(name,raw.subarray(i+8,i+8+len));
 }
 const palette=chunks.get('PLTE'),data=inflateSync(chunks.get('IDAT'));
 a.deepEqual([...chunks.keys()],palette?['IHDR','PLTE','IDAT','IEND']:['IHDR','IDAT','IEND']);
 a.deepEqual([...chunks.get('IHDR').subarray(8)],[8,palette?3:6,0,0,0]);
 const stride=width*(palette?1:4)+1,pixels=Buffer.alloc(width*height*4,255);
 a.equal(data.length,height*stride);
 for(let y=0;y<height;y++){
   const row=y*stride;
   a.equal(data[row],0);
   if(!palette){data.copy(pixels,y*width*4,row+1,row+stride);continue}
   for(let x=0;x<width;x++){
     const k=data[row+1+x]*3;
     a(k+2<palette.length);
     pixels.writeUIntBE(palette.readUIntBE(k,3),(y*width+x)*4,3);
   }
 }
 return pixels;
}
function model(){
 const dm=require('../campaign/dm-session40.cjs').open(),world=open(dm),catalog=dm.catalog();
 const start=()=>dm.start({play:'c'.repeat(32),seed:1832});
 function choose(s,test){
   const {head,actions}=dm.scene(s);
   const c=actions.find(typeof test==='function'?test:x=>x.verb===test);
   a(c);return dm.choose(s,{head,id:c.id});
 }
 function next(s,frame,order){
   const id=frame.portals[order].choice;
   return dm.choose(s,{head:dm.head(s),id});
 }
 return {dm,world,catalog,start,choose,next};
}
function run(){
 const {dm,world,catalog,start,choose}=model();
 const rendered=createHash('sha256');
 const gate=catalog.routes.find(r=>r.needs?.length);
 const trigger=catalog.events.find(e=>gate.needs.includes(e.fact));
 const tally={frames:0,portals:0,walks:0,bytes:0,compressed:0,reopens:0,stale:0,guards:0,returns:0};
 const widths=new Set(),places=new Set(),directions=new Set();
 const {api}=require('../private/campaigns/production-maps/package37.cjs').load('editor');
 const layer=id=>api.scene.places.get(id).layer;
 let filtered=0;
 function inspect(s,width,cold=false){
   const before=dm.head(s),v=dm.view(s),priv=dm.scene(s),room=world.present(s,{width});
   const {frame,actor,head,chart}=room;
   a.equal(head,before);a.equal(actor,v.actor);a.equal(dm.head(s),before);
   if(cold){
     a.deepEqual(world.present(dm.restore(clone(s),before),{width}),room);
     tally.reopens++;
   }
   if(v.pending||s.play.ending){a(!frame&&!chart);return room}
   const p=priv.at[actor],moves=v.actions.filter(x=>x.verb==='go');
   widths.add(width);places.add(p);
   a(frame&&chart);a.equal(frame.width,width);
   a.deepEqual(Object.keys(frame).sort(),['actors','height','portals','views','width']);
   a.equal(frame.views.length,2);a.equal(frame.actors.length,2);
   a.equal(frame.portals.length,moves.length);
   a.equal(chart.chart,null);
   a.deepEqual(chart.trail.visits,priv.visited[actor].slice(-5).map(id=>catalog.places.find(x=>x.id===id).name));
   a.deepEqual(chart.trail.exits,moves.map(x=>x.label));
   const own=priv.visited[actor].filter(id=>layer(id)!==null);
   const ordered=[...new Set(own.slice().reverse())].reverse();
   const list=here=>ordered.filter(id=>(layer(id)===layer(p))===here).map(id=>catalog.places.find(o=>o.id===id).name);
   if(layer(p)!==null&&new Set(own.map(layer)).size===2){
     a.deepEqual(chart.trail.byFloor,{here:list(true),other:list(false)});filtered++;
   }else a(!chart.trail.byFloor);
   for(const view of frame.views){
     a.deepEqual(Object.keys(view).sort(),['image','points']);
     const raw=Buffer.from(view.image.split(',')[1],'base64');
     a.equal(raw.readUInt32BE(16),width);a.equal(raw.readUInt32BE(20),frame.height);
     rendered.update(decoded(raw,width,frame.height)).update(JSON.stringify(view.points));
     for(const [x,y] of view.points)a(x>=0&&x<=width&&y>=0&&y<=frame.height);
   }
   for(const port of frame.portals){
     const action=priv.actions.find(x=>x.id===port.choice);
     a.deepEqual(Object.keys(port).sort(),['at','available','choice','label','point','steps']);
     a.equal(action?.verb,'go');a.equal(action.label,port.label);a(port.available);
     const index=frame.views[0].points.length; a(port.point<index);
     if(port.at!==null)a(port.at<index);
     for(const step of port.steps)a([0,1].includes(step.actor)&&step.point<index);
     if(port.steps.length)tally.walks++;
     tally.portals++;
   }
   const packed=Buffer.from(JSON.stringify(room)),zip=gzipSync(packed);
   a(packed.equals(gunzipSync(zip)));a(packed.length<=170000);
   tally.frames++;
   tally.bytes=Math.max(tally.bytes,packed.length);
   tally.compressed=Math.max(tally.compressed,zip.length);
   return room;
 }
 for(const [width,group] of [[320,false],[390,true]]){
   let s=start();
   if(group)s=choose(s,'group');
   const walked=new Set();
   function visit(s){
     const prev=dm.scene(s),place=prev.at[prev.actor];
     if(walked.has(place))return;
     walked.add(place);
     if(trigger.at===place){
       const hidden=inspect(s,width),c=choose(s,x=>x.target===trigger.id);
       a(!hidden.frame.portals.some(p=>prev.actions.find(x=>x.id===p.choice).target===gate.id));
       inspect(c,width,true);
       const cancel=choose(c,'cancel');
       const withheld=inspect(cancel,width);
       a.deepEqual(hidden.frame.views,withheld.frame.views);
       s=choose(c,'confirm');
       const found=inspect(s,width,true);
       // The current admission requires support beyond the discovery.
       // A successful observation cannot, by itself, open either direction.
       a(s.play.known[s.play.actor].includes(trigger.fact));
       a.equal(found.frame.portals.length,hidden.frame.portals.length);
       a.deepEqual(found.frame.views,hidden.frame.views);
       if(group){
         const other=choose(s,'switch'),sameActorBefore=inspect(choose(cancel,'switch'),width);
         const unseen=inspect(other,width,true);
         a.equal(unseen.frame.portals.length,hidden.frame.portals.length);
         a.deepEqual(unseen.frame.views.map(v=>digest(v.image)),sameActorBefore.frame.views.map(v=>digest(v.image)));
       }
       tally.guards++;
     }
     const p=dm.scene(s),here=inspect(s,width,true);
     const options=group?[...here.frame.portals].reverse():here.frame.portals;
     for(const entry of options){
       const match=p.actions.find(o=>o.id===entry.choice);
       const to=dm.choose(s,{head:p.head,id:entry.choice});
       a.equal(to.play.at[p.actor],match.destination);
       if(group)a.equal(to.play.at.ally,match.destination);
       directions.add([place,match.target].join('/'));
       a.throws(()=>dm.choose(to,{head:p.head,id:entry.choice}));tally.stale++;
       const there=inspect(to,width),destination=dm.scene(to);
       const back=destination.actions.find(x=>x.verb==='go'&&x.target===match.target&&x.destination===place);
       a(back&&there.frame.portals.some(x=>x.choice===back.id));
       const ret=dm.choose(to,{head:there.head,id:back.id});
       a.equal(ret.play.at[p.actor],place);a.equal(ret.play.revision,s.play.revision+2);
       tally.returns++;
       visit(to);
     }
   }
   visit(s);a.equal(walked.size,catalog.places.length-1);
 }
 a.equal(directions.size,(catalog.routes.length-1)*2);
 a(![...directions].some(k=>k.endsWith('/'+gate.id)));
 const one=choose(start(),'go'),other=choose(one,'switch');
 a.equal(inspect(other,320,true).chart.trail.visits.length,1);
 a.equal(inspect(choose(other,'switch'),320,true).chart.trail.visits.length,2);
 // Keep the observer still in a second room. Move only the companion, first
 // into that room, then onto the far end of the observer's return. The room
 // and the near-side approach must not encode a remote occupied square.
 const first=one.play.at.hero;
 const into=s=>choose(s,x=>x.verb==='go'&&x.destination!==catalog.entry);
 const alone=into(one), second=alone.play.at.hero;
 const towards=destination=>x=>x.verb==='go'&&x.destination===destination;
 const together=choose(choose(choose(alone,'switch'),towards(first)),towards(second));
 const waiting=choose(choose(together,towards(first)),'switch');
 a.equal(waiting.play.at.hero,second);a.equal(waiting.play.at.ally,first);
 a.notEqual(alone.play.at.ally,first);a.notEqual(dm.head(alone),dm.head(waiting));
 function appearance(s){
   const {frame,chart}=inspect(s,320,true);
   const back=dm.scene(s).actions.find(towards(first));
   a(frame.portals.some(p=>p.choice===back.id&&p.at!==null));
   return {...frame,portals:frame.portals.map(({choice,...rest})=>rest),trail:chart.trail};
 }
 a.deepEqual(appearance(alone),appearance(waiting));
 const bad=clone(one);bad.play.history[0].audience.push('ally');
 const pause=v=>({...v,actions:[],pending:false,paused:true});
 const held=open({...dm,view:s=>pause(dm.view(s)),scene:s=>pause(dm.scene(s))}).present(one);
 a.deepEqual(held,{head:dm.head(one),actor:one.play.actor,frame:null,chart:null});
 a.throws(()=>world.present(bad));a.throws(()=>world.present(one,{width:1024}));
 a.throws(()=>open({...dm,catalog(){const c=dm.catalog();c.routes.reverse();return c}}));
 for(const mutate of [s=>s.actions[0].id='other',s=>s.actor='ally',s=>s.head='0'.repeat(64),
    s=>s.actions.find(x=>x.verb==='go').destination=null]){
   const trial=open({...dm,scene(s){const c=dm.scene(s);mutate(c);return c}});
   a.throws(()=>trial.present(one));
 }
 console.log('PASS opening contract',world.revision,'DM',dm.revision);
 console.log('PASS',widths.size,'sizes,',places.size,'rooms,',directions.size,'directions, independent solo and grouped choices.');
 console.log('PASS',JSON.stringify(tally));
 console.log('PASS both guarded directions withheld after discovery, actor switching, pending cancel, seven changed claims refused, no move from a view.');
 console.log('PASS an occupied remote landing preserves both images, approaches and personal trail before crossing.');
 console.log('PASS',filtered,'personal two-floor indexes, no raw floor identifiers or exterior in either list.');
 const pixelDigest=rendered.digest('hex');
 a.equal(pixelDigest,'06bf608aece3c23a169ce3f23a24c7fd43f39f2f992140ccd03b9fdd3a048be3');
 console.log('PASS capacity pause has no room or chart. Rendered RGBA and control positions',pixelDigest);
}
if(require.main===module){
 try{run()}catch(e){
  console.log('HOLD session verification',e.name,Array.from(e.stack.matchAll(/world-session40.cjs:(\d+)/g),m=>m[1]).slice(0,8));process.exitCode=1;
 }
}
module.exports={model};
