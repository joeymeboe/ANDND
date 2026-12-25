// W5. Compare actual WebGL submissions on the verified public HTML and one
// patched copy. Keep both pages, profiles and all storage disposable.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const digest=value=>createHash('sha256').update(value).digest('hex');
const released=require('./pinned-android-html.cjs')('0.38');
const parts=released.split('\n;\n').filter(s=>s.includes('function drawStage(cam,t,'));
assert.equal(parts.length,1);
const [renderer]=parts;
assert.equal(digest(renderer),'413df4d6d6fcd2cd6ac1c49744e32d12df054fda7f2284297d7bc178d02389c2');
const patch=path.join(__dirname,'../evidence/production/29/prefix38.patch');
assert.equal(digest(fs.readFileSync(patch)),'5c9628d21fbf24e969f9b3a50c2ad55f6c15795c7a62bafbddd723c5970833db');
function proposed(tmp){
 const copy=path.join(tmp,'renderer.js');
 fs.writeFileSync(copy,renderer,{flag:'wx',mode:0o600});
 execFileSync('patch',['--silent','--batch','--forward','--fuzz=0','-i',patch,'renderer.js'],
   {cwd:tmp,timeout:5000});
 const code=fs.readFileSync(copy,'utf8');
 assert.notEqual(code,renderer);
 assert.equal(released.split(renderer).length,2);
 console.log('Renderer SHA-256',digest(renderer),'to',digest(code));
 return released.replace(renderer,()=>code);
}
async function run(browser,tmp,filename,html){
 const file=path.join(tmp,filename);
 fs.writeFileSync(file,html,{flag:'wx',mode:0o600});
 const url=pathToFileURL(file).href;
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,reducedMotion:'reduce',
   viewport:{width:360,height:740},deviceScaleFactor:1});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.name));
 p.on('request',r=>{if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('external')});
 try{
   await p.goto(url);await p.waitForSelector('#beginQuest');
   const result=await p.evaluate(async()=>{
     const check=(ok,msg)=>{if(!ok)throw new Error(msg)};
     const hash=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),
       b=>b.toString(16).padStart(2,'0')).join('');
     const host=document.createElement('div');
     host.style.cssText='position:fixed;inset:0;z-index:99';document.body.append(host);
     const board=Board3D.view(),draw=board.drawStage,gl=board.canvas.getContext('webgl');
     let config;
     board.drawStage=(camera,time,options)=>{config=options;return draw(camera,time,options)};
     const init=Square.create(SquareDemo,1832,'wizard'),snapshot=JSON.stringify(init);
     SquareUI.mount(host,{map:SquareDemo,state:init,save(){throw Error('unexpected save')},close(){}});
     board.drawStage=draw;
     const room=SquareUI.current.surface,cam=room.cam;
     const full=room.geometry([],{c:1}),short=room.geometry([],{c:0});
     check(config.geometry===full&&full.buffer===short.buffer&&full.byteOffset===short.byteOffset&&
       short.length<full.length,'missing shared room');
     const second=Square.map(LockhouseMap),other=Square.create(LockhouseMap,1832,'wizard');
     const alternate=SquareSurface(second,other,Square.view(second,other),null).geometry([],{c:1});
     check(alternate.buffer!==full.buffer,'independent replacement');
     // During this synchronous series, observe the live stage buffer only.
     // Ignore actor, guide and other buffers. Capture pixels before yielding.
     const bind=()=>gl.getParameter(gl.ARRAY_BUFFER_BINDING);
     const upload=gl.bufferData,sub=gl.bufferSubData,render=gl.drawArrays;
     let stage,frame,expected;
     gl.bufferData=function(target,data,usage){
       if(target===gl.ARRAY_BUFFER&&data===expected&&!stage)stage=bind();
       if(stage&&target===gl.ARRAY_BUFFER&&bind()===stage){
         check(data===expected&&usage===gl.STATIC_DRAW,'unexpected geometry upload');
         frame.upload+=data.byteLength;
       }
       return upload.apply(this,arguments);
     };
     gl.bufferSubData=function(target){
       check(!(stage&&target===gl.ARRAY_BUFFER&&bind()===stage),'unexpected stage rewrite');
       return sub.apply(this,arguments);
     };
     gl.drawArrays=function(mode,first,count){
       if(stage&&bind()===stage){
         check(mode===gl.TRIANGLES&&first===0&&count===expected.length/7,'wrong static draw range');
         frame.capacity=gl.getBufferParameter(gl.ARRAY_BUFFER,gl.BUFFER_SIZE);
         check(frame.capacity>=expected.byteLength,'short stage buffer');
         frame.vertices+=count;
       }
       return render.apply(this,arguments);
     };
     const rows=[],images=[];
     function sample(label,angle,geometry){
       const camera=Object.assign(new Lens(),cam,{angle,c:Math.cos(angle),s:Math.sin(angle)});
       expected=geometry||room.geometry([],camera);
       frame={label,upload:0,vertices:0,requested:expected.byteLength};
       board.drawStage(camera,0,geometry?{geometry}:{...config,geometry:expected});
       check(frame.vertices===expected.length/7,'missing or duplicate stage draw');
       const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,pixels=new Uint8Array(w*h*4);
       gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
       check(gl.getError()===gl.NO_ERROR&&pixels.some((v,i)=>i%4!==3&&v>80),'invalid framebuffer');
       rows.push(frame);images.push(hash(pixels));
     }
     try{
       const front=-.16,back=Math.PI-.16;
       sample('replace-initial',front,alternate);
       for(let i=1;i<=3;i++){
         sample('cycle-low-'+i,back);
         sample('cycle-high-'+i,front);
       }
       sample('unchanged',front);
       sample('replace-floor',front,alternate);
       sample('restore-low',back);
       sample('restore-high',front);
       sample('restore-low-again',back);
       // Populate two disjoint, nonzero-offset windows before any upload.
       // The second uses a different visible color for a stale-offset check.
       const pool=new Float32Array(21+2*full.length);
       const first=pool.subarray(21,21+full.length),secondView=pool.subarray(21+full.length);
       first.set(full);secondView.set(full);
       for(let i=3;i<secondView.length;i+=7)secondView[i]=.98;
       const lo1=first.subarray(0,short.length),lo2=secondView.subarray(0,short.length);
       check(first.byteOffset>0&&secondView.byteOffset>first.byteOffset,'invalid offsets');
       sample('padded-full',front,first);
       sample('padded-short',front,lo1);
       sample('padded-rewrap',front,first.subarray(0,short.length));
       sample('offset-change',front,lo2);
       sample('offset-grow',front,secondView);
       sample('offset-shrink',front,lo2);
       sample('offset-back',front,lo1);
       sample('original-return',front);
       check(snapshot===JSON.stringify(SquareUI.current.state),'map state changed');
     }finally{
       gl.bufferData=upload;gl.bufferSubData=sub;gl.drawArrays=render;
       SquareUI.unmount();host.remove();
     }
     const hashes=await Promise.all(images);
     return {rows:rows.map((r,i)=>({...r,pixels:hashes[i]})),full:full.byteLength,short:short.byteLength,
       dimensions:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
   });
   assert.deepEqual(errors,[]);
   return result;
 }finally{await p.close()}
}
async function main(){
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-prefix38-'));
 let browser;
 try{
   const candidate=proposed(temp);
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:[
     '--disable-background-networking','--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   const before=await run(browser,temp,'before.html',released);
   const after=await run(browser,temp,'after.html',candidate);
   assert.equal(before.rows.length,20);
   assert.deepEqual(before.dimensions,after.dimensions);
   assert.equal(before.full,after.full);assert.equal(before.short,after.short);
   const identity=t=>t.rows.map(({label,requested,vertices,pixels})=>({label,requested,vertices,pixels}));
   assert.deepEqual(identity(before),identity(after));
   const data=Object.fromEntries(after.rows.map(r=>[r.label,r]));
   const skipped=new Set(['cycle-low-2','cycle-high-2','cycle-low-3','cycle-high-3','unchanged',
     'restore-low-again','padded-short','padded-rewrap','offset-shrink']);
   for(const r of before.rows)assert.equal(r.upload,r.label==='unchanged'?0:r.requested,r.label);
   for(const r of after.rows)assert.equal(r.upload,skipped.has(r.label)?0:r.requested,r.label);
   for(const name of ['cycle-low-1','restore-low','offset-change','offset-back'])assert.equal(data[name].capacity,after.short);
   for(const name of ['cycle-low-2','restore-low-again','padded-short','offset-shrink'])assert.equal(data[name].capacity,after.full);
   assert.notEqual(data['padded-short'].pixels,data['offset-change'].pixels);
   assert.equal(data['padded-short'].pixels,data['offset-back'].pixels);
   assert.equal(data['cycle-high-1'].pixels,data['original-return'].pixels);
   assert.equal(data['cycle-low-1'].pixels,data['restore-low-again'].pixels);
   const sum=(run,onlyCycles=false)=>run.rows.reduce((n,r)=>n+(onlyCycles&&!r.label.startsWith('cycle-')?0:r.upload),0);
   console.log('Signed 0.38 HTML SHA-256',digest(released),'isolated candidate',digest(candidate));
   console.log('PASS Chromium',browser.version(),'WebGL',before.dimensions.join('×'),'20 equal pixel digests and exact draw ranges, no external requests');
   console.log('PASS cold short to full, 3 rotation cycles, unchanged stage, replacement and restoration, nonzero offsets, changed offset and growth');
   console.log('Rotation stage uploads',sum(before,true),'to',sum(after,true),'bytes, saved',sum(before,true)-sum(after,true));
   console.log('Full comparison stage uploads',sum(before),'to',sum(after),'bytes, saved',sum(before)-sum(after));
   console.log('Short and full draw bytes',after.short,after.full,'comparison SHA-256',digest(JSON.stringify(identity(after))));
   console.log('HOLD submitted geometry bytes only. No frame timing, process, physical GPU or device budget claim.');
 }finally{await browser?.close();fs.rmSync(temp,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1});
