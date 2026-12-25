// Disposable, disconnected browser. No regular saves or external requests.
'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const hash=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const html=path.resolve(process.argv[2]||'ANDND-Play.html');
async function exercise(){
  const input=fs.readFileSync(html,'utf8'),modules=input.split('\n;\n');
  for(const name of ['characters','character-ui','dm-rules']){
    const source=fs.readFileSync('game/'+name+'.js','utf8');
    a(modules.includes(source));console.log(name,hash(source));
  }
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try{
    const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
    p.setDefaultTimeout(7000);
    let errors=0;
    p.on('pageerror',()=>errors++);
    p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors++});
    const tap=id=>p.locator('#'+id).tap();
    const pick=async(id,value)=>{
      const selector=p.locator('#'+id);
      await selector.focus();await selector.selectOption(value);
      a.equal(await selector.inputValue(),value);
      a.equal(await p.evaluate(()=>document.activeElement.id),id);
    };
    await p.goto(pathToFileURL(html).href);
    const opened=()=>p.locator('#opening').waitFor({state:'hidden'});
    await opened();
    if(await p.locator('#areaLane').isVisible())await tap('areaLane');
    await p.locator('.creation summary').tap();
    const [picker]=await Promise.all([p.waitForEvent('filechooser'),tap('loadOptions')]);
    await picker.setFiles(path.resolve('private/player-content/Pugilist-3.5.json'));
    await tap('pickPugilist');
    a.equal(await p.locator('#scores option').count(),21);
    await pick('scores','3');await pick('supplyPack','dungeon');
    await pick('startingKit','dice');await pick('toolTraining','carpenter');
    const check=async()=>{
      const result=await p.evaluate(()=>({
        values:['scores','supplyPack','startingKit','toolTraining'].map(id=>document.getElementById(id).value),
        fit:!!Array.from(document.querySelectorAll('.creation select')).every(el=>el.getBoundingClientRect().right<=innerWidth),
        width:document.querySelector('.creation').scrollWidth<=document.querySelector('.creation').clientWidth+1
      }));
      a.deepEqual(result,{values:['3','dungeon','dice','carpenter'],fit:true,width:true});
    };
    await check();await tap('saveBuildDraft');
    await pick('scores','1');await pick('startingKit','thieves');
    await p.setViewportSize({width:568,height:320});
    await tap('loadBuildDraft');await tap('loadBuildDraft');await check();
    await tap('beginQuest');await p.reload();await opened();
    const confirm=async()=>{
      const stats=await p.evaluate(()=>{
        const a=Bell.state.actors.hero,p=Characters.profile(a);
        return [a.level,a.scores.str,a.scores.con,p.ac,p.maxHp,a.inventory.length,
          a.inventory[1].name===Characters.study.packs.dungeon,a.inventory[2].name===Characters.study.toolTypes.dice,
          DMRules.fromCharacter(Characters,a).tools[0]==='carpenter'];
      });
      a.deepEqual(stats,[5,17,16,15,43,3,true,true,true]);
    };
    await confirm();
    await p.setViewportSize({width:320,height:568});
    await tap('sheet');await p.locator('.character details summary').first().tap();
    const details=await p.locator('.character details').first().innerText();
    a(details.includes('Carpenter’s tools')&&details.includes('Dice set')&&details.includes('Dungeoneer’s pack'));
    a.equal(await p.locator('#kitChoice').count(),0);
    await tap('close');await confirm();a.equal(errors,0);
    console.log('PASS 320×568 → 568×320. Split improvement, three independent supplies fields, retained focus, draft override and restore.');
    console.log('PASS quest start, cold restart, sheet, close and matching tool proficiency. No free swaps or external requests.');
    console.log('Isolated HTML SHA-256',hash(input));
  }finally{await browser.close()}
}
exercise().catch(e=>{
  console.error('Class browser check failed',e.stack?.split('\n').filter(s=>s.includes('production-training-ui31.cjs')).slice(0,3));
  process.exitCode=1;
});
