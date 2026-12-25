'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Characters:C,TarocchiDeck44:D}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const party=require('../game/party73.js'),mine=require('../game/expedition65/world.js');
const control=require('../game/pack-adventure66.js').create(require('../campaign/compiler64/control.json'));
function roster(level=5){
 const fixture={...C,growth:{...C.growth,apply(a,step){
   return C.growth.apply(a,step,{level:a.level,queue:[{level:step.level,actor:a.id,cause:'fixture'}]});
 }}};
 Object.assign(globalThis,{Characters:fixture,Combat65:require('../game/expedition65/combat.js'),OptionalRules:require('../game/optional-rules.js')});
 try{return party.profiles({...K.defaults('tarocchi'),ally:K.defaults('fighter')},{v:1,values:{}},{},level)}
 finally{for(const k of ['Characters','Combat65','OptionalRules'])delete globalThis[k]}
}
const team=roster();
function start(engine,seed,roster=team){
 let s=engine.start({seed,party:roster});
 for(const id of engine===control?['keeper','key','hatch','rat']:['charge'])s=engine.act(s,id);
 if(s.active==='ally')s=engine.act(s,'end');
 return s;
}
const evidence=path.resolve(__dirname,'../evidence/production/world73/objects');
const report=[];
function actual(engine,seed,expected){
 const first=start(engine,seed),offers=s=>engine.view(s).actions;
 assert.equal(first.active,'hero');assert(first.actors[0].bonus);
 assert(!offers(first).some(c=>c.id.startsWith('card-cast:')));
 const drawn=engine.act(first,'card-draw');
 const hand=drawn.actors[0].cards.hand;
 const visible=engine.view(drawn).actors[0].cards;
 assert(!('deck' in visible)&&!('rng' in visible));
 assert.deepEqual(visible.hand,hand);
 assert.equal(drawn.rng,first.rng);assert.equal(hand.length,5);
 assert(!drawn.actors[0].bonus);
 assert.deepEqual(engine.restore(engine.save(drawn)),drawn);
 assert.throws(()=>engine.act(drawn,'card-draw'));
 const cast=offers(drawn).find(c=>c.id===expected);
 assert(cast);
 const n=Number(cast.id.split(':')[2]),rank=D.slot(n,5);
 const wrong=hand.find(k=>D.slot(k,5)===0);
 assert.throws(()=>engine.act(drawn,'card-cast:magic-missile:'+wrong+':'+cast.target));
 const before=drawn.actors.find(a=>a.id===cast.target).hp;
 const paid=engine.act(drawn,cast.id),actor=paid.actors[0];
 assert.deepEqual(actor.cards.hand,hand.filter(k=>k!==n));
 assert.deepEqual(actor.cards.discard,[n]);assert(!actor.actions);
 assert((paid.actors.find(a=>a.id===cast.target)?.hp??0)<before);
 assert.deepEqual(engine.restore(JSON.stringify(engine.save(paid))),paid);
 assert.throws(()=>engine.act(paid,cast.id));
 if(engine===control){
   const rested=engine.act(paid,'rest:long');
   assert.equal(rested.actors[0].cards.deck.length,52);
   assert.deepEqual(engine.restore(engine.save(rested)),rested);
 }
 const legacy=structuredClone(team);
 delete legacy[0].sheet.tarocchi;
 const prior=start(engine,seed,legacy);
 assert(!prior.actors[0].cards&&!offers(prior).some(c=>c.id.startsWith('card-')));
 assert.deepEqual(engine.restore(engine.save(prior)),prior);
 report.push({reader:engine===control?'standard':'mine',rank,drawn:5,left:4,spent:1,replayed:true,legacyOptOut:true});
}
actual(control,1,'card-cast:magic-missile:40:foe');
actual(mine,2,'card-cast:magic-missile:35:goblin1');
const force=['card-force','card-force-rank-8','card-force-32'].reduce((s,id)=>control.act(s,id),start(control,1));
assert.deepEqual(force.actors[0].cards.hand,[32]);assert.equal(force.actors[0].cards.forced,1);
assert.deepEqual(control.restore(control.save(force)),force);
const ace=['card-ace','card-ace-rank-8','card-ace-32','card-ace-cast:magic-missile:32:foe']
 .reduce((s,id)=>control.act(s,id),start(control,1));
assert.equal(ace.actors[0].cards.aced,1);assert.deepEqual(ace.actors[0].cards.discard,[32]);
assert.deepEqual(control.restore(control.save(ace)),ace);
const novice=roster(1)[0];
novice.cards=party.cards().initial(novice,1);
const initial=structuredClone(novice.cards);
for(let level=2;level<=5;level++){
 party.advance(novice);assert.equal(novice.level,level);
 assert.deepEqual(novice.cards,initial);assert.equal(party.cards().view(novice).remaining,52);
}
fs.mkdirSync(evidence,{recursive:true});
fs.writeFileSync(path.join(evidence,'cards.json'),JSON.stringify({report,force:true,ace:true,advance:true},null,2)+'\n');
console.log(report);
// Optional phone capture separate from the inexpensive release assertions.
async function phone(){
 const {chromium}=require('playwright'),html=require('../game/build.cjs').assemble();
 const url='https://appassets.androidplatform.net/ANDND-Play.html';
 const dir=path.resolve(__dirname,'../private/world73/objects');
 fs.mkdirSync(dir,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block'});
 p.setDefaultTimeout(6500);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
 await p.addInitScript(()=>{
   const random=crypto.getRandomValues.bind(crypto);
   crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=1,a):random(a);
 });
 const tap=selector=>p.locator(selector).first().tap(),session=k=>tap('#session-'+k),cmd=id=>tap('[data-command="'+id+'"]:visible');
 const shot=n=>p.screenshot({path:path.join(dir,'cards-'+n+'.png')});
 const read=()=>p.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>k.startsWith('andnd.expedition65.run.1.')&&!k.endsWith('previous'))[1]).world);
 try{
   await p.goto(url);await session('mine');await session('mine-build');await session('tarocchi');await session('preview');
   await session('mine-start');await session('mine-enter');await cmd('charge');
   if(JSON.parse((await read()).expected).active==='ally')await tap('.ch-end:visible');
   await tap('.ch-main:visible');await cmd('card-draw');
   await tap('.ch-main:visible');
   const draw=await read();
   assert.equal(JSON.parse(draw.expected).actors[0].cards.hand.length,5);
   await shot('hand');
   const id='card-cast:magic-missile:35:goblin1',choice='[data-world-offers*="'+id+'"]:visible';
   await tap(choice);
   if(await p.locator('.ch-specific '+choice).count())await tap('.ch-specific '+choice);
   await shot('aim');await tap('.ch-recipient[data-command="'+id+'"]:visible');
   const paid=await read();assert.deepEqual(JSON.parse(paid.expected).actors[0].cards.discard,[35]);
   await p.reload();await session('mine');await tap('[id^=session-mine-resume-]');await p.waitForSelector('.ch-main:visible');
   assert.deepEqual(await read(),paid);await shot('resume');assert.deepEqual(errors,[]);
   console.log('Tarocchi hand, cast and replay passed in the phone UI');
 }catch(e){await shot('diagnostic');console.error(errors,(await p.locator('body').innerText()).slice(-600));throw e}
 finally{await browser.close()}
}
if(process.argv.includes('--ui'))phone().catch(e=>{console.error(e.stack.slice(0,850));process.exitCode=1});
