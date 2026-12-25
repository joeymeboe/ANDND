'use strict';
// Synthetic, offset floor. Compare the actual actor and terrain blit, including
// an uncut furnishing stacked in front of a wall and a remembered wall alone.
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const read=name=>fs.readFileSync(path.join(__dirname,'../game',name+'.js'),'utf8');
function compare(){
 const check=(ok,message)=>{if(!ok)throw Error(message)};
 const floor={v:1,key:'e'.repeat(24),offset:[7,-3],cells:[],walls:[]};
 const feet=[7,-3,0],party=[{position:feet,yaw:0,phase:0,stride:0,selected:true}];
 const ground=[[-2,-2,0],[2,-2,0],[2,2,0],[-2,2,0]];
 const panel=(y,z)=>[[-2,y,0],[2,y,0],[2,y,z],[-2,y,z]];
 const rear=panel(-.42,3.4),front=panel(1.15,3.4),chest=panel(.9,1.4);
 function room(...faces){
   return {v:1,xyz:faces.flat(),rgb:[[115,130,140],[55,190,170],[205,98,50],[180,148,45]],
     cuts:[[0,1]],points:[[0,0,0]],lights:[],tri:faces.flatMap((face,i)=>{
       const a=i*4,k=[ground,rear,front,chest].indexOf(face),cut=face===front?0:-1;
       return [[a,a+1,a+2,k,cut],[a,a+2,a+3,k,cut]];
     })};
 }
 const results=[];
 for(const w of [320,390]){
   const h=300,c=document.createElement('canvas');c.width=w;c.height=h;
   const pen=c.getContext('2d',{willReadFrequently:true});
   const camera={key:floor.key,width:w,target:[7,-3,.75],yaw:0,tilt:.7,scale:w/4};
   const make=(o,f=floor)=>RoomOrbit.create(o,w,h,f,camera);
   const clear=make(room(ground,rear)),obstructed=make(room(ground,rear,front,chest));
   function draw(o,focus,poses=party,frames=[],shown=[]){
     check(o.draw(pen,poses,frames,shown,focus)===!!poses.length,'actor pass failed');
     return pen.getImageData(0,0,w,h).data;
   }
   const [x,y]=clear.project(feet),top=clear.project([7,-3,1.6])[1];
   function diff(a,b,region=()=>true){
     let n=0;
     for(let i=0;i<a.length;i+=4){
       if(a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2])continue;
       const u=i/4%w+.5,v=Math.floor(i/4/w)+.5;
       const radius=Math.hypot(u-x,Math.max(0,top-v,v-y))/camera.scale;
       if(region(radius))n++;
     }
     return n;
   }
   const base=draw(clear),rearChanges=diff(base,draw(clear,feet));
   const hidden=draw(obstructed),hiddenActor=diff(hidden,draw(obstructed,null,[]));
   const follow=draw(obstructed,feet),outer=diff(hidden,follow,r=>r>.87);
   const inner=diff(base,follow,r=>r<.31),actor=diff(follow,draw(obstructed,feet,[]));
   const edge=diff(hidden,follow,r=>r>.53&&r<.76);
   check(!rearChanges&&!outer&&!inner,'unexpected pixel changes '+JSON.stringify({rearChanges,outer,inner}));
   check(!hiddenActor&&actor>500&&edge>100&&diff(base,follow,r=>r>.53&&r<.76)>100,
     'missing actor or feathering '+JSON.stringify({hiddenActor,actor,edge}));
   check(obstructed.covered(x,y,0),'visual change altered picking');
   const shown=[];
   let disposed=0;
   window.MagicMapRender={create:()=>({draw:()=>{throw Error('synthetic failure')},dispose(){disposed++}})};
   const recovery=diff(follow,draw(obstructed,feet,party,[{}],shown));
   const reset=diff(hidden,draw(obstructed,null))+diff(hidden,draw(obstructed));
   check(disposed===1&&!recovery&&!shown.length&&!reset,'effects fallback or shared state leaked');
   const memory=make(room(ground),{...floor,cells:[5,6,7,8].map(x=>[x,-2])});
   check(memory.remember(RoomMesh.capture(room(ground,front),floor)),'memory rejected');
   const dim=draw(memory,null,[]),dimFade=draw(memory,feet,[]);
   const dimChanges=diff(dim,dimFade);
   check(dimChanges>500&&!diff(dim,dimFade,r=>r>.87)&&!memory.covered(x,y,0),'remembered wall or picking');
   results.push({w,rearChanges,hiddenActor,actor,inner,edge,outer,dimChanges,recovery,reset});
   for(const o of [clear,obstructed,memory])o.dispose();
 }
 return results;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   const page=await browser.newPage({offline:true});
   await page.addScriptTag({content:[require('../game/hero-pack.cjs').script(),
     ...['room-hero','room-mesh','room-orbit'].map(read)].join('\n;\n')});
   console.log(JSON.stringify(await page.evaluate(compare)));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
