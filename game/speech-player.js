// Shared one-shot speech channel. The master mixer owns focus, mute and unlock.
// The existing live caption stays readable even if decoding or playback fails.
globalThis.SceneSpeech=(()=>{
  'use strict';
  const seen=new Set(),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
  const encoder=new TextEncoder();
  async function digest(bytes){
    const result=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(result),x=>x.toString(16).padStart(2,'0')).join('');
  }
  let job=null;
  function stop(){
    const pending=job;
    if(!pending)return;
    job=null;
    if(pending.source){
      const source=pending.source;
      source.onended=null;
      try{source.stop()}catch{}
      try{source.disconnect()}catch{}
    }
    if(pending.ducked)try{pending.mixer.duck(false)}catch{}
  }
  async function reveal(play,view,caption,current){
    let token;
    try{
      const {cue:c,bytes}=view.speech;
      if(!c||c.v!==1||seen.has(c.occurrence)||![c.occurrence,c.stamp,c.voice,c.clip,c.textDigest].every(hex)||
         !Number.isSafeInteger(c.revision)||c.revision<1||c.revision!==view.revision||
         !['hero','ally'].includes(c.actor)||c.actor!==view.actor||c.stamp!==view.stamp||
         view.pending||view.paused||view.encounter||view.stepReceipt||
         !(c.role==='npc'&&c.slot==='last'||c.role==='narrator'&&c.slot==='text')||
         typeof bytes!=='string'||bytes.length>588060||bytes.length<5900)return false;
      const text=c.slot==='last'?view.journal.at(-1):view.text;
      if(typeof text!=='string'||!text||text.length>450||!caption?.isConnected||
         caption.textContent!==text||!current())return false;
      stop();
      seen.add(c.occurrence);
      if(seen.size>128)seen.delete(seen.values().next().value);
      const mixer=globalThis.SceneSound,ctx=mixer?.context;
      if(!ctx||ctx.state!=='running'||!mixer.speechEnabled||document.hidden)return false;
      token=job={mixer};
      const live=()=>job===token&&mixer.speechEnabled&&ctx.state==='running'&&
        !document.hidden&&caption.isConnected&&caption.textContent===text&&current();
      const raw=Uint8Array.from(atob(bytes),c=>c.charCodeAt(0));
      const bound=JSON.stringify([play,c.actor,c.revision,c.stamp,c.slot,c.role,c.voice,c.textDigest,c.clip]);
      const [line,clip,key]=await Promise.all([digest(encoder.encode(text)),digest(raw),digest(encoder.encode(bound))]);
      if(line!==c.textDigest||clip!==c.clip||key!==c.occurrence||!live())throw Error();
      const buffer=await ctx.decodeAudioData(raw.buffer);
      if(!live()||buffer.numberOfChannels!==1||!(buffer.duration>=.09&&buffer.duration<=10.01))throw Error();
      const src=token.source=ctx.createBufferSource();
      src.buffer=buffer;src.connect(ctx.destination);
      src.onended=()=>{if(job===token)stop()};
      token.ducked=true;mixer.duck(true);src.start();
      return true;
    }catch{if(token&&job===token)stop();return false}
  }
  addEventListener('sceneaudiochange',()=>{if(!globalThis.SceneSound?.speechEnabled)stop()});
  addEventListener('blur',stop);
  addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  return Object.freeze({reveal,stop});
})();
