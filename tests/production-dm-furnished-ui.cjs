// Public data only. Load a genuine blocked draft in a disposable browser,
// then substitute precisely the two corrected DM modules in that copy.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{chromium}=require('playwright');
const {session,engage}=require('../campaign/autoplay-linked.cjs');
const {Area}=require('../campaign/game-runtime.cjs');
const hash=s=>createHash('sha256').update(s).digest('hex');
const html=require('./pinned-android-html.cjs')('0.27'),modules=html.split('\n;\n');
for(const [i,name,marker] of [[37,'dm-tactics','const DMTactics='],[38,'dm-tactics-ui','function createDMTacticsUI(']]){
  assert(modules[i].includes(marker));
  modules[i]=fs.readFileSync(path.resolve(__dirname,'../game',name+'.js'),'utf8');
  console.log(name,hash(modules[i]));
}
const changed=process.argv.includes('--signed28')?require('./pinned-android-html.cjs')('0.28'):modules.join('\n;\n');
assert.notEqual(changed,html);
const area=Area.read(fs.readFileSync(require.resolve('../examples/The-Last-Edition.andnd'),'utf8'));
const game=session(area,31);
game.story('talk','neta');game.begin();
const before=game.slot;
assert.equal(engage(game),'victory');
const won=game.slot;
const label='Go to Office';
async function exercise(browser,file,width,height,guided){
  fs.writeFileSync(file,html,{mode:0o600});
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,offline:true});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('external request')});
  page.setDefaultTimeout(8000);
  const tap=selector=>page.locator(selector).first().tap();
  const dm=x=>tap('[data-dm="'+x+'"]');
  const read=()=>page.evaluate(()=>AreaUI.vault.current);
  const put=slot=>page.evaluate(slot=>{
    const v=AreaStore.open();
    v.commit(v.current?AreaStore.update(v.data,slot,'board'):AreaStore.add(v.data,slot,'board'));
  },slot);
  const reload=async selector=>{await page.reload();await page.waitForSelector(selector)};
  try{
    await page.goto(pathToFileURL(file).href);
    await put(before);
    await reload('[data-sq=ask]');
    await tap('[data-sq=ask]');
    assert((await page.locator('.dm-choices button').allTextContents()).includes(label));
    if(guided){
      const text='Walk into the next room';
      await put({...before,tacticalDraft:{actor:'hero',revision:before.board.revision,text,pending:true,
        guided:{text,choice:0,label}}});
      await reload('[data-dm=confirm]');
    }else await page.locator('.dm-choices button').getByText(label,{exact:true}).tap();
    await page.waitForSelector('[data-dm=confirm]');
    const old=await read();
    assert(old.tacticalDraft.pending);
    assert.equal(old.board.revision,before.board.revision);
    fs.writeFileSync(file,changed);
    await reload('#sqText');
    assert.deepEqual(await read(),old);
    assert.equal(await page.inputValue('#sqText'),old.tacticalDraft.text);
    assert.equal(await page.locator('[data-dm=confirm]').count(),0);
    assert(!(await page.locator('.dm-choices button').allTextContents()).includes(label));
    assert.match(await page.locator('.sq-dm [role=status]').innerText(),/Clear the entrance/);
    await page.fill('#sqText','Can I go to Office?');await dm('send');
    assert.equal(await page.locator('[data-dm=confirm]').count(),0);
    assert.match(await page.locator('.sq-dm [role=status]').innerText(),/Clear the entrance/);
    await dm('back');
    assert.deepEqual((await read()).board,before.board);
    assert.equal((await read()).tacticalDraft,null);
    await put(won);
    await reload('[data-sq=ask]');
    await tap('[data-sq=ask]');
    const go=()=>page.getByRole('button',{name:label,exact:true}).tap();
    await go();await dm('edit');
    assert.equal(await page.inputValue('#sqText'),label);
    await go();await reload('[data-dm=confirm]');
    await dm('confirm');
    await page.waitForFunction(()=>AreaUI.vault.current.board.floor==='office'&&!AreaUI.vault.current.board.walk);
    const crossed=await read();
    assert.equal(crossed.tacticalLog.length,1);
    assert.equal(crossed.board.arrivals,won.board.arrivals+1);
    await reload('[data-sq=ask]');
    assert.deepEqual(await read(),crossed);
    assert.deepEqual(errors,[]);
    console.log('PASS',width+'x'+height,guided?'guided':'direct','0.27 draft reopened for editing. Blocked label, question and Back left the party in place. Victory, Edit, restart, Confirm and reload crossed once.');
  }finally{await page.close()}
}
async function run(){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-doors-')),file=path.join(tmp,'index.html');
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
      args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
    await exercise(browser,file,320,568,false);
    await exercise(browser,file,844,390,true);
    console.log('PASS isolated HTML',hash(changed),'zero external requests, disposable public map only.');
  }finally{
    if(browser)await browser.close();
    if(fs.existsSync(file))fs.unlinkSync(file);
    fs.rmdirSync(tmp);
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
