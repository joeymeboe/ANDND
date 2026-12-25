'use strict';
// Public disclosed fixtures only. Actual wire reader, RoomView and GL.
// Wrap the layer boundary to record ownership and simulate pass loss.
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const F=require('./overnight-magic-map-fixtures.cjs'),host=require('../campaign/magic-map.cjs');
const read=n=>fs.readFileSync(path.join(__dirname,'../game',n),'utf8');
const shapes=F.shapes(),ward=host.attach(F.ward(),F.peer);
const frames=Object.fromEntries(Object.entries(shapes).map(([k,{v,row}])=>[k,host.attach(v,F.peer,undefined,[row])]));
const sweep=F.example('wave','ice','hit',{mode:'path',segments:[{from:0,to:4,clear:true,blocked:false,disclosed:true}]});
frames.wave=host.attach(sweep.v,F.peer,undefined,[sweep.row]);
async function run({src,frames,ward}){
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const root=document.querySelector('#areaRoot'),slot=document.querySelector('#slot');
 const png=document.createElement('canvas');png.width=320;png.height=276;
 const url=png.toDataURL(),queue=new Map();
 let seq=0,time=0,reads=0,history=[],draws=[],gl=true,layer,move=0,pointsRef;
 Object.defineProperty(performance,'now',{value:()=>time});
 window.requestAnimationFrame=fn=>{queue.set(++seq,fn);return seq};
 window.cancelAnimationFrame=id=>queue.delete(id);
 const tick=ms=>{time+=ms;const list=[...queue.values()];queue.clear();list.forEach(fn=>fn(time))};
 const player=new Function('MagicDraw','MagicMap',src+';return MagicPlayer;')({
   valid:MagicDraw.valid,draw(c,f){
     draws.push({owner:c.canvas.classList.contains('rv-board')?'room':'strip',kind:f.cue.kind,t:f.t});
     return MagicDraw.draw(c,f);
   }
 },{read(v){reads++;return MagicMap.read(v)}});
 const base=ward.frame;
 for(const v of base.views)v.image=url;
 const room=RoomView.mount(document.querySelector('#board'),base,()=>{throw Error('writer')},{view:ward});
 check(await room.ready,'missing room');
 const c=room.board,ctx=c.getContext('2d'),pixels=()=>ctx.getImageData(0,0,c.width,c.height).data;
 const naked=pixels();
 const mounted={...room,effects(fn){
   function paint(pen,frame){
     history.push({shown:frame.mapShown.slice(),frames:paint.frames||[]});fn(pen,frame);
   }
   paint.worldFrames=(poses,points)=>{
     pointsRef=points;
     const shifted=poses.map((p,i)=>i?p:{...p,position:[p.position[0]+move,...p.position.slice(1)]});
     paint.frames=gl&&fn.worldFrames?fn.worldFrames(shifted,points):[];
     return paint.frames;
   };
   layer=room.effects(paint);return layer;
 }};
 let instance;
 const last=()=>history.at(-1);
 function clear(){draws=[];history=[]}
 async function mount(v,options={}){
   instance?.dispose();layer=null;
   slot.innerHTML=player.html(v);clear();
   const before=JSON.stringify(v),prior=reads;
   instance=player.mount(slot,v,{room:mounted,fresh:true,...options});
   await Promise.resolve();
   check(JSON.stringify(v)===before,'mutated view');
   check(reads===prior+1,'attachment reader count');
 }
 const proof={};
 await mount(ward);tick(320);
 check(last().shown.length===2&&!draws.length&&queue.size===1,'duplicated ward');
 check(last().frames[0].point[0]===7.5&&last().frames[0].point[2]===.48,'double offset');
 move=.35;layer.redraw();
 check(last().frames[0].point[0]===7.85,'detached pose');
 gl=false;clear();layer.redraw();
 check(last().shown.length===0&&draws.length===2&&draws.every(d=>d.owner==='room'),'actor fallback');
 gl=true;move=0;clear();tick(600);
 check(last().shown.length===1&&queue.size===0&&!draws.length,'expired cast');
 await mount(ward,{fresh:false});check(last().shown.length===1&&!queue.size,'restore replayed');
 await mount(ward);check(last().shown.length===1&&!queue.size,'seen replayed');
 proof.ward={fresh:2,restored:1,replayedEvents:0};
 await mount({...ward,magicMap:undefined});
 check(draws.length===1&&draws[0].owner==='room'&&!last().shown.length,'v1 fallback');
 await mount(frames.missile);tick(302);
 check(!draws.length&&last().shown.length===1&&last().frames[0].targets.length===3,'misrouted missile');
 const age=last().frames[0].t;
 clear();gl=false;layer.redraw();
 check(draws.length===1&&draws[0].owner==='strip'&&draws[0].t===age,'lost lifetime');
 check(!slot.querySelector('.magic-strip').classList.contains('magic-on-map'),'compact hidden');
 gl=true;clear();tick(120);
 check(!draws.length&&last().shown.length===1&&last().frames[0].t>age,'duplicate after recovery');
 check(slot.querySelector('.magic-strip').classList.contains('magic-on-map'),'stale strip');
 instance.skip();check(!queue.size&&!last().shown.length,'skip');
 proof.transfer={retainedTime:true,callbacksAfterSkip:queue.size};
 for(const key of ['fork','block','raised','wall','vines']){
   const v=frames[key];await mount(v,{still:true});
   const rec=last();
   check(rec?.shown.length===1&&rec.frames.length===1&&!draws.length&&!queue.size,'owner '+key);
   const f=rec.frames[0];
   check(f.reduced&&f.detail===0,'still '+key);
   if(key==='fork')check(f.targets[2]===pointsRef[5]&&f.from===pointsRef[0],'fork');
   if(key==='block')check(f.targets.length===1&&f.targets[0]===pointsRef[3],'blocked');
   if(key==='raised')check(f.point[2]===.75,'elevation');
   if(key==='wall'||key==='vines'){
     const faces=v.magicMap.items[0].faces;
     check(f.pieces.every((tri,i)=>tri.every((p,j)=>p===pointsRef[faces[i][j]]))&&f.pieces.length===faces.length,'face identity');
   }
   const image=pixels(),changed=image.reduce((n,x,i)=>n+Number(i%4===0&&(x!==naked[i]||
     image[i+1]!==naked[i+1]||image[i+2]!==naked[i+2])),0);
   check(changed>5,'blank '+key);
   proof[key]={changed,faces:f.pieces?.length};
 }
 await mount(frames.wave,{still:true});
 check(last().shown.length===0&&draws.length===1&&draws[0].owner==='strip','unsupported sweep');
 const replacement=structuredClone(ward);await mount(replacement);
 replacement.frame.floor.key='b'.repeat(24);layer.redraw();
 check(slot.querySelector('.magic-strip').hidden&&!queue.size,'stale floor retained');
 const stale=structuredClone(ward);stale.magicMap.viewer='ally';
 await mount(stale);
 check(draws.length===1&&draws[0].owner==='room'&&!last().shown.length,'stale attachment');
 const noRoom=structuredClone(frames.wall);
 await mount(noRoom,{room:null});check(draws.length===1&&draws[0].owner==='strip','missing room');
 instance.dispose();room.dispose();
 check(!queue.size&&slot.querySelector('.magic-strip').hidden,'leaked callback');
 proof.callbacksAfterDispose=queue.size;
 return proof;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const page=await browser.newPage({offline:true,viewport:{width:320,height:568}});
   await page.setContent('<style>'+read('magic.css')+read('minimap.css')+'</style><main id="areaRoot"><div id="board"></div><div id="slot"></div></main>');
   const scripts=['area','room-travel','room-hero','room-orbit','minimap','magic-materials','magic-directed',
    'magic-area','magic-burst','magic-draw','magic-map-wire','magic-map-render','magic-player'];
   await page.addScriptTag({content:[require('../game/hero-pack.cjs').script(),...scripts.map(k=>read(k+'.js'))].join('\n;\n')});
   const result=await page.evaluate(run,{src:read('magic-player.js'),frames,ward});
   const proof=JSON.stringify({browser:browser.version(),...result},null,2);
   console.log(proof);
   if(process.argv.includes('--evidence')){
     const dir=path.join(__dirname,'../evidence/production/spells/overnight/map-player');
     fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'proof.json'),proof+'\n');
   }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
