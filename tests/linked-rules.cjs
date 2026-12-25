// Roll once in the public game and independently resolve the recorded faces
// with the desktop modifier module. Neither path reads a campaign or live save.
'use strict';
const assert=require('node:assert/strict');
const {Characters:C,Area,AreaStore:S,AreaPlay:P}=require('../campaign/game-runtime.cjs');
const {createModifiers}=require('../campaign/rules-expansion/modifiers.cjs');
const {floodgate,journey,memory}=require('../campaign/autoplay-linked.cjs');
const {start}=require('../campaign/autoplay.cjs');
const rules=createModifiers(C);
const skills=['Investigation','Perception','Insight','Survival','Stealth','Persuasion','Deception'];
const sample=(skill,startLevel)=>Area.read(Area.pack({format:1,revision:1,area:'hall',campaign:'checks',
  title:'Survey',rules:'5e-2014',startLevel,entry:'hall',places:[{id:'hall',name:'Hall',text:'A coat hangs on a peg.'}],
  people:[],routes:[],items:[],clock:null,facts:[{id:'found',text:'The coat is damp.',knows:[]}],
  events:[{id:'survey',at:'hall',label:'Look closely',on:'check',skill,dc:13,fact:'found'}]}));
let count=0,twice=0;
function run(area,actor,seed,sheet){
  let s=start(area,seed);
  const send=x=>s=P.step(area,s,P.request(area,s,x));
  if(actor==='ally')send({verb:'switch'});
  const e=area.events.find(r=>r.id==='survey'),check={kind:'skill',skill:e.skill,ability:C.skillAbilities[e.skill],dc:e.dc};
  send({verb:'check',id:e.id});assert(s.pending);assert.equal(s.rolls.length,0);
  const request=P.request(area,s,{verb:'confirm'});
  s=P.step(area,s,request);
  assert.equal(P.step(area,s,request),s);
  assert.equal(s.rolls.length,1);
  const roll=s.rolls[0],faces=roll.second?[roll.value,roll.second]:[roll.value];
  const result=rules.resolve(sheet,check,{}, {faces});
  assert.equal(result.selected,roll.chosen??roll.value);
  assert.equal(result.modifier,roll.add);
  assert.equal(result.success,roll.success);
  assert.equal(s.known[actor].includes(e.fact),roll.success);
  assert(!s.known[actor==='hero'?'ally':'hero'].includes(e.fact));
  count++;if(faces.length===2)twice++;
  return {actor:sheet,check,roll:{faces},passed:roll.success};
}
for(const level of [1,5])for(const skill of skills){
  const area=sample(skill,level);
  for(const [id,cls] of [['hero','wizard'],['ally','fighter']]){
    const sheet=level===1?C.intro(cls,id):C.create(C.defaults(cls),id);
    const outcomes=new Set();
    for(let seed=0;seed<40;seed++)outcomes.add(run(area,id,seed,sheet).passed);
    assert.equal(outcomes.size,2,skill);
  }
}
console.log('PASS',count,'confirmed checks across the seven reader skills, two levels and both travelers, including',twice,'double rolls');
const trip=journey(7).slot,storage=memory();
const vault=S.open(storage);vault.commit(S.add(vault.data,trip));
const restored=S.open(storage).current,actors=restored.board.actors;
assert.deepEqual(actors,trip.board.actors);
const area=floodgate();
assert.equal(restored.area.digest,area.digest);
for(let seed=0;seed<40;seed++){
  const pair=['hero','ally'].map(id=>run(area,id,seed,actors[id]));
  const entries=pair.map(({passed,...entry})=>entry);
  const before=structuredClone(entries);
  const group=rules.group(entries);
  assert.equal(group.passed,pair.filter(x=>x.passed).length);
  assert.equal(group.success,pair.some(x=>x.passed));
  assert.deepEqual(entries,before);
}
console.log('PASS 80 public survey outcomes using restored two-fight character sheets and 40 offline group comparisons. No changes to the saved party.');
