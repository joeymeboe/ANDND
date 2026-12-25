// The public Lantern Watch, with no live storage, app builds or provider.
'use strict';
const a=require('node:assert/strict'),{Worker,parentPort,workerData}=require('node:worker_threads');
const {compile,catalog}=require('../campaign/production-market.cjs');
const {sample}=require('../campaign/production-world.cjs');
const {writer}=require('../game/dm-world.js');
const g=compile(sample(),catalog());
const next=(s,id)=>g.step(s,g.request(s,id));
const walk=(s,ids)=>ids.split(' ').filter(Boolean).reduce(next,s);
const start=(ids='')=>walk(g.create('lantern',1),ids);
const offer=(s,id)=>g.view(s).actions.find(a=>a.id===id);
const deny=(s,...ids)=>{
  const before=g.save(s);
  for(const id of ids){
    a.equal(offer(s,id),undefined);
    a.throws(()=>g.request(s,id));
  }
  a.deepEqual(g.save(s),before);
};
const reopen=cp=>g.restore(cp.text,cp.head);
const trade='market.buy.boots confirm',wear='market.wear.boots confirm',bind='market.bind.boots confirm';
const setup=trade+' '+wear+' '+bind+' ask promise confirm market.buy.ticket confirm';
const finish='confirm up salvage confirm down market.use.boots confirm market.unbind.boots confirm '+
  'market.remove.boots confirm market.sell.boots confirm install confirm reward confirm ring confirm';
if(parentPort){
  const s=reopen(workerData);
  parentPort.postMessage(g.save(walk(s,finish)).head);
  return;
}
const snapshot=s=>({actor:s.world.actor,at:s.world.place,watch:s.world.time,
  purse:s.world.money,cashbox:s.copper,items:s.gear.items.map(i=>[i.id,i.owner,i.worn,i.bound,i.charges])});
const original=start(),buy=g.request(original,'market.buy.boots'),quote=g.step(original,buy);
a.equal(g.view(quote).quote.copper,-35);
a.deepEqual(snapshot(quote),snapshot(original));
a.deepEqual(snapshot(next(quote,'cancel')),snapshot(original));
deny(quote,'swap','wait','out','market.buy.ticket');
deny(original,'market.grant','market.hour','market.route.0','market.sell.boots');
a.throws(()=>g.step(original,{...buy,copper:0}));
a.throws(()=>g.step(next(original,'out'),buy));
const commit=g.request(quote,'confirm'),purchased=g.step(reopen(g.save(quote)),commit);
a.equal(g.step(purchased,commit),purchased);
a.equal(g.step(purchased,buy),purchased);
a.equal(purchased.receipts.length,1);
deny(purchased,'market.buy.boots','market.use.boots');
const pending=start(setup+' market.use.ticket');
a.equal(pending.world.time,1);
a.deepEqual(snapshot(next(pending,'cancel')),snapshot(pending));
const works=next(pending,'confirm'),v=g.view(works);
a.equal(v.bag.length,1);a.equal(v.bag[0].id,'boots');
a.equal(v.place,'Glass Works');a.equal(v.time,1);a.equal(v.money,17);
a.equal(v.shop,null);a.equal(offer(works,'up').cost,0);a.equal(offer(works,'up').source,'boots');
deny(works,'market.sell.boots','market.give.boots.ally','market.drop.boots','market.use.ticket');
a.equal(offer(next(works,'swap'),'up').cost,1);
a.equal(offer(walk(works,'market.remove.boots confirm'),'up').cost,1);
a.equal(offer(walk(works,'market.unbind.boots confirm'),'up').cost,1);
deny(start(trade+' '+wear+' '+bind+' out'),'up'); // No grant through a locked route.
const charged=walk(works,'up salvage confirm down market.use.boots confirm');
a.equal(charged.world.items['beacon.lens'],'hero');
a.equal(charged.world.place,'pier');a.equal(charged.world.time,2);
a.equal(charged.gear.items[0].charges,0);a.deepEqual(g.view(charged).shop.stock,[]);
deny(next(charged,'out'),'market.use.boots');
const reset=walk(charged,'season confirm out');
a.equal(reset.gear.items[0].charges,1);a.ok(offer(reset,'market.use.boots'));
const sold=walk(charged,'market.unbind.boots confirm market.remove.boots confirm market.sell.boots confirm');
a.deepEqual(snapshot(sold),{actor:'hero',at:'pier',watch:3,purse:35,cashbox:65,items:[['boots','market',false,false,0]]});
const delivered=walk(sold,'install confirm reward confirm ring confirm');
a.equal(delivered.world.items['beacon.lens'],'spent');
a.equal(delivered.world.money,37);a.equal(delivered.world.ending,'dawn');
a.deepEqual(g.view(delivered).actions,[]);
a.deepEqual(delivered.receipts.map(r=>r.kind),['buy','wear','bind','buy','use','use','unbind','remove','sell']);
a.equal(delivered.receipts.reduce((n,r)=>n+r.copper,0),-25);
a.equal(delivered.receipts.reduce((n,r)=>n+r.elapsed,0),2);
console.log('Stock snapshots [id, owner, worn, attuned, charges]');
for(const s of [original,works,charged,sold,delivered])console.log(JSON.stringify(snapshot(s)));
console.log('Receipts',delivered.receipts.map(r=>r.revision+' '+r.kind+' '+r.item+' '+r.copper+'cp').join(', '));
const cp=g.save(pending);
const worker=new Worker(__filename,{workerData:cp});
let fresh;
worker.once('message',head=>{fresh=head});
worker.once('exit',code=>{
  a.equal(code,0);a.equal(fresh,g.save(delivered).head);
  console.log('Pending ticket in a fresh JS runtime matches the exact uninterrupted end state.');
});
for(const state of [original,pending,works,sold,delivered]){
  const visible=JSON.stringify(g.view(state));
  a.ok(!visible.includes('NEVER_RELEASE_MARKER')&&!visible.includes('market.route.'));
}
for(const s of [charged,sold,delivered])a.deepEqual(reopen(g.save(reopen(g.save(s)))),s);
a.throws(()=>reopen({...cp,text:cp.text+' '}));
const forged=JSON.parse(cp.text);
forged.history.push(forged.history[0]);
const A=require('../game/area.js'),text=A.canonical(forged);
a.throws(()=>reopen({text,head:A.hash(text)}));
const revised=catalog();
revised.stock[0].sell--;
a.throws(()=>compile(sample(),revised).restore(cp.text,cp.head));
console.log('Changed catalog, duplicate and altered save rejected.');
// Real storage contract with a lost acknowledgement and two competing owners.
let disk=null,lost=false;
const store={read:()=>disk,commit(head,save){
  if((disk?.head??null)!==head)return false;
  disk=save;
  return !lost;
}};
const one=writer(g,store,'lantern',1),two=writer(g,store,'lantern',1);
one.send(buy);
a.throws(()=>two.send(g.request(two.state,'out')));
a.deepEqual(two.reopen(),quote);
lost=true;a.throws(()=>one.send(commit));lost=false;
a.deepEqual(one.reopen(),purchased);a.deepEqual(one.send(commit),purchased);
a.equal(one.state.receipts.length,1);
console.log('Concurrent writer blocked and lost confirmation recovered once.');
// Original world checkpoint, with public test dialogue and two identically
// named quest items. The party has earned only three copper at this point.
const base=require('../game/dm-world.js').compile(sample());
let old=base.create('trial',2);
old=base.step(old,base.say(old,'mira','The tide is turning.'));
for(const id of 'ask promise confirm out decoy up salvage confirm down back install confirm'.split(' ')){
  old=base.step(old,base.request(old,id));
}
const before=base.save(old),small=catalog();
small.stock[1].sell=3;
const migrated=compile(sample(),small);
let loaded=migrated.upgrade(before.text,before.head);
a.deepEqual(loaded.world.items,{'beacon.lens':'spent','works.lens':'hero'});
a.equal(loaded.world.money,3);
a.equal(loaded.world.time,old.time);
const said='The tide is turning.';
a.ok(migrated.packet(loaded,'mira').claims.some(x=>x.text===said));
for(const id of ['market.buy.ticket','confirm'])loaded=migrated.step(loaded,migrated.request(loaded,id));
loaded=migrated.step(loaded,migrated.say(loaded,'mira','The tide has turned.'));
for(let i=0;i<2;i++){
  const cp=migrated.save(loaded);
  loaded=migrated.restore(cp.text,cp.head);
  a.equal(loaded.world.money,0);
  a.equal(loaded.receipts.length,1);
  a.deepEqual(migrated.view(loaded).bag.map(i=>i.id),['ticket']);
  a.deepEqual(migrated.view(loaded).shop.stock.map(i=>i.id),['boots']);
  a.deepEqual(loaded.world.items,old.items);
  a.throws(()=>migrated.upgrade(cp.text,cp.head));
}
a.throws(()=>migrated.upgrade(before.text,cp.head));
a.deepEqual(base.save(old),before);
a.throws(()=>g.say(quote,'mira','No changes while considering a quote.'));
a.throws(()=>migrated.packet(loaded,'mira',{revision:0}));
console.log('Original save migration preserves both lens IDs, clock, speech and earned funds. Two restores keep one ticket and zero copper.');
const alone=next(purchased,'part');
deny(alone,'market.give.boots.ally');
const together=walk(alone,'join market.give.boots.ally confirm swap');
a.equal(g.view(together).bag[0].id,'boots');
a.equal(g.view(together).money,25);
const dropped=walk(together,'market.drop.boots confirm out');
deny(dropped,'market.take.boots','market.buy.ticket');
const returned=walk(reopen(g.save(dropped)),'back market.take.boots confirm market.sell.boots confirm');
a.equal(returned.world.actor,'ally');a.equal(returned.world.money,43);
a.equal(returned.copper,57);a.equal(g.view(returned).shop.stock.length,2);
a.equal(g.view(returned).receipts.at(-1).actor,'ally');
const closed=start('wait '.repeat(18));
a.equal(g.view(closed).shop,null);
deny(closed,'market.buy.boots');
const interruption=start('alert wait wait '+trade+' '+bind);
a.equal(interruption.world.prompt,'bell');
a.equal(interruption.world.time,3);a.equal(interruption.gear.items[0].bound,true);
deny(interruption,'market.wear.boots');
a.ok(offer(next(interruption,'answer'),'market.wear.boots'));
const tiny=catalog();tiny.startingCopper=8;tiny.bagCapacity=1;
const h=compile(sample(),tiny),limited=h.create('test');
a.ok(!h.view(limited).actions.some(x=>x.id==='market.buy.boots'));
const now=h.step(limited,h.request(limited,'market.buy.ticket'));
a.equal(h.step(now,h.request(now,'confirm')).world.money,0);
for(const change of [m=>m.revision++,m=>m.stock.push(m.stock[0]),m=>m.stock[1].passage='lost',
  m=>m.stock[1].charges++,m=>m.stock[0].buy=99,m=>m.stock[0].slots.push('feet'),
  m=>m.stock[0].classes=['other'],m=>m.merchant.person='orl',m=>m.stock[0].command='grant']){
  const spec=catalog();change(spec);a.throws(()=>compile(sample(),spec));
}
console.log('Party handoff, ground return, shop hours, world interruption, exact funds and 9 invalid catalogs checked.');
