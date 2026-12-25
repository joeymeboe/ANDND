// Real rules and local PCM generation. The audio sink is an in-memory stub.
'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {Area,Square}=require('./area-lib.cjs');
const map=Area.read(fs.readFileSync(path.join(__dirname,'../examples/Split-Level.andnd'),'utf8')).encounter.map;
const scripts=['square-map','area-art'].map(file=>fs.readFileSync(path.join(__dirname,'../game',file+'.js'),'utf8')).join('\n;');
const document={hidden:false},clips=[];
class AudioContext{
 constructor(){this.state='running';this.currentTime=0}
 createBuffer(_,n){const pcm=new Float32Array(n);return {getChannelData:()=>pcm}}
 createBufferSource(){return {connect(){},disconnect(){},start(){clips.push(this)},stop(){this.stopped=true}}}
 createGain(){return {gain:{cancelAndHoldAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}}}
 async suspend(){this.state='suspended'}
 async resume(){this.state='running'}
}
const [cue,audio]=vm.runInNewContext(scripts+'\n;[adventureCue,adventureAudio()]',{document,AudioContext});
let state=Square.create(map,1,'wizard');
function apply(action,expected){
 const next=Square.step(map,state,action);
 assert.equal(cue(state,next),expected,JSON.stringify(action));
 assert.equal(cue(next,next),null);
 assert.equal(cue(next,structuredClone(next)),null);
 assert.equal(cue(next,state),null);
 assert.equal(cue({...state,startSeed:state.startSeed+1},next),null);
 state=next;
}
const play=(intent,sound=null)=>apply({kind:'tactic',actorId:state.battle.pending?.actorId||state.battle.active,intent},sound);
apply({kind:'walk',cell:{q:0,r:4}},'step');apply({kind:'stop'},null);
state=Square.create(map,1,'wizard');apply({kind:'engage'},null);
play({kind:'act',aim:{action:'end'}});
play({kind:'aim',aim:{action:'pick-up'}});play({kind:'cancel'});
play({kind:'aim',aim:{action:'pick-up'}});play({kind:'confirm'},'item');
play({kind:'aim',aim:{action:'move',cell:{q:2,r:3}}});
play({kind:'confirm'},'step');
const decision=state;
play({kind:'react',accept:false},'hit');
play({kind:'aim',aim:{action:'potion',target:'hero'}});play({kind:'confirm'},'heal');
state=decision;play({kind:'react',accept:true},'spell');
console.log('Public Split Level · preview, cancel, Stop and End turn silent. Walk, item acquired, drop, damage, healing potion and Feather Fall matched committed changes.');
audio.sync(false,false,'spell',true);assert.equal(clips.length,0);
audio.sync(true,false,'spell');assert.equal(clips.length,0);
for(const name of ['spell','heal']){
 audio.sync(true,true,name,true);
 const cue=clips.at(-1);assert.equal(cue.loop,false);
 const pcm=cue.buffer.getChannelData(0);
 let peak=0;for(const v of pcm)peak=Math.max(peak,Math.abs(v));
 assert.equal(pcm.length,10240);assert(peak>0&&peak<.2);
 console.log(name+' · '+pcm.length+' mono samples at 16 kHz · peak '+peak.toFixed(4));
}
assert.equal(clips.length,3);assert(clips[0].loop);
document.hidden=true;audio.sync(true,true,'spell');
assert.equal(clips.length,3);assert(clips.every(c=>c.stopped));
console.log('In-memory audio sink · muted and locked audio skipped. Hiding stopped the loop and both effects.');

// A blocked interaction must never enter the audio stream. Compare the
// same door offered normally, locked or absent from the visible board.
const original=require('../campaign/square.json');
for(const stateOfDoor of ['hidden','locked','open']){
 const doc=structuredClone(original),door=doc.floors[0].links[0];
 if(stateOfDoor!=='open')door[stateOfDoor]=true;
 const m=Square.map(doc);let s=Square.create(doc,13,'wizard');
 const events=[];
 const send=cmd=>{
   const n=Square.step(doc,s,cmd);
   const sound=cue(s,n);
   if(sound)events.push(sound);
   assert.equal(cue(n,structuredClone(n)),null);
   s=n;
 };
 const visible=Square.view(m,s).links.some(l=>l.id===door.id);
 assert.equal(visible,stateOfDoor!=='hidden');
 if(stateOfDoor!=='open'){
   const frozen=JSON.stringify(s);
   assert.throws(()=>send({kind:'passage',id:door.id}));
   assert.equal(JSON.stringify(s),frozen);assert.deepEqual(events,[]);
 }else{
   send({kind:'passage',id:door.id});
   if(s.walk)send({kind:'finish'});
   assert.equal(s.floor,door.to);
   assert.deepEqual(events,['step','arrive']);
 }
 console.log('PASS',stateOfDoor,'door, effects',events.join(', ')||'silent','and no duplicate on repeat view.');
}
