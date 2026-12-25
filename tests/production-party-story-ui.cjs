'use strict';
// Touch controls, actual browser file picker and a temporary, offline storage profile.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const lantern=require('../examples/lantern-player.json');
const revised=structuredClone(lantern);revised.revision++;
revised.options.find(o=>o.id==='endurance').traits[0].amount++;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:360,height:780}});
  p.setDefaultTimeout(6500);
  const errors=[];
  p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('unexpected request')});
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  const tap=async(...items)=>{
   for(const item of items){await p.locator(item.startsWith('#')||item.startsWith('.')||item.startsWith('[')?item:'#'+item).tap();assert.deepEqual(errors,[])}
  };
  const picker=async(id,contents)=>{
   const [chooser]=await Promise.all([p.waitForEvent('filechooser'),tap(id)]);
   await chooser.setFiles({name:'lantern-player.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(contents))});
  };
  const read=()=>p.evaluate(()=>AreaUI.vault.current);
  const slots=()=>p.evaluate(()=>AreaUI.vault.data.slots);
  const snapshot=()=>p.evaluate(()=>[PartyLedger.loadDraft(),Bell.state]);
  const scene=id=>p.waitForFunction(k=>AreaUI.screen===k,id);
  const reload=async screen=>{
   const current=await read();await p.reload();await scene(screen);
   assert.deepEqual(await read(),current);assert.deepEqual(errors,[]);
  };
  const html=process.env.GAME_HTML;
  console.log('Offline candidate SHA-256',crypto.createHash('sha256').update(fs.readFileSync(html)).digest('hex'));
  await p.goto(pathToFileURL(html).href);
  await p.locator('#opening').waitFor({state:'hidden'});
  if(await p.locator('#areaLane').isVisible())await tap('areaLane');
  await p.locator('#heroName').fill('Aster');
  await tap('.creation summary');await picker('loadOptions',lantern);
  for(const [kind,id] of Object.entries({class:'keeper',subclass:'lens',feat:'endurance',item:'mantle'}))
    await p.locator('#pack-'+kind).selectOption(id);
  await tap('saveBuildDraft');
  assert.match(await p.locator('#buildDraftNote').innerText(),/saved on this device/);
  await tap('beginQuest','pause','adventures');
  const prior=await snapshot(),draft=prior[0].draft;
  assert.equal(draft.custom.options.length,4);assert.equal(draft.name,'Aster');
  assert.match(await p.locator('#areaFloodBuild').innerText(),/Aster/);
  await tap('areaFloodBuild');await scene('read');
  assert.match(await p.locator('#actor-hero').innerText(),/Aster/);
  assert.match(await p.locator('#actor-ally').innerText(),/Rowan/);
  await tap('actor-ally','actor-hero','areaBoard');await scene('board');
  const original=await read();
  assert.deepEqual(original.play.partyBuild,draft);assert.deepEqual(original.board.heroBuild,draft);
  assert.equal(original.board.actors.hero.name,'Aster');assert.equal(original.board.actors.ally.name,'Rowan');
  assert.equal(original.board.actors.hero.hp,35);
  await reload('board');
  await tap('[data-sq=menu]','.sq-layer [data-sq=exit]','areaMenu');
  console.log('PASS 360×780 Lantern import → four options → saved draft → New Floodgate → both story travelers → same party on map → cold reload.');
  await picker('areaRevise',revised);await scene('revision');
  const preview=await p.locator('#areaRoot').innerText();
  assert.match(preview,/Revision 1 → 2/);assert.match(preview,/Endurance \+3.*Endurance \+4/);
  assert.deepEqual(await slots(),[original]);
  await tap('areaCancel');await scene('menu');assert.deepEqual(await slots(),[original]);
  await picker('areaRevise',revised);await scene('revision');
  await tap('areaMigrate');await scene('read');
  const next=await read();assert.notEqual(next.play.play,original.play.play);
  assert.equal(next.play.partyBuild.custom.revision,2);assert.equal(next.board.heroBuild.custom.revision,2);
  assert.equal(next.board.actors.hero.hp,36);assert.equal(next.play.history.length,original.play.history.length);
  assert.deepEqual(await slots(),[original,next]);await reload('read');
  await tap('areaMenu','areaHome','resume-0');await scene('read');
  assert.deepEqual(await read(),original);await reload('read');
  console.log('PASS Menu → Update player options → preview +3 to +4 HP → Cancel preserves original → separate revision 2 play → reopen revision 1. Both slots and HP 35/36 survive reload.');
  await tap('areaMenu','areaNew','areaDefault');await scene('read');
  const defaults=await read();assert(!defaults.play.partyBuild);
  assert.doesNotMatch(await p.locator('#actor-hero').innerText(),/Aster/);
  await tap('areaMenu','areaNew','areaParty');await scene('read');
  const party=await read();assert.deepEqual(party.play.partyBuild,draft);
  await tap('areaMenu','areaNew','areaFresh');await scene('read');
  const fresh=await read();assert.deepEqual(fresh.play.partyBuild,draft);
  const all=await slots();assert.deepEqual(all,[original,next,defaults,party,fresh]);
  assert.equal(new Set(all.map(b=>b.play.play)).size,5);
  assert.deepEqual(await snapshot(),prior);assert.deepEqual(errors,[]);
  console.log('PASS New play → original party → saved draft → start again. Five independent plays, Bell Lane and its saved draft untouched.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

