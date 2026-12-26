'use strict';
// #1.1–1.4. The approved actor, real item registry and render entry point.
// No campaign, save, asset rebuild or device connection.
const A=require('node:assert/strict'),fs=require('node:fs'),P=require('node:path'),vm=require('node:vm');
const hash=v=>require('node:crypto').createHash('sha256').update(v).digest('hex');
const read=f=>fs.readFileSync(P.join(__dirname,'../game',f),'utf8');
const trace=process.argv.includes('--capture');
const out=P.join(__dirname,'../private/character-builder-v2');
const save=(name,data)=>{if(trace){fs.mkdirSync(out,{recursive:true,mode:0o700});fs.writeFileSync(P.join(out,'rig-'+name),data)}};
const proof=(id,row)=>{save(id+'.json',JSON.stringify(row,null,2)+'\n');console.log('PASS',id,JSON.stringify(row).slice(0,340))};
function sample(){
 const script=[require('../game/hero-pack.cjs').script(),...['hero-assets.js','hero-styles.js','room-hero.js'].map(read)].join('\n;\n');
 const {kit,api,assets}=vm.runInNewContext(script+'\n;({kit:HeroStyles.build(),api:RoomHero,assets:HeroAssets})',{atob});
 const joint=api.joints,values={},calls=[];
 let uploads=0,removed=0,offset,buffer;
 const gl={
   createProgram:()=>({}),createShader:()=>({}),createBuffer:()=>({}),getExtension:()=>null,
   getShaderParameter:()=>true,getProgramParameter:()=>true,isContextLost:()=>false,
   getUniformLocation:(_,id)=>id,getParameter:()=>0,getVertexAttrib:()=>false,isEnabled:()=>false,
   uniform1f:(id,v)=>values[id]=v,uniform2f:(id,...v)=>values[id]=v,uniform4f:(id,...v)=>values[id]=v,
   uniform3fv:(id,v)=>values[id]=Array.from(v??[]),
   bufferData:(_,b)=>{uploads++;buffer=b;offset=(b.length-kit.bytes.length)/16},
   drawArrays:(_,start,count)=>calls.push({start,count,...values}),deleteBuffer:()=>removed++
 };
 for(const k of ['shaderSource','compileShader','attachShader','bindAttribLocation','linkProgram','bindBuffer',
  'deleteShader','deleteProgram','useProgram','enableVertexAttribArray','vertexAttribPointer','enable',
  'polygonOffset','disable','disableVertexAttribArray'])gl[k]=()=>{};
 const renderer=api.create(gl);
 A.equal(offset,28896+579);
 const tagged=(i,id)=>A.equal(buffer[i*16+15]>>3,joint[id],id);
 for(const [i,id] of [[540,'leftFoot'],[2424,'rightFoot'],[3784,'torso'],[4800,'leftHand'],[5592,'rightHand'],[19344,'head']])tagged(i,id);
 A.equal(new Set(Object.values(joint)).size,Object.keys(joint).length);
 const gear=(id,slot=assets.gear[id].slot)=>({id,slot});
 const edit={v:3,style:'warrior',build:1,skin:4,hair:2,hairColor:1,face:1,cloth:6,items:['sun-satchel'],
   gear:[gear('longsword'),gear('shield'),gear('mail'),gear('dagger','stow')]};
 const pose=(model,phase=0,stride=0,extra={})=>({model,position:[2,1,0],yaw:.45,phase,stride,selected:false,...extra});
 function draw(...poses){
   calls.length=0;
   renderer.draw({},poses);
   const bones=calls[0]['bones[0]'];
   A(bones.every(Number.isFinite));A.equal(bones.length,Object.keys(joint).length*12);
   return bones;
 }
 function range(id,n=1){
   const r=kit.styles[id];A(r,id);
   const uses=calls.filter(c=>c.start===offset+r.start&&c.count===r.count);
   A.equal(uses.length,n,id);return uses[0];
 }
 const point=(b,id,x=0,y=0,z=0)=>[0,1,2].map(k=>{
   const i=joint[id]*12+k;return b[i]*x+b[i+3]*y+b[i+6]*z+b[i+9];
 });
 const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
 let err=0,rigidity=0,ground=0,samples=0;
 const motion=[];
 for(const build of [0,1,2]){
   const pick={...edit,build};
   const rest=draw(pose(pick));
   A.deepEqual(rest,draw(pose(pick,2.4,0)));
   A.deepEqual(rest,draw(pose(pick,1.2,1,{reduced:true})));
   A.deepEqual(rest,draw(pose(pick,1.6,1,{stepLength:0})));
   const hands=[],feet=[];
   for(let n=0;n<16;n++){
     const phase=n*Math.PI/8,b=draw(pose(pick,phase,1));
     motion.push(b);
     for(const [name,id] of [['#longsword','main'],['#shield','off'],['#dagger','stow'],['#mail','torso'],['@sun-satchel','torso']])
       A.equal(range(name).mount,joint[id],name);
     A(!calls.some(c=>c.base===0&&c.start<19344&&c.start+c.count>13932),'pack under stow');
     A(!calls.some(c=>c.start===offset+kit.styles.warrior.start),'coat under armor');
     for(const [side,bone,grip] of [[1,'right','main'],[-1,'left','off']]){
       const anchor=point(b,bone+'Hand',side*.346,-.134,.725);
       const socket=point(b,grip);
       err=Math.max(err,dist(anchor,socket));
       const toe=point(b,bone+'Foot',side*.134,side*.077-.055,0);
       A(toe[2]>=-1e-6);
       if(Math.cos(phase)*side>=0)ground=Math.max(ground,Math.abs(toe[2]));
       for(const id of [grip,bone+'Hand',bone+'Foot',bone+'Arm',bone+'Forearm',bone+'Shin','head','stow']){
         const a=point(b,id,.13,.08,-.2),c=point(b,id,.13,.08,1.02);
         rigidity=Math.max(rigidity,Math.abs(1.22-dist(a,c)));
       }
       if(n===0||n===8)feet.push(toe[2]);
       if(n===4||n===12)hands.push(anchor[1]);
     }
     samples++;
   }
   A(feet[1]>feet[0]+.09&&feet[2]>feet[3]+.09,'alternate steps');
   A(hands[0]>hands[2]+.1&&hands[1]<hands[3]-.1,'independent arms');
 }
 A(err<1e-6&&rigidity<1e-6&&ground<1e-6);
 // Each catalog geometry is a single range even with asymmetric poses.
 const mesh=new DataView(kit.bytes.buffer);
 let clearance=Infinity,lowest=null;
 for(const [id,row] of Object.entries(assets.gear)){
   draw(pose({...edit,gear:[gear(id)]},.76,.9));range('#'+id);
   if(row.slot==='main'){
     draw(pose({...edit,gear:[gear(id,'off')]}));A.equal(range('#'+id).mount,joint.off);
   }
   if(row.slot==='main'||row.slot==='off'){
     const range=kit.styles['#'+id];
     const props=row.slot==='main'?['main','off','stow']:['off'];
     for(const slot of props)for(const b of motion){
       const i=12*joint[slot];
       for(let j=range.start*16;j<(range.start+range.count)*16;j+=16){
         const z=b[i+11]+b[i+2]*mesh.getFloat32(j,true)+b[i+5]*mesh.getFloat32(j+4,true)+b[i+8]*mesh.getFloat32(j+8,true);
         if(z<clearance){clearance=z;lowest=id+'/'+slot}
       }
     }
   }
 }
 A(clearance>=0,lowest+' crosses the floor '+clearance);
 const stack=Object.keys(assets.items).filter((id,i,ids)=>ids.findIndex(k=>assets.itemSlots[k]===assets.itemSlots[id])===i);
 draw(pose({...edit,items:[...stack,...stack],gear:[]}));
 for(const id of stack)range('@'+id);
 for(const [start,end,slot] of [[4140,4500,'waist'],[13932,19344,'back']])
   if(stack.some(id=>assets.itemSlots[id]===slot))
     A(!calls.some(c=>c.base===0&&c.start<end&&c.start+c.count>start),slot+' stock clipping');
 const legacy={v:1,style:'wayfarer',build:0,face:0,hair:0,skin:0,hairColor:0,cloth:0};
 draw(pose({...legacy,v:2,item:'sun-satchel'}),pose('warrior',1.2,.71));
 range('@sun-satchel');range('warrior');range('wayfarer');
 draw(pose(legacy));range('wayfarer');range('@sun-satchel',0);
 draw(pose({...edit,gear:[gear('longsword'),gear('club'),gear('shield','main'),{id:'bad',slot:'back'}],items:['invalid']}));
 range('#longsword');range('#club',0);range('#shield',0);
 draw(pose('#longsword'));range('#longsword',0);A.equal(calls[0].count,28896);
 A.throws(()=>draw(pose(edit,0,NaN)));
 renderer.dispose();renderer.dispose();A.equal(uploads,1);A.equal(removed,1);
 proof('fit',{joints:Object.keys(joint).length,samples,gear:Object.keys(assets.gear).length,cosmeticSlots:stack.length,
   uploads,removed,err,rigidity,ground,clearance,lowest,source:hash(script)});
}
// Exercise the real actor shader and camera. Compare a locked idle pose
// with reduced motion, then march both hands through opposite half-strides.
function motion(){
 const c=document.createElement('canvas');c.width=360;c.height=428;
 const gl=c.getContext('webgl',{antialias:true,preserveDrawingBuffer:true});
 const renderer=RoomHero.create(gl),{width:w,height:h}=c;
 const c2=document.createElement('canvas');c2.width=3*w;c2.height=h*2;
 const pen=c2.getContext('2d'),totals=[];
 const camera={target:[0,0,.79],right:[1,0,0],up:[0,-.10,.995],dir:[0,.995,.10],scale:[1.37,1.37*w/h,.18]};
 const pick={v:3,style:'warrior',face:2,build:1,hair:2,skin:3,hairColor:3,cloth:4,
   items:['wayfinder-belt','trail-pack','star-brooch'],gear:[{id:'longsword',slot:'main'},{id:'shield',slot:'off'},{id:'mail',slot:'body'}]};
 let draws=0;
 function draw(model,yaw,phase,stride,reduced=false){
   gl.viewport(0,0,w,h);gl.enable(gl.DEPTH_TEST);
   gl.clearColor(.06,.105,.14,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   renderer.draw(camera,[{position:[0,0,0],yaw,phase,stride,model,reduced,selected:false}]);
   const pixels=new Uint8Array(w*h*4);
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL render failed');
   draws++;return pixels;
 }
 const diff=(a,b)=>a.reduce((n,x,i)=>n+(b[i]!==x),0);
 try{
   const idle=draw(pick,Math.PI,0,0);
   if(diff(idle,draw(pick,Math.PI,Math.PI/2,1,true)))throw Error('Reduced motion drift');
   const naked=draw({...pick,gear:[]},Math.PI,0,0);
   if(diff(idle,naked)<500)throw Error('Equipment missing');
   for(let row=0;row<2;row++){
     const model=row?{...pick,build:2,face:1,hair:1,gear:[{id:'mace',slot:'main'},
       {id:'dagger',slot:'off'},{id:'shortsword',slot:'stow'},{id:'plate',slot:'body'}]}:pick;
     let before;
     for(let col=0;col<3;col++){
       const yaw=col===2?(row?.30:Math.PI*.55):Math.PI-.17;
       const pixels=draw(model,yaw,(col?1.5:.5)*Math.PI,1);
       if(col===1&&diff(before,pixels)<500)throw Error('No visible motion');
       before=pixels;pen.drawImage(c,w*col,h*row);
       const n=pixels.reduce((s,v,i)=>s+(i%4===0&&v!==pixels[0]),0);
       if(n<500)throw Error('No character');
       totals.push(n);
     }
   }
   return {png:c2.toDataURL().split(',')[1],totals,draws};
 }finally{renderer.dispose();gl.getExtension('WEBGL_lose_context')?.loseContext()}
}
async function webgl(){
 const html=require('../game/build.cjs').assemble(),url='https://appassets.androidplatform.net/ANDND-Play.html';
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME||'/tmp/andnd157/browser',
   args:['--disable-background-networking','--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const results={html:hash(html),screens:[]};
 try{
   const err=[];
   const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,serviceWorkers:'block',
     viewport:{width:320,height:640}});
   p.setDefaultTimeout(5400);p.on('pageerror',e=>err.push(e.message.slice(0,100)));
   await p.route('**/*',r=>r.request().url()===url?r.fulfill({body:html,contentType:'text/html'}):r.abort());
   await p.goto(url);
   const {png,...metrics}=await p.evaluate(motion);
   save('motion.png',Buffer.from(png,'base64'));results.metrics=metrics;
   if(process.argv.includes('--layers')){proof('layers',results);return}
   const tap=sel=>p.locator(sel).tap();
   await tap('#session-new');await tap('#session-fighter');
   await p.fill('#session-name','River');await tap('#session-model-build');
   const frame=async()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   for(const width of [320,390]){
     await p.setViewportSize({width,height:width===320?640:844});
     await tap('[data-tab="shape"]');
     await tap('[data-pick="build"][data-n="'+(width===320?1:2)+'"]');
     await tap('[data-tab="gear"]');
     if(width===390)await tap('#hero-walk');
     await frame();
     A(!await p.isVisible('#hero-fallback'));
     const slots=await p.locator('[data-hide]').evaluateAll(es=>es.map(e=>e.dataset.hide));
     A(slots.includes('main')&&slots.includes('body'),JSON.stringify(slots));
     const box=await p.locator('#hero-figure').boundingBox();
     A(box&&box.width>100&&box.x+box.width<=width+.5);
     const shot=await p.screenshot();
     save(width+'.png',shot);results.screens.push({width,slots,sha:hash(shot)});
   }
   A.deepEqual(err,[]);
   proof('phone',results);
 }finally{await browser.close()}
}
if(process.argv.includes('--webgl'))webgl().catch(e=>{console.error(e.message.slice(0,260),e.stack.split('\n').filter(s=>s.includes(' at ')).slice(0,2));process.exitCode=1});
else sample();

