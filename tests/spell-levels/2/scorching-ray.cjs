'use strict';
// Disposable second-level module, ordinary grants, ordered public targets.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {library,pilot}=require('../../spell-engine/pilot.cjs');
const F=require('../../spell-world/scenes.cjs');
const W=require('../../../campaign/spell-world/targets.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {derive}=require('../../../campaign/spell-access.cjs');
const ray=require('../../../campaign/spell-levels/2/scorching-ray.cjs');
const handlers=[ray];
const rules=createHash('sha256').update(fs.readFileSync(require.resolve('../../../campaign/spell-levels/2/scorching-ray.cjs'))).digest('hex');
function load(actor='hero',rank=2){
  const {state:s,choice}=pilot(actor);
  s.casters[actor]={...derive(library,{actor,level:rank*2-1,cls:'wizard',mods:{int:3},
    learned:[ray.id],prepared:[ray.id]}),components:{canSpeak:true,armorProficient:true,focusTypes:[],items:[],freeHands:1}};
  delete s.units.guardian;
  for(const e of F.board().entities){
    s.units[e.id]={position:e.position,hp:50,maxHp:50,ac:15,conSave:2,conditions:[]};
  }
  const targets=[...F.order,...Array(rank-1).fill('second')];
  const request={...choice,id:ray.id,rank,targets};
  const sceneFor=x=>F.board({moved:x.units.second.position.r!==2});
  const engine=create(library,sceneFor,handlers);
  const quote=engine.quote(s,request);
  return {initial:s,sceneFor,engine,quote,request,command:{kind:'confirm',quote,choice:request,replace:null}};
}
function tape(list){
  const remaining=list.slice();
  return {draw:sides=>{
    const [expected,n]=remaining.shift();
    assert.equal(sides,expected);
    return n;
  },done:()=>assert.equal(remaining.length,0)};
}
test('measured cover and ordered hits, misses and criticals',()=>{
  const {initial:s,engine,quote,request}=load();
  const before=structuredClone(s);
  const t=tape([[20,10],[6,3],[6,5],[20,11],[20,20],[6,1],[6,6],[6,2],[6,4]]);
  const next=engine.commit(s,request,quote,null,t.draw);
  t.done();
  assert.deepEqual(next.last.events.map(x=>[x.id,x.attack.dc,x.attack.total,x.attack.crit,x.delta?.damage??0]),
    [['second',15,15,false,8],['first',17,16,false,0],['second',15,25,true,13]]);
  assert.equal(next.units.second.hp,29);
  assert.equal(next.units.first.hp,50);
  assert.deepEqual(s,before);
  assert.throws(()=>engine.commit(next,request,quote,null,t.draw));
});
test('refuse the same remaining range and cover after a move, no draw before acceptance',()=>{
  const {initial:s,engine,quote,request}=load();
  const changed=structuredClone(s);changed.units.second.position=F.p(2,3);
  const before=structuredClone(changed);
  assert.notEqual(engine.quote(changed,request).binding,quote.binding);
  const noDraw=()=>assert.fail('draw before authorization');
  assert.throws(()=>engine.commit(changed,request,quote,null,noDraw),/confirmation changed/);
  assert.deepEqual(changed,before);
  assert.throws(()=>engine.commit(s,{...request,targets:['unseen',...request.targets.slice(1)]},quote,null,noDraw),/target/);
  assert.throws(()=>engine.commit(s,{...request,targets:request.targets.slice().sort()},quote,null,noDraw),/confirmation changed/);
  assert.throws(()=>create(library,F.board,[ray,ray]));
  assert.throws(()=>create(library,F.board,[{...ray,level:0}]));
  assert.throws(()=>create(library,F.board,[{...ray,id:'unknown'}]));
  const area=[F.area,[],F.at];
  assert.deepEqual(W.preview(F.board(),'hero',...area),W.preview(F.board({concealed:false}),'hero',...area));
});
for(const actor of ['hero','ally'])test(actor+' ranks 2–7 spend once even on an all-miss cast',()=>{
  for(let rank=2;rank<=7;rank++){
    const {initial:s,engine,quote,request}=load(actor,rank);
    const t=tape(Array.from({length:rank+1},()=>[20,1]));
    const next=engine.commit(s,request,quote,null,t.draw);
    t.done();
    assert.equal(next.turn.actions,0);
    assert.deepEqual(next.units,s.units);
    assert.equal(next.last.events.length,rank+1);
    assert(next.last.events.every(e=>!e.attack.passes));
    for(const [key,balance] of Object.entries(s.casters[actor].pools)){
      assert.equal(next.casters[actor].pools[key].remaining,balance.remaining-Number(key==='slot-'+rank));
    }
    for(const targets of [request.targets.slice(1),[...request.targets,'first']])
      assert.throws(()=>engine.quote(s,{...request,targets}));
    for(const bad of [1,8])assert.throws(()=>engine.quote(s,{...request,rank:bad}));
  }
});
for(const actor of ['hero','ally'])test(actor+' · one paid journal operation through interruption, loss and retry',()=>{
  const {initial,sceneFor,command}=load(actor);
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ray-r3-'));
  const {open}=require('../../../campaign/session-journal40.cjs');
  const {bind}=require('../../../campaign/spell-journal.cjs');
  const play='a'.repeat(32),op='b'.repeat(32);
  const opts={play,library,sceneFor,initial,rules,handlers};
  const dice=[[20,19],[6,3],[6,5],[20,1],[20,19],[6,1],[6,6]];
  const t=tape(dice);
  let store;
  try{
    store=open(root);
    const trial=bind({...opts,store});
    const before=trial.start();
    assert.equal(before.revision,0);
    const torn=bind({...opts,store:{read:store.read,commit(){throw Error('write refused')}}});
    const failed=tape(dice);
    assert.throws(()=>torn.submit(0,op,command,failed.draw),/write refused/);
    failed.done();
    assert.deepEqual(trial.resume(),before);
    trial.submit(0,op,command,t.draw); // Deliberately drop reply.
    t.done();store.close();store=open(root);
    const cold=bind({...opts,store});
    const restored=cold.resume();
    assert.equal(restored.revision,1);
    const state=restored.state;
    assert.deepEqual(state.last.rolls,dice.map(([sides,value])=>({sides,value})));
    assert.equal(state.units.second.hp,35);
    assert.equal(state.casters[actor].pools['slot-2'].remaining,1);
    assert.deepEqual(state.last.events.map(e=>e.id),['second','first','second']);
    let extra=0;
    const unexpected=()=>{extra++;return 2};
    assert.deepEqual(cold.submit(0,op,structuredClone(command),unexpected),restored);
    assert.throws(()=>cold.submit(0,op,{...command,replace:123},unexpected));
    assert.throws(()=>cold.submit(0,'c'.repeat(32),command,unexpected));
    assert.equal(extra,0);
    assert.deepEqual(cold.resume(),restored);
  }finally{store?.close();fs.rmSync(root,{recursive:true,force:true})}
});
module.exports={load};
