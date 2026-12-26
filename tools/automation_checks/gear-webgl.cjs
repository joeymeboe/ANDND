'use strict';
// Use the existing offline editor host and verified HeroAssets registry.
// Attach a disposable reader view to the host. Leave game code untouched.
const A=require('node:assert/strict'),crypto=require('node:crypto');
const {load}=require('../character-assets/check.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');

// Keep attribution and replay checks on the same threshold. These are visual
// review prompts only. Contrast and intentional layering can change the count.
function flags(rows){
 const review=[];
 for(const {role,parts} of rows)for(const {id,views} of parts){
   const best=Math.max(...Object.values(views).map(v=>v.alone));
   if(!best)review.push({role,id,reason:'no isolated signal'});
   for(const [angle,v] of Object.entries(views)){
     if(v.alone&&v.alone>=best/2&&v.lost>=v.alone/2)
       review.push({role,id,angle,reason:'at least half the isolated pixels disappear'});
   }
 }
 return review;
}

function measure({view,filter}){
 const check=(ok,reason)=>{if(!ok)throw Error(reason)};
 const kit=HeroStyles.build(),w=320,h=338,canvas=document.createElement('canvas');
 canvas.width=w;canvas.height=h;
 const gl=canvas.getContext('webgl',{antialias:false,depth:true,preserveDrawingBuffer:true});
 check(gl,'WebGL unavailable');
 // Identify real meshes by range, including the actor prefix in this upload.
 const upload=gl.bufferData.bind(gl),draw=gl.drawArrays.bind(gl);
 const ranges=new Map();
 let delta,renderer,keep,seen,draws=0;
 gl.bufferData=function(target,data,usage){
   if(target===gl.ARRAY_BUFFER&&ArrayBuffer.isView(data)){
     delta=data.byteLength-kit.bytes.byteLength;
     const bytes=new Uint8Array(data.buffer,data.byteOffset,data.byteLength);
     check(delta>=0&&kit.bytes.every((x,i)=>bytes[delta+i]===x),'Incompatible style stream');
   }
   upload(target,data,usage);
 };
 gl.drawArrays=function(mode,start,count){
   if(!ranges.size){
     const stride=gl.getVertexAttrib(0,gl.VERTEX_ATTRIB_ARRAY_STRIDE);
     check(stride>0&&delta%stride===0,'Missing position stride');
     for(const [key,p] of Object.entries(kit.styles))if(/^[@#]/.test(key)){
       const address=(delta/stride+p.start)+':'+p.count;
       check(!ranges.has(address),'Ambiguous range '+key);ranges.set(address,key);
     }
   }
   const id=ranges.get(start+':'+count);
   if(id){
     const program=gl.getParameter(gl.CURRENT_PROGRAM);
     check(!seen.has(id),'Repeated named mesh '+id);
     seen.set(id,gl.getUniform(program,gl.getUniformLocation(program,'mount')));
     if(!keep.has(id))return;
   }
   draw(mode,start,count);
 };
 const phase=1.25,stride=.86,s=Math.sin(.12),t=Math.cos(.12),unit=Math.min(h*.53,w*.87);
 const camera={target:[0,0,.39*h/(unit*t)],right:[1,0,0],up:[0,-s,t],dir:[0,t,s],scale:[2*unit/w,2*unit/h,.1]};
 const gear=HeroEquipment.party(view),sheet=document.createElement('canvas');
 const rows=[];
 const setups=[[0,'star-brooch'],[1,'sun-satchel']].map(([i,chest])=>{
   const role=i?view.companion.role:view.role;
   const pick={...HeroAppearance.describe('auto'),v:3,items:[chest,'wayfinder-belt','trail-pack'],hidden:[]};
   const model=HeroEquipment.compose(HeroAppearance.resolve(role,pick),gear[i]);
   const ids=[...gear[i].map(g=>'#'+g.id),...pick.items.map(id=>'@'+id)];
   const families=Object.fromEntries(ids.map(id=>[id,id[0]==='#'?HeroAssets.gear[id.slice(1)].family:HeroAssets.itemSlots[id.slice(1)]]));
   return {role,model,ids,families};
 }).filter(r=>!filter||Object.values(r.families).includes(filter));
 check(setups.length,'No representative loadout for '+filter);
 sheet.width=w*2;sheet.height=h*setups.length;
 const ctx=sheet.getContext('2d');
 function sample(model,yaw,selected){
   seen=new Map();keep=new Set(selected);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   renderer.draw(camera,[{position:[0,0,0],yaw,phase,stride,selected:false,model}]);
   const rgba=new Uint8Array(w*h*4);
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
   check(!gl.isContextLost()&&gl.getError()===gl.NO_ERROR,'Render failed');
   draws++;return new Uint32Array(rgba.buffer);
 }
 try{
   renderer=RoomHero.create(gl);
   gl.viewport(0,0,w,h);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(.05,.10,.13,1);
   for(const [i,{model,role,ids,families}] of setups.entries()){
     const parts=ids.map(id=>({id,family:families[id],views:{}}));
     for(const [j,angle] of ['front','rear'].entries()){
       const yaw=j?0:Math.PI;
       // Suppress only selected draw calls. Body masks, mount transforms,
       // hand grips and gait must be identical in all four conditions.
       const whole=sample(model,yaw,ids);
       check(seen.size===ids.length&&ids.every(id=>seen.has(id)),'Missing or unexpected mesh');
       for(const {slot,id} of model.gear){
         const socket=slot==='body'?'torso':slot;
         check(seen.get('#'+id)===RoomHero.joints[socket],'Wrong mount for '+id);
       }
       ctx.drawImage(canvas,j*w,i*h);
       const bare=sample(model,yaw,[]);
       for(const part of parts){
         const solo=sample(model,yaw,[part.id]);
         const without=sample(model,yaw,ids.filter(id=>id!==part.id));
         let alone=0,stacked=0,lost=0;
         // Count final pixels, after any later attachments have drawn.
         for(let k=0;k<whole.length;k++){
           const a=solo[k]!==bare[k],b=whole[k]!==without[k];
           if(a)alone++;
           if(b)stacked++;
           if(a&&!b)lost++;
         }
         part.views[angle]={alone,stacked,lost};
       }
     }
     rows.push({role,parts});
   }
   return {width:w,height:h,phase,stride,draws,rows,png:sheet.toDataURL().split(',')[1]};
 }finally{renderer?.dispose();gl.getExtension('WEBGL_lose_context')?.loseContext()}
}
// Checking for changed rig, shader, editor, or probe inputs needs no browser.
function prepare(){
 const {html,registry}=load({});
 const anchor='function CampaignUI(ui){';
 A.equal(html.split(anchor).length,2,'Review character-assets fixture entry point');
 const host=html.replace(anchor,anchor+'window.pickGear=opts=>HeroAppearance.picker(ui,opts);');
 return {host,identity:{registry,host:sha(host),probe:sha(measure.toString()+flags.toString())}};
}
async function webgl(fixtures,filter,{host,identity}=prepare()){
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME||undefined,
   args:['--disable-background-networking','--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const page=await browser.newPage({offline:true,serviceWorkers:'block',viewport:{width:320,height:640},hasTouch:true,isMobile:true});
   page.setDefaultTimeout(4000);
   const errors=[],controls=[],url='https://gear.invalid/';
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:host}):r.abort());
   await page.goto(url);
   for(const {main,off,view,hide} of fixtures){
     await page.evaluate(view=>{
       window.applied=null;
       const before=JSON.stringify(view),[gear]=HeroEquipment.party(view);
       window.pickGear({cls:view.role,pick:'auto',gear,back(){},apply:pick=>{
         const model=HeroEquipment.compose(HeroAppearance.resolve(view.role,pick),gear);
         window.applied={hidden:pick.hidden,gear:model.gear,unchanged:before===JSON.stringify(view)};
       }});
     },view);
     await page.locator('[data-tab="gear"]').tap();
     const toggle=page.locator('[data-hide="main"]');
     A.equal(await toggle.getAttribute('aria-label'),'Hide '+hide+' · Main hand');
     await toggle.tap();
     A.equal(await toggle.getAttribute('aria-label'),'Show '+hide+' · Main hand');
     A(await page.isHidden('#hero-fallback'));
     await page.locator('#hero-apply').tap();
     const applied=await page.evaluate(()=>window.applied);
     A.deepEqual(applied.hidden,['main']);A(applied.unchanged);
     A.deepEqual(Object.fromEntries(applied.gear.map(g=>[g.slot,g.id])),{off,body:'leather'});
     controls.push({hidden:main,retained:off});
   }
   const {png,...visibility}=await page.evaluate(measure,{view:fixtures[0].view,filter});
   A.deepEqual(errors,[]);
   const image=Buffer.from(png,'base64');
   visibility.review=flags(visibility.rows);
   return {report:{...identity,controls,visibility,contact:sha(image)},image};
 }finally{await browser.close()}
}
module.exports={webgl,flags,prepare};
