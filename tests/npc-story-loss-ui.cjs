// Play the real fallen-carrier route into a disposable encrypted backup.
// The browser uses only normal player controls to restore and finish it.
'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const {pathToFileURL}=require('node:url'),{resolve}=require('node:path');
const {createHash}=require('node:crypto'),{readFileSync}=require('node:fs');
const {AreaStore:V,AreaPlay:P,Square:S}=require('../campaign/game-runtime.cjs');
const {journey}=require('../campaign/autoplay-linked.cjs');
const file=resolve(process.env.DM_HTML||'ANDND-Play.html');
const digest=()=>createHash('sha256').update(readFileSync(file)).digest('hex');
const pass='public loss test only';

async function fixture(){
  let returned;
  journey(13,{fallenCarrier:true,observe(slot,action){if(action.kind==='return')returned=slot}});
  const {area,board}=returned,map=area.encounter.map;
  let play=P.create(area,{play:V.code(),seed:13,rng:2});
  for(const action of [{verb:'switch'},{verb:'take',id:'key'},{verb:'show',id:'show-key'},
    {verb:'consult',text:'I promise Ivo I will return.'},{verb:'confirm'},{verb:'switch'}])
    play=P.step(area,play,P.request(area,play,action));
  let slot={area,play,board:S.create(map,play.seed,'wizard'),draft:''};
  for(const cmd of board.history)slot=V.advanceBoard(slot,S.step(map,slot.board,cmd));
  V.inspect(slot,true);
  assert.deepEqual(slot.board,board);
  assert(slot.play.lostAlly&&slot.play.cleared&&slot.play.ending===null);
  assert.equal(slot.play.memory[0].by,'ally');
  assert.deepEqual(slot.play.known,{hero:['power-restored'],ally:['bypass']});
  return V.backup(slot,pass);
}

async function play(browser,backup,width,height){
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,offline:true});
  const errors=[],logs=[],root=p.locator('#areaRoot');
  const tap=id=>p.locator('#'+id).tap();
  const choose=name=>root.getByRole('button',{name,exact:true}).tap();
  const state=()=>p.evaluate(()=>AreaUI.vault.current.play);
  const say=async text=>{await tap('areaAsk');await p.locator('#areaText').fill(text);await tap('sendDM')};
  const cold=async()=>{await p.reload();await p.waitForFunction(()=>AreaUI.screen==='read')};
  const privateWords=/I promise Ivo I will return|you kept your word|hold the plank/i;
  async function solo(){
    assert.equal(await root.locator('#actor-ally,#actor-hero,#areaGroup,[id^="report-"]').count(),0);
    assert.doesNotMatch(await root.ariaSnapshot(),/button ".*(?:give|tell|switch to|join) .*Rowan/i);
    assert.doesNotMatch(await root.innerHTML()+await root.ariaSnapshot(),privateWords);
    assert.equal((await state()).actor,'hero');
  }
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>logs.push(m.text()));
  p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('unexpected request')});
  try{
    await p.goto(pathToFileURL(file).href);
    await tap('beginQuest');await tap('pause');await tap('adventures');
    const picker=p.waitForEvent('filechooser');
    await tap('areaRestore');
    await (await picker).setFiles({name:'public-loss.json',mimeType:'application/json',buffer:Buffer.from(backup)});
    await p.locator('#areaPass').fill(pass);await tap('areaCrypt');
    await p.waitForFunction(()=>AreaUI.screen==='read'&&AreaUI.vault.current.play.lostAlly);
    await solo();
    assert.match(await root.innerText(),/Old iron key/i);
    assert.doesNotMatch(await root.ariaSnapshot(),/spillway|cottage|Spare both/i);
    await tap('areaJournal');await solo();
    assert.match(await root.innerText(),/Rowan died/);
    assert.doesNotMatch(await root.innerText(),/spillway|cottage/i);
    await tap('areaBack');
    await say('What did I promise Ivo?');
    assert.match(await root.innerText(),/no matching exchange/);
    await say('I tell Rowan about the gate.');
    assert.match(await root.innerText(),/Rowan is gone/);
    assert.equal((await state()).pending,null);
    await choose('Talk to Ivo');await solo();
    assert.doesNotMatch(await root.innerText(),/cottage|I trust you/);
    await choose('Show old iron key to Ivo');
    await tap('areaJournal');await solo();
    assert.match(await root.innerText(),/spillway/i);
    await tap('areaBack');
    await choose('Spare both, flood Ivo’s cottage');
    await cold();await solo();
    assert.equal((await state()).pending.action.id,'spillway');
    await tap('choice-0');await cold();await solo();
    assert.equal((await state()).ending,'spillway');
    assert.match(await root.innerText(),/kitchen chair/);
    assert.doesNotMatch(logs.join(' '),privateWords);
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'×'+height+' · restored survivor, private memories, no companion commands, journal, DM, key proof and cold ending');
  }finally{await p.close()}
}
(async()=>{
  const before=digest(),backup=await fixture();
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const [w,h] of [[320,568],[844,390]])await play(browser,backup,w,h);
    assert.equal(digest(),before);
    console.log('PASS tested game SHA-256 '+before);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
