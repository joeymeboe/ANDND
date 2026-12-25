// Isolated touch profiles. Only the public scenario and unrelated Ferry
// backup leave the page. Keep the supplied class in memory and out of logs.
'use strict';
const a=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const html=pathToFileURL(path.resolve('ANDND-Play.html')).href;
const dir=process.env.WHARF_SHOTS;
if(dir)fs.mkdirSync(dir,{recursive:true});
let stage='start';
async function test(browser,viewport,pack){
  const page=await browser.newPage({viewport,offline:true,isMobile:true,hasTouch:true,acceptDownloads:true});
  page.setDefaultTimeout(6500);
  const errors=[];
  page.on('pageerror',()=>errors.push('Page error'));
  page.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('Network request')});
  const shot=async name=>{if(dir)await page.screenshot({path:path.join(dir,name+viewport.width+'.png')})};
  const tap=async id=>{stage=id;await page.locator('#'+id).tap()};
  const action=async text=>{stage=text;await page.locator('button[data-area^="choice-"]').filter({hasText:text}).tap()};
  const state=()=>page.evaluate(()=>{
    const v=AreaUI.vault,b=v.current;
    return {screen:AreaUI.screen,revision:v.revision,plays:v.data.slots.length,hero:b?.play.partyBuild?.cls,
      id:b?.play.play,turn:b?.play.revision,time:b?.play.elapsed,left:b?.play.trip?.left,known:!!b&&!!AreaPlay.view(b.area,b.play).local?.familiar};
  });
  const screen=async name=>a.equal((await state()).screen,name);
  const fit=async()=>a.deepEqual(await page.evaluate(()=>{
    const root=document.querySelector('.ar-page');
    const failures=[];
    if(root.scrollWidth>root.clientWidth+1)failures.push(['page',root.scrollWidth,root.clientWidth]);
    for(const b of root.querySelectorAll('button')){
      if(!b.getClientRects().length)continue;
      const box=b.getBoundingClientRect();
      if(box.height<44||box.left< -1||box.right>window.innerWidth+1||b.scrollWidth>b.clientWidth+1)
        failures.push([b.id,box.height,box.left,box.right,b.scrollWidth,b.clientWidth]);
    }
    return failures;
  }),[]);
  await page.goto(html);
  for(const id of ['beginQuest','pause','adventures','ferry'])await tap(id);
  const first=await state();
  await tap('areaMenu');await tap('areaHome');
  if(viewport.width<350){
    await tap('areaLibraryMenu');await tap('areaLarge');await tap('areaBack');await screen('shelf');
  }
  stage='saved draft';
  await page.evaluate(p=>PartyLedger.saveDraft(Characters.defaults('pugilist',p),p),pack);
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),tap('areaImport')]);
  await chooser.setFiles(path.resolve('examples/The-Mill-Bell-Wharf.andnd'));
  await page.locator('#importWithDraft').waitFor();await fit();await shot('preview');
  await tap('importWithDraft');await screen('read');
  const fresh=await state();a.equal(fresh.plays,2);a.equal(fresh.hero,'pugilist');a.equal(fresh.turn,0);
  await tap('actor-ally');a.equal(await page.locator('.ar-local').count(),0);
  await tap('actor-hero');await fit();
  await action('Carouse until familiar');await fit();await action('Cancel');a.equal((await state()).time,0);
  await action('Carouse until familiar');await tap('choice-0');
  a.equal((await state()).left,28740);await fit();await shot('interrupted');
  stage='cold resume';await page.reload();await page.locator('#choice-0').waitFor();
  a.equal((await state()).left,28740);await action('Continue carousing');
  const fin=await state();a.equal(fin.time,28800);a(fin.known);
  await tap('areaJournal');await fit();
  const local=await page.locator('.ar-local').innerText();
  a(local.includes('Public places')&&!local.includes('Cable loft'));await shot('journal');
  await tap('areaBack');a.equal(await page.evaluate(()=>document.activeElement.id),'areaJournal');
  await tap('areaMenu');await tap('areaOptions');await tap('manageSaves');await fit();await shot('manage');
  await tap('stored-0');await fit();
  const [download]=await Promise.all([page.waitForEvent('download'),tap('exportStored')]);
  const saved=fs.readFileSync(await download.path(),'utf8');
  a.equal(await page.evaluate(async raw=>{
    const b=AreaUI.vault.data.slots[0],file=await AreaStore.restore(raw,undefined,[b.area]);
    return Area.canonical(file)===Area.canonical(b)?file.play.play:null;
  },saved),first.id);
  await tap('removeStored');await fit();await tap('areaCancel');await screen('stored');
  await tap('areaBack');await screen('manage');await tap('areaBack');await screen('options');
  await tap('areaBack');await screen('menu');
  a.equal((await state()).revision,fin.revision);
  const exhaust=()=>page.evaluate(()=>{
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        if(key.startsWith('andnd.area.v1.')){
          Storage.prototype.setItem=set;throw new DOMException('Quota','QuotaExceededError');
        }
        return set.call(this,key,value);
      };
  });
  if(viewport.width===320){
    // Force a single browser storage exception. Recovery must reopen both
    // generations without resending the choice or deleting a neighbor.
    await tap('areaResume');await exhaust();
    await tap('actor-ally');await screen('error');await fit();await shot('space');
  }else await tap('areaOptions');
  await tap('manageSaves');await tap('stored-0');await tap('removeStored');await tap('removeConfirmed');
  await screen('manage');a.equal((await state()).plays,1);
  await tap('areaBack');await screen(viewport.width===320?'shelf':'options');
  await page.reload();await page.locator('#areaMenu').waitFor();
  const after=await state();
  a.equal(after.id,fin.id);a.equal(after.turn,fin.turn);a.equal(after.time,fin.time);a(after.known);
  a.equal(after.revision,fin.revision+1);
  // Restore the same adventure after a withdrawal into a second play. The
  // practice panel should only appear in a place with legal rest options.
  stage='practice';
  const {start,wharf}=require('./production-wharf37.cjs');
  const {Characters:C,AreaStore:V}=require('../campaign/game-runtime.cjs');
  const r=start(wharf,C.defaults('pugilist',pack));r.withdraw();
  await tap('areaMenu');await tap('areaHome');
  const [file]=await Promise.all([page.waitForEvent('filechooser'),tap('areaRestore')]);
  await file.setFiles({name:'practice.json',mimeType:'application/json',buffer:Buffer.from(await V.backup(r.b))});
  await tap('restActivities');await fit();await shot('rest');
  await tap('areaBack');await screen('read');await tap('restActivities');
  await action('1 h sparring');await action('Cancel');await screen('practice');
  a.equal((await state()).time,r.s.elapsed);
  await action('2 h carousing');await tap('choice-0');a.equal((await state()).time,60);
  await page.reload();await action('Continue resting');
  a.equal((await state()).time,r.s.elapsed+28800);
  a.equal(await page.evaluate(()=>AreaUI.vault.current.play.carousing[0].seconds),7200);
  await tap('restActivities');a.equal(await page.getByText(/Long rest/).count(),0);
  await tap('areaBack');a.equal((await state()).plays,2);
  const practice=await state();
  await tap('areaAsk');await exhaust();
  const draft='Where is the mill?';
  await page.locator('#areaText').fill(draft);
  await page.locator('#returnDraft').waitFor();await screen('error');
  a(!(await page.locator('#areaRoot').innerText()).includes(draft));
  if(viewport.width===320){
    await tap('manageSaves');await tap('stored-0');await tap('removeStored');await tap('removeConfirmed');
    await tap('areaBack');await screen('ask');a.equal((await state()).id,practice.id);
    a.equal(await page.locator('#areaText').inputValue(),draft);
    await tap('areaBack');await page.reload();await page.locator('#areaText').waitFor();
    a.equal(await page.locator('#areaText').inputValue(),draft);
    a.equal((await state()).turn,practice.turn);
  }else{
    // Another writer selects a different save. Do not surface or store the
    // edit from the old play in the new one.
    await page.evaluate(()=>{
      const v=AreaStore.open();v.commit({...v.data,active:v.data.slots[0].play.play});
    });
    await tap('returnDraft');await screen('shelf');await tap('resume-0');await tap('areaAsk');
    a.equal(await page.locator('#areaText').inputValue(),'');a.equal((await state()).id,fin.id);
    await tap('areaBack');
    const outgoing=await page.evaluate(()=>{
      const v=AreaUI.vault,b=v.current;
      v.send(AreaPlay.request(b.area,b.play,{verb:'handoff',writer:'chat'}));
      return v.revision;
    });
    await page.reload();await tap('resume-0');await screen('shelf');
    await tap('areaLibraryMenu');await tap('manageSaves');await tap('stored-0');
    a.equal(await page.locator('#removeStored,#exportStored').count(),0);
    a.equal((await state()).revision,outgoing);
  }
  a.deepEqual(errors,[]);await page.close();
  console.log('PASS',viewport.width+'×'+viewport.height,viewport.width===320?'large text and failed device write':'standard text',
    'one-slot import, actor filter, cancel, interruption, cold resume, journal, backup, removal, rest, Back and unsaved draft isolation. No network.');
}
(async()=>{
  const pack=JSON.parse(fs.readFileSync(0,'utf8'));
  const b=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{for(const viewport of [{width:320,height:568},{width:390,height:844}])await test(b,viewport,pack)}
  finally{await b.close()}
})().catch(e=>{console.error('FAIL',stage,e.name,Array.isArray(e.actual)?e.actual.slice(0,5):'',e.stack.split('\n').filter(l=>l.includes(' at ')).slice(0,5).join('\n'));process.exitCode=1});
