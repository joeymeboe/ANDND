'use strict';
// Only synthetic fixtures in a fresh temporary directory and browser context.
// Pass --phone to run the additional disposable touch + 0.148 upgrade check.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const crypto=require('node:crypto');
const {catalog,script,root}=require('../campaign/catalog66/index.cjs');
const {assemble,assembleCatalog}=require('../game/build.cjs');
const control=require('../campaign/compiler64/control.json');
const alt=require('../campaign/compiler64/alternate.json');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-loader-'));
const dir=path.join(temp,'lantern');
const record={version:1,id:'lantern',reader:'standard-2014',summary:'Speak with the keeper.',credits:'Original test.'};
const put=(file,obj)=>fs.writeFileSync(path.join(dir,file),typeof obj==='string'?obj:JSON.stringify(obj));
const manifest=over=>put('manifest.json',{...record,...over});
function expectError(part,reason){
  manifest(part);
  assert.throws(()=>catalog(temp),reason);
}
function checks(){
  const shipped=catalog().map(c=>c.id);
  assert(shipped.includes('death-house')&&shipped.includes('mine')&&!shipped.includes('lantern'));
  const real=assemble();
  assert(!real.includes(control.title)&&!real.includes('Speak with the keeper.'));
  for(const id of ['mine','death-house'])fs.cpSync(path.join(root,id),path.join(temp,id),{recursive:true});
  fs.mkdirSync(dir);manifest();
  put('adventure.notes',fs.readFileSync(path.resolve(__dirname,'../campaign/compiler64/control.notes'),'utf8'));
  const rows=catalog(temp);
  assert.deepEqual(rows.map(c=>c.id),['death-house','mine','lantern']);
  assert.deepEqual(rows[2].pack,control);
  const source=script(temp);
  assert.equal(script(temp),source);
  expectError({version:2},/version/);
  expectError({reader:'arbitrary'},/reader/);
  expectError({id:'mine'},/match folder/);
  expectError({reader:'mine-2014'},/reader/);
  expectError({script:'code.js'},/unknown manifest/);
  manifest();put('pack.json',control);
  assert.throws(()=>catalog(temp),/one pack/);
  fs.unlinkSync(path.join(dir,'adventure.notes'));
  assert.equal(script(temp),source);
  put('pack.json',{...control,title:'Stale'});
  assert.throws(()=>catalog(temp),/revision mismatch/);
  const injection='</script><script>window.badCampaign=1</script>';
  const {pin}=require('../campaign/compiler64/verify.cjs');
  const changed={...control,title:injection};
  put('pack.json',{...changed,revision:pin(changed)});
  assert(!assembleCatalog(temp).includes(injection));
  fs.symlinkSync(path.join(dir,'pack.json'),path.join(dir,'shadow'));
  assert.throws(()=>catalog(temp),/regular files/);
  fs.unlinkSync(path.join(dir,'shadow'));
  put('pack.json',control);
  const html=assembleCatalog(temp);
  assert(html.includes(control.title));
  assert(!assemble(false).includes(control.title));
  put('pack.json',alt);
  const incompatible=assembleCatalog(temp);
  assert.deepEqual(catalog().map(c=>c.id),shipped);
  console.log('PASS production '+shipped.join(', ')+' | temporary '+rows.map(c=>c.id).join(', ')+' | notes = pinned JSON, stable order, conflicts, stale pack, symlink, schema and inert title');
  return {real,html,incompatible};
}
async function phone({real,html,incompatible}){
  const {chromium}=require('playwright');
  const out=path.resolve(__dirname,'../private/campaign-loader66');
  let document=fs.readFileSync(path.join(out,'previous.html'),'utf8');
  assert.equal(crypto.createHash('sha256').update(document).digest('hex'),'469906a903570fcd4530e213c5b02fcc251147601f1390be7c834d5fd0ba8b7d');
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:[
    '--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
  p.setDefaultTimeout(4500);
  await p.route('**/*',route=>route.request().url()==='https://test.invalid/'?
    route.fulfill({contentType:'text/html',body:document}):route.abort());
  // Pin only the seed, never the id or the character data.
  await p.addInitScript(()=>{
    const random=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=0,a):random(a);
  });
  const tap=selector=>p.locator(selector).first().tap();
  const session=id=>tap('#session-'+id),ui=id=>tap('[data-ui="'+id+'"]:visible');
  const saves=prefix=>p.evaluate(prefix=>Object.entries(localStorage).filter(([k])=>k.startsWith(prefix)).sort(),prefix);
  const mine='andnd.expedition65.',key='andnd.adventure.1.lantern.';
  async function command(id){
    await require('../campaign/forge63/stage/offer.cjs').choose(p,id);
    await p.waitForFunction(id=>Object.keys(localStorage).some(k=>k.startsWith('andnd.adventure.1.lantern.run.')&&
      !k.endsWith('.previous')&&JSON.parse(localStorage[k]).world.commands.at(-1)===id),id);
  }
  try{
    await p.goto('https://test.invalid/');
    await session('mine');await session('mine-ready');await session('mine-enter');
    await ui('actions');await tap('[data-command="charge"]');
    const before=await saves(mine+'run.');
    assert.equal(before.length,2);
    document=html;await p.reload();
    await session('new');assert.match(await p.locator('main').innerText(),/Death House/i);await tap('#areaBack');
    await session('mine');await tap('[id^="session-mine-resume-"]');
    await p.waitForSelector('#session-room[data-renderer=orbit] .rv-board');
    assert(await p.locator('.ch-hud .ct-card').count()>2);
    assert.deepEqual(await saves(mine+'run.'),before);
    await p.reload();
    await p.setViewportSize({width:320,height:700});
    await session('catalog-lantern');
    await session('expedition-credits');
    assert.match(await p.locator('main').innerText(),/Original test/i);
    await tap('#areaBack');await session('expedition-build');
    assert.match(await p.locator('main').innerText(),/Last Light/i);
    await session('fighter');await session('save-draft');
    assert.equal((await saves(key+'draft.')).length,1);
    assert.equal((await saves(mine+'draft.')).length,0);
    await p.reload();await session('catalog-lantern');await session('expedition-ready');await session('expedition-enter');
    await p.waitForSelector('#session-room[data-renderer=orbit] .rv-board');
    await command('keeper');await command('key');await command('hatch');
    assert.match(await p.locator('.oh-hud').innerText(),/lamp room/i);
    await command('rat');
    const atFight=await saves(key+'run.');
    await p.reload();await session('catalog-lantern');await tap('[id^="session-expedition-resume-"]');
    assert.deepEqual(await saves(key+'run.'),atFight);
    await command('attack:foe');await command('wick');await command('goal');
    await p.waitForSelector('.world-panel');
    assert.match(await p.locator('.world-panel').innerText(),/expedition complete/i);
    const final=await saves(key+'run.');
    assert.deepEqual(await saves(mine+'run.'),before);
    document=incompatible;await p.reload();await session('catalog-lantern');
    assert.match(await p.locator('main').innerText(),/original adventure version/i);
    assert.equal(await p.locator('[id^="session-expedition-resume-"]').count(),0);
    assert.deepEqual(await saves(key+'run.'),final);
    document=real;await p.reload();
    assert.equal(await p.locator('#session-catalog-lantern').count(),0);
    assert.equal(await p.locator('#session-mine').count(),1);
    await session('mine');await tap('[id^="session-mine-resume-"]');
    assert.deepEqual(await saves(mine+'run.'),before);
    assert.deepEqual(await saves(key+'run.'),final);
    assert.deepEqual(errors,[]);
    console.log('PASS disposable 0.148 combat → catalog → House Back, G&G restore, Last Light draft + 7 actions with WebGL, combat reload, objective, incompatible revision held, old bytes retained after pack removal');
  }catch(e){
    console.error('Last screen',await p.locator('main').innerText({timeout:500}).then(s=>s.slice(0,220)).catch(()=>''));throw e;
  }finally{await browser.close()}
}
(async()=>{
  try{const builds=checks();if(process.argv.includes('--phone'))await phone(builds)}
  finally{fs.rmSync(temp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
