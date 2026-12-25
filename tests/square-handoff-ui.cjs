// Production renderer with a synthetic, publicly reproducible 12-storey
// stress fixture. Reports dense layout limits independently of route checks.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const {createHash}=require('node:crypto'),assert=require('node:assert/strict');
const {tower}=require('./square-handoff.cjs'),{Square:S}=require('./area-lib.cjs');
const file=path.resolve(process.env.DM_HTML||'ANDND-Play.html');
const digest=()=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
(async()=>{
 const initial=digest();
 const d=tower(),states=[S.create(d,11,'wizard')];
 for(let i=0;i<11;i++){
   const approach=S.step(d,states.at(-1),{kind:'passage',id:'up'+i});
   states.push(S.step(d,approach,{kind:'finish'}));
 }
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:390,height:844}});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
   await p.goto(pathToFileURL(file).href);
   const client=await p.context().newCDPSession(p);
   const frames=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
   const capture=async name=>{
     if(!process.env.BELL_SHOTS)return;
     fs.mkdirSync(process.env.BELL_SHOTS,{recursive:true});
     await p.screenshot({path:path.join(process.env.BELL_SHOTS,'square-handoff-'+name+'.png')});
   };
   const setup=async (state,doc=d)=>{
     await p.evaluate(([state,map])=>{
       let host=document.getElementById('publicFixture');
       if(!host){
         host=document.createElement('div');host.id='publicFixture';
         host.style.cssText='position:fixed;inset:0;z-index:99';
         document.body.append(host);
       }
       // Observe the existing pick callback without spending a turn.
       const mount=Board3D.mount;
       Board3D.mount=(h,options)=>mount(h,options,(cell,unit)=>{window.hit=unit?.id||null});
       try{SquareUI.mount(host,{map,state,save:()=>false,close(){}})}
       finally{Board3D.mount=mount}
     },[state,doc]);await frames();
   };
   const rotate=async()=>{
     const b=await p.locator('.sq-field').boundingBox();
     const x=b.x+b.width/2,y=b.y+b.height/2;
     const touch=(type,dx)=>client.send('Input.dispatchTouchEvent',{type,
       touchPoints:type==='touchEnd'?[]:[{id:1,x:x+dx,y}]});
     await touch('touchStart',-26);await touch('touchMove',26);await touch('touchEnd');await frames();
   };
   const snap=()=>p.evaluate(()=>SquareUI.current.state);
   const metrics=()=>p.evaluate(()=>{
     const sf=SquareUI.current.surface,box=document.querySelector('.sq-board').getBoundingClientRect();
     const missed=[];
     let centers=0;
     for(const c of sf.grid.cells){
       if(c.block)continue;
       const p=sf.cam.xy(sf.xy(c));
       const e=document.elementFromPoint(box.x+p.x,box.y+p.y);
       if(e?.dataset.q!==String(c.q)||e.dataset.r!==String(c.r))missed.push([c.q,c.r,e?.tagName]);
       centers++;
     }
     const expected={Rowan:'ally',Elara:'hero',Wolf:'guardian'};
     const labels=Array.from(document.querySelectorAll('.sq-board .t-board text')).filter(n=>expected[n.textContent]);
     const bounds=labels.map(n=>n.getBoundingClientRect());
     const reset=document.querySelector('.sq-board .b3-reset');
     if(reset)bounds.push(reset.getBoundingClientRect());
     const overlap=bounds.some((a,i)=>bounds.slice(i+1).some(b=>
       Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)));
     const blocked=[];
     const pivot=sf.cam.pivot;
     labels.forEach((n,i)=>{
       const b=bounds[i],x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2);
       const el=document.elementFromPoint(x,y);
       if(!el||b.left<box.left||b.right>box.right||b.top<box.top||b.bottom>box.bottom){blocked.push('clipped');return}
       const params={clientX:x,clientY:y,bubbles:true,detail:1};
       window.hit='miss';
       el.dispatchEvent(new PointerEvent('pointerdown',params));
       el.dispatchEvent(new PointerEvent('pointerup',params));
       el.dispatchEvent(new MouseEvent('click',params));
       if(window.hit!==expected[n.textContent])blocked.push([n.textContent,x,y,window.hit]);
     });
     sf.cam.pivot=pivot;
     const gl=document.querySelector('.sq-board canvas').getContext('webgl');
     return {centers,missed,depth:gl.getParameter(gl.DEPTH_BITS),degrees:Math.round(sf.cam.angle*180/Math.PI),
       overlap,blocked,labels:labels.length,scale:sf.cam.scale};
   });
   let checked=0,overlaps=0,missed=0,labels=0,blocked=0;
   for(const [width,height] of [[320,568],[568,320],[390,844],[844,390]]){
     await p.setViewportSize({width,height});await frames();
     for(let i=0;i<12;i++){
       await setup(states[i]);
       for(const second of [false,true]){
         if(second)await rotate();
         const r=await metrics();
         assert(r.depth>0);assert.equal(r.labels,i===11?3:2);
         assert.equal(r.centers,d.floors[i].rows.length*d.floors[i].rows[0].length-1);
         assert(second?r.degrees<=-25:r.degrees===-9);
         assert.deepEqual(await snap(),states[i]);
         checked+=r.centers;missed+=r.missed.length;labels+=r.labels;blocked+=r.blocked.length;
         if(r.overlap)overlaps++;
         if(r.overlap||r.missed.length||r.blocked.length)console.log('Review',width+'×'+height,'deck',i+1,r.degrees+'°',
           'label bounds intersect',r.overlap,'unreachable centers',JSON.stringify(r.missed),'label problems',JSON.stringify(r.blocked));
         if((i===0||i===11)&&second===!!i||i===9&&!second)await capture(width+'-'+(i+1));
       }
     }
   }
   console.log('96 WebGL views,',checked,'open cell centers,',missed,'missed centers,',labels,'label picks,',blocked,'failed taps,',overlaps,'overlaps.');
   assert.equal(missed+overlaps+blocked,0);
   const hidden=tower(2);
   hidden.floors[0].links[0].hidden=true;
   hidden.floors[0].links[0].label='Synthetic undisclosed passage';
   await setup(S.create(hidden),hidden);
   await rotate();
   assert(!/Synthetic undisclosed passage|up0|down1|guardian|wolf/i.test(await p.locator('.sq-root').innerHTML));
   assert.equal(await p.evaluate(()=>SquareUI.current.surface.targets.length),0);
   assert.deepEqual(errors,[]);
   assert.equal(initial,digest());
   console.log('PASS hidden geometry, accessibility labels, and camera invariance. HTML SHA-256',initial);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
