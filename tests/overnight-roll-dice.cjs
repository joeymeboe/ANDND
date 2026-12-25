// Offline public die receipts. The geometry probes exist only in this test.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'evidence/production/spells/overnight/roll-dice');
const read=name=>fs.readFileSync(path.join(root,'game',name),'utf8');
const source=read('roll-dice.js').replace('return Object.freeze({mount});',
 'return Object.freeze({mount,sizes,mesh,pose,frame,project,paint,duration});');
const R=new Function('module',source+';return RollDice;')(undefined);
const faces=R.sizes.flatMap(sides=>Array.from({length:sides},(_,i)=>({sides,face:i+1})));
const stat={faces:faces.length,frames:0,samples:0,minGap:Infinity};
for(const d of faces){
 const p=R.pose(d,0,0,1,R.duration);
 const n=p.die.sides;
 assert.equal(p.die.faces.length,n);
 const top=n===4?p.points.findIndex(v=>v[2]>.99999)+1:
   p.die.faces.find(f=>p.orient(f.n)[2]>.99999)?.value;
 assert.equal(top,d.face);
 assert(p.points.filter(v=>Math.abs(v[2]+p.z)<1e-6).length>=3);
 for(const f of p.die.faces){
   assert.equal(f.ids.length,({4:3,6:4,8:3,10:4,12:5,20:3})[n]);
   for(const i of f.ids)assert(Math.abs(p.die.points[i].reduce((a,v,j)=>a+(v-f.center[j])*f.n[j],0))<1e-6);
 }
}
const mixed=R.sizes.map((sides,i)=>({sides,face:[4,5,7,10,9,18][i],group:i<2?0:1,kept:i!==1}));
const receipt={dice:mixed,modifier:2,total:50};
assert.equal(mixed.filter(d=>d.kept).reduce((n,d)=>n+d.face,receipt.modifier),receipt.total);
for(let count=1;count<=6;count++)for(const start of [0,6,12,18]){
 const {w,h}=R.frame(count);
 for(let ms=0;ms<=1200;ms+=10){
   const centers=[];
   stat.frames++;
   for(let slot=0;slot<count;slot++){
     const p=R.pose(mixed[(slot+start/6)%6],start+slot,slot,count,ms);
     for(const v of p.points){
       assert(v[2]+p.z>=-1e-7);
       const [u,t]=R.project([v[0],v[1],v[2]+p.z]);
       assert(p.x+u>0&&p.x+u<w&&p.y+t>0&&p.y+t<h);
     }
     const x=p.x;
     const cy=p.y+R.project([0,0,p.z])[1];
     for(const c of centers){
       const gap=Math.hypot(c.x-x,c.y-cy)-2;
       stat.minGap=Math.min(stat.minGap,gap);assert(gap>0);
     }
     centers.push({x,y:cy});stat.samples++;
   }
 }
}
stat.minGap=+stat.minGap.toFixed(3);
if(process.argv.includes('--geometry')){console.log(stat);process.exit(0)}
const {chromium}=require('playwright');
async function proof(browser){
 const p=await browser.newPage({offline:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>errors.push(r.url()));
 p.setDefaultTimeout(3000);
 await p.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+
   read('campaign.css')+read('roll-dice.css')+'#test{margin:16px;max-height:90vh;overflow:auto}</style><div id="test"></div>');
 await p.addScriptTag({content:source});
 const images=await p.evaluate(({faces,mixed})=>{
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),R=RollDice;
   const draw=(dice,ms)=>{
     const {w,h}=R.frame(dice.length);
     canvas.width=Math.round(w*100);canvas.height=Math.round(h*100);
     R.paint(ctx,dice,ms);
   };
   const sheet=document.createElement('canvas'),g=sheet.getContext('2d');
   sheet.width=1200;sheet.height=6*169;g.fillStyle='#0d2d30';g.fillRect(0,0,sheet.width,sheet.height);
   faces.forEach((d,i)=>{
     draw([d],R.duration);
     const x=i%10*120,y=Math.floor(i/10)*169;
     g.drawImage(canvas,154,20,227,286,x+3,y,114,143);
     g.font='bold 15px system-ui';g.fillStyle='#efd19a';g.textAlign='center';
     g.fillText('d'+d.sides+' / '+d.face,x+60,y+154);
   });
   const contact=sheet.toDataURL();
   sheet.width=800;sheet.height=704;g.fillStyle='#0d2d30';g.fillRect(0,0,800,704);
   [100,350,520,1180].forEach((ms,i)=>{
     draw(mixed,ms);g.drawImage(canvas,i%2*400+3,Math.floor(i/2)*352,394,346);
   });
   return {contact,frames:sheet.toDataURL()};
 },{faces,mixed});
 if(process.argv.includes('--evidence'))for(const [k,v] of Object.entries(images))
   fs.writeFileSync(path.join(out,k+'.png'),Buffer.from(v.split(',')[1],'base64'));
 for(const width of [320,390]){
   await p.setViewportSize({width,height:width===320?568:844});
   const counts=await p.evaluate(async receipt=>{
     const box=document.getElementById('test');
     let done=0;
     const show=(r=receipt,reduced=false)=>RollDice.mount(box,r,{reduced,onDone(){done++}});
     const check=ok=>{if(!ok)throw Error('Failed at '+done)};
     const settle=async()=>{
       await Promise.resolve();
       check(box.querySelectorAll('[role=status]').length===1&&box.textContent.includes('Total 50'));
       check(box.querySelectorAll('.rd-face').length===6&&box.querySelector('.rd-out').textContent.includes('Discarded'));
       check(box.scrollWidth<=box.clientWidth+1);
     };
     const prev=JSON.stringify(receipt);
     const a=show(),height=box.querySelector('.rd-result').offsetHeight;
     check(!box.querySelector('[role=status]').textContent);
     box.querySelector('.rd-info button').click();a.skip();await settle();
     check(box.querySelector('.rd-result').offsetHeight===height);
     const b=show(receipt,true);await settle();a.dispose();
     check(!box.querySelector('.rd-tray').hidden&&box.querySelector('.rd-info button').hidden);
     const c=show();box.querySelector('canvas').dispatchEvent(new Event('contextlost'));await settle();
     check(box.querySelector('.rd-tray').hidden);
     const d=show();d.dispose();await Promise.resolve();check(!box.children.length&&done===3);
     show({...receipt,dice:[{sides:100,face:50}],modifier:0});await Promise.resolve();
     check(box.querySelector('.rd-tray').hidden&&box.textContent.includes('d100'));
     const pool=Array.from({length:24},(_,i)=>({sides:20,face:i%20+1}));
     show({dice:pool,total:220},true);await Promise.resolve();
     check(box.querySelectorAll('.rd-face').length===24);
     for(let n=2;n<=4;n++){
       box.querySelector('.rd-nav button:last-child').click();
       check(box.querySelector('.rd-page').textContent===n+' / 4');
     }
     show({dice:[...pool,pool[0]],total:221},true);await Promise.resolve();
     check(box.querySelector('.rd-tray').hidden&&box.querySelectorAll('.rd-face').length===25);
     check(done===6&&JSON.stringify(receipt)===prev);
     show(receipt,true);await settle();
     return done;
   },receipt);
   assert.equal(counts,7);
   if(process.argv.includes('--evidence'))await p.locator('#test').screenshot({path:path.join(out,'mixed-'+width+'.png')});
 }
 await p.evaluate(()=>RollDice.mount(document.querySelector('#test'),{dice:[{sides:20,face:17}],total:17}));
 await p.waitForSelector('.rd-total');
 assert.equal(await p.locator('.rd-total').textContent(),'Total 17');
 assert.deepEqual(errors,[]);await p.close();
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu','--disable-background-networking']});
 try{await proof(browser);console.log(JSON.stringify({...stat,widths:[320,390]}))}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
