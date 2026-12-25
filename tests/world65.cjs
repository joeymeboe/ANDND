'use strict';
const assert=require('node:assert/strict');
const W=require('../game/expedition65/world.js'),pack=require('../game/expedition65/data.js');
const {verify}=require('../campaign/compiler64/expedition/index.cjs');
const opts={handlers:['keg','tools','forge','supply','camp','patrol','table','construct','hoard','vein','dies'],
 gates:['unlocked','drained'],required:{den:['vault','patrol'],powder:['back','keg','sluice'],cistern:['basin','tunnel'],
 smith:['rise','forge','construct','alcove','deep'],lab:['table','hall'],trove:['hoard','shaft','vein']}};
const report=verify(pack,opts);
for(const mutate of [p=>p.areas.smith.positions.splice(10),p=>p.areas.den.props.pop(),
 p=>p.areas.powder.props.find(x=>x.id==='back').gate='drained',p=>p.components.brews.base='fake']){
 const bad=structuredClone(pack);mutate(bad);assert.throws(()=>verify(bad,opts));
}
const has=(s,id)=>W.view(s).actions.some(a=>a.id===id);
function run(s,commands){
 for(const id of commands.split(' ')){
   assert(has(s,id),'unavailable '+id+' in '+s.area+' '+s.mode);
   s=W.act(s,id);
 }
 return s;
}
function roundTrip(s){assert.deepEqual(W.restore(JSON.stringify(W.save(s))),s)}
const a=W.start(),copy=structuredClone(a);
assert.equal(a.actors.filter(x=>x.carriesKey).length,1);
assert.throws(()=>W.act(a,'go:vault'));assert.deepEqual(a,copy);
const approach=run(a,'sneak');
assert.deepEqual(a,copy);assert(!has(approach,'go:vault'));
for(const [choice,method] of [['knock:ally','Knock'],['force:hero','strength'],['pick:hero','lockpicking']]){
 const open=run(approach,choice);assert.equal(open.flags.method,method);
 const beyond=run(open,'go:vault');
 assert.equal(beyond.survivors.den.length,a.actors.length-2);assert.equal(beyond.area,'powder');
 roundTrip(beyond);
}
const drop=run(W.start({seed:3}),'charge fireball:goblin1 end walk:4:6 recover-key');
assert(drop.flags.key&&!drop.keyDrop);assert(!has(drop,'recover-key'));roundTrip(drop);
const den=run(W.start({seed:3}),'charge fireball:goblin1 end bow:goblin2 bow:goblin2 surge bow:goblin2 bow:goblin2 end fireball:goblin6 key');
assert.equal(den.flags.method,'key');assert(den.actors.every(a=>a.rifle===false));
const torch=run(den,'rest torch go:vault');assert(torch.flags.burnt&&!torch.torch);roundTrip(torch);
const fight=run(approach,'pick:hero go:vault');
assert(run(fight,'bolt:goblin1').flags.burnt);
const powder=run(fight,'missile:goblin1 end attack:goblin2');
assert(powder.flags.powder&&!powder.flags.burnt);
assert.equal(run(powder,'go:back').mode,'combat');
const rest=run(powder,'short die:ally arcane:ally:1');
assert.equal(rest.actors[1].hitDice,4);assert.equal(rest.actors[1].slots[1],4);
assert.equal(rest.clock,powder.clock+3600);roundTrip(rest);
assert.equal(run(rest,'rest').actors[1].hitDice,5);
let safe=powder;
for(let i=0;i<30&&!safe.flags.trap;i++)safe=run(safe,'search:keg');
for(let i=0;i<30&&!safe.flags.disarmed;i++)safe=run(safe,'disarm:keg');
assert(safe.flags.disarmed);const moved=run(safe,'move:keg');
assert.equal(moved.rng,safe.rng);assert(run(moved,'torch').flags.burnt);
let hot=powder;
for(let i=0;i<100&&!hot.flags.burnt;i++)hot=run(hot,'move:keg');
assert(hot.flags.burnt);roundTrip(hot);
const pool=run(powder,'rest go:sluice salvage');
assert(!has(pool,'go:basin'));assert(!run(pool,'fill:5 place:5').flags.drained);
for(const sequence of ['fill:5 pour:5 empty:3 pour:5 fill:5 pour:5','fill:3 pour:3 fill:3 pour:3 empty:5 pour:3 fill:3 pour:3']){
 const solved=run(pool,sequence+' place:5');assert(solved.flags.drained);assert.equal(solved.water[0],4);roundTrip(solved);
}
const smith=run(pool,'fill:5 pour:5 empty:3 pour:5 fill:5 pour:5 place:5 go:basin');
for(const id of ['disturb','reach','signal']){
 const b=run(smith,id);assert.equal(b.mode,'combat');
 assert(b.actors.length>=8&&b.actors.length<=13);roundTrip(b);
}
const lab=run(smith,'go:alcove search:table drink:hero');
assert.equal(lab.potions,11);roundTrip(lab);
assert.equal(run(lab,'rest rest').actors[0].conditions.length,0);
// Complete level-five run. No injected items, HP, flags or rolls.
const commands='sneak pick:hero go:vault missile:goblin1 end attack:goblin2 rest go:sluice salvage fill:5 pour:5 empty:3 pour:5 fill:5 pour:5 place:5 go:basin go:alcove search:table go:hall go:rise go:basin signal fireball:tool1 end bow:armor bow:armor surge bow:armor bow:armor end fireball:tool5 end wind attack:tool1 attack:tool1 end missile:armor end attack:tool1 attack:tool2 end missile:tool2 end attack:tool3 attack:tool3 end missile:tool4 end attack:tool4 rest plans build:rifle:hero build:blunderbuss:ally go:deep open end surge end fireball:mage end bow:mage bow:mage end fireball:mage take finish';
const end=run(W.start({seed:4}),commands);
assert.equal(end.visited.length,6);assert.equal(end.mode,'complete');assert(end.flags.treasure);
assert(end.actors[0].rifle&&end.actors[1].blunderbuss);assert.equal(end.parts,0);
roundTrip(end);
for(const changes of [{expected:''},{revision:'old'},{commands:['bogus']},{seed:77}])
 assert.throws(()=>W.restore({...W.save(end),...changes}));
console.log(JSON.stringify({...report,commands:end.commands.length,visited:end.visited,ending:end.mode}));
