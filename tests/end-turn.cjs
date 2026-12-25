const {chromium}=require('playwright');
const assert=require('node:assert/strict'), path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:412,height:832},offline:true,hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);
  page.setDefaultTimeout(14000);
  await page.waitForFunction(()=>document.getElementById('opening').hidden);
  const tap=id=>page.locator('#'+id).tap();
  const cell=async(q,r)=>{
    const {x,y}=await page.evaluate(([q,r])=>cam.xy(game.battle.cellAt(q,r)),[q,r]);
    await page.touchscreen.tap(x,y);
  };
  await tap('pause');await tap('battle');await cell(-2,0);await tap('pin');await cell(1,3);
  assert.equal(await page.evaluate(()=>game.battle.route.length),8);
  await tap('move');
  await page.waitForFunction(()=>game.steps.length===0);
  for(const [width,height] of [[412,832],[832,412],[320,568]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(300);
    const status=await page.evaluate(()=>{
      const button=document.getElementById('turn');
      const {x,y,width,height}=button.getBoundingClientRect();
      return [game.battle.budget,button.disabled,button.classList.contains('ready'),
        document.elementFromPoint(x+width/2,y+height/2).closest('button')===button,
        height>=44,width>84,document.querySelectorAll('#bar i.spent').length];
    });
    assert.deepEqual(status,[0,false,true,true,true,true,8]);
    await page.screenshot({path:'evidence/v02/end-turn-'+width+'.png'});
  }
  await tap('turn');
  assert.deepEqual(await page.evaluate(()=>[game.battle.budget,game.battle.turn]),[8,2]);
  assert.deepEqual(errors,[]);
  console.log('Spent all eight steps, rotated the phone and refreshed movement through End Turn.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
