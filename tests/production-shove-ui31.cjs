// Exercise both attack prices using only public adventure controls. No campaign connection.
'use strict';
const a=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
let stage='launch';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
   p.setDefaultTimeout(9000);
   let errors=0;
   p.on('pageerror',()=>errors++);
   p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors++});
   await p.addInitScript(()=>{
     const next=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=arr=>arr instanceof Uint32Array&&arr.length===1?arr.fill(1410):next(arr);
   });
   const tap=async css=>{stage=css;await p.locator(css).tap()};
   const tac=id=>tap('[data-tac="'+id+'"]');
   const board=()=>p.evaluate(()=>AreaUI.vault.current.board.battle);
   const foe=()=>tap('.t-field .sq-cell[data-unit=guardian]');
   await p.goto(pathToFileURL(path.resolve(process.argv[2]||'ANDND-Play.html')).href);
   await p.locator('#opening').waitFor({state:'hidden'});
   if(await p.locator('#areaLane').isVisible())await tap('#areaLane');
   await tap('.creation summary');
   const [input]=await Promise.all([p.waitForEvent('filechooser'),tap('#loadOptions')]);
   await input.setFiles(path.resolve('private/player-content/Pugilist-3.5.json'));
   await tap('#pickPugilist');await p.selectOption('#startingItem','quarterstaff');
   for(const id of ['saveBuildDraft','beginQuest','pause','adventures','areaFloodBuild','areaBoard'])await tap('#'+id);
   await tap('[data-sq=engage]');await tac('move');await tap('.t-field .sq-cell[data-q="3"][data-r="2"]');await tac('confirm');
   const start=await board();
   a.equal(start.active,'hero');
   for(const option of ['kit-strike','kit-haymaker','push','drive']){
     await tac('more');await tac('choose-'+option);await foe();
     const prompt=await p.locator('.t-prompt').innerText();
     a(prompt.includes(option.startsWith('kit-')?'Draw with free interaction':'Column 4, row 1'));a.equal(prompt.includes('1 Moxie'),option==='drive');
     const preview=await board();
     a.deepEqual(preview.rolls,start.rolls);a.deepEqual(preview.units,start.units);
     await p.reload();await p.locator('[data-tac=cancel]').waitFor();
     a.deepEqual(await board(),preview);
     await tac('cancel');
     await p.waitForFunction(()=>document.activeElement?.dataset.tac==='more');
     a.deepEqual((await board()).units,start.units);
   }
   await tac('more');await tac('choose-drive');await foe();await tac('confirm');
   const b=await board(),h=b.units.hero;
   a.equal(h.moxie,start.units.hero.moxie-1);a.equal(h.action,true);a.equal(h.bonus,false);
   a.equal(b.units.guardian.r,0);a.equal(b.rolls.length,start.rolls.length+2);
   await p.reload();await p.locator('[data-tac=more]').waitFor();
   a.deepEqual(await board(),b);a.equal(errors,0);
   console.log('PASS 320 × 568 offline. Two equipment and both landing previews, bonus cost, restart, cancel back to Actions, one resolution and cold restore.');
 }finally{await browser.close()}
})().catch(e=>{console.error('Stopped at',stage,e.name,e.stack?.split('\n').filter(s=>s.includes('production-shove-ui31.cjs')).slice(0,3));process.exitCode=1});
