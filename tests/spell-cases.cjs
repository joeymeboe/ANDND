// Offline 1.5 case format and 1.7 comparison runner. Only public actors, maps
// and neutral subjects. Expected fields are independent of runtime output.
'use strict';
const SharedBoard=require('./class-board54.cjs');
const assert=require('node:assert/strict');
const {Characters:C,Square:S}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const {create}=require('../campaign/session-powers43.cjs');
const senses=require('../campaign/session-senses43.cjs');
const doc={...require('../campaign/square.json'),startLevel:1,rest:true};
const K=C.creator2;
const seats=['hero','ally'];
const cases=seats.flatMap(actor=>[
  {actor,spell:'fire-bolt',grant:'wizard',context:'board',trigger:'action',target:'guardian',mode:'cantrip',
    cost:{slot:0,actions:1,seconds:0},rolls:[[20,10],[10,4]],end:{damage:4,focus:'',blessed:false},
    visible:[],reject:'missing-target'},
  {actor,spell:'bless',grant:'cleric',context:'board',trigger:'action',target:actor,mode:'slot',
    cost:{slot:1,actions:1,seconds:0},rolls:[],end:{damage:0,focus:'bless',blessed:true},
    visible:[],reject:'enemy'}
]);
cases.push({actor:'hero',spell:'detect-magic',grant:'wizard',context:'field',trigger:'quiet',target:'fixture',mode:'ritual',
  cost:{slot:0,actions:0,seconds:606},rolls:[],end:{until:1200,otherFocus:null},visible:['hero'],reject:'interruption'});
function shape(q,library){
  for(const key of ['actor','spell','grant','context','trigger','target','mode','cost','rolls','end','visible','reject'])
    assert(Object.hasOwn(q,key),key);
  assert(seats.includes(q.actor)&&['board','field','room'].includes(q.context));
  for(const key of ['grant','spell','trigger','target','mode','reject'])assert(typeof q[key]==='string'&&q[key].length);
  for(const key of ['slot','actions','seconds'])assert(Number.isInteger(q.cost[key])&&q.cost[key]>=0);
  assert(Array.isArray(q.rolls)&&q.rolls.every(([d,v])=>Number.isInteger(d)&&Number.isInteger(v)&&v>=1&&v<=d));
  assert(Array.isArray(q.visible)&&q.visible.every(id=>seats.includes(id)));
  assert(q.end&&typeof q.end==='object'&&Object.keys(q.end).length>0);
  if(library){
    const spell=library.resolve(library.reference(q.spell));
    assert.equal(spell.id,q.spell);
    assert.equal(spell.level,q.mode==='cantrip'?0:1);
    assert(spell.classes.includes(q.grant));
  }
}
function board(q){
  const k=q.actor,d=K.defaults(q.grant),party=K.party(d,{...d,name:'Other'});
  const step=(s,aim,actorId)=>SharedBoard.roll(doc,s,{revision:s.revision,actorId,intent:{kind:'act',aim}});
  let s=SharedBoard.engage(doc,SharedBoard.actors(doc,1832,d.cls,party));
  if(k==='ally')s=step(s,{action:'end'},'hero');
  const aim={action:q.spell,target:q.target,slot:q.cost.slot};
  const before=structuredClone(s);
  assert.throws(()=>step(s,{...aim,target:q.reject==='enemy'?'guardian':'missing'},k));
  assert.throws(()=>step(s,aim,k==='ally'?'hero':'ally'));
  assert.deepEqual(s,before);
  const next=step(s,aim,k);
  assert.deepEqual(SharedBoard.verify(doc,structuredClone(next)),next);
  const b=next.battle,u=b.units[k];
  const other=k==='ally'?'hero':'ally';
  assert.deepEqual(s.actors[other].slots,next.actors[other].slots);
  const paid=s.actors[k].slots[0]-next.actors[k].slots[0];
  assert.deepEqual(next.actors[k].slots.slice(1),s.actors[k].slots.slice(1));
  return {actor:b.active,cost:{slot:paid,actions:Number(s.battle.units[k].action)-Number(u.action),seconds:0},
    rolls:b.rolls.filter(r=>r.kind===q.spell&&r.actorId===k).map(r=>[r.sides,r.value]),
    end:{damage:s.battle.units.guardian.hp-b.units.guardian.hp,focus:u.focus,blessed:!!u.blessed},visible:[]};
}
function field(q){
  const subject={targets:()=>[{key:'fixture',label:'Public focus'}],apply(s,k,id,key,rows){
    assert.equal(key,q.target);
    E.effect(rows,'observe.'+id,k,[k],'Public observation.',{id});return true;
  }};
  const powers=create(E,subject),d=K.defaults(q.grant);
  d.picks['class-prepared']=['magic-missile','shield','feather-fall','identify'];
  const partyBuild=K.party(K.adjust(d),{...K.defaults('bard'),name:'Other'});
  const s=E.start({inventory:{entry:'dock'}},{play:'4'.repeat(32),seed:1832,partyBuild});
  let cmd;
  assert(!s.sheets.hero.prepared.includes(q.spell));
  powers.options(s,(op,key,label,verb)=>{
    if(key.id===q.spell&&key.method===q.mode)cmd={op,key,label,verb};
  });
  assert(cmd);
  const interrupted=structuredClone(s);
  interrupted.delays.push({at:300});
  const before=structuredClone(interrupted);
  assert.throws(()=>powers.perform(interrupted,cmd,[]));
  assert.deepEqual(interrupted,before);
  const slots=s.sheets.hero.slots.slice(),rows=[];
  powers.perform(s,cmd,rows);
  assert.deepEqual(s.sheets.hero.slots,slots);
  return {actor:cmd.key.actor??q.actor,cost:{slot:0,actions:0,seconds:s.clock},rolls:[],
    end:{until:senses.current(s,'hero').until,otherFocus:senses.current(s,'ally')??null},
    visible:rows.flatMap(r=>r.audience)};
}
function compare(q,actual){
  const {actor,cost,rolls,end,visible}=q;
  assert.deepEqual(actual,{actor,cost,rolls,end,visible});
}
function verify(library){
  let mutations=0;
  for(const q of cases){
    shape(q,library);
    for(const key of Object.keys(q)){
      const bad={...q};delete bad[key];
      assert.throws(()=>shape(bad,library));mutations++;
    }
    const run=q.context==='board'?board:field;
    const got=run(q);
    compare(q,got);
    assert.deepEqual(run(q),got);
    for(const mutate of [x=>x.actor='unknown',x=>x.cost.slot++,x=>x.visible.push('unseen')]){
      const bad=structuredClone(got);mutate(bad);
      assert.throws(()=>compare(q,bad));mutations++;
    }
  }
  console.log('PASS',cases.length,'public casts twice with rejection and state checks;',mutations,'missing fields and incorrect outcomes detected');
}
if(require.main===module)verify();
module.exports={cases,shape,compare,verify};
