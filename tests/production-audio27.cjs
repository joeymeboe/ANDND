// Test the actual loop generator with scheduled stops on a local audio sink.
// Observe all connected sources, including overlap during fast mode changes.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const current=fs.readFileSync('ANDND-Play.html','utf8');
const signed=require('./pinned-android-html.cjs')('0.26');
const read=html=>html.split('\n;\n').find(body=>body.includes('function adventureAudio(){'));
const source=fs.readFileSync('game/area-art.js','utf8');a(current.includes(source));
function run(html,old){
 const document={hidden:false},clips=[],connected=new Set(),now={seconds:0};
 class AudioContext{
   constructor(){this.state='running'}
   get currentTime(){return now.seconds}
   createBuffer(n,length,rate){
     a.equal(n,1);a.equal(rate,16000);
     const samples=new Float32Array(length);
     return {getChannelData:()=>samples};
   }
   createBufferSource(){
     return {connect(){},disconnect(){connected.delete(this)},start(){clips.push(this);connected.add(this)},stop(t){this.end=t??now.seconds}};
   }
   createGain(){return {gain:{cancelAndHoldAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}}}
   async suspend(){this.state='suspended'}
   async resume(){this.state='running'}
 }
 const audio=vm.runInNewContext(read(html)+'\n;adventureAudio()',{document,AudioContext});
 function advance(seconds){
   now.seconds+=seconds;
   for(const c of clips)if(c.end<=now.seconds&&!c.finished){c.finished=true;c.onended?.()}
 }
 const loops=()=>[...connected].filter(c=>c.loop).length;
 audio.sync(false,false,'item',true);audio.sync(true,false,'step');a.equal(clips.length,0);
 audio.sync(true,false,null,true);a.equal(loops(),1);
 for(let i=0;i<40;i++)audio.sync(true,false,null);
 a.equal(loops(),1);a.equal(clips.length,1);
 for(let i=0;i<6;i++){
   advance(.035);audio.sync(true,i%2===0,null);
   if(!old)a.equal(loops(),2);
 }
 const count=loops();advance(.6);a.equal(loops(),1);
 if(old){a(count>2);return count}
 for(const [i,label] of ['Exploration','Battle'].entries()){
   const track=clips[i].buffer.getChannelData(0);
   a.equal(track.length,16*16000);
   let peak=0,total=0,slope=0;
   track.forEach((n,j)=>{a(Number.isFinite(n));peak=Math.max(peak,Math.abs(n));total+=n*n;
     if(j>0)slope=Math.max(slope,Math.abs(n-track[j-1]));
   });
   const seam=Math.abs(track.at(-1)-track[0]);
   a(peak<.25&&peak>.01&&seam<=slope);
   console.log(label,'16 s mono at 16 kHz · peak',peak.toFixed(4),'RMS',Math.sqrt(total/track.length).toFixed(4),
    'wrap step',seam.toFixed(6),'max step',slope.toFixed(6));
 }
 const sounds=['step','item','hit','ring','arrive','spell','heal'];
 for(const cue of sounds){
   const before=clips.length;audio.sync(true,false,cue);a.equal(clips.length,before+1);
   const c=clips.at(-1);a(!c.loop);a.equal(c.buffer.getChannelData(0).length,10240);
   c.end=now.seconds+.64;advance(.65);a.equal(connected.size,1);
 }
 document.hidden=true;audio.sync(true,false,'item');a.equal(connected.size,0);
 document.hidden=false;audio.sync(true,true,'hit');a.equal(loops(),0);
 audio.sync(true,true,null,true);a.equal(loops(),1);a.equal(connected.size,1);
 audio.sync(false,false);a.equal(connected.size,0);
 return count;
}
console.log('Previous rapid switch connected loops',run(signed,true));
console.log('PASS 6 rapid transitions, maximum connected music loops',run(current,false),'during fade and one after. Seven local effects. Cold mute, hidden, foreground and unload checked.');

