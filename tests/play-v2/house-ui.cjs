'use strict';
const A=require('node:assert/strict');
// Observe the real DOM before tapping. Never bring a button into reach by
// scrolling in this check: its center and edges must already be on screen.
function controls(){
 const box=elem=>elem.getBoundingClientRect(),sheet=document.querySelector('.ch-sheet');
 const buttons=[...document.querySelectorAll('.ch-sheet :is(.ch-main,.ch-end,.ch-more,.ch-dodge,.ch-recipient,.ch-cancel),.ch-hud [data-oh=book]')].filter(b=>b.offsetWidth);
 const rows=buttons.map(button=>{
  const r=box(button),x=r.x+r.width/2,y=r.y+r.height/2;
  const overlaps=buttons.some(other=>{
   if(button===other)return false;
   const q=box(other);
   return Math.min(r.right,q.right)-Math.max(r.left,q.left)>1&&Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)>1;
  });
  return {name:button.className,x,y,w:r.width,h:r.height,overlaps,
   hit:button.contains(document.elementFromPoint(x,y)),fits:r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1};
 });
 const guide=sheet.querySelector('.ch-name');
 return {rows,excess:sheet.scrollHeight-sheet.clientHeight,guide:guide?guide.scrollWidth-guide.clientWidth:null,
   large:document.querySelector('#areaRoot').classList.contains('ar-large')};
}
async function hud(c,stage){
 const v=await c.page.evaluate(controls);
 (c.report.layout??={})[stage]=v;
 // Keep a measurable layout fault alongside the original image, without
 // sacrificing the rest of an expensive journal.
 v.visible=v.rows.length>=3&&v.rows.every(r=>r.hit&&!r.overlaps&&r.fits&&r.h>=43.5&&r.w>=43.5);
 c.saveRun();
}
async function audio(c){
 const {page:p,tap,report:r}=c;
 const before=await p.evaluate(()=>fixture.view.stamp);
 await tap('[data-oh=menu]:visible');
 const opt='.oh-panel [data-mix=sound]';
 if(!await p.isVisible(opt))await tap('.oh-panel .scene-settings summary');
 if(await p.getAttribute(opt,'aria-pressed')==='false')await tap(opt);
 A.equal(await p.getAttribute(opt,'aria-pressed'),'true');
 await c.shot('audio');await tap('.oh-panel [data-oh=close]');
 await p.waitForFunction(()=>!document.querySelector('.oh-panel'));
 A.equal(await p.evaluate(()=>fixture.view.stamp),before);
 r.audio=await p.evaluate(()=>({enabled:JSON.parse(localStorage.getItem('andnd.scene.sound.1'))?.sound,
    running:fixture.sounds||0,nativeFocus:!!window.SceneFocus}));
 c.saveRun();
}
module.exports={hud,audio};
