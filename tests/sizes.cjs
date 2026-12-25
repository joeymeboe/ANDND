const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('url');
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await b.newPage({viewport:{width:380,height:820},offline:true,hasTouch:true,isMobile:true});
 let errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 await page.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);page.setDefaultTimeout(4500);
 await page.waitForFunction('document.getElementById("opening").hidden');
 const take=async name=>{await page.waitForTimeout(290);await page.screenshot({path:'draft/'+name+'.png'})};
 await page.evaluate(()=>{toast('');});
 for(const [i,[a,p,z,x,y]] of [[-1.55,.62,1,-2.55,-1],[2.8,.58,1,1.21,2.8],[0,.58,1,-2.4,-3.1],[.75,.65,1.5,2.71,4],[1.6,.51,.72,0,0],[1,1.57,.72,0,6],[0,.51,1.5,0,6]].entries()){
   await page.evaluate(([a,p,z,x,y])=>{Object.assign(hero,{x,y});Object.assign(cam,{angle:a,pitch:p,zoom:z,x:x*.81,y:y+.65});frameCamera()},[a,p,z,x,y]);await take('orbit'+i);
 }
 for(const fight of [false,true]){
 await page.evaluate(f=>{resetCamera();beginBattle(f);toast('');},fight);
 for(const [width,height] of [[320,568],[360,640],[380,820],[568,320],[640,360],[1210,350],[780,790],[790,780],[1440,800]]){
  await page.setViewportSize({width,height});
  await page.waitForTimeout(180);
  let issues=await page.evaluate(()=>{
    let buttons=[...document.querySelectorAll('#hud button')];
    let errors=[];
    for(let el of buttons){
      const a=el.getBoundingClientRect();
      if(a.left<0||a.top<0||a.right>innerWidth||a.bottom>innerHeight||el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)errors.push(el.id);
      for(let other of buttons){
        const b=other.getBoundingClientRect();
        if(el!==other&&Math.min(b.right,a.right)>Math.max(b.left,a.left)&&Math.min(a.bottom,b.bottom)>Math.max(b.top,a.top))errors.push([el.id,other.id]);
      }
    }
    const blocked=game.battle.cells.filter(c=>{let v=cam.xy(c);return document.elementFromPoint(v.x,v.y)!==canvas});
    if(blocked.length)errors.push('blocked '+blocked.length);
    return errors;
  });
  console.log(width,height,issues); if(issues.length)errors.push([width,height,issues]);
  if(width<=640||height>=780)await take((fight?'combat':'board')+width);
 }
 }
 assert.deepEqual(errors,[]);
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
