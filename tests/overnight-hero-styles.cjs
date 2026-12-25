// Standalone proof against the staged renderer or the integrated checkout.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const folder=path.join(__dirname,'../evidence/production/spells/overnight/hero-styles');
const read=f=>fs.readFileSync(path.join(__dirname,'../game',f),'utf8');
const pack=require('../game/hero-pack.cjs').script(),styles=read('hero-styles.js');
const models=['rogue','warrior','cleric','wizard','ranger','barbarian','monk','bard'];
function renderer(){
 const raw=read('room-hero.js');
 if(raw.includes('HeroStyles.build()'))return raw;
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'styles-'));
 try{
   fs.mkdirSync(path.join(tmp,'game'));
   fs.writeFileSync(path.join(tmp,'game/room-hero.js'),raw);
   execFileSync('patch',['-p1','--batch','-i',path.join(folder,'room-hero.patch')],{cwd:tmp});
   return fs.readFileSync(path.join(tmp,'game/room-hero.js'),'utf8');
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
function render(models){
 const kit=HeroStyles.build(),check=(ok,msg)=>{if(!ok)throw Error(msg)};
 check(kit===HeroStyles.build(),'duplicate build');
 const styles={},v=new DataView(kit.bytes.buffer);
 const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
 const sheet=make(1200,1056),out=sheet.getContext('2d');
 out.fillStyle='#121d29';out.fillRect(0,0,sheet.width,sheet.height);
 out.font='bold 16px sans-serif';out.fillStyle='#fbdb94';
 out.fillText('CLASS',20,32);out.fillText('AT REST',160,32);out.fillText('WALKING',686,32);
 const room={v:1,xyz:[[-2,-2,0],[2,-2,0],[2,2,0],[-2,2,0],[-1,.6,0],[1,.6,0],[1,.6,2.6],[-1,.6,2.6]],
  rgb:[[100,123,140],[163,108,72]],tri:[[0,1,2,0,-1],[0,2,3,0,-1],[4,5,6,1,0],[4,6,7,1,0]],cuts:[[0,1]],lights:[],points:[[0,0,0]]};
 const diff=(a,b)=>a.reduce((n,k,i)=>n+Number(k!==b[i]),0);
 let uploads=0,draws=0;
 const proto=WebGLRenderingContext.prototype,upload=proto.bufferData,draw=proto.drawArrays;
 proto.bufferData=function(t,d,u){if(d.byteLength===(28896+579)*16+kit.bytes.length)uploads++;upload.call(this,t,d,u)};
 proto.drawArrays=function(m,start,n){if(start>=28896+579)draws++;draw.call(this,m,start,n)};
 for(const width of [320,390]){
   const c=make(width,320),pen=c.getContext('2d',{willReadFrequently:true}),orbit=RoomOrbit.create(room,width,320);
   const pose=(model,yaw=0,stride=0,phase=Math.PI/2,x=0)=>({model,yaw,stride,phase,position:[x,0,0],selected:false});
   const show=(...poses)=>{
     check(orbit.draw(pen,poses)===!!poses.length,'pass failed');
     return pen.getImageData(0,0,width,320).data;
   };
   orbit.rotate(-.63*width/(2*Math.PI),0);
   const wall=show();
   for(const id of models)check(!diff(wall,show(pose(id))),'wall bleed '+id);
   orbit.rotate(width/2,0);orbit.zoom(1.42,width/2,160);
   const plain=show(pose());
   check(!diff(plain,show(pose('__proto__'))),'fallback changed');
   const fronts=[];
   for(const [i,id] of models.entries()){
     const {start,count}=kit.styles[id];
     check(count%3===0,'mesh range');
     const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
     for(let j=start;j<start+count;j++)for(let k=0;k<3;k++){
       const a=v.getFloat32(j*16+4*k,true);check(Number.isFinite(a),'vertex');
       bounds[k]=Math.min(a,bounds[k]);bounds[k+3]=Math.max(a,bounds[k+3]);
     }
     check(bounds[2]>.95&&bounds[5]<2.3,'costume ground clearance');
     const front=show(pose(id));
     check(!diff(front,show(pose(id,0,0,0))),'rest drift');
     const distances=[plain,...fronts].map(a=>diff(a,front));
     check(Math.min(...distances)>200,'indistinct '+id);
     fronts.push(front);
     if(width===320){
       styles[id]={triangles:count/3,bounds:bounds.map(x=>+x.toFixed(4)),minChangedChannels:Math.min(...distances)};
       const y=50+i*125;out.fillStyle='#e2eaf4';out.fillText(id.toUpperCase(),20,y+64);
       for(let j=0;j<8;j++){
         const buf=show(pose(id,(j%4)*Math.PI/2,j>=4?1:0));
         if(j===4)check(diff(front,buf)>100,'missing gait');
         const [x0,y0]=orbit.project([0,0,0]);
         out.drawImage(c,Math.round(x0)-58,Math.round(y0)-98,116,116,145+j*129,y,116,116);
       }
     }
   }
   const a=pose('bard',.2,1,1,-.55),b=pose('wizard',-.2,1,2,.55);
   const both=show(a,b);
   check(diff(both,show(a))>200&&diff(both,show(b))>200,'second actor');
   check(diff(both,show({...a,selected:true},b))>30,'selection');
   orbit.dispose();
 }
 check(uploads===2&&draws>0,'upload count');
 return {styles,geometryBytes:kit.bytes.length,uploads,draws,png:sheet.toDataURL().split(',')[1]};
}
(async()=>{
 const code=renderer();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   const page=await browser.newPage({offline:true});
   await page.addScriptTag({content:[pack,styles,code,read('room-orbit.js')].join('\n;\n')});
   const {png,...result}=await page.evaluate(render,models);
   assert.deepEqual(Object.keys(result.styles),models);
   const digest=str=>require('node:crypto').createHash('sha256').update(str).digest('hex');
   const proof={...result,scriptBytes:Buffer.byteLength(styles),hashes:[styles,code,pack,read('room-orbit.js')].map(digest)};
   if(process.argv.includes('--save')){
     fs.writeFileSync(path.join(folder,'poses.png'),Buffer.from(png,'base64'));
     fs.writeFileSync(path.join(folder,'proof.json'),JSON.stringify(proof,null,2)+'\n');
   }
   console.log('PASS',result.uploads,'contexts,',result.draws,'costume draws,',result.geometryBytes,'bytes');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
