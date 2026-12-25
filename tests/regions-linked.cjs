// Public composite only. Both banks deliberately reuse the same local IDs,
// keeper name and item names. No save path, private campaign or device.
'use strict';
const assert=require('node:assert/strict');
const {Area:A}=require('./area-lib.cjs');
const {compose}=require('../campaign/regions.cjs');
const {journey}=require('../campaign/autoplay-linked.cjs');
const {gate,bank,spec,raw,area,map,flood}=require('./regions-linked-fixture.cjs');
assert.equal(raw,compose(spec,{bank,gate}));
assert.equal(area.encounter.at,'gate.quay');
assert.equal(area.encounter.victoryFact,'gate.power-restored');
assert.deepEqual(map,flood.encounter.map);
assert.deepEqual(area.guidance,flood.guidance.map(h=>({...h,at:'gate.'+h.at,
  needs:h.needs.map(id=>'gate.'+id),...(h.holding&&{holding:'gate.'+h.holding}),
  ...(h.attempted&&{attempted:'gate.'+h.attempted})})));
const rules=area.people.find(n=>n.id==='gate.ivo').reactions;
assert.deepEqual(rules,flood.people[0].reactions.map(r=>({...r,
  ...(r.shown&&{shown:'gate.'+r.shown}),...(r.ending&&{ending:'gate.'+r.ending})})));
assert.throws(()=>compose(spec,{gate,bank:gate}));
const {digest,...other}=A.read(bank);
other.guidance=Array.from({length:32},()=>({at:'quay',text:'Board the punt.',needs:[]}));
assert.throws(()=>compose(spec,{gate,bank:A.pack(other)}),/Invalid guidance/);
other.guidance.length=1;
const guided=A.read(compose(spec,{gate,bank:A.pack(other)}));
assert.equal(guided.guidance.length,1+flood.guidance.length);
assert.equal(guided.guidance[0].at,'bank.quay');
console.log('PASS isolated IDs, original dialogue and rule order, scoped hints, one board and the combined guidance limit');

if(process.argv.includes('--compiler-only')){
  console.log('Compiler checks only. Historical play, restore and rendering assertions are not covered.');
}else{
const {AreaStore:V,AreaPlay:P,Square:S,disk}=require('./area-lib.cjs');
const seed=5,db=disk();
let vault=V.open(db);
vault.commit(V.add(vault.data,{area,board:null,draft:'',play:P.create(area,{seed,rng:2,play:'a'.repeat(24)})}));
const state=()=>vault.current.play;
const view=()=>P.view(area,state());
const send=(verb,id)=>vault.send(P.request(area,state(),typeof verb==='string'?{verb,...(id&&{id})}:verb));
const say=text=>send({verb:'consult',text});
const reload=()=>{
  const old=vault.current;
  vault=V.open(db);
  assert.deepEqual(vault.current,old);
  V.inspect(vault.current,true);
};
const cross=()=>send('go','link.1');
const finishes=()=>P.options(area,state()).filter(o=>o.verb==='finish').map(o=>o.id);
assert.equal(view().hint,undefined);
assert.throws(cross);
send('talk','bank.ivo');
send('check','bank.survey');send('confirm');
assert.equal(state().rolls[0].success,false);
send('take','bank.key');send('show','bank.show-key');
say('I promise Ivo to mend the punt.');send('confirm');
send('group');cross();reload();
assert.deepEqual(state().at,{hero:'gate.quay',ally:'gate.quay'});
assert.deepEqual(finishes(),[]);
assert.equal(view().hint,'Talk to Ivo or enter the lockhouse.');
assert(!P.options(area,state()).some(o=>o.verb==='show'));
assert.throws(()=>send('show','gate.show-key'));
assert.match(say('What did I promise Ivo?').line,/no matching exchange/);
const talk=()=>send('talk','gate.ivo').line;
assert.match(talk(),/Help me get this gate/);
assert.match(view().hint,/winch loft/);
say('I promise Ivo I will return.');send('confirm');
assert.match(talk(),/hold the plank/);
cross();assert.equal(view().hint,undefined);
assert.match(say('What did I promise Ivo?').line,/mend the punt/);
assert.deepEqual(finishes(),['bank.spillway']);
cross();reload();
assert.match(say('What did I promise Ivo?').line,/I promise Ivo I will return/);
assert.match(talk(),/hold the plank/);
send('switch');
assert.equal(view().hint,'Talk to Ivo or enter the lockhouse.');
assert.match(say('What did I promise Ivo?').line,/no matching exchange/);
assert.match(talk(),/Help me get this gate/);
send('take','gate.key');assert.match(view().hint,/Show Ivo the old key/);
send('show','gate.show-key');assert.match(talk(),/I trust you/);
assert.deepEqual(state().owners,{'bank.key':'hero','gate.key':'ally'});
assert.deepEqual(state().memory.map(m=>[m.by,m.to]),[['hero','bank.ivo'],['hero','gate.ivo']]);
send('switch');reload();
console.log('PASS three group crossings, independent local promises and keys, personal trust and cold recovery');

// Reuse only the tactical commands. The composite validates, executes and
// saves every move itself, including the tiered victory claim.
let tape;
journey(seed,{observe(slot,action){if(action.kind==='return')tape=slot.board.history}});
assert(tape?.length);
vault.commit(V.update(vault.data,{...vault.current,board:S.create(map,seed,'wizard')},'board'));
for(const command of tape){
  const slot=vault.current,next=S.step(map,slot.board,command);
  vault.commit(V.update(vault.data,V.advanceBoard(slot,next),'board'));
  if(!S.complete(map,next))assert(!state().cleared&&!finishes().length);
}
vault.commit({...vault.data,mode:'read'});
reload();
assert.deepEqual(vault.current.board.effects.map(e=>[e.floor,e.outcome]),[['quay','victory'],['loft','victory']]);
assert(vault.current.board.itemOwner);
assert.equal(state().history.filter(h=>h.action.verb==='victory').length,1);
assert(state().known.hero.includes('gate.power-restored')&&state().known.hero.includes('bank.bypass'));
assert.deepEqual(finishes(),['gate.market','gate.orchard']);
assert.throws(()=>send('finish','gate.spillway'));
assert.match(talk(),/kept your word/);
send('switch');
assert.match(talk(),/The crank fits/);
assert.match(view().hint,/spillway/);
assert.deepEqual(finishes(),['gate.market','gate.orchard','gate.spillway']);
send('finish','gate.spillway');reload();send('confirm');
assert.equal(state().ending,'gate.spillway');
assert.match(view().outcome,/kitchen chair/);
assert.match(talk(),/father thirty years/);
reload();
assert.equal(V.fork(vault.current).play.ending,'gate.spillway');
console.log('PASS '+tape.length+' genuine board commands, two victories and crank, one verified return, actor-specific alternative and restored ending');

}
