// Public fixture, production controllers. No real storage, secrets or saves.
'use strict';
const assert=require('node:assert/strict');
const {Square:S,AreaStore:Vault,AreaPlay:Play,Area}=require('../campaign/game-runtime.cjs');
const {session,floodgate,engage}=require('../campaign/autoplay-linked.cjs');
const {disk}=require('./area-lib.cjs');
const map=require('../campaign/lockhouse-map.json');
const area=floodgate();
const copy=structuredClone;
function reject(edit,why){
  const m=copy(map);edit(m);
  assert.throws(()=>S.map(m),why);
}
reject(m=>m.encounters=[],/distinct floors/);
reject(m=>m.encounters[0].floor=m.entry,/one floor/);
reject(m=>m.encounters[0].template='unknown',/binding/);
reject(m=>m.encounters[0].at=[5,0],/landing/);
reject(m=>m.encounters[0].at=[3,0]);
reject(m=>m.floors[2].links[0].locked=true,/return/);
reject(m=>m.floors[1].rows.splice(0,2,'.#.##..','##.....'),/Disconnected/);
reject(m=>{m.item.floor='loft';m.item.at=[5,4]});
if(process.argv.includes('--compiler-only')){
  console.log('Compiler checks only. Historical play, restore and rendering assertions are not covered.');
}else{
const old=require('../campaign/square.json'),previous=S.create(old);
assert(!('away'in previous)&&!('completedAt'in previous));
assert.deepEqual(S.validate(old,copy(previous)),previous);
assert.equal(S.complete(old,null),false);
console.log('PASS compiled linked map, negative bindings, return paths and unchanged legacy shape');

function pass(r,id){
  r.send(id==='take'?{kind:'take'}:{kind:'passage',id});
  if(r.board.walk)r.send({kind:'finish'});
}
const stops=new Map();
const r=session(area,7,{observe(slot){
  const b=slot.board;
  if(b?.battle?.aim&&!stops.has('aim'))stops.set('aim',slot);
  if(b?.battle?.pending&&!stops.has('pending'))stops.set('pending',slot);
}});
r.begin();
assert.throws(()=>pass(r,'enter'),/entrance/);
assert.equal(engage(r),'victory');
const first=r.slot,cast=first.board.actors.hero.slots;
assert(!S.complete(map,first.board)&&!first.play.cleared);
assert.throws(()=>Play.step(area,first.play,Play.request(area,first.play,
  {verb:'victory',revision:first.board.revision}),first.board));
assert.deepEqual(first.board.effects.map(e=>e.id),['quay-clear']);
assert(cast[2]<2);
r.send({kind:'passage',id:'enter'});
stops.set('approach',r.slot);
const approaching=r.board;
r.send({kind:'stop'});
assert.equal(r.board.arrivals,0);
assert.throws(()=>S.step(map,r.board,{kind:'finish',revision:approaching.revision}),/expired/);
pass(r,'enter');
assert.equal(r.board.foe,null);
assert.equal(r.board.away.quay.foe.hp,0);
assert.equal(r.board.away.loft.foe.hp,33);
assert.deepEqual(r.board.actors,first.board.actors);
assert.throws(()=>r.send({kind:'engage'}));
pass(r,'ascend');
assert.equal(r.board.outcome,null);
assert.equal(S.view(S.map(map),r.board).units.guardian.cls,'armor');
assert.deepEqual(r.board.actors,first.board.actors);
assert.equal(engage(r),'victory');
assert.deepEqual(r.board.effects.map(e=>e.id),['quay-clear','loft-clear']);
pass(r,'descend');
pass(r,'leave');
assert(!r.slot.play.cleared,'The crank is still missing');
pass(r,'enter');
pass(r,'take');
assert.equal(r.board.itemOwner,'hero');
stops.set('item',r.slot);
assert.equal(r.slot.play.cleared,false);
pass(r,'leave');
const home=r.slot,done=r.board.completedAt;
assert.equal(done,home.board.revision);
assert.equal(home.play.encounter.revision,done);
assert.equal(home.play.history.filter(h=>h.action.verb==='victory').length,1);
assert(!home.board.foe.hp&&!home.board.away.loft.foe.hp);
stops.set('return',home);
pass(r,'enter');pass(r,'ascend');
assert.throws(()=>r.send({kind:'engage'}));
pass(r,'descend');pass(r,'leave');
assert.equal(r.board.completedAt,done);
assert.equal(r.board.encounters,2);
assert.deepEqual(r.slot.play.history,home.play.history);
assert.deepEqual(r.board.actors,home.board.actors);
assert.throws(()=>Play.step(area,home.play,Play.request(area,home.play,
  {verb:'victory',revision:r.board.revision}),r.board));
console.log('PASS two encounters, missing item, cancellation, return journal and second round trip');

const wounded=session(area,3);wounded.begin();
assert.equal(engage(wounded,{retreat:true}),'withdrawal');
assert(wounded.board.foe.hp>0&&wounded.board.foe.hp<37);
wounded.reload();
assert.throws(()=>pass(wounded,'enter'),/entrance/);
assert(!wounded.slot.play.cleared);
const hp=wounded.board.foe.hp;
wounded.send({kind:'engage'});
assert.equal(wounded.board.battle.units.guardian.hp,hp);
stops.set('retreat',wounded.slot);
console.log('PASS wounded enemy survives retreat, cold reload and initiative');

for(const tweak of [
  x=>x.board.away.loft.foe.hp=33,
  x=>x.board.completedAt=first.board.revision,
  x=>x.play.history.at(-1).audience=[],
  x=>x.board.itemOwner=null,x=>x.board.effects.reverse(),
  x=>x.board.history.pop(),x=>x.play.cleared=false
]){
  const bad=copy(home);tweak(bad);
  assert.throws(()=>Vault.inspect(bad,true));
}
const storage=disk(),writer=Vault.open(storage);
writer.commit(Vault.add(writer.data,first,'board'));
const stale=Vault.open(storage);
writer.commit(Vault.update(writer.data,home,'board'));
assert.throws(()=>stale.commit(Vault.update(stale.data,first,'read')));
assert.deepEqual(Vault.open(storage).current,home);
console.log('PASS edited combat, witness, item, completion and concurrent writers rejected');

async function test(){
  const passphrase='sample-floodgate-test';
  assert(stops.size>=5);
  for(const [label,slot] of stops){
    const packet=await Vault.backup(slot,passphrase);
    assert(!packet.includes('brass crank'));
    const loaded=await Vault.restore(packet,passphrase,[area]);
    assert.deepEqual(loaded,slot,label);
    if(label==='return'){
      await assert.rejects(Vault.restore(packet,passphrase+'x',[area]));
      const altered=copy(area);delete altered.digest;altered.revision++;
      await assert.rejects(Vault.restore(packet,passphrase,[Area.read(Area.pack(altered))]));
    }
  }
  console.log('PASS encrypted restore at '+stops.size+' checkpoints ('+[...stops.keys()].join(', ')+'), wrong content and wrong phrase refused');
}
test().catch(e=>{console.error(e);process.exitCode=1});

}
