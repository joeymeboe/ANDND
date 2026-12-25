// Test the isolated host diff and real reader with temporary, invented
// parties. Nothing from either campaign state or a private map is logged.
'use strict';
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const assert=require('node:assert/strict');
const {isDeepStrictEqual:eq}=require('node:util');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const K=C.house43.creator;
const root=path.resolve(__dirname,'..');
function stage(){
  const diff=fs.readFileSync(path.join(root,'evidence/production/spells/overnight/paired-effects/field.patch'),'utf8');
  for(const file of ['dm-house-subjects43','session-signals43','session-powers43']){
    const name='campaign/'+file+'.cjs',filename=path.join(root,name);
    let text=fs.readFileSync(filename,'utf8');
    const part=diff.split(/^--- a\//m).find(s=>s.startsWith(name+'\n+++ b/'+name+'\n'));
    for(const body of part.split(/^@@ .*?@@\n/m).slice(1)){
      const lines=body.match(/[^\n]*\n/g);
      const take=skip=>lines.filter(line=>line[0]!==skip).map(line=>line.slice(1)).join('');
      const from=take('+'),to=take('-');
      assert.equal(text.split(from).length,2,'Rebase paired effect patch');
      text=text.replace(from,()=>to);
    }
    const m=new Module(filename,module);
    m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));
    require.cache[filename]=m;m._compile(text,filename);m.loaded=true;
  }
  delete require.cache[require.resolve('../campaign/dm-house43.cjs')];
}
const prior=require('../campaign/dm-house43.cjs').open();
const original=!require('node:fs').readFileSync(path.join(root,'campaign/session-powers43.cjs'),'utf8').includes('adjacent,subjects?.mind');
if(original)stage();
const House=require('../campaign/dm-house43.cjs'),dm=House.open();
const {mindLine}=require('../campaign/paired-effects.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const G=require('../campaign/room-geometry43.cjs');
const bind=require('../campaign/dm-house-subjects43.cjs').bind;
const x=require('../campaign/dm-house-sources43.cjs').sources();
const subjects=bind(x,G.load(G.full));
const powers=require('../campaign/session-powers43.cjs').create(E,subjects);
const copy=structuredClone,id='awakened-mind';
const offered=(state,reader=dm)=>reader.scene(state).actions.find(a=>a.target?.id===id);
function setup(k){
  const d=K.defaults('warlock');d.picks['class-subclass']=['great-old-one'];
  const sender=K.adjust({...d,name:'Brook',origin:'Elf'});
  const buddy=K.adjust({...K.defaults('fighter'),name:'Ash',origin:'Elf'});
  const partyBuild=k==='hero'?K.party(sender,buddy):K.party(buddy,sender);
  return {play:(k==='hero'?'a':'b').repeat(32),seed:21,partyBuild};
}
function both(k){
  let state=dm.start(setup(k));
  const t=k==='hero'?'ally':'hero';
  function select(a){
    assert(a,'Missing approved action');
    state=dm.choose(state,{head:dm.head(state),id:a.id});
  }
  function pick(verb){select(dm.view(state).actions.find(a=>a.verb===verb&&(verb!=='go'||a.label.startsWith('Go'))))}
  if(k==='hero')pick('switch');
  pick('group');
  for(let n=0;n<2;n++){pick('go');pick('confirm')}
  assert.equal(state.play.actor,t);assert(!offered(state));
  pick('switch');
  assert(offered(state));
  const m=state.play.members[k].position,b=state.play.members[t].position;
  const step=dm.scene(state).actions.find(a=>a.op==='step'&&eq(a.target,[m[0],2*m[1]-b[1],2*m[2]-b[2]]));
  select(step);
  assert(!subjects.adjacent(state.play,k,t)&&subjects.mind(state.play,k,t));
  if(original){
    const old=prior.restore(copy(state),dm.head(state));
    assert(!offered(old,prior));
  }
  const first=offered(state);
  assert(first&&first.label==='Awakened Mind · Ash · Shall we stay together? · 6s');
  const before=state.play;
  select(first);pick('cancel');
  assert.equal(state.play.clock,before.clock);
  assert(eq(state.play.members,before.members));
  assert.throws(()=>select(first));
  const action=offered(state),priorState=state;
  select(action);
  assert(state.play.pending);
  const reopened=House.open();
  const pending=reopened.restore(copy(state),dm.head(state));
  assert(eq(pending,state));
  const confirmation=dm.view(state).actions.find(a=>a.verb==='confirm');
  select(confirmation);
  const cold=reopened.choose(pending,{head:reopened.head(pending),id:confirmation.id});
  assert(eq(state,cold)&&reopened.head(cold)===dm.head(state));
  const after=state.play;
  assert(after.actor===k&&!after.whisper&&!after.pending&&after.clock===before.clock+6&&
    after.dice===before.dice&&after.grouped===before.grouped&&eq(after.sheets,before.sheets));
  const log=dm.resolve(state,{play:after.play,edition:dm.revision,rules:dm.rules,
    revision:after.revision,head:dm.head(state)});
  assert(log.length===1&&log[0].cause==='personal.'+id&&log[0].target===t&&
    eq(log[0].audience,[k,t])&&log[0].data.actor===k&&log[0].data.seconds===6);
  for(const seat of [k,t]){
    assert(eq(before.members[seat].position,after.members[seat].position));
    assert(eq(before.members[seat].facts,after.members[seat].facts));
    assert.equal(after.members[seat].lines.at(-1),log[0].line);
  }
  pick('switch');
  assert.equal(state.play.actor,t);
  assert(!offered(state)&&!dm.scene(state).actions.some(a=>a.target?.id==='message-reply'));
  assert.throws(()=>select(confirmation));
  const reader=House.open();
  assert(eq(reader.restore(copy(state),dm.head(state)),state));
  const cmd={key:action.target,op:'ability',label:action.label,verb:action.verb,mode:null};
  const changes=[
    s=>s.actor=t,s=>s.members[k].cells=[],s=>s.members[t].position=null,
    s=>s.members[t].place='other',s=>s.members[t].fallen='prone',s=>s.world.smoke=[s.members[k].place],
    s=>s.fight={},s=>s.sheets[t].hp=0,s=>s.world.returning=true
  ];
  for(const change of changes){
    const s=copy(priorState.play);change(s);
    const old=copy(s),rows=[];
    assert.throws(()=>powers.perform(s,cmd,rows));assert(eq(old,s)&&!rows.length);
  }
  return {role:k,feet:10,seconds:after.clock-before.clock,denied:changes.length};
}
function boundaries(){
  const a={place:'test',seen:['test'],position:[1,0,0],cells:Array.from({length:7},(_,i)=>[1,0,i])};
  const b={place:'test',position:[1,0,6]};
  const linked=(a,b)=>Math.abs(a[2]-b[2])===1;
  assert(mindLine(a,b,5,linked));
  assert(!mindLine(a,b,5,(u,v)=>linked(u,v)&&!(u[2]===4&&v[2]===3)));
  for(const position of [[1,0,7],[1,1,5],[2,0,6],[1,0,1],[1,0,0],null])
    assert(!mindLine(a,{...b,position},5,linked));
  assert(!mindLine({...a,cells:a.cells.slice(2)},b,5,linked));
  assert(!mindLine(a,b,undefined,linked));
}
boundaries();
console.log(JSON.stringify({priorCompared:original,roles:['hero','ally'].map(both),limit:30,blockedBeyond:35}));
