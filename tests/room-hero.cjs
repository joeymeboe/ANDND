// Disposable synthetic terrain. Observe the integrated orbit pass without changing the camera.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {watchGait}=require('../tools/automation_checks/journey-gait.cjs');
const {chromium}=require('playwright'),sha=b=>require('crypto').createHash('sha256').update(b).digest('hex');
const read=f=>fs.readFileSync(path.join(__dirname,'../game',f));
const pack=require('../game/hero-pack.cjs').script(),m=JSON.parse(read('scene.json')).meshes.find(x=>x.name==='hero');
const bytes=Buffer.from(pack.match(/^const RoomHeroBytes="([a-zA-Z0-9+/=]+)";\s*$/)[1],'base64');
assert.deepEqual(bytes,read('scene.bin').subarray(m.first*16,(m.first+m.count)*16));
const proof={vertices:bytes.length/16,attributes:'float32 xyz, rgba8',bounds:m.bounds,bytes:bytes.length,inline:pack.length,sha256:sha(bytes)};
async function render(){
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const sheet=document.createElement('canvas');sheet.width=390*4;sheet.height=320*4;
 const out=sheet.getContext('2d'),rows=[];
 // RoomOrbit pools the GL program across both widths. Keep watching its
 // original uniform locations while resetting the measurements per view.
 const proto=WebGLRenderingContext.prototype,draw=proto.drawArrays;
 let gaitSamples,offsetError;
 const restore=watchGait(proto,(stride,phase,yaw,step)=>{
   gaitSamples++;
   const expected=Math.asin(Math.sin(phase))*stride*1.18/(2*Math.PI*.83);
   offsetError=Math.max(offsetError,Math.abs(step-expected));
 });
 try{for(const w of [320,390]){
   const h=320,canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
   const pen=canvas.getContext('2d',{willReadFrequently:true});
   const room={v:1,xyz:[[-2,-2,0],[2,-2,0],[2,2,0],[-2,2,0],
     [-1,.6,0],[1,.6,0],[1,.6,2.6],[-1,.6,2.6]],rgb:[[100,123,140],[163,108,72]],
     tri:[[0,1,2,0,-1],[0,2,3,0,-1],[4,5,6,1,0],[4,6,7,1,0]],cuts:[[0,1]],lights:[],points:[[0,0,0]]};
   let poses=[],orbit,drift=0,draws=0;
   gaitSamples=offsetError=0;
   proto.drawArrays=function(mode,start,count){
     draw.call(this,mode,start,count);
     if(count!==28896)return;
     const gl=this;
     const program=gl.getParameter(gl.CURRENT_PROGRAM);
     const camera={};
     for(const k of ['target','right','up','dir','scale'])
       camera[k]=gl.getUniform(program,gl.getUniformLocation(program,k));
     for(const p of poses){
       const d=p.position.map((v,i)=>v-camera.target[i]),dot=b=>b.reduce((s,v,i)=>s+v*d[i],0);
       const [x,y]=orbit.project(p.position);
       drift=Math.max(drift,Math.hypot(x-w/2*(1+dot(camera.right)*camera.scale[0]),y-h/2*(1-dot(camera.up)*camera.scale[1])));
     }

     check(gl.getError()===0,'actor GL error');draws++;
   };
   try{
     orbit=RoomOrbit.create(room,w,h);
     const show=(p,slot)=>{
       poses=p;check(orbit.draw(pen,p)===!!p.length,"missing pass");
       if(slot!==undefined)out.drawImage(canvas,390*(slot%4),320*((w===320?0:2)+Math.floor(slot/4)));
       return pen.getImageData(0,0,w,h).data;
     };
     const pose=(yaw,phase=0,stride=0,x=0)=>({position:[x,0,0],yaw,phase,stride,selected:true});
     const diff=(a,b)=>a.reduce((n,v,i)=>n+(v!==b[i]),0);
     orbit.rotate(-.63*w/(2*Math.PI),0);
     const wall=show([]),hidden=show([pose(0)],7);
     const covered=diff(wall,hidden);
     orbit.rotate(w/2,0);orbit.zoom(1.42,w/2,h/2);orbit.pan(6,-9);
     const bare=show([]),idle=show([pose(0)],0);
     check(diff(bare,idle)>400,'missing hero');
     check(!diff(idle,show([pose(0,Math.PI,0)])),'idle drift');
     check(diff(idle,show([{...pose(0),selected:false}]))>30,'missing selection');
     for(let i=1;i<=3;i++){
       const img=show([pose(i*Math.PI/2)],i);check(diff(img,idle)>300,'no turn');
     }
     for(let i=0;i<3;i++){
       const img=show([pose(Math.PI/2,i*Math.PI/2,1,-.25+i*.25)],4+i);
       check(diff(img,idle)>300,'no gait');
     }
     show([pose(Math.PI/2,0,0,-.5),{...pose(-Math.PI/2,0,0,.5),selected:false}]);
     check(gaitSamples>0&&drift<1&&offsetError<1e-6,JSON.stringify({w,gaitSamples,drift,offsetError}));
     orbit.dispose();orbit.dispose();
     let refused=false;try{orbit.draw(pen,[])}catch{refused=true}check(refused,'disposed');
     rows.push({w,draws,gaitSamples,drift,offsetError,covered});
   }finally{proto.drawArrays=draw;orbit?.dispose();}
 }}finally{restore()}
 return {rows,png:sheet.toDataURL().split(',')[1]};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const page=await browser.newPage({offline:true});
   await page.addScriptTag({content:[pack,read('room-hero.js'),read('room-orbit.js'),watchGait.toString()].join('\n;\n')});
   const {rows,png}=await page.evaluate(render);
   const result=JSON.stringify({...proof,rows},null,2);
   console.log(result);
   assert(rows.every(r=>r.covered===0&&r.draws>0),"wall leaked or missing draw");
   if(process.argv[2]){
     fs.mkdirSync(process.argv[2],{recursive:true});
     fs.writeFileSync(path.join(process.argv[2],'poses.png'),Buffer.from(png,'base64'));
     fs.writeFileSync(path.join(process.argv[2],'proof.json'),result+'\n');

   }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
