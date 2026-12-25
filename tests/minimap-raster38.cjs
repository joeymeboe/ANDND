// Pixel checks of the compact chart on the original and the revised 2D
// backend. Show public tower previews only. No browser storage or game.
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const a=require('node:assert/strict'),{tower}=require('./square-handoff.cjs');
const {Square:S}=require('../campaign/game-runtime.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'../game',f),'utf8');
const old=require('./pinned-android-html.cjs')('0.38').split('\n;\n')[32];
const map=tower(3),data=S.chart(map,S.create(map,41,'wizard'));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:[
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const errors=[];
   for(const dpr of [1,3]){
     const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,deviceScaleFactor:dpr,viewport:{width:320,height:568}});
     p.on('request',()=>errors.push('external'));p.on('pageerror',()=>errors.push('page'));
     await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0;background:#091a25"></body>');
     await p.addStyleTag({content:read('minimap.css')});
     await p.addScriptTag({content:old.replace('const ContextMap=','const PriorMap=')});
     await p.addScriptTag({content:read('minimap.js')});
     const out=await p.evaluate(state=>{
       const stats={total:0,heads:[],widths:[],large:0,centroid:0,solid:Infinity};
       const check=ok=>{if(!ok)throw Error('preview')}
       const variants=[PriorMap,ContextMap];
       const row=document.createElement('div');row.style.cssText='display:grid;grid-template-columns:repeat(4, 73px);gap:3px';
       document.body.append(row);
       const lists=variants.map(variant=>{
         const host=document.createElement('div');host.style.width='116px';document.body.append(host);
         const mini=variant.mount(host),can=host.querySelector('.cm-preview');
         const list=[];
         for(const css of [34,52,70]){
           can.style.width=css+'px';can.style.maxWidth='none';can.style.flex='none';
           const headings=new Set();
           for(let i=0;i<8;i++){
             mini.update({...state,active:{...state.active,facing:i*45}});
             const ctx=can.getContext('2d'),pixels=ctx.getImageData(0,0,can.width,can.height).data;
             const picture=can.toDataURL();headings.add(picture);
             let nx=0,ny=0,total=0;
             for(let j=0;j<pixels.length;j+=4){
               const [r,g,b,alpha]=pixels.subarray(j,j+4);
               if(alpha===255&&r>=105&&r<135&&g>239&&b>=197&&b<224){
                 total++;nx+=(j/4)%can.width;ny+=Math.floor(j/4/can.width);
               }
             }
             const zoom=Math.min(devicePixelRatio,2);check(total>=12*zoom*zoom);
             stats.solid=Math.min(stats.solid,total/(zoom*zoom));
             list.push({x:nx/total/zoom,y:ny/total/zoom,label:host.querySelector('.cm-trigger').getAttribute('aria-label')});
             if(css===52){
               const img=document.createElement('img');img.src=picture;img.style.width='70px';row.append(img);
             }
           }
           check(headings.size===8);stats.heads.push(headings.size);stats.widths.push(can.width);
         }
         host.querySelector('.cm-trigger').click();
         const full=host.querySelector('.cm-map').toDataURL();
         mini.destroy();host.remove();return {list,full};
       });
       const [old,next]=lists;
       check(old.full===next.full);stats.large++;
       for(let i=0;i<next.list.length;i++){
         const u=old.list[i],v=next.list[i];check(u.label===v.label);
         stats.centroid=Math.max(stats.centroid,Math.hypot(u.x-v.x,u.y-v.y));stats.total++;
       }
       check(stats.centroid<1);return stats;
     },data);
     a.equal(out.total,24);
     console.log('PASS DPR',dpr,'24 equal labels, 8 distinct headings at each width, identical expanded chart. Minimum solid mint CSS pixels',out.solid,'largest centroid change',out.centroid.toFixed(3));
     if(dpr===1)await p.locator('body > div').first().screenshot({path:path.join(__dirname,'../evidence/production/26/raster38.png')});
     await p.close();
   }
   a.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,460));process.exitCode=1});
