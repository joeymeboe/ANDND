'use strict';
// ENCOUNTER_UI=1 node tests/local-first-journey.cjs. No prepared save or
// campaign text is loaded. Recreate the disposable approach from legal choices.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const sync=require('../campaign/offline/sync/engine.cjs');
const pack=require('../campaign/offline/pack/index.cjs');
function seed(journal,engine,dm){
 const script=require.resolve('../private/engine-batch/encounter-fixtures/routes.cjs');
 assert(crypto.createHash('sha256').update(fs.readFileSync(script)).digest('hex')==='56a91becf79726172ece0a17c2a8dfd94ab947b6b4718ca7541307fa4cdf119d');
 const {approach,second}=require(script),{a,trigger}=approach();
 const {play,partyBuild:draft,history,seed}=a.s().play;
 const base=n=>({play,width:390,operation:n.toString(16).padStart(32,'0')});
 let cp=engine.entry(null,{...base(0),op:'new',draft,seed}).next;
 journal.create(play,cp.snapshot);
 function send(c,id){
   const q={...base(c.revision+1),op:'choose',stamp:engine.inspect(c).stamp,choice:id,routine:0};
   return {q,next:engine.entry(c,q).next};
 }
 for(const cmd of history){
   const {q,next}=send(cp,cmd.id);
   journal.commit(play,cp.revision,q.operation,next.snapshot);cp=next;
 }
 assert(cp.snapshot.head===a.d.head(a.s()));
 const hold=send(cp,trigger).next,commit=engine.inspect(hold).view.actions.find(r=>r.verb==='confirm').id;
 const {next,q}=send(hold,commit);
 // Compare a queued pre-field confirmation with the new path and restore both.
 const old=sync.bind({...dm,choose:(state,input)=>dm.choose(state,input,false)},pack.generation).entry(hold,q).next;
 assert(!old.snapshot.state.play.fight.field&&old.digest!==next.digest);
 assert(engine.entry(hold,q,old.digest).next.digest===old.digest);
 assert(next.snapshot.state.play.history.at(-1).spatial===2);
 const start=next.snapshot.state.play.fight;
 assert(start.field&&start.origins.filter(Boolean).length===4);
 a.send(a.offers().find(c=>c.id===trigger));a.choose('confirm');
 assert(a.d.head(a.s())===next.snapshot.head);
 function withdraw(){
   a.send(a.offers().find(v=>v.target.action==='withdraw'));a.choose('confirm');
 }
 withdraw();
 const saved=a.s().play.npc['active.'+start.slot];
 assert(saved&&JSON.stringify(saved.origins)===JSON.stringify(start.origins));
 a.choose('encounter',start.slot);
 assert(a.s().play.fight.field&&a.s().play.fight.slot===start.slot);
 withdraw();
 second(a);
 const other=a.s().play.fight;
 assert(other.field&&other.origins.filter(Boolean).length===2&&other.id!==start.id);
 const cold=require('../campaign/dm-house43.cjs').open();
 const restored=cold.restore(JSON.parse(JSON.stringify(a.s())),a.d.head(a.s()));
 assert(cold.head(restored)===a.d.head(a.s()));
 console.log('PASS two real group triggers, recovery across withdrawal, legacy queued branch and cold replay');
 return {play,trigger,revision:cp.revision,stamp:engine.inspect(cp).stamp,prefs:cp.prefs};
}
async function run({page,loaded,ready,trigger,errors}){
 let n=loaded.revision;
 const tap=selector=>page.tap(selector,{timeout:3200});
 const send=id=>page.evaluate(id=>document.querySelector('#session-action-'+fixture.view.actions.findIndex(a=>a.id===id)).click(),id);
 async function check(){
   await ready(n);
   const r=await page.evaluate(()=>({same:window.encounterCanvas===document.querySelector('.rv-board'),
     pending:fixture.view.pending,combat:fixture.view.combat,room:!!fixture.view.frame?.floor&&!!fixture.view.frame?.orbit,
     lens:roomJourney.lens().slice(0,3),cards:document.querySelectorAll('.ct-enemy').length}));
   assert(r.same&&r.room&&!errors.length);
   return r;
 }
 async function committed(){
   n++;let s=await check();
   if(s.pending){
     const id=await page.evaluate(()=>fixture.view.actions.find(a=>a.verb==='confirm').id);
     await send(id);n++;s=await check();
   }
   if(await page.isVisible('.ch-drawer'))await tap('.ch-close');
   return s;
 }
 const lens=await page.evaluate(()=>{fixture.signal(false);window.encounterCanvas=document.querySelector('.rv-board');return roomJourney.lens().slice(0,3)});
 await send(trigger);n+=2;
 const v=await check();
 assert.deepEqual(v.lens,lens);
 assert(v.combat.positioned&&v.cards>=2&&v.combat.moves.length>0);
 if(process.env.HUD_SHOTS)await page.screenshot({path:process.env.HUD_SHOTS+'/group.png'});
 const id=v.combat.targets.find(t=>t.unit.startsWith('foe')).unit;
 await tap('.ct-card[data-unit='+id+']');
 assert(await page.getAttribute('.ct-card[data-unit='+id+']','aria-pressed')==='true');
 await tap('.ch-main');
 await page.locator('.ch-pick').filter({hasText:/^Attack/}).first().tap();await tap('.ct-card[data-unit='+id+']');
 const after=await committed();
 assert.deepEqual(after.lens,lens);
 assert(await page.isVisible('.gl-slot .gl-outcome'));
 await tap('.ch-more');
 await page.locator('.ch-options [id^="session-action-"]').filter({hasText:/^Withdraw/}).first().tap({timeout:3200});
 const done=await committed();
 assert(!done.combat);
 assert.deepEqual(done.lens,lens);
 assert(await page.isVisible('.oh-hud [aria-label="Game Log"]'));
 console.log('PASS assembled client, witnessed group targets, attack roll, uninterrupted canvas, lens and return');
 return ready(n);
}
module.exports={seed,run};
