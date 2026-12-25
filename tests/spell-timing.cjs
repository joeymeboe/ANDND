// Pure 2014 scheduler. Exercise action order, owner isolation and interruptions
// against JSON-restored copies. Slot and component payments are separate.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const T=require('../game/spell-timing.js');
const copy=x=>JSON.parse(JSON.stringify(x));
let accepted=0,rejected=0;
const traces=[];
function test(ok,f,t,...args){
  const before=structuredClone(t);
  if(!ok){
    assert.throws(()=>f(t,...args),/Spell timing:/);
    assert.deepEqual(t,before);
    rejected++;
    return;
  }
  const result=f(t,...args);
  assert.deepEqual(t,before);
  assert.deepEqual(f(copy(t),...args),result);
  assert.deepEqual(copy(result),result);
  accepted++;
  return result;
}
const run=(...args)=>test(true,...args),deny=(...args)=>test(false,...args);
function trace(label,t){
  traces.push({label,active:t.active,actions:t.actions,bonus:t.bonus,reactions:t.reactions,
    held:Object.keys(t.held),offer:t.prompt?.kind??null,event:t.event});
}
for(const owner of ['hero','ally']){
  const other=owner==='hero'?'ally':'hero',base=T.start(owner);
  for(let action=0;action<=7;action++)for(let bonus=0;bonus<=7;bonus++){
    const first=run(T.use,base,owner,'action',action),second=run(T.use,base,owner,'bonus',bonus);
    assert.equal(first.actions,0);
    assert.equal(second.bonus,false);
    deny(T.use,first,owner,'action',0);
    deny(T.use,second,owner,'bonus',0);
    const ab=test(action===0,T.use,first,owner,'bonus',bonus);
    const ba=test(action===0,T.use,second,owner,'action',action);
    if(!action)assert.deepEqual(ab,ba);
  }
  // Two unrestricted actions can both cast leveled spells. A bonus spell
  // can coexist with two action cantrips, never with either leveled cast.
  const double=T.start(owner,['hero','ally'],2);
  const early=run(T.use,double,owner,'action',1);
  const late=run(T.use,early,owner,'action',7);
  assert.equal(late.actions,0);deny(T.use,late,owner,'bonus',0);
  const middle=run(T.use,run(T.use,double,owner,'action',0),owner,'bonus',1);
  deny(T.use,middle,owner,'action',1);
  assert.equal(run(T.use,middle,owner,'action',0).actions,0);
  deny(T.use,base,other,'action',0);deny(T.use,base,other,'bonus',1);
  deny(T.use,base,owner,'reaction',1);
  deny(T.use,base,owner,'move',1);
  for(const rank of [-1,8,'1',0.5,Infinity]){
    deny(T.use,base,owner,'action',rank);deny(T.trigger,base,owner,1,rank);
  }

  const bonus=run(T.use,base,owner,'bonus',0);
  deny(T.trigger,bonus,owner,1,1);
  const interrupted=run(T.trigger,bonus,other,1,1);
  trace('other caster reacting',interrupted);
  deny(T.use,interrupted,owner,'action',0);
  deny(T.next,interrupted,other);
  deny(T.trigger,interrupted,owner,2,1);
  deny(T.pass,interrupted,owner,1);
  deny(T.expire,interrupted,2);
  deny(T.use,interrupted,owner,'reaction',1);
  deny(T.use,interrupted,other,'reaction',2);
  const declined=run(T.pass,interrupted,other,1);
  assert.deepEqual(declined,{...bonus,event:1});
  assert.deepEqual(run(T.expire,interrupted,1),declined);
  deny(T.trigger,declined,other,1,1);
  deny(T.use,declined,other,'reaction',1);
  const offered=run(T.trigger,declined,other,2,1);
  deny(T.use,offered,other,'reaction',1,1);
  const reacted=run(T.use,offered,other,'reaction',1,2);
  assert.deepEqual(reacted,{...bonus,reactions:{...bonus.reactions,[other]:false},event:2});
  trace('other caster spent reaction',reacted);
  deny(T.use,reacted,other,'reaction',1);
  deny(T.trigger,reacted,other,3,1);
  const continued=run(T.use,reacted,owner,'action',0);
  assert.equal(continued.actions,0);
  const next=run(T.next,continued,other);
  assert(next.reactions[other]&&next.bonus&&!next.bonusCast);
  const reaction=run(T.use,run(T.trigger,next,owner,3,3),owner,'reaction',3);
  assert(!reaction.reactions[owner]);
  const own=run(T.use,run(T.trigger,base,owner,1,3),owner,'reaction',3);
  assert(own.otherCast);deny(T.use,own,owner,'bonus',1);
  assert.equal(run(T.use,own,owner,'action',7).actions,0);
  const spent=run(T.next,own,other);
  assert(!spent.reactions[owner]);assert(run(T.next,spent,owner).reactions[owner]);

  const ready=run(T.ready,base,owner,4,'door-open');
  assert.equal(ready.actions,0);assert(ready.reactions[owner]);
  trace('ready costs the action',ready);
  deny(T.ready,ready,owner,0,'door-open');
  deny(T.ready,bonus,owner,4,'door-open');
  const waiting=run(T.next,ready,other);
  deny(T.signal,waiting,other,1,'door-open');
  deny(T.signal,waiting,owner,1,'different');
  const release=run(T.signal,waiting,owner,1,'door-open');
  deny(T.release,release,owner,2);
  deny(T.release,release,other,1);
  deny(T.use,release,owner,'reaction',4);
  assert.deepEqual(run(T.loseFocus,release,owner),{...waiting,held:{},event:1});
  const missed=run(T.expire,release,1);
  assert.deepEqual(missed,{...waiting,event:1});
  trace('missed occurrence',missed);
  deny(T.release,missed,owner,1);
  const expired=run(T.next,missed,owner);
  assert.deepEqual(expired.held,{});
  deny(T.signal,expired,owner,2,'door-open');
  const again=run(T.signal,missed,owner,2,'door-open');
  const resolved=run(T.release,again,owner,2);
  assert.deepEqual(resolved,{...waiting,held:{},event:2,reactions:{...waiting.reactions,[owner]:false}});
  trace('release costs reaction only',resolved);
  deny(T.release,resolved,owner,2);
  const sameTurn=run(T.signal,run(T.ready,bonus,owner,0,'door-open'),owner,1,'door-open');
  assert.equal(run(T.release,sameTurn,owner,1).reactions[owner],false);
}
assert.throws(()=>T.start('hero',['hero','hero']));
assert.throws(()=>T.start('unknown'));
assert.throws(()=>T.start('hero',['hero'],-1));
const base=T.start('hero');
deny(T.trigger,base,'outsider',1,3);
deny(T.trigger,base,['hero'],1,3);
deny(T.trigger,base,'hero',0,3);
deny(T.use,{...base,actions:-1},'hero','action',1);
deny(T.use,{...base,bonusCast:true},'hero','action',0);
deny(T.use,{...base,reactions:{hero:'yes'}},'hero','action',1);
deny(T.use,{...base,prompt:{}},'hero','reaction',1);
const source=fs.readFileSync(require.resolve('../game/spell-timing.js'),'utf8');
const standalone=vm.runInNewContext(source+'\nSpellTiming');
assert.deepEqual(copy(standalone.use(standalone.start('hero'),'hero','bonus',0)),T.use(base,'hero','bonus',0));
if(process.argv.includes('--traces'))console.log(JSON.stringify(traces,null,2));
console.log('PASS timing ·',accepted,'accepted and replayed,',rejected,'refused without mutation · two seats, classic script and CommonJS');
