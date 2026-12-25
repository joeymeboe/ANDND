// Disposable offline profile. The only supplied file is the reviewed class.
'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const hash=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const html=path.resolve(process.argv[2]||'ANDND-Play.html');
let stage='startup';
async function test(){
  const bytes=fs.readFileSync(html,'utf8'),modules=bytes.split('\n;\n');
  for(const name of ['characters','character-ui','dm-rules','explore','explore-ui']){
    const source=fs.readFileSync('game/'+name+'.js','utf8');
    a(modules.includes(source));console.log(name,hash(source));
  }
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try{
    const portrait={width:320,height:568},landscape={width:568,height:320};
    for(const match of [false,true]){
      const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:portrait});
      p.setDefaultTimeout(6500);
      let errors=0;
      p.on('pageerror',()=>errors++);
      p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors++});
      const tap=async selector=>{stage=selector;await p.locator(selector).tap()};
      const exp=id=>'.e-sheet [data-exp="'+id+'"]';
      const click=id=>tap(exp(id));
      const pick=async(id,value)=>{
        const field=p.locator('#'+id);
        await field.focus();await field.selectOption(value);a.equal(await field.inputValue(),value);
      };
      const opened=()=>p.locator('#opening').waitFor({state:'hidden'});
      const fit=async selector=>a(await p.locator(selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      const snap=()=>p.evaluate(()=>JSON.stringify(Bell.state));
      await p.goto(pathToFileURL(html).href);await opened();
      if(await p.locator('#areaLane').isVisible())await tap('#areaLane');
      await tap('.creation summary');
      const [picker]=await Promise.all([p.waitForEvent('filechooser'),tap('#loadOptions')]);
      await picker.setFiles(path.resolve('private/player-content/Pugilist-3.5.json'));
      await tap('#pickPugilist');
      a.equal(await p.locator('#startingItem option').count(),15);
      for(const k of ['startingKit','toolTraining'])a.equal(await p.locator('#'+k+' option').count(),22);
      await pick('startingItem','quarterstaff');
      await pick('startingKit','glassblower');
      await pick('toolTraining',match?'glassblower':'dragonchess');
      await fit('.creation');
      await tap('#saveBuildDraft');await pick('startingItem','leather');
      await p.setViewportSize(landscape);await tap('#loadBuildDraft');await tap('#loadBuildDraft');
      a.equal(await p.locator('#startingItem').inputValue(),'quarterstaff');
      await fit('.creation');await tap('#beginQuest');
      await p.setViewportSize(portrait);
      await tap('#sheet');await tap('#openBag');await fit('.e-sheet');
      a.equal(await p.locator(exp('tools')).isEnabled(),match);
      if(!match){
        a((await p.locator(exp('tools')).innerText()).includes('Dragonchess'));
        await click('back');a(await p.locator('#openBag').isVisible());
        a.equal(errors,0);await p.close();continue;
      }
      const before=await snap();
      await click('tools');await fit('.e-sheet');
      a(await p.locator(exp('reviewTool')).isDisabled());
      await pick('toolAbility','dex');await p.fill('#toolDC','31');
      a(await p.locator(exp('reviewTool')).isDisabled());
      await p.fill('#toolDC','13');await click('reviewTool');
      const preview=await p.locator('#exchangeNote').innerText();
      a(preview.includes('Dexterity vs DC 13')&&preview.includes('+3 proficiency'));
      await click('cancel');a.equal(await snap(),before);
      a.equal(await p.locator('#toolDC').inputValue(),'13');
      await p.setViewportSize(landscape);await fit('.e-sheet');
      await click('reviewTool');await click('confirm');
      await fit('.e-sheet');
      const record=await p.locator('.e-sheet [role="status"]').innerText();
      a(record.includes('vs DC 13')&&record.includes('+5'));
      const prior=JSON.parse(before),next=JSON.parse(await snap());
      a.equal(next.world.toolCheck.number,1);a.equal(next.revision,prior.revision+1);
      a.equal(next.seed,prior.seed);a.equal(next.world.clock,prior.world.clock);
      await click('back');a(await p.locator(exp('tools')).isVisible());
      await click('back');a(await p.locator('#openBag').isVisible());
      await tap('#close');await p.reload();await opened();
      await p.setViewportSize(portrait);await tap('#sheet');await tap('#openBag');
      a.equal(await p.locator('.e-sheet [role="status"]').innerText(),record);
      a.equal(JSON.parse(await snap()).world.toolCheck.number,1);
      a.equal(errors,0);await p.close();
    }
    console.log('PASS 320×568 and 568×320. New gear, independent tools, saved draft, mismatched refusal, DC range, preview, cancel, one explicit roll, two Back steps and cold reload. No external requests.');
  }finally{await browser.close()}
}
test().catch(e=>{
  console.error('Tool browser check failed',stage,e.name,e.stack?.split('\n').filter(s=>s.includes('production-tools-ui32.cjs')).slice(0,4));
  process.exitCode=1;
});
