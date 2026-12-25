'use strict';
// Compare public G&G decisions, after reaching each boundary through the original writer.
// No save editing. Preserve party HP and next draw, compare changes to resources.
const assert=require('node:assert/strict');
const original=require('../game/expedition65/world.js');
const {create}=require('../game/pack-adventure66.js');
const {verify,sha}=require('../campaign/compiler64/verify.cjs');
const fs=require('node:fs');
const readers={};
for(const name of ['vault','powder','cistern','reed']){
  const pack=verify(require('./fixtures/gameplay67/'+name+'.json'));
  const file=name==='reed'?'./fixtures/gameplay67/reed.notes':'../game/expedition65/world.js';
  assert.equal(pack.sources[0].sha256,sha(fs.readFileSync(require.resolve(file))));
  readers[name]=create(pack);
}
const ids=(r,s)=>r.view(s).actions.map(a=>a.id);
const path=(s,str)=>str.split(' ').reduce(original.act,s);
const oldVault=seed=>path(original.start({seed}),'sneak');
const powder=path(oldVault(1),'pick:hero go:vault missile:goblin1 end attack:goblin2');
const cistern=path(powder,'rest go:sluice');
const map={
  vault:id=>id==='goal'?'go:vault':id.replace('-',':'),
  powder:id=>id==='goal'?'go:sluice':id==='torch'?id:id.split('-')[0]+':keg',
  cistern:id=>id==='goal'?'go:basin':id.replace('wrong','place').replace('-',':')
};
const scope={
  vault:/^(key|go:vault|(pick|force|knock):(hero|ally))$/,
  powder:/^(torch|go:sluice|(search|move|disarm):keg)$/,
  cistern:/^(go:basin|salvage|(fill|pour|empty|place):[35])$/
};
const checks=s=>s.log.filter(x=>/ (check|save) d20 /.test(x));
let steps=0,menus=0;
function compare(name,old,commands){
  const r=readers[name],start=old;
  let s=r.start({seed:old.rng,party:old.actors.slice(0,2)});
  if(name==='vault')s=r.act(s,old.flags.key?'recover':'approach');
  function menu(){
    // Original exposes both actors in one menu. Check the union of the two playable leads.
    const raw=ids(r,s);
    if(name==='vault')raw.push(...ids(r,r.act(s,'switch:'+(s.active==='hero'?'ally':'hero'))));
    const choices=[...new Set(raw.filter(x=>!x.includes(':')))];
    const mapped=choices.map(map[name]);
    assert.deepEqual(mapped.sort(),ids(original,old).filter(x=>scope[name].test(x)).sort(),name+' after '+s.commands);
    menus++;
    return choices;
  }
  for(const requested of commands.split(' ')){
    const choices=menu();
    if(requested.endsWith(':ally'))s=r.act(s,'switch:ally');
    const id=choices.find(id=>map[name](id)===requested);
    assert(id,'Missing '+requested);
    const before=old,clock=s.clock;
    old=original.act(old,requested);
    s=r.act(s,id);
    const approach=original.view(before).actions.find(a=>a.id===requested).path;
    assert.equal(old.clock-before.clock-(approach?approach.length-1:0),6,requested);
    assert.equal(s.clock-clock,6,requested);
    assert.deepEqual(checks(s),checks(old).slice(checks(start).length));
    const facts=s.world.facts;
    if(name==='vault'){
      assert.equal(facts.method,old.flags.method??'');
      assert.equal(facts.unlocked,!!old.flags.unlocked);
      assert.equal(facts.alert,old.mode==='combat');
      assert.equal(s.actors[1].slots[2],old.actors[1].slots[2]);
    }else if(name==='powder'){
      for(const key of ['trap','disarmed','burnt'])assert.equal(facts[key],!!old.flags[key]);
      assert.equal(facts.shifted,old.shifted.includes('keg'));
      assert.equal(s.actors[0].ammo,old.actors[0].ammo-start.actors[0].ammo);
      assert.deepEqual(s.actors.map(a=>a.hp),old.actors.map(a=>a.hp));
      if(requested==='move:keg'&&!before.flags.disarmed){
        const roll=old.log.findLast(x=>x.startsWith('Striker')).split(' · ')[1];
        assert(s.log.findLast(x=>x.startsWith('d10 ')).startsWith(roll+' →'));
      }
      if(facts.burnt)assert(old.log.find(x=>x.includes('8d6')).includes(s.log.find(x=>x.includes('8d6'))));
      else assert.equal(s.rng,old.rng);
    }else{
      assert.deepEqual([facts.five,facts.three],old.water);
      assert.equal(facts.jugs,!!old.flags.jugs);
      assert.equal(facts.parts,old.parts);
      assert.equal(facts.drained,!!old.flags.drained);
    }
    steps++;
  }
  if(!s.world.facts.alert&&!s.world.facts.burnt)menu();
  assert.deepEqual(r.restore(JSON.stringify(r.save(s))),s);
  return s;
}
for(const command of ['pick:hero','force:hero','knock:ally','force:ally','pick:ally']){
  assert.equal(compare('vault',oldVault(1),command).world.facts.unlocked,command!=='force:ally');
}
assert(!compare('vault',oldVault(9),'pick:hero').world.facts.unlocked);
const key=path(original.start({seed:3}),'charge fireball:goblin1 end bow:goblin2 bow:goblin2 surge bow:goblin2 bow:goblin2 end fireball:goblin6');
assert.equal(compare('vault',key,'key').world.facts.method,'key');
const quiet=compare('vault',key,'knock:ally').world.facts;
assert(quiet.noise&&!quiet.alert&&quiet.method==='Knock');
assert(!compare('powder',powder,'search:keg search:keg move:keg disarm:keg').world.facts.disarmed);
const safe='search:keg search:keg disarm:keg move:keg move:keg';
assert(compare('powder',powder,safe+' torch').world.facts.burnt);
let hot=powder;
while(!hot.flags.burnt&&hot.commands.length-powder.commands.length<100)hot=original.act(hot,'move:keg');
assert(compare('powder',powder,hot.commands.slice(powder.commands.length).join(' ')).world.facts.burnt);
assert(!compare('cistern',cistern,'salvage fill:5 place:5').world.facts.drained);
for(const solution of ['fill:5 pour:5 empty:3 pour:5 fill:5 pour:5','fill:3 pour:3 fill:3 pour:3 empty:5 pour:3 fill:3 pour:3']){
  const s=compare('cistern',cistern,'salvage '+solution+' place:5');
  assert(s.world.facts.drained);
  assert(readers.cistern.view(readers.cistern.act(s,'goal')).complete);
}
console.log('3.1 · 8 vault, 3 powder, 3 cistern traces |',steps,'decisions,',menus,'menu comparisons');
const r=readers.reed;
const start=r.start();
assert.throws(()=>r.act(start,'ferryman'),/Unavailable/);
const clue=r.act(start,'ledger');
assert(clue.world.knowledge.player.signal);
const talked=r.act(r.restore(r.save(clue)),'ferryman');
assert(talked.world.knowledge.ferryman.signal);
assert.throws(()=>r.act(talked,'ferryman'),/Unavailable/);
assert.deepEqual(r.view(talked).inventory,['Copper whistle']);
const bound=r.act(r.act(talked,'loop'),'bind');
assert.deepEqual(r.view(bound).inventory,['Copper whistle']);
assert.throws(()=>r.act(r.act(r.act(start,'loop'),'bind'),'call'),/Unavailable/);
for(const [s,action,ending] of [[bound,'call','rescue'],[talked,'cross','shelter']]){
  const result=r.act(r.act(s,action),'goal');
  assert.equal(result.world.facts.ending,ending);
  assert(r.view(result).complete);
  assert.deepEqual(r.restore(r.save(result)),result);
}
console.log('3.2 · Reed Crossing | prior clue, one whistle, consumed loop, rescue and shelter');
