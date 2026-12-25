'use strict';
// Reopen earned disposable checkpoints with the production browser build.
// Only the camera is moved. Observe WebGL submissions through the UI blit.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {launch,load,open,resume,read}=require('./world74-play-helper.cjs');
const dir=path.resolve(__dirname,'../private/world74/art'),out=path.resolve(__dirname,'../evidence/production/world74/art');
function observe(){
 const gl=WebGLRenderingContext.prototype,draw=gl.drawArrays,ctx=CanvasRenderingContext2D.prototype,blit=ctx.drawImage;
 let triangles=0,calls=0,start;
 gl.drawArrays=function(mode,index,n){
   if(!calls)start=performance.now();
   calls++;
   if(mode===this.TRIANGLES)triangles+=n/3;
   return draw.call(this,mode,index,n);
 };
 ctx.drawImage=function(img,...args){
   const result=blit.call(this,img,...args);
   if(this.canvas.matches('.rv-board')&&img instanceof HTMLCanvasElement&&calls){
     window.drawCost={triangles,calls,drawToBlitMs:Math.round((performance.now()-start)*10)/10};
     triangles=calls=0;
   }
   return result;
 };
}
async function sweep(browser,html,room,width,report){
 const {id,grid,interior}=room;
 const p=await open(browser,html,width,load(id));
 const gestures=[],errors=[];
 try{
   p.on('pageerror',e=>errors.push(e.message));
   await p.evaluate(observe);await resume(p);
   const record=JSON.parse(await read(p));
   assert.equal(JSON.parse(record.world.expected).areaId,id);
   const rest=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   async function photo(angle){
     await rest();
     const name=id+'-'+width+'-'+angle;
     const data=await p.evaluate(()=>({lens:roomJourney.lens(),viewport:[innerWidth,innerHeight],renderer:document.querySelector('#session-room').dataset.renderer,
       portraits:document.querySelectorAll('.oh-portrait').length,...window.drawCost}));
     assert.equal(data.renderer,'orbit');assert.equal(data.portraits,2);
     assert(data.triangles>1000&&data.calls>0);
     const bytes=await p.screenshot({path:path.join(dir,name+'.png')});
     report.shots[name]={...data,gestures:gestures.slice(),sha256:createHash('sha256').update(bytes).digest('hex')};
     console.log(name,data.triangles,data.calls,data.drawToBlitMs);
   }
   async function turn(dx,dy){
     const x=width*.52,y=p.viewportSize().height*.52;
     gestures.push({drag:[dx,dy]});
     await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y+dy,{steps:3});await p.mouse.up();await rest();
   }
   await photo('arrival');
   if(width===390){
     const cdp=await p.context().newCDPSession(p);
     async function touch(dx,dy,factor=1){
       const r=40,mid=420;
       gestures.push({pan:[dx,dy],zoom:factor});
       const event=(type,t)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:t==null?[]:[-1,1].map((sign,i)=>({
         x:195+dx*t+r*sign*(1+t*(factor-1)),y:mid+dy*t,id:i+1
       }))});
       await event('touchStart',0);
       for(const t of [.25,.5,.75,1])await event('touchMove',t);
       await event('touchEnd');await rest();
     }
     async function center(point,y=383){
       for(let i=0;i<4;i++){
         const [x0,y0]=await p.evaluate(q=>roomJourney.project(q),point);
         const dx=195-x0,dy=y-y0;
         if(Math.hypot(dx,dy)<4)break;
         await touch(Math.max(-143,Math.min(143,dx)),Math.max(-232,Math.min(232,dy)));
       }
     }
     const mid=[grid[0].length/2,grid.length/2,.72];
     await center(mid);await photo('full');
     await turn(-width*.47,-88);await center(mid);await photo('reverse');
     const [arrival,reverse]=['arrival','reverse'].map(angle=>report.shots[id+'-'+width+'-'+angle].lens[1]);
     assert(arrival[0]*reverse[0]+arrival[1]*reverse[1]<-.65,'reverse view not reached');
     await turn(width*.444,-68);
     const prop=interior.objects.find(p=>p.kind==='armchair')||interior.objects.find(p=>p.action);
     const focus=[prop.x+prop.w/2,prop.y+prop.h/2,.75];
     await center(focus);
     await touch(0,0,2.3);
     await center(focus);await photo('detail');
   }
   assert.deepEqual(errors,[]);
 }finally{await p.context().close()}
}
(async()=>{
 fs.mkdirSync(dir,{recursive:true});fs.mkdirSync(out,{recursive:true});
 const html=require('../game/build.cjs').assemble(),client=createHash('sha256').update(html).digest('hex');
 const report={client,platform:'offline Chromium SwiftShader, drawArrays to UI blit, not device latency',shots:{}};
 const root='../campaign/adventures/pool-road-preview/';
 const pack=require('../campaign/interiors74/index.cjs').compile(require(root+'pack.json'),require(root+'interiors.json'),require(root+'world.json'));
 const rooms=pack.areas.filter(a=>a.interior&&(process.argv.length===2||process.argv.slice(2).includes(a.id)));
 assert(rooms.length);
 const browser=await launch();
 try{for(const room of rooms)for(const width of [390,320])await sweep(browser,html,room,width,report)}
 finally{await browser.close()}
 fs.writeFileSync(path.join(out,process.argv.length>2?'pilot.json':'sweep.json'),JSON.stringify(report,null,2)+'\n');
 console.log('client',client);
})().catch(e=>{console.error(e.stack.slice(0,650));process.exitCode=1});
