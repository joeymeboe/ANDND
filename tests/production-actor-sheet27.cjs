// A public, offline WebGL proof. The candidate board supplies the real figure,
// model, armor, camera projection, occupied square and selection geometry.
// The contact sheet presents the unscaled rendering surfaces directly.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),out=path.join(root,'evidence/production/27');
const file=path.resolve(process.argv[2]||'ANDND-Play.html'),html=fs.readFileSync(file,'utf8');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),game=hash(html);
const stable=process.argv.includes('--candidate31');
if(stable)assert.equal(game,require('./production-dm-releases.cjs')['0.31'][1]);
const prior=JSON.parse(fs.readFileSync(path.join(out,stable?'actors27.json':'actors26.json'),'utf8'));
for(const src of ['renderer','square-ui'])assert(html.includes(fs.readFileSync(path.join(root,'game',src+'.js'),'utf8')));
const packed=fs.readFileSync(path.join(root,'game/scene.bin'));
assert(html.includes(packed.toString('base64')));
const roles=[
 ['fighter','Fighter','Adventurer','hero'],['pugilist','Pugilist','Linen guard',null],
 ['wizard','Wizard','Indigo and hat','hero'],['baker','Baker','Town NPC','baker'],
 ['wolf','Dire wolf','Opponent','wolf'],['armor','Animated armor','Articulated shell',null],
 ['rune-armor','Rune sentinel','Crowned shell',null]
];
const W=184,H=196,width=1728,height=1648;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({offline:true,reducedMotion:'reduce',viewport:{width,height},deviceScaleFactor:1});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push('unexpected request')});
   await p.goto(pathToFileURL(file).href);await p.locator('#opening').waitFor({state:'hidden'});
   console.log('Isolated HTML SHA-256 '+game+' · Chromium '+browser.version()+' · offline · SwiftShader');
   console.log('Packed geometry SHA-256 '+hash(packed));
   const {records:result,body}=await p.evaluate(async({roles,W,H})=>{
     const must=(ok,why)=>{if(!ok)throw Error(why)};
     const style=document.createElement('style');
     style.textContent=`
       #proof{position:fixed;z-index:99999;inset:0;background:#071620;color:#fbf0d8;font:16px/1.32 system-ui;padding:30px 28px}
       #proof h1{font:650 35px/1.25 Cinzel,Georgia,serif;letter-spacing:.3px;margin:0}
       #proof .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
       #proof .top span{font-weight:650;letter-spacing:2.5px;color:#95d8cf}
       #proof .matrix{display:grid;grid-template-columns:156px repeat(4,${W}px) 14px repeat(4,${W}px);gap:5px;align-items:center}
       #proof .cap{grid-column:span 4;background:#13303c;color:#efd096;letter-spacing:2px;padding:8px;font-weight:700;text-align:center}
       #proof .angle{color:#cfdfdf;text-align:center;padding:5px 0 8px}
       #proof .actor{font-size:21px;font-weight:600;line-height:1.18}
       #proof small{display:block;font-size:15px;font-weight:450;color:#a7c2ca;margin-top:8px}
       #proof .foot{margin-top:14px;color:#bbd4d7;font-size:16px}
       #proof canvas{display:block}
     `;document.head.append(style);
     const sheet=document.createElement('div');sheet.id='proof';
     sheet.innerHTML='<div class="top"><h1>Beacon Watch · Character views</h1><span>ANDND  /  STUDY</span></div><div class="matrix"></div>';
     const grid=sheet.querySelector('.matrix');
     const cell=(text='',cls='')=>{const c=document.createElement('div');c.className=cls;c.textContent=text;grid.append(c);return c};
     const angles=['Front','90°','Back','270°'];
     cell();cell('NEAR   ·   1.95×','cap');cell();cell('FAR   ·   0.76×','cap');
     cell();for(const a of angles)cell(a,'angle');cell();for(const a of angles)cell(a,'angle');
     const host=document.createElement('div');
     host.style.cssText='position:fixed;z-index:1000;top:0;left:0;width:'+W+'px;height:'+H+'px';
     document.body.append(host,sheet);
     // Observe the production draw call. A second pass without the figure is
     // used only to count visible actor pixels, never for the sheet.
     const build=loadWorld;
     let watching=false,last,gl,pose,boxing=false,uploadCount=0,body;
     loadWorld=canvas=>{
       const world=build(canvas),draw=world.drawStage;gl=canvas.getContext('webgl');
       const upload=gl.bufferData.bind(gl);
       gl.bufferData=(target,array,usage)=>{
         if(boxing&&usage===gl.STATIC_DRAW&&array instanceof Float32Array){
           uploadCount++;
           must(array.length%21===0&&array.every(Number.isFinite),'invalid pugilist buffer');
           const z=array.filter((_,i)=>i%7===2);
           body={triangles:array.length/21,bytes:array.byteLength,base:Math.min(...z),top:Math.max(...z)};
         }
         return upload(target,array,usage);
       };
       const read=()=>{
         const pixels=new Uint8Array(W*H*4);
         gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
         must(!gl.getError(),'WebGL readback error');return pixels;
       };
       world.drawStage=(cam,t,config)=>{
         if(!watching){
           boxing=config.actors[0]?.cls==='pugilist';
           try{return draw(cam,t,config)}finally{boxing=false}
         }
         draw(cam,t,{...config,actors:[],armor:null});
         const baseline=read(),rings=[];
         draw(cam,t,{...config,guide:api=>config.guide({...api,ring:(...args)=>{
           if(args[0].id==='actor')rings.push({x:args[0].x,y:args[0].y,r:args[1]});
           api.ring(...args);
         }})});
         const raw=read(),xyz=config.actors[0]||pose;
         let pixels=0,left=W,right=0,top=H,bottom=0,low=Infinity;
         for(let i=0;i<raw.length;i+=4){
           if(Math.max(...[0,1,2].map(k=>Math.abs(raw[i+k]-baseline[i+k])))<8)continue;
           const x=i/4%W,y=H-1-Math.floor(i/4/W);
           left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);pixels++;
         }
         if(config.armor)for(let i=2;i<config.armor.length;i+=7)low=Math.min(low,config.armor[i]);
         last={xyz,rings,pixels,left,right,top,bottom,low:config.armor?low:null,
           selected:config.cells.find(t=>t.selected),raw};
       };
       return world;
     };
     const doc=SquareDemo,m=Square.map(doc),state=Square.create(doc,17,'wizard');
     const view=Square.view(m,state),surface=SquareSurface(m,state,view,null),records=[];
     // Use the shipped floor profile. The live tactical class is 'armor'
     // for BOTH foes. The test never passes an invented class to the renderer.
     function foeShell(template){
       const doc=structuredClone(SquareDemo);
       doc.encounter.template=template;
       const m=Square.map(doc),s=Square.create(doc,17,'wizard'),v=Square.view(m,s);
       must(v.units.guardian.cls==='armor','unexpected live class');
       must(!!m.profileAt(s.floor).missile===(template==='rune-armor'),'unexpected floor profile');
       return SquareSurface(m,s,v,null).armorMesh;
     }
     const sentinel=foeShell('rune-armor'),standard=foeShell('animated-armor');
     let makeArmor=standard;
     surface.armorMesh=figures=>{pose=figures[0];return makeArmor(figures)};
     const q=3,r=2,spot=surface.xy({q,r});
     must(!view.grid.cells.find(t=>t.q===q&&t.r===r).block,'occupied obstacle');
     for(const [cls,title,note,mesh] of roles){
       const row=cell(title,'actor');row.append(document.createElement('small'));row.lastChild.textContent=note;
       makeArmor=cls==='rune-armor'?sentinel:standard;
       const actor={id:'actor',name:title,cls:cls==='rune-armor'?'armor':cls,hp:20,maxHp:20,q,r};
       Board3D.mount(host,{map:view.grid.id,units:{actor},surface,active:'actor',aim:{target:'actor'}},()=>{});
       const cam=surface.cam,yaw=pose.yaw;
       Object.assign(cam,{x:spot.x,y:spot.y,anchor:{u:.5,v:.645,scale:.235}});
       const packed=mesh&&sceneMeta.meshes.find(x=>x.name===mesh);
       const heading=host.querySelector('line'),selected=host.querySelector('[data-unit=actor]');
       must(selected?.getAttribute('aria-current')==='true'&&heading,'missing occupied selection');
       for(const zoom of [1.95,.76]){
         if(zoom<1)cell();
         for(let side=0;side<4;side++){
           cam.zoom=zoom;cam.angle=yaw+side*Math.PI/2;
           watching=true;document.dispatchEvent(new Event('visibilitychange'));watching=false;
           const {xyz,rings,pixels,left,right,top,bottom,low,selected:c,raw}=last;
           must(c.q===q&&c.r===r&&xyz.z===0,'pose or cell mismatch');
           const target=rings.find(v=>v.r===.51),active=rings.find(v=>v.r===.528);
           must(target&&active,'missing selection or active ring');
           const label={x:Number(heading.getAttribute('x1')),y:Number(heading.getAttribute('y1'))};
           const ground=cam.xy(spot);
           const pxError=Math.max(...[cam.xy(xyz),cam.xy(target),cam.xy(active),label].map(pt=>dist(ground,pt)));
           const points=Array.from(selected.points,pt=>cam.ground(pt.x,pt.y));
           const middle=points.reduce((p,t)=>({x:p.x+t.x/4,y:p.y+t.y/4}),{x:0,y:0});
           const error=dist(spot,middle);
           const minZ=cls==='pugilist'?body.base*xyz.scale+.018:packed?packed.bounds[2]*xyz.scale+.018:low;
           must(pxError<.001&&error<.0003,'projected anchor drift');
           must(minZ>=0&&minZ<=.031,'feet above tolerance');
           must(pixels>64,'actor absent');
           must(left>0&&right<W-1&&top>0&&bottom<H-1,'cropped '+cls+' '+zoom+' '+side+' '+[left,right,top,bottom]);
           // Transfer a 1:1 browser frame with no interpolation, restyling
           // or image processing. Labels outside the scene describe the row.
           const image=await createImageBitmap(host.querySelector('canvas'));
           const tile=document.createElement('canvas');tile.width=W;tile.height=H;
           tile.getContext('bitmaprenderer').transferFromImageBitmap(image);grid.append(tile);
           const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw))).map(n=>n.toString(16).padStart(2,'0')).join('');
           records.push({cls,zoom,angle:side*90,pixels,margin:Math.min(left,W-right-1,top,H-bottom-1),minZ,pxError,error,sha});
         }
       }
       Board3D.unmount(host);
     }
     loadWorld=build;host.remove();
     const foot=document.createElement('div');foot.className='foot';
     foot.textContent='Watch quay   /   Column 4, row 3   ·   Gold marks the selected square. Pugilist wears linen wraps and a braided topknot. The sentinel carries a faceted crown and luminous sigils.';
     sheet.append(foot);
     await document.fonts.ready;
     must(foot.getBoundingClientRect().bottom<=innerHeight&&grid.lastChild.getBoundingClientRect().right<=innerWidth,'sheet overflow');
     must(uploadCount===1&&body.base===0&&body.top<2.15,'expected one grounded static body');
     return {records,body};
   },{roles,W,H});
   assert.equal(result.length,56);
   console.log('Pugilist · one static upload · '+body.triangles+' triangles · '+body.bytes+' bytes · local base '+body.base+' · top '+body.top.toFixed(3));
   const frames=name=>result.filter(x=>x.cls===name),signature=name=>frames(name).map(x=>x.sha);
   for(const [name] of roles){
     const rows=frames(name);
     const min=prop=>Math.min(...rows.map(x=>x[prop])),max=prop=>Math.max(...rows.map(x=>x[prop]));
     assert.equal(new Set(signature(name)).size,8);
     console.log(name+' · 8 poses · foreground '+min('pixels')+'–'+max('pixels')+' pixels · crop margin ≥ '+min('margin')+' px · base Z '+max('minZ').toFixed(3)+' renderer units · max label/selection drift '+max('pxError').toFixed(5)+' px · inverse square drift '+max('error').toFixed(6)+' units');
   }
   for(const [name] of roles){
     const old=prior.samples.filter(r=>r.cls===name);
     const count=signature(name).filter((sha,i)=>sha!==old[i].sha).length;
     if(!stable)assert.equal(count,['pugilist','rune-armor'].includes(name)?8:0,'changes for '+name);
     else{
       // New board lighting and marker contrast change actual color. Retain
       // the projected square and model comparisons separately.
       const delta=frames(name).map((r,i)=>{
         const k=old[i];
         for(const f of ['cls','angle','zoom'])assert.equal(r[f],k[f]);
         assert(Math.abs(r.minZ-k.minZ)<.001&&r.pxError<.1&&r.error<.001&&r.margin>=12);
         return Math.abs(r.pixels-k.pixels)/k.pixels;
       });
       console.log(name,'color differences',count,'maximum area fraction change',Math.max(...delta).toFixed(5));
       assert(Math.max(...delta)<.1);
     }
   }
   assert.equal(new Set(result.map(x=>x.sha)).size,56);
   assert.deepEqual(errors,[]);
   const image=await p.screenshot({type:'png'});
   fs.writeFileSync(path.join(out,stable?'actors31.png':'actors27.png'),image);
   fs.writeFileSync(path.join(out,stable?'actors31.json':'actors27.json'),JSON.stringify({game,body,frame:[W,H],samples:result},null,2)+'\n');
   console.log(stable?'PASS Seven public actors and 56 distinct views on the signed 0.31 asset. No external requests or page errors.':'Seven distinct displays. Both armor roles rendered with live cls armor. Pugilist and rune sentinel changed each of their 8 frames. All 40 existing views for the other roles matched 0.26 pixel for pixel. No external requests or page errors.');
   console.log('Contact sheet SHA-256 '+hash(image));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
