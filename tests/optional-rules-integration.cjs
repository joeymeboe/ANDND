'use strict';
// Assembled client + actual ZeroTier response serializer and desktop reader.
// The room boundary and campaign contents are public, synthetic and disposable.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{compileFunction}=require('node:vm');
const {createRequire}=require('node:module'),{createHash}=require('node:crypto');
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const source=path.resolve(process.env.ANDND_SOURCE||path.join(__dirname,'..'));
const stage=path.resolve(__dirname,'..');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-optional-joined-'));
let browser,host,phase='overlay';
const trace=[],views={},states={};
let drop=false;
function hash(x){return createHash('sha256').update(x).digest('hex')}
function overlay(dir){
  fs.cpSync(path.join(source,dir),path.join(temp,dir),{recursive:true});
  const extra=path.join(stage,dir);
  if(source!==stage&&fs.existsSync(extra))fs.cpSync(extra,path.join(temp,dir),{recursive:true});
}
for(const dir of ['game','campaign','tests'])overlay(dir);
fs.mkdirSync(path.join(temp,'android'),{recursive:true});
fs.copyFileSync(path.join(stage,'android/AndroidManifest.xml'),path.join(temp,'android/AndroidManifest.xml'));
const {assemble}=require(path.join(temp,'game/build.cjs'));
const desktop=require(path.join(temp,'campaign/session-desktop40.cjs'));
const {playReply}=require(path.join(temp,'campaign/session-zero44.cjs'));
const {Characters:C}=require(path.join(temp,'campaign/game-runtime.cjs'));
const file=path.join(temp,'index.html'),url=pathToFileURL(file).href;
fs.writeFileSync(file,assemble());

function emptyRoom(){
  const file=path.join(temp,'campaign/dm-house43.cjs'),load=createRequire(file);
  const fake={
    './dm-house-sources43.cjs':{pins:{test:'empty'},sources:()=>({inventory:{entry:'yard',edition:'test'}})},
    './room-geometry43.cjs':{full:'yard',load:()=>({})},
    './dm-house-crossings43.cjs':{...load('./dm-house-crossings43.cjs'),
      bind:()=>({at:()=>[],steps:()=>[],notice(){}})},
    './dm-house-fittings43.cjs':{bind:()=>({revision:'none',options(){},seated:()=>false})},
    './dm-house-subjects43.cjs':{bind:()=>({targets:()=>[]})},
    './dm-house-incidents43.cjs':{bind:()=>({revision:'quiet',back:{turn:()=>null},explore(){}})},
    './dm-house-rooms43.cjs':{...load('./dm-house-rooms43.cjs'),localOptions(){},
      brief:s=>({place:'Practice yard',text:'A quiet, empty yard.',people:[],items:[],bag:[],facts:[],
        journal:s.members[s.actor].lines.map(line=>({line}))})}
  };
  const module={exports:{}};
  compileFunction(fs.readFileSync(file,'utf8'),['require','module'],{filename:file})(
    id=>Object.hasOwn(fake,id)?fake[id]:load(id),module);
  const dm=module.exports.open();
  return {...dm,start:q=>{
    C.house43.checkParty(q.partyBuild);
    return dm.start({...q,seed:1});
  },view(s){states[s.play.play]=structuredClone(s.play);return dm.view(s)}};
}
function reopen(){
  host?.close();
  host=desktop.open(path.join(temp,'db'),emptyRoom());
}
function comparable(v){
  return {revision:v.revision,actor:v.actor,name:v.name,role:v.role,place:v.place,text:v.text,
    pending:v.pending,sheet:v.sheet,bag:v.bag,facts:v.facts,
    actions:v.actions.map(({verb,label})=>({verb,label}))};
}
function stateComparison(s){
  return {clock:s.clock,actor:s.actor,sheets:s.sheets,members:s.members,
    history:s.history.map(()=>1),revision:s.revision};
}
async function pageFor(browser){
  const page=await browser.newPage({viewport:{width:320,height:568},offline:true,isMobile:true,hasTouch:true});
  const errors=[];
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('unexpected network')});
  await page.exposeFunction('localRelay',async(id,raw)=>{
    const q=JSON.parse(raw);trace.push({op:q.op,play:q.play});
    if(q.op==='hello')return JSON.stringify({id,status:'ready',rules:1});
    try{
      const serialized=playReply(host,id,q),reply=JSON.parse(serialized);
      assert.equal(reply.id,id);assert.equal(reply.status,'ok');
      views[q.play]=reply.view;
      if(q.op==='rules'&&drop){drop=false;reopen();return ''}
      return serialized;
    }catch(e){errors.push('relay '+q.op+' '+e.message);return JSON.stringify({id,status:'unavailable'})}
  });
  await page.addInitScript(()=>{
    localStorage.setItem('andnd.display.1',JSON.stringify({large:true,still:true}));
    window.ZeroLink={ready:()=>true,cancel(){},send(id,body){
      localRelay(id,body).then(raw=>window.andndZeroReply(id,raw),()=>window.andndZeroReply(id,''));return true
    }};
  });
  await page.goto(url);await page.waitForFunction(()=>DMConnect.linked()&&DMConnect.rules);
  return {page,errors};
}
async function start(page,custom){
  const tap=id=>page.locator('#session-'+id).tap();
  await tap('new');
  if(custom){
    await tap('optional-rules');
    assert.match(await page.locator('.or-intro').innerText(),/do not affect gameplay yet/i);
    await page.locator('#session-rules-value-carry').selectOption('unlimited');
    await tap('rules-value-quickRitual');await tap('rules-apply');
  }
  await tap('fighter');await page.locator('#session-name').fill('Robin');
  await tap('preview');await page.waitForFunction(()=>CampaignApp.screen==='sessionReview');
  await tap('start');await page.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
  return trace.filter(t=>t.op==='new').at(-1).play;
}
async function changeActor(page,play){
  const i=views[play].actions.findIndex(x=>x.verb==='switch');
  assert(i>=0,'switch must be offered');
  await page.locator('#session-action-'+i).tap();
  await page.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
}
(async()=>{
  let a,b;
  try{
    phase='start';reopen();
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
      args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    a=await pageFor(browser);const playA=await start(a.page,true);
    assert.deepEqual(views[playA].rulePreferences,{v:1,revision:0,values:{carry:'unlimited',quickRitual:true}});
    b=await pageFor(browser);const playB=await start(b.page,false);
    assert.notEqual(playA,playB);
    assert.deepEqual(views[playB].rulePreferences,{v:1,revision:0,values:{}});
    assert.deepEqual(comparable(views[playA]),comparable(views[playB]));
    assert.deepEqual(stateComparison(states[playA]),stateComparison(states[playB]));
    phase='paired game choice';
    await changeActor(a.page,playA);await changeActor(b.page,playB);
    assert.deepEqual(comparable(views[playA]),comparable(views[playB]));
    assert.deepEqual(stateComparison(states[playA]),stateComparison(states[playB]));
    const before=comparable(views[playA]),beforeState=stateComparison(states[playA]);
    phase='edit with lost reply';
    await a.page.locator('#session-optional-rules').tap();
    await a.page.locator('#session-rules-value-quickAttune').tap();
    drop=true;await a.page.locator('#session-rules-apply').tap();
    await a.page.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
    assert.equal(drop,false);
    assert.deepEqual(views[playA].rulePreferences,{v:1,revision:1,
      values:{carry:'unlimited',quickAttune:true,quickRitual:true}});
    assert.deepEqual(comparable(views[playA]),before);
    assert.deepEqual(stateComparison(states[playA]),beforeState);
    const edits=trace.filter(t=>t.op==='rules'&&t.play===playA);
    assert.equal(edits.length,1);
    const editIndex=trace.findIndex(t=>t===edits[0]);
    assert(trace.slice(editIndex+1).some(t=>t.op==='resume'&&t.play===playA));
    phase='cold reload';
    await a.page.reload();await a.page.waitForFunction(()=>DMConnect.linked()&&DMConnect.rules);
    await a.page.locator('#session-resume-0').tap();
    await a.page.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
    assert.deepEqual(views[playA].rulePreferences,{v:1,revision:1,
      values:{carry:'unlimited',quickAttune:true,quickRitual:true}});
    await b.page.reload();await b.page.waitForFunction(()=>DMConnect.linked()&&DMConnect.rules);
    await b.page.locator('#session-resume-0').tap();
    await b.page.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
    assert.deepEqual(views[playB].rulePreferences,{v:1,revision:0,values:{}});
    assert.deepEqual(comparable(views[playA]),comparable(views[playB]));
    assert.deepEqual(stateComparison(states[playA]),stateComparison(states[playB]));
    assert(await a.page.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
    const checked=['game/build.cjs','game/optional-rules.js','game/optional-rules-ui.js',
      'game/creator-ui.js','game/session-ui.js','game/zero-link44.js','game/dm-link-ui.js',
      'campaign/session-desktop40.cjs','campaign/session-zero44.cjs','campaign/session-journal40.cjs',
      'campaign/session-rule-preferences.cjs','campaign/dm-house43.cjs','android/AndroidManifest.xml'];
    if(process.env.OPTIONAL_RULES_MANIFEST){
      const lines=checked.map(name=>hash(fs.readFileSync(path.join(temp,name)))+'  '+name);
      lines.push(hash(fs.readFileSync(__filename))+'  tests/optional-rules-integration.cjs');
      fs.writeFileSync(process.env.OPTIONAL_RULES_MANIFEST,lines.join('\n')+'\n');
    }
    console.log('PASS assembled 320px client and real desktop serializer, two campaigns, one lost rules reply, cold reload and unchanged gameplay');
  }finally{
    await a?.page.close();await b?.page.close();await browser?.close();host?.close();
    fs.rmSync(temp,{recursive:true,force:true});
  }
})().catch(e=>{console.error('HOLD',phase,e.stack);process.exitCode=1});
