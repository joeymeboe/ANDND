// #41.2.3. One revealed tile at actor switch, with and without a portal.
// Match the two Android board widths. The WebGL check never needs an emulator.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const source=name=>fs.readFileSync(path.resolve(__dirname,'../game',name),'utf8');
const hero=require('../game/hero-pack.cjs').script();
async function check(){
  const {bytes,styles}=HeroStyles.build(),view=new DataView(bytes.buffer);
  let tallest=0;
  for(let i=8;i<bytes.length;i+=16)tallest=Math.max(tallest,view.getFloat32(i,true));
  const height=(tallest+.034-.00000811368227)*.83/1.18;
  const rows=[];
  for(const w of [320,390]){
    const h=276,canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const pen=canvas.getContext('2d',{willReadFrequently:true});
    const p=[0,0,.04],room={v:1,xyz:[[-.5,-.5,0],[.5,-.5,0],[.5,.5,0],[-.5,.5,0],[.5,.5,-.26]],
      rgb:[[128,90,62]],tri:[[0,1,2,0,-1],[0,2,3,0,-1],[1,4,2,0,-1]],cuts:[],lights:[]};
    for(const portal of [false,true]){
      room.points=portal?[p,[0,0,.78]]:[p];
      const o=RoomOrbit.create(room,w,h);
      const camera=o.camera();
      let top=h,bottom=h,rendered=0;
      try{
        o.draw(pen);
        const pixels=()=>pen.getImageData(0,0,w,h).data;
        const bg=pixels();
        for(const model of [undefined,...Object.keys(styles)]){
          const pose={model,position:p,yaw:Math.PI-.28,phase:0,stride:1,selected:true};
          if(!o.draw(pen,[pose]))throw Error('Hero pass failed');
          const fg=pixels();
          let min=h,max=-1;
          for(let i=0;i<fg.length;i+=4){
            if(fg[i]===bg[i]&&fg[i+1]===bg[i+1]&&fg[i+2]===bg[i+2])continue;
            const y=Math.floor(i/(4*w));min=Math.min(min,y);max=Math.max(max,y);
          }
          if(max<=min)throw Error('Missing actor');
          top=Math.min(top,min);bottom=Math.min(bottom,h-1-max);rendered++;
        }
        rows.push({w,portal,top,bottom,rendered,caret:o.project([0,0,p[2]+1.3])[1]-13,
          head:o.project([0,0,p[2]+height])[1],stable:JSON.stringify(camera)===JSON.stringify(o.camera())});
      }finally{o.dispose()}
    }
    const floor={v:1,key:'a'.repeat(24),offset:[2,-2],cells:[[1,-2]],walls:[]};
    const full=RoomOrbit.create(room,w,h,floor);
    try{
      const expected={target:[2,-2,.26],scale:w/8};
      if(full.camera().scale!==expected.scale||full.camera().target.join()!==expected.target.join())throw Error('Registered floor moved');
      full.pan(8,-5);full.rotate(18,11);full.zoom(1.17);
      const prior=full.camera(),next=RoomOrbit.create({...room,points:[p]},w,h,floor,prior);
      try{if(JSON.stringify(next.camera())!==JSON.stringify(prior))throw Error('Same-floor camera changed')}finally{next.dispose()}
    }finally{full.dispose()}
  }
  return {height,rows};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const page=await browser.newPage({offline:true});
   await page.addScriptTag({content:[hero,source('hero-styles.js'),source('room-hero.js'),source('room-orbit.js')].join('\n;\n')});
   const result=await page.evaluate(check);
   console.log(JSON.stringify(result));
   assert(result.height<=1.6,'Check current actor height');
   assert(result.rows.every(r=>r.stable&&Math.min(r.head,r.caret,r.top,r.bottom)>0),'Actor or marker clipped on the default view');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
