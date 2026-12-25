// Synthetic sheets and in-memory check receipts only.
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {Characters:C,DMRules:R}=require('../campaign/game-runtime.cjs');
const {createRules}=require('../campaign/production-rules.cjs');
const host=createRules(C);
const cold=value=>JSON.parse(JSON.stringify(value));
const dex={kind:'ability',ability:'dex',dc:13};
const check={kind:'skill',ability:'wis',skill:'Perception',dc:11};
const explicit={jack:true};
function bard(level){
  let actor=C.creator2.actor(C.creator2.defaults('bard'),'hero');
  for(let n=2;n<=level;n++)
    actor=C.growth.apply(actor,{level:n,picks:C.growth.options(actor,n).picks});
  return cold(actor);
}
test('Bard half proficiency agrees in direct, desktop and initiative checks at levels 1–3',()=>{
  for(const level of [1,2,3]){
    const actor=bard(level),p=C.profile(actor),sheet=cold(R.fromCharacter(C,actor));
    const half=level>=2?1:0;
    function compare(q,expected){
      const faces=q.kind==='passive'?[]:[10];
      assert.equal(R.preview(sheet,q).modifier,expected);
      const result=host.compare(actor,q,faces);
      assert.equal(result.modifier,expected);
      assert.equal(result.total,10+expected);
      assert.deepEqual(R.resolve(sheet,q,faces),result);
    }
    compare(check,p.mods.wis+half);
    compare({...check,kind:'passive'},p.mods.wis+half);
    compare({...check,ability:'str',effects:{alternate:true}},p.mods.str+half);
    compare({...check,skill:'Animal Handling'},p.mods.wis+2);
    compare({...dex,kind:'skill',skill:'Acrobatics'},p.mods.dex+(level===3?4:2));
    compare({...dex,tool:'flute'},p.mods.dex+2);
    compare({...dex,kind:'save'},p.mods.dex+2);
    compare({...dex,kind:'save',ability:'str'},p.mods.str);
    compare(dex,p.mods.dex+half);
    assert.equal(p.initiative,p.mods.dex+half);
    const event={kind:'initiative',command:1};
    const initiative=host.battle(actor,event,[{...event,actorId:actor.id,sides:20,value:10}]);
    assert.equal(initiative.total,10+p.initiative);
    const q={...check,effects:explicit};
    if(level>=2){
      compare(q,p.mods.wis+half);
      compare({...dex,tool:'flute',effects:explicit},p.mods.dex+2);
      assert.throws(()=>R.preview({...sheet,jack:false},check));
    }else{
      assert.throws(()=>R.preview(sheet,q));
      assert.throws(()=>R.preview({...sheet,jack:true,jackTraining:true},check));
    }
    assert.throws(()=>host.compare(actor,{...check,effects:{jack:false}},[10]));
    assert.throws(()=>R.preview(sheet,{...dex,kind:'save',effects:explicit}));
    assert.throws(()=>R.fromCharacter(C,actor,{jackTraining:true}));
  }
});
test('legacy jack eligibility still needs an explicit check effect',()=>{
  const actor=C.intro('wizard'),sheet=cold(R.fromCharacter(C,actor,explicit));
  const mod=C.profile(actor).mods.dex;
  assert.equal(Object.hasOwn(sheet,'jackTraining'),false);
  for(const q of [dex,{...dex,effects:explicit}]){
    const expected=mod+(q.effects?1:0);
    assert.equal(R.preview(sheet,q).modifier,expected);
    assert.equal(host.compare(actor,q,[10],explicit).modifier,expected);
  }
  assert.throws(()=>host.compare(actor,{...dex,effects:explicit},[10]));
});
test('an interrupted Bard check and the confirmed receipt survive fresh session replay',()=>{
  const source={id:'bard-test',version:R.version,actors:[bard(2)],grants:[],
    decisions:[{id:'notice',actor:'hero',request:check,grants:[]}]};
  const session=host.session(source);
  const cmd=(revision,verb,data={})=>({actor:'hero',decision:'notice',revision,request:'op'+revision,verb,...data});
  const pending=session.send(session.start(),cmd(0,'prepare'));
  assert.equal(pending.pending.plan.modifier,1);
  const rolled=session.send(pending,cmd(1,'roll',{faces:[10]}));
  const resume=(api,state)=>{
    const {text,head}=api.checkpoint(state);
    const fresh=createRules(C).session(cold(source));
    return [fresh,fresh.restore(text,head)];
  };
  const [fresh,state]=resume(session,rolled);
  const confirm=cmd(2,'confirm',{bonus:{}});
  const done=fresh.send(state,confirm);
  const result=done.entries.at(-1).result;
  assert.equal(result.total,11);
  assert.equal(result.success,true);
  assert.deepEqual(result,host.compare(source.actors[0],check,[10]));
  const [again,restored]=resume(fresh,done);
  assert.deepEqual(again.send(restored,confirm),done);
});
