// Render the isolated candidate scenes. Reference passes omit one guide layer in
// the disposable browser. Only the unmodified final pass is ever captured.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),a=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=path.join(__dirname,'..'),out=path.join(root,'evidence/production/27');
const file=path.resolve(process.argv[2]||process.env.GAME_HTML||'ANDND-Play.html'),hash=x=>createHash('sha256').update(x).digest('hex');
const digest=hash(fs.readFileSync(file));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'reduce'});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
   await p.goto(pathToFileURL(file).href);await p.locator('#opening').waitFor({state:'hidden'});
   console.log('Local HTML '+digest+' · Chromium '+browser.version()+' · reduced motion · 390×844 · DPR 1');
   await p.evaluate(raw=>{
     const root=document.getElementById('areaRoot'),host=document.createElement('div');
     root.hidden=false;root.classList.add('ar-still');root.replaceChildren(host);
     const split=Area.read(raw).encounter.map,build=loadWorld;
     const channel=Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4);
     const light=(v,i=0)=>channel[v[i]]*.2126+channel[v[i+1]]*.7152+channel[v[i+2]]*.0722;
     const ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
     const stat=v=>{v.sort((a,b)=>a-b);return {pixels:v.length,median:+v[v.length>>1].toFixed(3),peak:+v.at(-1).toFixed(3),pass:v.filter(n=>n>=3).length}};
     const compare=(v,reference,core=false)=>{
       const contrast=[];
       for(let i=0;i<v.length;i+=4){
         if(Math.max(...[0,1,2].map(k=>Math.abs(v[i+k]-reference[i+k])))<8)continue;
         if(core&&Math.max(Math.abs(v[i]-255),Math.abs(v[i+1]-209),Math.abs(v[i+2]-115))>3)continue;
         contrast.push(ratio(light(v,i),light(reference,i)));
       }
       return contrast.length?stat(contrast):{pixels:0};
     };
     const sha=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',v))).map(n=>n.toString(16).padStart(2,'0')).join('');
     let audit=false,result,pixels;
     loadWorld=canvas=>{
       const world=build(canvas),draw=world.drawStage,gl=canvas.getContext('webgl');
       function read(){
         const data=new Uint8Array(canvas.width*canvas.height*4);
         gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
         if(gl.getError())throw Error('WebGL readback');
         return data;
       }
       world.drawStage=(cam,t,config)=>{
         if(!audit)return draw(cam,t,config);
         const guide=config.guide;
         draw(cam,t,{...config,guide:f=>guide({...f,line:()=>{}})});
         const plain=read();
         draw(cam,t,{...config,guide:f=>guide({...f,line:(a,b,w,ink)=>{if(ink[0]<.05)f.line(a,b,w,ink)}})});
         const ground=read();
         draw(cam,t,{...config,guide:f=>guide({...f,ring:(o,r,w,ink,n)=>{if(r!==.528||ink[0]<.05)f.ring(o,r,w,ink,n)}})});
         const noActive=read();
         draw(cam,t,{...config,actors:config.actors.filter(o=>o.id!=='hero')});
         const noActor=read();
         draw(cam,t,{...config,actors:[],armor:null});
         const empty=read();
         draw(cam,t,config);pixels=read();
         const overlap=[];
         for(const c of config.cells.filter(v=>v.label&&!v.occupant)){
           const b=c.label.getBoundingClientRect(),bounds=canvas.getBoundingClientRect();
           let count=0;
           for(let y=Math.floor(b.top-bounds.top);y<Math.ceil(b.bottom-bounds.top);y++)for(let x=Math.floor(b.left-bounds.left);x<Math.ceil(b.right-bounds.left);x++){
             const i=4*((canvas.height-y-1)*canvas.width+x);
             if(Math.max(...[0,1,2].map(k=>Math.abs(empty[i+k]-pixels[i+k])))>8)count++;
           }
           overlap.push([c.label.textContent,count]);
         }
         const floor=[];
         for(const tile of config.cells)if(!tile.block&&!tile.occupant){
           const pt=cam.xy(tile),x=Math.round(pt.x),y=canvas.height-1-Math.round(pt.y);
           if(x>0&&x<canvas.width&&y>0&&y<canvas.height)floor.push(light(ground,4*(x+y*canvas.width)));
         }
         floor.sort((a,b)=>a-b);
         result={angle:cam.angle,triangles:config.geometry.length/21,grid:compare(pixels,ground),gridTotal:compare(pixels,plain),overlap,
           ring:compare(pixels,noActive,true),actorPixels:compare(pixels,noActor).pixels,
           floorMedian:+floor[floor.length>>1].toFixed(4),submitted:config.actors.map(o=>o.id),armor:!!config.armor};
       };
       return world;
     };
     window.sceneSample=async(id,angle)=>{
       SquareUI.unmount();
       const doc=structuredClone(id==='dock'?split:SquareDemo);
       if(id.startsWith('hidden')){
         doc.floors[0].rows[2]='######';doc.floors[0].links[0].hidden=true;
         if(id==='hidden-b'){
           doc.encounter.template='rune-armor';doc.floors[0].links[0].label='Sealed gallery';
         }
       }
       let s=Square.create(doc,1,'wizard');
       if(id==='room'){
         s=Square.step(doc,s,{kind:'passage',id:'enter'});
         if(s.walk)s=Square.step(doc,s,{kind:'finish'});
         if(s.floor!=='room')throw Error('Wrong interior');
       }
       SquareUI.mount(host,{map:doc,state:s,save(){return false},close(){}});
       const sf=SquareUI.current.surface;
       Object.assign(sf.cam,{angle,anchor:null,zoom:1});
       audit=true;document.dispatchEvent(new Event('visibilitychange'));audit=false;
       const board=host.querySelector('.t-board'),text=[...board.querySelectorAll('text')];
       const colors=text.map(el=>{
         const style=getComputedStyle(el),sample=k=>style[k].match(/[0-9]+/g).slice(0,3).map(Number);
         return {ink:style.fill,border:style.stroke,width:parseFloat(style.strokeWidth),
           ratio:+ratio(light(sample('fill')),light(sample('stroke'))).toFixed(2)};
       });
       const v=Square.view(Square.map(doc),s);
       return {...result,id,sha:await sha(pixels),svg:await sha(new TextEncoder().encode(board.outerHTML)),
         labels:text.map(n=>n.textContent),minLabel:Math.min(...colors.map(c=>c.ratio)),minStroke:Math.min(...colors.map(c=>c.width)),
         units:[...board.querySelectorAll('[data-unit]')].map(n=>n.dataset.unit).sort(),
         legal:Object.keys(v.units).sort(),links:sf.targets.map(t=>t.id),
         elevations:board.querySelectorAll('.b3-elevation').length,silence:board.querySelectorAll('.b3-silence').length};
     };
   },fs.readFileSync(path.join(root,'examples/Split-Level.andnd'),'utf8'));
   const all=[];
   for(const [id,side] of [['yard',0],['room',0],['room',1],['dock',0],['hidden-a',0],['hidden-b',0],['hidden-a',1],['hidden-b',1]]){
     const r=await p.evaluate(([key,k])=>sceneSample(key,k*Math.PI),[id,side]);all.push(r);
     a.deepEqual(r.units,r.legal);
     a(r.actorPixels>60&&r.ring.pixels&&r.grid.pixels);
     a(r.minStroke>=3&&r.minLabel>=4.5);
     if(id==='dock'){a.equal(r.elevations,10);a.equal(r.silence,2);a(r.armor)}
     if(id.startsWith('hidden')){
       a.deepEqual(r.units,['ally','hero']);a(!r.armor&&!r.submitted.includes('guardian')&&!r.links.includes('enter'));
       const tree=await p.locator('.sq-root').ariaSnapshot();
       a(!/wolf|watch room|rune sentinel|sealed gallery/i.test(tree));
     }
     if(['yard','room','dock','hidden-a'].includes(id))await p.screenshot({path:path.join(out,'light31-'+id+'-'+side+'.png')});
     if(id==='hidden-b'){
       const other=all.at(-2);a.equal(r.sha,other.sha);a.equal(r.svg,other.svg);
       console.log('Occlusion '+side*180+'° · hidden wolf → sentinel, hidden door renamed · identical GL '+r.sha+' and SVG '+r.svg);continue;
     }
     const report=m=>'median '+m.median+' peak '+m.peak+' at least 3:1 '+m.pass+'/'+m.pixels;
     console.log(id+' '+side*180+'° · geometry '+r.triangles+' triangles · empty center luminance '+r.floorMedian+' · active body '+r.actorPixels+' px · active ring '+report(r.ring)+' · grid '+report(r.grid)+' · combined edge vs floor median '+r.gridTotal.median+' · marker/body overlap px '+JSON.stringify(r.overlap)+' · minimum label/halo '+r.minLabel+':1');
   }
   a(all[1].triangles>all[2].triangles);a(all[0].floorMedian>all[1].floorMedian);a.deepEqual(errors,[]);
   for(const frame of all){
     a.equal(frame.ring.pass,frame.ring.pixels,'active gold over its dark backing');
     a(frame.grid.median>=3,'grid-to-backing median');
     a(frame.overlap.every(([_,n])=>n===0),'terrain labels must clear actor pixels');
   }
   a(all[3].labels.includes('Sentinel'));
   a.equal(hash(fs.readFileSync(file)),digest,'input changed during the test');
   fs.writeFileSync(path.join(out,'light31.json'),JSON.stringify({digest,frames:all},null,2)+'\n');
   console.log('Visible units match in all eight views. No hidden actor, opening or accessible name in either orientation. No external requests or page errors.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
