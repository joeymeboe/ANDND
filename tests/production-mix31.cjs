// Exercise the packaged Web Audio composer through actual browser gain nodes.
// Only the clock and destination are replaced with an offline context.
'use strict';
const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const file=path.resolve(process.argv[2]||'ANDND-Play.html'),rate=16000;
const digest=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
async function render(rate){
 const offline=new OfflineAudioContext(1,36*rate,rate);
 const tracks=[],active=new Set();
 const Original=window.AudioContext;
 const schedule=[];
 const check=(test,msg)=>{if(!test)throw Error(msg)};
 class Sink{
   get state(){return 'running'}
   get currentTime(){return offline.currentTime}
   get destination(){return offline.destination}
   createBuffer(...args){return offline.createBuffer(...args)}
   createGain(){return offline.createGain()}
   createBufferSource(){
     const n=offline.createBufferSource(),start=n.start,disconnect=n.disconnect;
     n.start=function(...args){
       tracks.push({pcm:n.buffer.getChannelData(0),loop:n.loop,at:Math.round(offline.currentTime*rate)});
       active.add(n);return start.apply(n,args);
     };
     n.disconnect=function(...args){active.delete(n);return disconnect.apply(n,args)};
     n.addEventListener('ended',()=>active.delete(n));
     return n;
   }
   async suspend(){}
 }
 window.AudioContext=Sink;
 const score=adventureAudio();
 window.AudioContext=Original;
 const loops=()=>[...active].filter(n=>n.loop).length;
 score.sync(true,false,null,true);
 const events=[[1,false,'step'],[3,false,'item'],[5,false,'arrive'],[17,true,null],
   [18,true,'hit'],[19,true,'spell'],[20,true,'heal'],[21,true,'ring'],[34,false,null],[35,false,null]];
 const holds=events.map(([time])=>offline.suspend(time));
 const done=offline.startRendering();
 for(const [index,[time,combat,cue]] of events.entries()){
   await holds[index];
   score.sync(time<35,combat,cue);
   schedule.push([time,offline.currentTime,loops(),active.size]);
   if(time===17||time===34)check(loops()===2,'transition overlap');
   else if(time===35)check(!active.size,'disconnected');
   else check(loops()===1,'unexpected track count');
   await offline.resume();
 }
 const rendered=(await done).getChannelData(0);
 const rms=(data,start=0,n=data.length)=>Math.sqrt(data.subarray(start,start+n).reduce((s,v)=>s+v*v,0)/n);
 const samples=(start,n)=>rendered.subarray(Math.round(rate*start),Math.round(rate*(start+n)));
 const seam=[];
 for(const track of tracks.filter(t=>t.loop).slice(0,2)){
   const i=track.at+track.pcm.length;
   const jump=Math.abs(rendered[i]-rendered[i-1]);
   let max=0;
   for(let j=i-800;j<i+800;j++)max=Math.max(max,Math.abs(rendered[j]-rendered[j-1]));
   check(jump<max,'large seam step');
   seam.push({at:i/rate,jump,localPeakStep:max});
 }
 let peak=0;
 for(const v of rendered){check(Number.isFinite(v),'invalid sample');peak=Math.max(peak,Math.abs(v))}
 const cues=tracks.filter(t=>!t.loop).map(t=>{
   const n=Math.round(rate*.15);
   const backing=rendered.slice(t.at,t.at+n);
   for(let i=0;i<n;i++)backing[i]-=t.pcm[i];
   const above=20*Math.log10(rms(t.pcm,0,n)/rms(backing));
   check(Number.isFinite(above)&&above>0,'cue masked by the score');
   return {at:t.at/rate,relativeDB:above};
 });
 check(peak>0&&peak<.95&&tracks.length===10&&cues.length===7,'mix');
 check(rms(samples(35.1,.85))===0,'stale audio after stop');
 const pcm=new Int16Array(rendered.length);
 for(let i=0;i<pcm.length;i++)pcm[i]=Math.round(rendered[i]*32767);
 let b64='';
 const bytes=new Uint8Array(pcm.buffer);
 for(let i=0;i<bytes.length;i+=24576)b64+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
 return {b64,peak,rms:rms(rendered),schedule,seam,cues};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({offline:true}),errors=[];
   p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push('request')});
   p.on('pageerror',e=>errors.push(e.message));
   await p.goto(require('node:url').pathToFileURL(file).href);
   const {b64,...stats}=await p.evaluate(render,rate);
   a.deepEqual(errors,[]);
   const data=Buffer.from(b64,'base64'),h=Buffer.alloc(44);
   h.write('RIFF',0);h.writeUInt32LE(36+data.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);
   h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*2,28);
   h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(data.length,40);
   const wav=Buffer.concat([h,data]);
   a.equal(data.length,36*rate*2);
   const out=path.resolve(__dirname,'../evidence/production/27');
   fs.writeFileSync(path.join(out,'mix31.wav'),wav);
   fs.writeFileSync(path.join(out,'mix31.json'),JSON.stringify(stats,null,2)+'\n');
   console.log('Offline Chromium',browser.version(),'HTML',digest(fs.readFileSync(file)),'WAV',digest(wav));
   console.log('PASS two 16 s seams, two mode changes, 7 distinct effects, silent tail. Peak',stats.peak.toFixed(4),'RMS',stats.rms.toFixed(4));
   console.log('Boundary to local maximum step ratios',stats.seam.map(s=>(s.jump/s.localPeakStep).toFixed(3)).join(', '));
   console.log('First 150 ms cue vs backing, dB',stats.cues.map(c=>c.relativeDB.toFixed(2)).join(', '));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
