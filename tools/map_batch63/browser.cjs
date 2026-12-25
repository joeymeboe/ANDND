const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),path=require('node:path');
module.exports=async function verify(root,t){
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
 {
   const page=await browser.newPage({offline:true,viewport:{width:760,height:840}}), errors=[];
   page.on('pageerror',e=>errors.push(e.message.slice(0,140)));
   await page.goto(pathToFileURL(path.join(root,t.id+'.html')).href);
   const [x,y]=await page.evaluate(()=>{
    const s=document.scripts[0].textContent;
    const {tour,floors}=JSON.parse(s.slice(s.lastIndexOf(')({"floors":')+2,s.lastIndexOf(');')));
    const board=document.querySelector('#board'),bb=board.getBoundingClientRect(),a=tour[0].at;
    const cam=RoomOrbit.create(floors.find(f=>f.layer===a[0]).o,board.width,board.height);
    cam.setTopDown(true);
    const [x,y]=cam.project([.5-a[2],.5+a[1],.035]);cam.dispose();
    return [bb.x+bb.width*x/board.width,bb.y+bb.height*y/board.height]});
   await page.mouse.click(x,y);
   assert.deepEqual(errors,[]);
   const msg=await page.locator('#readout').textContent();
   console.log(t.id,msg);assert(msg.includes('· 1 steps'));await page.close();
 }
 {
   const page=await browser.newPage({offline:true,viewport:{width:840,height:820}}), errors=[];
   page.on('pageerror',e=>{errors.push(e.message.slice(0,140));console.error(t.id,errors.at(-1))});
   await page.goto(pathToFileURL(path.join(root,t.id+'.html')).href);
   assert.deepEqual(errors,[]);
   for (const id of ['camera','camera'])await page.click('#'+id);
   await page.evaluate(()=>{const timeout=window.setTimeout.bind(window);window.setTimeout=(fn,ms,...args)=>timeout(fn,ms===115?0:ms,...args);document.querySelector('#tour').click()});
   await page.waitForFunction(()=>!document.querySelector('#context').textContent.includes('Stop'),null,{timeout:80000});
   const out=await page.locator('#readout').textContent();
   assert.deepEqual(errors,[]);
   assert(out.includes('· '+t.steps+' steps')&&(!t.landmarks||out.includes(t.landmarks+'/'+t.landmarks+' inspections')));
   await page.close();
 }
 }finally{await browser.close()}
}
