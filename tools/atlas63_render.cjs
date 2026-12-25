'use strict';
// Inspect a completed draft without reading the original art or invoking inference.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
async function inspect(dir,destination){
  const url=pathToFileURL(path.resolve(dir,'preview.html')).href;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,
    args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:985}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>route.request().url()===url?route.continue():route.abort());
    await page.goto(url);
    assert.deepEqual(errors,[]);
    assert.equal(await page.getAttribute('html','data-ready'),'yes');
    const measure=()=>page.evaluate(()=>{
      const c=document.querySelector('canvas'),ctx=c.getContext('2d');
      const a=ctx.getImageData(0,0,c.width,c.height).data;
      let size=0,signature=0;
      for(let i=0;i<a.length;i+=4){
        if(a[i]!==a[0]||a[i+1]!==a[1]||a[i+2]!==a[2])size++;
        signature=(signature*31+a[i])>>>0;
      }
      return {size,signature};
    });
    const orbit=await measure();
    assert(orbit.size>0);
    if(destination)fs.writeFileSync(destination,await page.screenshot({fullPage:true}),{flag:'wx',mode:0o600});
    await page.click('#view');
    const plan=await measure();
    assert(plan.size>0 && orbit.signature!==plan.signature);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({orbit,plan,summary:await page.textContent('output')}));
  }finally{await browser.close()}
}
inspect(...process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1});
