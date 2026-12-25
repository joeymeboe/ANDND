'use strict';
// Run with the private folder name emitted by visit.cjs. Use just the two
// disposable frames and the released app, with networking disabled.
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {release}=require('./manage.cjs');
async function render(name,stage='release53c',namedReturn=false){
 if(!/^render-[a-zA-Z0-9]{6}$/.test(name))throw Error('Missing disposable capture');
 const dir=path.resolve(__dirname,'../../../../private/mapmaking/v2',name);
 const html=path.join(release(stage),'ANDND-Play.html');
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   for(const frame of JSON.parse(fs.readFileSync(path.join(dir,'frames.json')))){
     const width=frame.width;
     const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width,height:width===320?568:844}});
     await p.goto(pathToFileURL(html).href);
     const data=await p.evaluate(async ({f,namedReturn})=>{
       const host=document.createElement('main');
       host.style.cssText='position:fixed;inset:0;z-index:99999;background:#071620';
       document.body.append(host);
       const submitted=[],marks=[];
       let draws=0;
       const draw=CanvasRenderingContext2D.prototype.drawImage,arc=CanvasRenderingContext2D.prototype.arc;
       CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
         if(img instanceof HTMLCanvasElement)draws++;
         marks.length=0;return draw.call(this,img,...args);
       };
       CanvasRenderingContext2D.prototype.arc=function(x,y,r,...args){
         if(r===10)marks.push([x,y]);return arc.call(this,x,y,r,...args);
       };
       const view=RoomView.mount(host,f,c=>submitted.push(c));
       if(!await view.ready||!draws)throw Error('3D unavailable');
       const b=view.board.getBoundingClientRect(),buttons=[...view.buttons.querySelectorAll('button')];
       if(buttons.length!==f.portals.length||buttons.some((el,i)=>!el.textContent.includes(f.portals[i].label)))throw Error('Tray mismatch');
       const touch=(type,x,y)=>view.board.dispatchEvent(new PointerEvent('pointer'+type,{pointerId:1,
          isPrimary:true,pointerType:'touch',button:0,clientX:b.left+x*b.width/f.width,clientY:b.top+y*b.height/f.height,bubbles:true}));
       view.board.setPointerCapture=()=>{};
       const entry=view.board.toDataURL();
       touch('down',10,235);touch('move',70,235);touch('up',70,235);
       const turn=view.board.toDataURL();
       if(draws<2||entry===turn||submitted.length||marks.length!==buttons.length)throw Error('Drag check failed');
       const index=f.portals.findIndex(p=>p.available);
       // An exterior street transfer can exist solely in the named actions.
       // The disposable journey has already exercised the exact reverse.
       if(namedReturn===true&&!f.portals.length){
         view.dispose();
         return {entry,turn};
       }
       if(index===-1)throw Error('No active marker to test');
       if(f.width===320){
         const [x,y]=marks[index];touch('down',x,y);touch('up',x,y);
       }else buttons[index].click();
       // Walking portals hand off the choice after the real approach
       // animation. Static controls must still submit synchronously.
       const steps=f.portals[index].steps.length;
       if(steps){
         const deadline=performance.now()+Math.max(300,100*steps)+2500;
         while(!submitted.length&&performance.now()<deadline)
           await new Promise(resolve=>requestAnimationFrame(resolve));
       }
       if(submitted.length!==1||submitted[0]!==f.portals[index].choice)throw Error('Selection mismatch');
       view.dispose();
       return {entry,turn};
     },{f:frame,namedReturn});
     for(const [kind,png] of Object.entries(data))fs.writeFileSync(path.join(dir,kind+'-'+width+'.png'),Buffer.from(png.split(',')[1],'base64'));
     console.log('PASS',width,'WebGL, drag and',!frame.portals.length?'empty tray':width===320?'marker':'label');
     await p.close();
   }
   require('../review/reconcile/proof.cjs').recordRender(name,release(stage));
 }finally{await browser.close()}
}
module.exports={render};
if(require.main===module){
 process.umask(0o077);
 render(...process.argv.slice(2)).catch(e=>{console.error(e.message.slice(0,200));process.exitCode=1});
}
