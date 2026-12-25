'use strict';
// Synthetic roster only. The browser test separately exercises the client
// editor. The host requires a fixture award for each Mystic advance.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const combat=require('../game/expedition65/combat.js'),mine=require('../game/expedition65/world.js');
const {create}=require('../game/pack-adventure66.js'),party=require('../game/party73.js');
const {verify}=require('../campaign/compiler64/verify.cjs');
const awards=require('../campaign/dm-house-awards43.cjs');
const control=create(verify(require('../campaign/compiler64/control.json')));
const report={};
function build(first='mystic',second='pugilist',values={},start=5,discipline=null){
 const fixture={...C,growth:{...C.growth,apply(a,step){
   return C.growth.apply(a,step,{level:a.level,queue:[{level:step.level,actor:a.id,cause:'fixture'}]});
 }}};
 Object.assign(globalThis,{Characters:fixture,Combat65:combat,OptionalRules:require('../game/optional-rules.js')});
 const d=K.defaults(first);
 if(discipline){d.picks['mystic-order']=['exorcist'];d.picks['mystic-disciplines']=[discipline]}
 try{return party.profiles({...K.adjust(d),ally:K.defaults(second)},{v:1,values},{},start)}
 finally{for(const k of ['Characters','Combat65','OptionalRules'])delete globalThis[k]}
}
function driver(reader,roster,seed=1){
 let s=reader.start({seed,party:roster});
 return {get s(){return s},get options(){return reader.view(s).actions},
   act(...ids){
     for(const id of ids){
       assert(this.options.some(a=>a.id===id),'missing '+id+' for '+s.active+' in '+s.mode);
       s=reader.act(s,id);
       assert.deepEqual(reader.restore(JSON.stringify(reader.save(s))),s);
     }
     return this;
   }};
}
const roster=build(),[m,p]=roster;
assert.equal(m.resources.psi,27);assert.equal(p.resources.moxie,3);
assert.equal(p.primary.die,8);assert(!p.focus);assert.deepEqual(m.slots,{});
assert.equal(m.sheet.advances.length,4);
assert.deepEqual(build('mystic','pugilist',{triplePsi:true,tripleMoxie:true}).map(a=>a.resources.psi||a.resources.moxie),[81,9]);
assert.throws(()=>build('mystic','pugilist',{quickAttune:true}));
const sample=driver(control,roster).act('keeper','key');
assert(control.view(sample.s).inventory.includes('Brass key'));
assert.throws(()=>control.act(sample.s,'key'));
assert.throws(()=>control.act(sample.s,'give:hero-spear'));
sample.act('equip:hero-crossbow');
assert.equal(sample.s.actors[0].primary.id,'crossbow');
assert.throws(()=>control.act(sample.s,'give:hero-bolts'));
sample.act('equip:hero-spear','give:hero-crossbow');
assert.equal(sample.s.actors[1].sheet.inventory.find(i=>i.type==='crossbow').owner,'ally');
assert.throws(()=>control.act(sample.s,'equip:hero-crossbow'));
report.inventory={pickup:true,equip:true,transfer:true,refusedRepeatedOrEquipped:true};
const battle=driver(control,roster).act('keeper','key','hatch','rat');
assert.equal(battle.s.mode,'combat');
if(battle.s.active!=='hero')battle.act('end');
assert(!battle.options.some(x=>x.id==='burst:foe'||x.id==='psi:blast:6:foe'));
assert.throws(()=>control.act(battle.s,'rest:long'));
battle.act('psi:blast:2:foe');
assert.equal(battle.s.mode,'explore');assert.equal(battle.s.actors[0].resources.psi,25);
assert(battle.s.log.some(x=>x.includes('brass key'))&&battle.s.log.some(x=>x.includes('psychic')));
const bad=control.save(battle.s);bad.expected=bad.expected.replace('"psi":25','"psi":26');
assert.throws(()=>control.restore(bad),/diverged/);
battle.act('rest:short');assert.equal(battle.s.actors[0].resources.psi,25);
battle.act('rest:long');assert.equal(battle.s.actors[0].resources.psi,27);
assert.throws(()=>control.act(battle.s,'rest:long'));
report.mystic={spent:2,restored:27,shortRestKeptDebt:true,wrongBalanceRejected:true,combinedLog:true};
const pug=driver(control,build('pugilist','mystic')).act('keeper','key','hatch','rat');
if(pug.s.active!=='hero')pug.act('end');
pug.act('brace');assert(pug.s.actors[0].tempHp>0);assert.equal(pug.s.actors[0].resources.moxie,2);
assert.throws(()=>control.act(pug.s,'brace'));
pug.act('attack:foe');assert.equal(pug.s.mode,'explore');
pug.act('rest:short');assert.equal(pug.s.actors[0].resources.moxie,3);
report.pugilist={spent:1,restored:3,temporaryHp:true};
const spell=driver(control,build('wizard','fighter')).act('keeper','key','hatch','rat');
if(spell.s.active!=='hero')spell.act('end');
assert(!spell.options.some(a=>a.id==='fireball:foe'));
const cold=control.act(spell.s,'ray-of-frost:foe');
assert.deepEqual(control.restore(control.save(cold)),cold);
assert.deepEqual(cold.actors[0].slots,spell.s.actors[0].slots);
assert(cold.log.some(v=>v.includes('Ray Of Frost')));
spell.act('missile:foe');assert.equal(spell.s.actors[0].slots[1],3);assert.equal(spell.s.mode,'explore');
spell.act('rest:long');assert.equal(spell.s.actors[0].slots[1],4);
report.wizard={spell:'magic-missile',cantrip:'ray-of-frost',spent:1,restored:4,unpreparedDenied:true};
const g=driver(mine,roster,40).act('charge');
assert.equal(g.s.mode,'combat');
for(let i=0;i<4&&g.s.active!=='hero';i++)g.act('end');
const use=g.options.find(a=>a.id.startsWith('psi:blast:1:'));
assert(use);g.act(use.id);assert.equal(g.s.actors[0].resources.psi,26);
report.mine={commands:g.s.commands.length,spent:1,replay:true};
// Authored milestones are supported by the House. Neither level-five pack
// declares one. Exercise only the existing award authority with synthetic data.
const spec={milestones:[{when:'arrive',at:'landing',prior:['route'],proof:'arrived',level:2}]};
const transition={phase:'commit',when:'arrive',at:'landing',proof:'arrived',actor:'hero',facts:['route'],
 roster:Object.fromEntries(['hero','ally'].map(id=>[id,{place:'landing',bound:false,status:'alive'}])),
 blocked:false,crossed:true,returnClear:true};
const ledger=awards.initial();assert.equal(awards.qualify(spec,ledger,transition).length,2);
assert.deepEqual(awards.qualify(spec,ledger,transition),[]);
for(const [i,id]of ['hero','ally'].entries()){
 const a=K.actor(K.defaults(roster[i].cls),id),step=roster[i].sheet.advances[0];
 const next=C.growth.apply(a,step,ledger.members[id]);
 assert.equal(next.level,2);assert.equal(awards.accept(ledger,id,step)[0].level,2);
 assert.throws(()=>awards.accept(ledger,id,step));assert.throws(()=>C.growth.apply(next,step,ledger.members[id]));
}
// An authored, independently pinned milestone in a disposable imported pack.
// Its successful encounter grants the level, while entry and failed commands do not.
const {pin,sha}=require('../campaign/compiler64/verify.cjs');
const study=structuredClone(require('../campaign/compiler64/control.json'));
study.sources.push({id:'study',sha256:sha('Defeat the rat to earn level 5.')});
study.milestones=[{after:'rat',source:'study:1',level:5}];study.revision=pin(study);
const school=create(verify(study)),students=build('mystic','pugilist',{},4);
const award=driver(school,students).act('keeper','key','hatch','rat');
assert.equal(award.s.actors[0].level,4);
if(award.s.active!=='hero')award.act('end');
award.act('psi:blast:1:foe');
assert.deepEqual(award.s.actors.map(a=>a.level),[5,5]);
assert.equal(award.s.actors[0].resources.psi,26);
assert.equal(award.s.actors[1].primary.die,8);
assert.throws(()=>school.act(award.s,'rat'));
award.act('back','hatch');assert.deepEqual(award.s.awards,['rat']);
assert.equal(award.s.log.filter(x=>x.endsWith('reached level 5.')).length,2);
assert.throws(()=>verify({...study,milestones:[{after:'unknown',source:'study:1',level:5}]}),/milestone/);
report.progression={nativeFixture:true,importedEarned:[4,5],duplicateDenied:true,spentPreserved:true,releasedGrants:0};
const modes={
 'exp-mastery-of-time':['psi:borrow:1:hero','psi:twist:3:ally'],
 'exp-soul-reaper':['psi:harvest:3:goblin1','psi:grip:3:goblin1'],
 'exp-mastery-of-life-and-death':['exp-energy-drain:1:goblin1','exp-vitality-transfer:3:ally','exp-energy-burst-positive:5:hero','exp-energy-burst-negative:5:goblin1'],
 'exp-mastery-of-stars':['exp-astral-mote:1:goblin1','exp-solar-flare:5:goblin1','exp-moonlight:3:hero']
};
report.disciplines={};
for(const [discipline,ids] of Object.entries(modes)){
 const custom=build('mystic','pugilist',{},5,discipline);
 for(const id of ids){
   const play=driver(mine,custom,40).act('charge');
   assert.equal(play.s.active,'hero');
   const prev=play.s.actors[0].resources.psi;
   play.act(id);
   assert.equal(play.s.actors[0].resources.psi,prev-Number(id.split(':').at(-2)));
   if(id.includes('grip'))assert(play.s.log.some(x=>x.includes('CHA')));
   if(id.includes('borrow'))assert.equal(play.s.actors[0].actions,2);
   if(id.includes('twist'))assert(play.s.actors[1].twist);
   if(id.includes('drain'))assert(play.s.actors[0].concentration);
   if(id.includes('moonlight'))assert(play.s.actors[0].effects.moonlight>0);
 }
 report.disciplines[discipline]=ids.length;
}

const oracle=driver(mine,build('mystic','pugilist',{},5,'exp-mastery-of-time'),40).act('charge','end','end');
assert.deepEqual(oracle.options.map(a=>a.id),['future-sight','decline-future']);
assert.equal(oracle.s.actors[0].resources.psi,27);
assert.throws(()=>mine.act(oracle.s,'end'));
const refused=mine.act(oracle.s,'decline-future');
assert.equal(refused.actors[0].resources.psi,27);assert(refused.actors[0].reaction);
assert.deepEqual(mine.restore(mine.save(refused)),refused);
oracle.act('future-sight');assert.equal(oracle.s.actors[0].resources.psi,24);
assert(oracle.s.log.some(v=>v.includes('dis ')));assert.throws(()=>mine.act(oracle.s,'future-sight'));
report.reaction={preRoll:true,declineFree:true,paidOnce:true,replay:true};
const trained=driver(mine,build('mystic','pugilist',{},5,'exp-mastery-of-time'),40)
 .act('charge','psi:focus:exp-mastery-of-time:0:hero');
combat.check(trained.s,trained.s.actors[0],'wis',12,false,'Perception');
assert.match(trained.s.log.at(-1),/adv /);
combat.check(trained.s,trained.s.actors[0],'wis',12);
assert.doesNotMatch(trained.s.log.at(-1),/adv /);
const example=structuredClone(require('./fixtures/gameplay67/powder.json'));
const observation=example.gameplay.actions.find(row=>row.check?.stat==='wis').check;
observation.skill='Perception';example.revision=pin(example);verify(example);
observation.stat='str';example.revision=pin(example);assert.throws(()=>verify(example),/invalid skill/);
report.skill={namedAdvantage:true,bareWisdomUnchanged:true,wrongStatRejected:true};
report.passed=true;
fs.writeFileSync(path.join(__dirname,'../evidence/production/world73/party/replay.json'),JSON.stringify(report,null,2)+'\n');
console.log(report);
