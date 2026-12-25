'use strict';
// One interrupted command and a graphics fallback on a disposable room.
// No live save, provider or phone traffic.
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const travel=require('../game/room-travel.js');
const root=process.env.SNAPSHOT?path.resolve(process.env.SNAPSHOT):path.resolve(__dirname,'../private/zerotier44/release55');
const load=k=>require(path.join(root,'campaign',k+'.cjs'));
async function run(){
 const dir=fs.mkdtempSync(path.resolve(__dirname,'../private/mapmaking/v2/recover-'));
 let db,browser;
 try{
   const K=load('game-runtime').Characters.house43.creator;
   const draft=K.party(K.adjust({...K.defaults('fighter'),origin:'Elf'}),K.defaults('wizard'));
   db=load('session-desktop40').openPlaytest(path.join(dir,'saves'));
   const wire=load('session-zero44').playReply,play='f'.repeat(32);
   let n=0;
   const read=q=>JSON.parse(wire(db,'e'.repeat(32),{play,width:390,orbit:1,floor:1,...q})).view;
   let view=read({op:'new',draft});
 const choose=(v,id,more)=>read({op:'choose',choice:id,stamp:v.stamp,operation:(++n).toString(16).padStart(32,'0'),
   ...(more&&process.env.SNAPSHOT?{stride:1}:{})});
   for(let i=0;i<2;i++)for(const verb of ['go','confirm'])view=choose(view,view.actions.find(a=>a.verb===verb).id);
   const walk=travel.read(view),target=[...walk.targets.values()].find(r=>r.path.length>1);
   let sent=0,stop=false;
   const result=await travel.follow(view,walk,target,{stopped:()=>stop,submit:async(v,id,more)=>{
     sent++;const ack=choose(v,id,more);stop=true;return ack;
   },animate:()=>assert.fail('Stop ignored')});
   assert.equal(sent,1);assert.equal(result.revision,view.revision+1);
   const restored=read({op:'resume'});assert.equal(restored.stamp,result.stamp);
   assert.deepEqual(travel.read(restored).here,walk.points[target.path[0]]);
   if(process.env.SNAPSHOT){
     assert(result.stepReceipt&&!result.frame);
     const short=travel.read(result),full=travel.read(restored);
     assert.deepEqual(short.here,full.here);
     const routes=s=>[...s.targets.values()].map(r=>[r.choice,r.path.map(i=>s.points[i])]);
     assert.deepEqual(routes(short),routes(full));
     // Reuse the first receipt. No extra command may be issued if the
     // next offer has changed or the host returns the previous stamp.
     const simulate=async ack=>{
       let calls=0;
       return travel.follow(view,walk,target,{stopped:()=>false,
         submit:async()=>{assert.equal(++calls,1);return ack},animate:async()=>{}});
     };
     const changed=structuredClone(result);
     changed.stepReceipt.walk.routes=[];
     assert.equal(await simulate(changed),changed);
     await assert.rejects(simulate(view),/Stale step/);
   }
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
     args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
   const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce'});
   await p.goto(pathToFileURL(path.join(root,'ANDND-Play.html')).href);
   const metrics=await p.evaluate(async v=>{
     const host=document.createElement('main');document.body.append(host);
     const check=x=>{if(!x)throw Error('Recovery mismatch')};
     let gl,denied=false,calls=0;
     const get=HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext=function(type,...args){
       if(type.includes('webgl')){
         if(denied)return null;
         gl=get.call(this,type,...args);return gl;
       }
       return get.call(this,type,...args);
     };
     const f=v.frame,ms=[],cache=new Map();
     for(const mode of ['context','unavailable','restored']){
       denied=mode==='unavailable';
       const start=performance.now();
       const rv=RoomView.mount(host,f,()=>calls++,{view:v,still:true,cameras:cache});
       check(await rv.ready);ms.push(Math.round(performance.now()-start));
       const tools=host.querySelector('.rv-tools');
       check(tools.hidden===denied);
       if(mode==='context'){
         gl.getExtension('WEBGL_lose_context').loseContext();rv.reset();
         check(tools.hidden);
       }
       check(f.portals.every(c=>!c.available||rv.offers(c.choice)));
       rv.dispose();check(!host.children.length);
     }
     check(calls===0&&cache.size===1);
     return {mountMs:ms,cache:cache.size,triangles:f.orbit.tri.length};
   },restored);
   console.log('PASS in-flight Stop, cold resume, reduced motion, WebGL loss and absence, restored controls',metrics);
 }finally{await browser?.close();db?.close();fs.rmSync(dir,{force:true,recursive:true})}
}
run().catch(e=>{console.error(e.stack?.slice(0,550));process.exitCode=1});
