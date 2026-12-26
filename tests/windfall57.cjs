'use strict';
// Use the generated, pinned QA party only. Source itinerary and generated
// checkpoint stay private. The actual reader owns every cloak transaction.
const {phones}=require('./windfall48.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function save(){
 const file=path.resolve(__dirname,'../private/windfall/chat2/pack.synthetic');
 assert.equal(fs.realpathSync(file),file);
 const raw=fs.readFileSync(file,'utf8');
 assert.equal(require('node:crypto').createHash('sha256').update(raw).digest('hex'),
   'f2e9697f89d0a2765b0f56b1be876c6a4eb70f5ac86e9f66b38a44f18acf3d7a');
 return raw;
}
// Two non-cloak display cases. Neither can enter the actual journal.
function limits(){
 window.adjustDisplay=v=>{
   if(innerWidth!==320||window.view)return;
   const other=v.actions.filter(a=>a.verb==='give'&&!/cloak of protection/i.test(a.label));
   other[0].carry={weight:200,recipient:CarryWeight.measure(100,200),blocked:true};
   other[1].carry={weight:null,recipient:CarryWeight.measure(100,200,'unlimited',true)};
 };
}
async function inventory({width,p,tap,named,portrait,back,shot}){
 const pack=p.locator('#session-inventory');
 const cloak=/cloak of protection/i;
 const gift=pack.getByRole('button',{name:/^Give cloak of protection/i});
 const state=()=>p.evaluate(()=>[view.actor,view.revision,choices.length,view.bag.some(s=>/cloak of protection/i.test(s))]);
 const before=await state();assert(before[3]);
 const backVisible=async()=>assert(await p.evaluate(()=>{
   const control=document.querySelector('#areaBack'),r=control.getBoundingClientRect();
   return r.top>=0&&r.bottom<=innerHeight&&control.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
 }));
 await portrait(1);await shot('57-sheet');await pack.locator('summary').tap();
 assert.equal(await pack.locator('button').count(),0);
 assert(!cloak.test(await pack.innerText()));
 assert((await pack.innerText()).includes(await p.evaluate(()=>view.other)));
 await back();assert.deepEqual(await state(),before);
 if(width===320)await tap('[data-oh=bag]');
 else{await portrait(0);await pack.locator('summary').tap()}
 const snapshot=await p.evaluate(()=>{
   const h=view.sheet;
   const rows=[...document.querySelectorAll('.cp-pocket li>span')].map(n=>n.textContent);
   const all=[...view.bag,...h.equipment,...h.carried,...h.supplies,...(h.cargo||[]).map(c=>c.name+' × '+c.quantity)];
   return {count:rows.length,exact:JSON.stringify(rows.sort())===JSON.stringify(all.sort()),
     owner:document.querySelector('#session-inventory summary').textContent.endsWith(view.name),
     over:document.querySelector('#session-inventory').scrollHeight>innerHeight,
     ids:view.actions.filter(a=>a.verb==='give').length,
     affordances:document.querySelectorAll('#session-inventory button[aria-haspopup=dialog]').length,
     targets:[...document.querySelectorAll('.cp-pocket button')].every(b=>b.offsetWidth>=44&&b.offsetHeight>=44)};
 });
 assert(snapshot.exact&&snapshot.owner&&snapshot.targets&&snapshot.ids===3&&snapshot.affordances===snapshot.ids,
   JSON.stringify(snapshot));
 assert.equal((await pack.innerText()).match(/cloak of protection/ig)?.length,1);
 assert(!/Recipient ·/.test(await pack.innerText()));
 await pack.locator('summary').evaluate(s=>s.scrollIntoView({block:'start'}));
 await backVisible();await shot('57-pack');
 if(width===320){
   assert(snapshot.over);
   await pack.locator('.cp-limit').tap();await shot('57-limit');
   assert(await p.locator('#session-give-select').isDisabled());
   assert.match(await p.locator('.cp-recipient').innerText(),/Too heavy/);
   await tap('#session-give-back');
   await pack.locator('button[aria-haspopup=dialog]').filter({hasText:'Give'}).first().tap();
   const text=await p.locator('.cp-recipient').innerText();
   assert.match(text,/Weight unlisted/);assert.match(text,/Unlimited/);await back();
 }
 await gift.tap();await shot('57-recipient');
 assert.deepEqual(await state(),before);
 const expected=await p.evaluate(()=>{
   const a=view.actions.find(x=>x.verb==='give'&&/cloak of protection/i.test(x.label));
   return {name:view.other,load:CarryWeight.format(a.carry.recipient),id:a.id,stamp:view.stamp};
 });
 const panel=p.locator('.cp-recipient');
 assert.equal(await panel.locator('strong').innerText(),expected.name);
 assert.equal((await panel.innerText()).split(expected.load).length,2);
 assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await back();assert.equal(await panel.count(),0);
 assert.deepEqual(await state(),before);
 assert(await gift.evaluate(b=>document.activeElement===b));
 await gift.tap();await tap('#session-give-select');await p.waitForSelector('#session-inline');
 assert.deepEqual(await p.evaluate(()=>[choices[0].choice,choices[0].stamp]),[expected.id,expected.stamp]);
 assert.equal(await panel.count(),0);
 const pending=await p.locator('#session-inline').innerText();
 assert.equal(pending.split(expected.load).length,2);
 assert.deepEqual(await state(),[before[0],before[1]+1,1,true]);
 await backVisible();await tap('#areaBack');await p.waitForSelector('#session-inline',{state:'detached'});await gift.waitFor();
 assert.deepEqual(await state(),[before[0],before[1]+2,2,true]);
 assert(await gift.evaluate(b=>document.activeElement===b));
 const fresh=await p.evaluate(()=>[view.stamp,view.actions.find(a=>a.verb==='give'&&/cloak of protection/i.test(a.label)).id]);
 await gift.tap();await tap('#session-give-select');await p.waitForSelector('#session-inline');
 assert.deepEqual(await p.evaluate(()=>[choices[2].stamp,choices[2].choice]),fresh);
 await p.locator('#session-inline button').filter({hasText:/Confirm/}).tap();
 await p.waitForSelector('#session-inline',{state:'detached'});
 assert.deepEqual(await state(),[before[0],before[1]+4,4,false]);
 assert.equal(await gift.count(),0);assert(await pack.evaluate(el=>el.open));
 await back();await portrait(1);await named(/^Control /);
 await p.waitForFunction(actor=>view.actor!==actor,before[0]);
 await tap('[data-oh=bag]');
 assert.equal((await state())[3],true);
 assert.equal(await gift.count(),1);
 assert.equal(await p.evaluate(()=>view.bag.filter(s=>/cloak of protection/i.test(s)).length),1);
 await pack.locator('li').last().evaluate(el=>el.scrollIntoView({block:'end'}));
 await backVisible();await tap('#areaBack');await p.waitForSelector('.oh-portrait');
 console.log('57',width,snapshot.count,'pack entries, three offers, recipient, Back, Cancel, Confirm, new owner OK');
}
if(require.main===module)phones(inventory,{save,setup:c=>c.addInitScript(limits)}).catch(e=>{console.error(e);process.exitCode=1});
