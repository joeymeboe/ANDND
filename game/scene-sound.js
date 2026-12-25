// The only scene inputs are the public heading and combat indicator on
// a committed page. Never inspect room geometry, action lists or transcripts.
globalThis.SceneSound=(()=>{
 'use strict';
 const key='andnd.scene.sound.1',prefs={sound:false,music:42,air:35};
 const layers=['music','air'],buffers=new Map(),channels={};
 try{
   const x=JSON.parse(localStorage.getItem(key));
   if(x?.sound===true&&layers.every(k=>Number.isInteger(x[k])&&x[k]>=0&&x[k]<=100))prefs.sound=true;
   for(const k of layers)if(Number.isInteger(x?.[k])&&x[k]>=0&&x[k]<=100)prefs[k]=x[k];
 }catch{}
 const native=globalThis.SceneFocus,Audio=globalThis.AudioContext;
 let ctx,master,scene,accent,task,unlocked=false,ducked=false,shown=true,focused=document.hasFocus(),
   online=true,hostReady=!native,permission=!native,requested=false,failed=false;
 const foreground=()=>online&&hostReady&&shown&&focused&&!document.hidden;
 const audible=()=>prefs.sound&&foreground()&&permission&&!!scene;
 const notify=()=>window.dispatchEvent(new Event('sceneaudiochange'));
 function ramp(param,value,time=.12){
   if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(ctx.currentTime);
   else{const start=param.value;param.cancelScheduledValues(ctx.currentTime);param.setValueAtTime(start,ctx.currentTime)}
   param.linearRampToValueAtTime(value,ctx.currentTime+time);
 }
 function kill(v){
   if(!v)return;
   v.node.onended=null;
   try{v.node.stop()}catch{}
   v.node.disconnect();v.bus.disconnect();
 }
 function quiet(suspend=true){
   clearTimeout(task);
   if(!ctx)return;
   for(const c of Object.values(channels)){kill(c.now);kill(c.old);c.now=c.old=null}
   kill(accent);accent=null;
   if(suspend)ctx.suspend().catch(()=>{});
 }
 function fault(){failed=true;quiet();release();notify()}
 function release(){
   if(!native||!requested)return;
   requested=permission=false;
   try{native.release()}catch{}
 }
 function init(){
   if(ctx||failed||!Audio)return;
   ctx=new Audio();
   master=ctx.createGain();master.gain.value=ducked?.2:1;master.connect(ctx.destination);
   for(const k of layers){
     const volume=ctx.createGain();volume.gain.value=prefs[k]/100;volume.connect(master);
     channels[k]={volume};
   }
 }
 function replace(k,theme){
   const c=channels[k];
   if(c.now?.theme===theme)return;
   const id=k+theme;
   if(!buffers.has(id)){
     const data=SceneScore.render(theme,k),buf=ctx.createBuffer(1,data.length,SceneScore.rate);
     buf.copyToChannel(data,0);buffers.set(id,buf);
   }
   kill(c.old);
   const last=c.old=c.now;
   if(last){
     ramp(last.bus.gain,0,.55);
     last.node.onended=()=>{if(c.old===last){kill(last);c.old=null}};
     last.node.stop(ctx.currentTime+.58);
   }
   const node=ctx.createBufferSource(),bus=ctx.createGain();
   node.buffer=buffers.get(id);node.loop=true;
   node.connect(bus);bus.connect(c.volume);bus.gain.value=0;
   c.now={theme,node,bus};node.start(0,ctx.currentTime%node.buffer.duration);
   ramp(bus.gain,1,.55);
 }
 function mix(){
   clearTimeout(task);
   if(!Audio||!prefs.sound||!foreground()||!scene||!unlocked||failed){quiet();release();return}
   if(native&&!requested){
     requested=true;
     permission=native.request()===true;
     if(!permission)requested=false;
   }
   if(!permission){quiet();return}
   init();
   // A queued suspension can still report running until its promise settles.
   ctx.resume().catch(fault);
   // Build at most one missing bed per task, only after a settled view.
   let i=0;
   function step(){
     if(!audible())return;
     try{
       const k=layers[i++];
       if(prefs[k])replace(k,scene.theme);
       else{
         const c=channels[k];kill(c.old);kill(c.now);c.old=c.now=null;
       }
       if(i<layers.length)task=setTimeout(step,0);
     }catch{fault()}
   }
   task=setTimeout(step,0);
 }
 function refresh(){try{mix()}catch{fault()}}
 function unlock(e){
   if(!Audio||!e.isTrusted||!prefs.sound||!foreground()||failed)return;
   try{
     if(!unlocked){
       unlocked=true;
       if(Audio){init();ctx.resume().then(()=>{if(!audible())quiet()}).catch(fault)}
     }
     if(!ctx||ctx.state!=='running'||native&&!requested)refresh();
   }catch{fault()}
 }
 function cue(){
   if(!ctx||!audible()||!prefs.air||ctx.state!=='running')return;
   kill(accent);
   const node=ctx.createOscillator(),bus=ctx.createGain(),t=ctx.currentTime;
   node.frequency.value=138;node.frequency.exponentialRampToValueAtTime(54,t+.32);
   bus.gain.value=0;bus.gain.linearRampToValueAtTime(.17,t+.02);
   bus.gain.exponentialRampToValueAtTime(.0001,t+.48);
   node.connect(bus);bus.connect(channels.air.volume);
   accent={node,bus};
   node.onended=()=>{if(accent?.node===node){kill(accent);accent=null}};
   node.start();node.stop(t+.5);
 }
 function commit(play,v,fresh){
   if(!Number.isSafeInteger(v.revision)||v.revision<0||!play)return;
   if(scene?.play===play&&scene.revision>=v.revision)return;
   const prior=scene,changed=prior&&(prior.play!==play||prior.actor!==v.actor);
   if(v.paused||v.outcome){leave();return}
   scene={play,actor:v.actor,revision:v.revision,theme:SceneScore.cue(v)};
   // A public bed is identical for either observer. Preserve its phase on
   // turn changes, but never carry an event or a private location across.
   if(accent&&(changed||scene.theme!=='clash')){kill(accent);accent=null}
   if(prior?.play===play&&prior.theme===scene.theme)return;
   if(changed)quiet(false);
   refresh();
   if(fresh&&prior&&!changed&&scene.theme==='clash')try{cue()}catch{}
 }
 function leave(){scene=null;quiet();release();notify()}
 function focus(ok,lost){
   if(!requested)return;
   permission=ok===true;
   if(lost)requested=false;
   if(permission)refresh();else quiet();
   notify();
 }
 function lifecycle(){refresh();notify()}
 addEventListener('blur',()=>{focused=false;lifecycle()});
 addEventListener('focus',()=>{focused=true;lifecycle()});
 addEventListener('pagehide',()=>{shown=false;lifecycle()});
 addEventListener('pageshow',()=>{shown=true;lifecycle()});
 document.addEventListener('visibilitychange',lifecycle);
 for(const e of ['click','keydown'])addEventListener(e,unlock,true);
 function panel(){
   const sliders=layers.map(k=>'<label style="display:block;margin:12px 0">'+
     (k==='music'?'Music':'Ambience')+' <output id="mix-'+k+'">'+prefs[k]+'%</output>'+
     '<input style="display:block;width:100%;min-height:44px;accent-color:#75caba" type="range" min="0" max="100" step="1" data-mix="'+k+'" value="'+prefs[k]+'"></label>').join('');
   return '<button type="button" class="ar-wide ar-line ca-setting" aria-pressed="'+prefs.sound+'" data-mix="sound">Sound</button>'+
     (Audio&&!failed?sliders:'<p>Music and ambience are unavailable on this device.</p>')+
     '<p role="status" id="mix-status"></p>';
 }
 function change(e){
   const target=e.target.closest?.('[data-mix]');
   if(!target)return;
   if(e.type==='click')globalThis.AppTrace?.mark(73);
   const k=target.dataset.mix;
   if(k==='sound'&&e.type==='click'){
     prefs.sound=!prefs.sound;target.setAttribute('aria-pressed',String(prefs.sound));
     if(prefs.sound)unlock(e);
   }else if(layers.includes(k)&&e.type==='input'){
     prefs[k]=Number(target.value);
     if(k==='air'&&!prefs.air){kill(accent);accent=null}
     document.getElementById('mix-'+k).textContent=prefs[k]+'%';
     if(channels[k])ramp(channels[k].volume.gain,prefs[k]/100);
   }else return;
   lifecycle();
   try{localStorage.setItem(key,JSON.stringify(prefs))}
   catch{document.getElementById('mix-status').textContent='Sound settings will last until you close the app.'}
 }
 document.addEventListener('click',change);
 document.addEventListener('input',change);
 return {commit,leave,focus,panel,host(ok){hostReady=ok===true;lifecycle()},
   connected(ok){
     if(online===ok)return;
     online=ok===true;lifecycle();
   },
   get context(){return audible()&&!failed?ctx:null},
   get speechEnabled(){return audible()&&!failed&&!!ctx},
   duck(on){ducked=on===true;if(master)ramp(master.gain,ducked?.2:1)}};
})();
