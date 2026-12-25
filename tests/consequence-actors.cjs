'use strict';
const assert = require('node:assert/strict');
const {compile} = require('../campaign/consequences/actors.cjs');
const npc = {place:'hall',status:'neutral'};
const core = require('../campaign/consequences/core.cjs').compile({
  actors:{guard:npc,friend:{...npc,status:'friendly'},child:npc,scout:npc,
    remote:{...npc,place:'yard'},speaker:npc},
  facts:{threat:false,theft:false},relations:{trust:0,reward:0}
});
const party = [{id:'hero'},{id:'ally'}];
const guard = {
  name:'Guard',goal:'defend',witnessFact:'threat',
  combat:{hp:6,ac:12,attack:2,die:4,bonus:0},
  challenger:{hp:4,ac:12,attack:2,die:4,bonus:0},
  dialogue:[{id:'warn',label:'Threaten',text:'Stand back!',threat:true}],
  onDefeat:[{relation:'reward',add:1}]
};
const profiles = {
  guard,friend:{name:'Friend',allies:['guard']},child:{name:'Child',goal:'survive',fear:2},
  scout:{name:'Scout',fear:2},remote:{name:'Remote',allies:['guard']},
  speaker:{name:'Speaker',relation:'trust',fallback:'We met.',dialogue:[
    {id:'hi',label:'Introduce',text:'Welcome.',effects:[{relation:'trust',add:1}],
      check:{dc:12,bonus:1,failureText:'Leave.',failureEffects:[{relation:'trust',add:-1}]}},
    {id:'news',when:{relation:'trust',gte:1},label:'Ask',text:'News.'}
  ]}
};
let actors = compile(core,profiles);
const fresh = core.create();
const list = (s,at='hall') => actors.options(s,at,party).map(o => o.id);
function act(s,id,...draws) {
  const command = 'npc:'+id;
  const {effects,text,seconds} = actors.resolve(s,'hall',party,command,(n,why)=>{
    assert.equal(why,command);
    return draws.shift();
  });
  assert.equal(draws.length,0);
  const op = {id:'op'+Object.keys(s.receipts).length,effects,seconds};
  const next = core.apply(s,op);
  assert.deepEqual(core.apply(next,op),next);
  actors.validate(next);
  return [core.restore(JSON.parse(JSON.stringify(next))),text];
}
const [good] = act(fresh,'speaker:say:hi',11);
assert.deepEqual(list(good),['npc:guard:say:warn','npc:speaker:say:news']);
assert.deepEqual(list(good,'yard'),[]);
const [heard] = act(good,'speaker:say:news');
assert.equal(act(heard,'speaker:fallback')[1],'We met.');
const [bad,answer] = act(fresh,'speaker:say:hi',10);
assert.equal(answer,'Leave.');
assert(!actors.available(bad,'speaker'));
const [fight] = act(good,'guard:say:warn');
assert.deepEqual(list(fight),['npc:guard:attack','npc:guard:attack:ally','npc:guard:escape']);
assert.equal(core.project(fight,'friend').facts.threat,true);
assert.deepEqual(core.project(fight,'remote').facts,{});
assert.deepEqual(core.project(fight).facts,{});
assert.equal(fight.actors.scout.status,'surrendered');
assert.equal(fight.actors.child.status,'fled');
assert.equal(fight.actors.friend.status,'helping');
for (const id of ['guard:win','speaker:say:news']) assert.throws(()=>act(fight,id),/Unavailable/);
const [wounded] = act(fight,'guard:attack',12,2,1,14,2);
assert.equal(wounded.actors.guard.hp,4);
assert.equal(wounded.actors.child.wounds.hero,2);
const [out] = act(wounded,'guard:escape');
assert.equal(out.actors.friend.status,'friendly');
assert.equal(out.actors.guard.status,'hostile');
assert(list(out).includes('npc:speaker:say:news'));
const [back] = act(out,'guard:engage');
const [ko] = act(back,'guard:attack',1,15,2);
assert(!actors.locked(ko));
const [rescue] = act(ko,'guard:engage');
assert(!list(rescue).includes('npc:guard:attack'));
const [win] = act(rescue,'guard:attack:ally',20,2,2);
assert.equal(win.relations.reward,1);
assert.equal(win.actors.guard.status,'defeated');
assert.deepEqual(list(win),['npc:speaker:say:news']);
actors = compile(core,{...profiles,guard:{...guard,fear:1}});
const [surrender] = act(fight,'guard:attack',13,3);
assert.equal(surrender.actors.guard.status,'surrendered');
assert.equal(surrender.relations.reward,0);
assert.deepEqual(list(surrender),['npc:speaker:say:news']);
actors = compile(core,{...profiles,guard:{...guard,attackable:true,offenses:['theft']}});
assert.throws(()=>actors.incident(fresh,'yard','guard','theft'),/Unavailable witness/);
assert.throws(()=>actors.incident(fresh,'hall','guard','threat'),/Unknown/);
const offense = actors.incident(fresh,'hall','guard','theft');
const caught = core.apply(fresh,{id:'caught',effects:offense.effects});
assert(actors.locked(caught));
assert.equal(core.project(caught,'guard').facts.theft,true);
assert.deepEqual(core.project(caught,'remote').facts,{});
const [direct,report] = act(fresh,'guard:attack',1,2,17,3);
assert.match(report,/hero · 1 \+ 2 = 3 · miss. Guard · 2\/17 \+ 2 = 19 · hit · 3 damage/);
assert(!report.includes('HP'));
assert(actors.locked(direct));
const [instant] = act(fresh,'guard:attack',20,3,4);
assert.equal(instant.actors.friend.status,'friendly');
assert.equal(instant.actors.guard.status,'defeated');
console.log('2.1–2.3 passed · witnesses, dialogue, interruption, injuries, retreat, knockout, victory, surrender, direct attack, offense');
