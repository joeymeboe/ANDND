// Two actual Node processes connected by a pipe. No child process or profile
// required. The producer only writes a public synthetic checkpoint.
'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../campaign/game-runtime.cjs');
const {save,load}=require('../campaign/dm-scene.cjs');
const {open}=require('../campaign/dm-decisions.cjs');
const {disk}=require('./area-lib.cjs');
function witness(){
  const {digest,...doc}=structuredClone(require('../game/ferry.json'));
  doc.people.push({id:'npc.ivo',at:doc.entry,name:'Ivo',text:'Wait here.'});
  const area=A.read(A.pack(doc));
  let play=P.create(area,{play:'d1'.repeat(12),seed:1,rng:2});
  const slot=()=>({area,play,board:null,draft:''});
  const doAction=action=>{play=P.step(area,play,P.request(area,play,action))};
  const ask=text=>doAction({verb:'consult',text});
  for(const text of ['I promise Tess to return at dawn.','I wave to Tess with my left hand.',
    'I tell Tess the skiff is red.','I tell Ivo the skiff is red.','I correct Tess. The skiff is green.']){
    ask(text);doAction({verb:'confirm'});
  }
  for(let i=0;i<36;i++)ask('What can I see?');
  doAction({verb:'switch'});
  assert.doesNotMatch(JSON.stringify(P.view(area,play)),/skiff|dawn|left hand/);
  doAction({verb:'switch'});
  const channel=open({read:slot,mode:'story',text:'Climb the ladder'});
  const {mode,nonce,version,choices}=channel.packet;
  const choice=choices.find(c=>c.label==='Climb the ladder');
  assert(choice);
  const action=channel.review(JSON.stringify({mode,nonce,version,index:choice.index}));
  play=P.step(area,play,action.confirm());
  assert.equal(play.pending.action.verb,'go');
  return slot();
}
if(process.argv[2]==='--produce')process.stdout.write(save('area',witness()));
else{
  assert.equal(process.argv[2],'--verify');
  const bytes=require('node:fs').readFileSync(0,'utf8');
  const {state}=load(bytes),{area,play}=state;
  assert.deepEqual(state,witness());
  assert.equal(bytes,save('area',state));
  const heard=id=>P.speaker(area,play,id).memories.map(m=>m.words);
  assert.deepEqual(heard('npc.ivo'),['I tell Ivo the skiff is red.']);
  assert.deepEqual(heard('npc.tess'),['I promise Tess to return at dawn.',
    'I wave to Tess with my left hand.','I tell Tess the skiff is red.','I correct Tess. The skiff is green.']);
  assert.throws(()=>open({read:()=>state,mode:'story',text:'Climb the ladder'}));
  const d=disk(),v=V.open(d);
  v.commit(V.add(v.data,state));
  const c=P.request(area,play,{verb:'confirm'}),r=v.send(c),next=V.open(d);
  assert.deepEqual(next.send(c),r);
  assert.deepEqual(next.current,v.current);
  assert.notEqual(next.current.play.at.hero,play.at.hero);
  assert.equal(next.current.play.at.ally,play.at.ally);
  assert.equal(next.current.play.random,play.random);
  console.log('PASS independent processes, 36 intervening questions, promise, gesture, private correction and separate witnesses. Exact checkpoint bytes and pending reviewed crossing restored. One commit after retry.');
}
