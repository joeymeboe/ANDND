'use strict';
// A disposable, reader-created field encounter in the actual assembled client.
// Capture only the public decision in browser memory. Keep all images private.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require('playwright');
const get=n=>require('../campaign/'+n+'.cjs');
const {Characters:C,DMLink:L}=get('game-runtime');
const sha=b=>createHash('sha256').update(b).digest('hex');
const where=path.resolve(__dirname,'../private/windfall/chat3');
let phase='setup';
function encounter(){
 const fixture=require.resolve('../private/engine-batch/encounter-fixtures/routes.cjs');
 assert.equal(sha(fs.readFileSync(fixture)),'56a91becf79726172ece0a17c2a8dfd94ab947b6b4718ca7541307fa4cdf119d');
 const {a,trigger}=require(fixture).approach();
 a.send(a.offers().find(c=>c.id===trigger));
 if(a.s().play.pending)a.choose('confirm');
 const dm=a.d,state=a.s(),s=state.play,world=get('room-house43').open(dm);
 assert(s.fight.field);
 function view(width){
  const v=dm.view(state),room=world.present(state,{width,orbit:true},get('reply-limits').zeroTier);
  const {play,revision,actor}=s;
  const sheet=id=>({creator:2,level:s.sheets[id].level,hp:s.sheets[id].hp,max:C.profile(s.sheets[id]).maxHp});
  const result={revision,actor,stamp:L.digest([play,revision,v.head]),place:v.place,text:v.text,encounter:true,
   pending:v.pending,paused:false,name:v.name,role:v.role,together:v.together,other:v.other,actions:v.actions,
   sheet:sheet(actor),companion:sheet(actor==='hero'?'ally':'hero'),journal:[],chart:room.chart};
  result.frame=world.furnished(state,room,result,width,2);
  assert(result.frame?.floor&&result.frame.orbit,'missing measured room');
  result.combat=get('encounter-projection').project(s,dm.scene(state),result);
  delete result.chart;
  return result;
 }
 return {a,s,view};
}
// Keep the reader's measured encounter, swap the active sheet for a
// disposable class fixture, and ask combat for every legal choice and cost.
function scenario(base,original,cls){
 const s=structuredClone(base),f=s.fight,k=s.actor,K=C.house43.creator;
 const B=get('dm-house-battle43'),p=get('combat-space').read().x.profiles.profiles[f.id];
 const elf=c=>K.adjust({...K.defaults(c),origin:'Elf'});
 const d=cls==='pugilist'?K.defaults(cls):K.adjust({...elf(cls),picks:{
  'mystic-bonus':['exp-mastery-of-stars'],'mystic-order':['exorcist'],
  'mystic-disciplines':['exp-mastery-of-life-and-death']}});
 const partyBuild=K.party(d,{...elf('paladin'),name:'Ember'});
 const fresh=get('dm-house-events43').start({inventory:{entry:'road'}},{play:'a'.repeat(32),partyBuild,seed:1493});
 let a=fresh.sheets.hero;
 for(let level=2;level<=(cls==='pugilist'?2:5);level++)
   a=C.growth.apply(a,{level,picks:C.house43.level(a,level).picks},
     {level:level-1,queue:[{level,cause:'fixture',actor:'hero'}]});
 a.name=s.sheets[k].name;s.sheets[k]=a;
 const read=state=>{
  const actions=[];
  B.options(state,p,(op,target,label,verb)=>actions.push({op,target,label,verb,id:L.digest([op,target])}));
  return actions;
 };
 if(cls==='pugilist'){
  const strike=read(s).find(r=>r.target.action==='strike');
  assert(strike);B.advance(s,f,p,strike.target,[]);
 }else a.hp-=5;
 const actions=read(s),v={...original,role:cls,sheet:{creator:2,level:a.level,hp:a.hp,max:C.profile(a).maxHp},
   actions:actions.map(({id,label,verb})=>({id,label,verb}))};
 const project=st=>get('encounter-projection').project(st,{actions},v);
 v.combat=project(s);
 const by=id=>actions.find(r=>r.id===id).target;
 const apply=id=>{
  const copy=structuredClone(s),rows=[],cmd=by(id);
  B.advance(copy,copy.fight,p,cmd,rows);
  const paid=copy.sheets[k];
  if(cls==='pugilist'){
   assert.equal(paid.resources.moxie,a.resources.moxie-1);
   assert.deepEqual(rows.filter(r=>r.cause?.startsWith('attack')).map(r=>r.cause),['attack','attack.2']);
  }else{
   assert.equal(paid.resources.psi,a.resources.psi-5);
   assert.equal(!!copy.fight.bonus,!!cmd.recover);
   assert.deepEqual(rows.filter(r=>r.cause==='personal.mystical-recovery').map(r=>r.data.healed),cmd.recover?[5]:[]);
   assert(rows.some(r=>r.cause.startsWith('mystic.celestial.')));
  }
  return rows;
 };
 return {v,s,by,apply,project,read};
}
async function browserTest(){
 const result={};
 if(process.env.HUD_SHOTS)fs.mkdirSync(where,{recursive:true});
 const html=require('../game/build.cjs').assemble();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/andnd157/browser',args:[
  '--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  phase='generated encounter';
  const encounterCase=encounter();
  const url='https://appassets.androidplatform.net/ANDND-Play.html',errors=[];
  const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:640}});
  page.setDefaultTimeout(3500);
  await page.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
  page.on('pageerror',e=>{
   const issue=e.name+' '+e.message.slice(0,90)+' '+e.stack.split('\n')[1];
   console.log('client error',phase,issue);errors.push(issue);
  });
  await page.addInitScript(()=>{
   localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify(['e'.repeat(32)]));
   window.DMFolder={forget(){}};
  });
  await page.addInitScript(require('./room-journey.cjs').install);
  const tap=s=>page.tap(s),ids=()=>page.evaluate(()=>window.chosen);
  const shot=async name=>{
   if(!process.env.HUD_SHOTS)return;
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   await page.screenshot({path:path.join(where,name+'.png')});
  };
  async function render(v){
   await page.goto(url);
   await page.evaluate(view=>{
    window.chosen=[];
    DMConnect.playable=()=>true;
    DMConnect.play=async q=>{
     if(q.op==='resume'){
      roomJourney.received({proof:true,value:view});return view;
     }
     if(q.op!=='choose'||q.stamp!==view.stamp)throw Error('unexpected command');
     chosen.push(q.choice);
     return new Promise(()=>{}); // Hold the reply to observe duplicate taps.
    };
   },v);
   await tap('#session-resume-0');
   await page.waitForFunction(()=>!!document.querySelector('.ch-main')&&roomJourney.lens());
   assert.deepEqual(errors,[]);
  }
  const pick=name=>page.locator('.ch-pick:visible').filter({hasText:name});
  const back=()=>page.evaluate(()=>window.briarBack());
  const legal=()=>page.locator('.ct-card.ch-legal').evaluateAll(nodes=>nodes.map(n=>n.dataset.unit).sort());
  const point=async(v,id)=>{
   const u=v.combat.units.find(u=>u.id===id);
   const [x,y,z]=require('../game/combat-markers.js').anchor(v.combat,u);
   const screen=await page.evaluate(p=>roomJourney.project(p),[x,y,z+(u.number ? .91 : 1.15)]);
   await page.touchscreen.tap(...screen);
   return screen;
  };
  const fits=async()=>{
   assert(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(
    '.ch-sheet,.ch-list,.ch-aim,.ch-prompt,.ch-quote,.ch-heal'
   )].every(n=>n.scrollWidth<=n.clientWidth+1)));
  };
  phase='weapon';
  const weapon=encounterCase.view(320);
  const rows=weapon.combat.targets.filter(t=>weapon.actions.find(a=>a.id===t.id).label.startsWith('Attack · '));
  assert(new Set(rows.map(t=>t.unit)).size>=2);
  await render(weapon);
  await tap('.ch-main');
  assert.equal(await pick(/^Attack/).count(),1);
  const text=await pick(/^Attack/).innerText();
  for(const u of weapon.combat.units)assert(!text.includes(u.name));
  await shot('weapon320');
  await pick(/^Attack/).tap();
  assert.deepEqual(await ids(),[]);
  await tap('.ct-card.ch-legal[data-unit="'+rows[0].unit+'"]');
  assert.deepEqual(await ids(),[rows[0].id]);
  result.weapon={choices:rows.length,rows:1,dispatches:1};
  if(process.argv.includes('--pilot'))return console.log(JSON.stringify(result));
  phase='ordered fixture';
  const pug=scenario(encounterCase.s,weapon,'pugilist');
  const pair=pug.v.combat.targets.filter(t=>t.second),split=pair.find(t=>t.unit!==t.second);
  assert(split,'need legal split');
  const first=split.unit,next=split.second,repeat=pair.find(t=>t.unit===first&&t.second===first);
  assert(repeat);
  const dark=structuredClone(pug.s);
  dark.fight.effects[next]={hiddenFrom:[dark.actor]};
  const darkView=pug.project(dark);
  assert(!darkView.units.some(u=>u.id===next));
  assert(!darkView.targets.some(t=>t.id===split.id||t.unit===next||t.second===next));
  assert(!pug.read(dark).some(a=>a.id===split.id));
  assert(darkView.targets.some(t=>t.id===repeat.id));
  phase='ordered taps';
  const startPair=async v=>{
   await render(v);await tap('.ch-main');
   const choice=pick(/Old One-Two/);
   assert.equal(await choice.count(),1);
   const label=await choice.innerText();
   assert(!/then|×/.test(label)&&/1 moxie/i.test(label));
   for(const u of v.combat.units)assert(!label.includes(u.name));
   await choice.tap();
   assert.match(await page.innerText('.ch-prompt'),/Strike 1 of 2/);
  };
  await startPair(pug.v);
  assert.deepEqual(await legal(),[...new Set(pair.map(t=>t.unit))].sort());
  await point(pug.v,first);
  assert.match(await page.innerText('.ch-prompt'),/Strike 2 of 2/);
  assert(await page.evaluate(()=>{const n=document.querySelector('.ch-recipients');
   return n.scrollWidth===n.clientWidth&&[...n.children].every(b=>b.hasAttribute('aria-label')&&b.clientWidth>=42);
  }));
  assert.deepEqual(await ids(),[]);await fits();await shot('strike320');
  await page.evaluate(()=>{window.detached=document.querySelector('.ch-recipient')});
  await tap('.ch-undo');
  await page.evaluate(()=>window.detached.click());
  assert.match(await page.innerText('.ch-prompt'),/Strike 1 of 2/);
  await point(pug.v,first);await back();
  assert.match(await page.innerText('.ch-prompt'),/Strike 1 of 2/);
  await tap('.ch-cancel');assert.deepEqual(await ids(),[]);
  await tap('.ch-main');await pick(/Old One-Two/).tap();
  await point(pug.v,first);
  const at=await point(pug.v,next);
  await page.touchscreen.tap(...at);
  assert.deepEqual(await ids(),[split.id]);pug.apply(split.id);
  phase='legacy repeat and missing suffix';
  const old=structuredClone(pug.v);
  old.actions=old.actions.filter(a=>a.id!==split.id);
  old.combat.targets=old.combat.targets.filter(t=>t.id!==split.id).map(({id,unit})=>({id,unit}));
  await startPair(old);
  await point(old,first);
  assert(!(await legal()).includes(next));
  await point(old,next);assert.deepEqual(await ids(),[]);
  await point(old,first);assert.deepEqual(await ids(),[repeat.id]);pug.apply(repeat.id);
  result.pugilist={pairs:pair.length,rows:1,split:1,legacyRepeat:1,attacksPerOrder:2,moxiePerOrder:1,
   undoBackCancel:0,missingSuffix:0,hiddenSuffix:0,duplicate:0};
  phase='Mystic fixture';
  await page.setViewportSize({width:390,height:844});
  const mystic=scenario(encounterCase.s,encounterCase.view(390),'mystic'),v=mystic.v;
  const effect=(mode,recover)=>v.combat.targets.find(t=>{
   const c=mystic.by(t.id);return c.mode===mode&&!!c.recover===recover&&t.unit===first;
  });
  const burst=effect('exp-energy-burst-negative',true),solar=effect('exp-solar-flare',false);
  assert(burst&&solar,'missing target or price');
  phase='Energy Burst';
  await render(v);await tap('.ch-main');
  for(const re of [/Energy Burst/,/Solar Flare/]){
   assert.equal(await pick(re).count(),1);
   const text=await pick(re).innerText();
   for(const u of v.combat.units)assert(!text.includes(u.name));
  }
  await pick(/Energy Burst/).tap();
  const modes=page.locator('.ch-specific button').filter({hasText:/5 psi/i});
  assert.equal(await modes.count(),2);
  await fits();await shot('modes390');
  await modes.filter({hasText:'Positive'}).tap();await back();
  assert.equal(await modes.count(),2);
  await back();await pick(/Energy Burst/).tap();
  await modes.filter({hasText:'Negative'}).tap();
  assert.equal(await page.getAttribute('.ch-heal','aria-pressed'),'false');
  await tap('.ch-heal');assert.equal(await page.getAttribute('.ch-heal','aria-pressed'),'true');
  await fits();await shot('burst390');assert.deepEqual(await ids(),[]);
  await point(v,first);assert.deepEqual(await ids(),[burst.id]);mystic.apply(burst.id);
  phase='Solar Flare';
  await render(v);await tap('.ch-main');await pick(/Solar Flare/).tap();
  assert.equal(await page.getAttribute('.ch-heal','aria-pressed'),'false');
  assert.match(await page.innerText('.ch-prompt'),/Tap center/);
  await tap('.ch-heal');await tap('.ch-heal');
  await fits();await shot('solar390');
  await point(v,first);assert.deepEqual(await ids(),[solar.id]);mystic.apply(solar.id);
  phase='full health';
  const full=structuredClone(mystic.s);
  full.sheets[full.actor].hp=C.profile(full.sheets[full.actor]).maxHp;
  const actions=mystic.read(full);
  const noBonus={...v,sheet:{...v.sheet,hp:v.sheet.max},actions:actions.map(({id,label,verb})=>({id,label,verb}))};
  noBonus.combat=get('encounter-projection').project(full,{actions},noBonus);
  await render(noBonus);await tap('.ch-main');await pick(/Solar Flare/).tap();
  assert.equal(await page.locator('.ch-heal').count(),0);
  await tap('.ch-cancel');assert.deepEqual(await ids(),[]);
  result.mystic={energyModes:2,solarModes:1,paid:1,ordinary:1,psiEach:5};
  phase='pending';
  const pending={...pug.v,pending:true,combat:{...pug.v.combat,targets:[],moves:[]},
   actions:[{id:L.digest('pending'),label:'Confirm',verb:'confirm'}]};
  await render(pending);
  assert.equal(await page.locator('.ch-pick').count(),0);
  assert(await page.isVisible('.ch-drawer[data-mode=decision] .ar-main'));
  assert.deepEqual(await ids(),[]);
  result.pending='original only';
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify(result));
  if(process.env.HUD_SHOTS)fs.writeFileSync(path.join(where,'checks.json'),JSON.stringify(result,null,2)+'\n');
 }finally{await browser.close()}
}
browserTest().catch(e=>{
 console.error('FAIL',phase,e.name,e.code??'',e.message.split('\n')[0].slice(0,90),
  e.stack.split('\n').slice(1,6).map(l=>l.slice(-55)));process.exitCode=1;
});
