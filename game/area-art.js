// The backgrounds are shared by every reading of the same page. Reuse this
// finite set of paths, never the actions or the outcome-specific foreground.
let harborBackdrop;
function paintedHarbor(){
 if(harborBackdrop)return harborBackdrop;
 let seed=59;
 function rng(){seed=Math.imul(seed,16807)>>>0;return seed/4294967296}
 let waves='',stars='',pines='',deck='',rope='';
 for(let n=0;n<62;n++){
   stars+='<circle cx="'+~~(rng()*720)+'" cy="'+~~(rng()*130)+'" r="'+(.3+rng()).toFixed(1)+'"/>';
 }
 for(let n=0;n<195;n++){
   const y=162+~~(rng()*99),x=~~(rng()*720);
   const c=Math.abs(x-450)<(y-145)*rng()?'#ffc474':rng()<.5?'#bdd0bd':'#183a4a';
   waves+='<path d="M'+x+' '+y+'h'+(4+~~(rng()*35))+'" stroke="'+c+'"/>';
 }
 for(let i=0;i<89;i++){
   const x=i*9-30,y=132+19*Math.sin(x*.012-1),h=9+37*rng();
   if(x>296&&x<506)continue;
   pines+='<path transform="translate('+x+' '+~~y+')" d="M-9 3L-4 -5H-7L-3 -12H-5L0 -'+~~h+'L6 -10H3L9 -3H6L11 7Z"/>';
 }
 for(let i=0;i<9;i++){
   const x=332-i*8-i*i*1.35,y=184+i*4+i*i*.66,w=79+(332-x)*1.76;
   deck+='<path d="M'+~~x+' '+~~y+'h'+~~w+'l6 '+(4+i)+'h-'+~~(w+15)+'Z" stroke="#081e2b" stroke-width="2" fill="'+(i%2?'#805338':'#674734')+'"/>';
 }
 for(let i=0;i<5;i++){
   const x=340-9*i*i,y=183+5*i*i,h=21+i*11;
   for(const left of [true,false]){
     const px=left?x:734-x;
     rope+='<path d="M'+px+' '+y+'v-'+h+'" stroke="#15222a" stroke-width="'+(7+3*i)+'"/><ellipse cx="'+px+'" cy="'+(y-h)+'" rx="'+(4+i)+'" ry="2" fill="#d19255"/>';
     if(i>0)rope+='<path d="M'+px+' '+(y-h+8)+'q'+(left?1:-1)*9*i+' 27 '+(left?1:-1)*9*(2*i-1)+' '+(16-10*i)+'" stroke="#18242a" stroke-width="4" fill="none"/>';
   }
 }
 return harborBackdrop={waves,stars,pines,deck,rope};
}
// Original, resolution-independent chapter illustrations. No imported markup.
function harborPlate(kind,actions=[],ended=false){
 const target=(verb,visual)=>{
   const o=actions.find(a=>a.verb===verb);
   return o?'<g data-area="choice-'+o.n+'" style="cursor:pointer">'+visual+'</g>':'';
 };
 const ladder=target('go','<g transform="translate(470 0) skewX(-6)"><path stroke="#18222c" stroke-width="14" d="M32 -10V232M92 -10V232"/><path stroke="#a57242" stroke-width="8" d="M28 -10V229M88 -10V229"/><path stroke="#b58a58" stroke-width="7" d="M30 25H87M30 58H87M30 91H87M30 124H87M30 157H87M30 190H87M30 223H87"/><path fill="transparent" d="M12 0H115V240H12Z"/></g>');
 const token=target('take','<g transform="translate(348 217)"><ellipse rx="23" ry="11" cy="3" fill="#8d4c22"/><ellipse rx="23" ry="10" fill="#ffc465" stroke="#ffebad" stroke-width="2"/><ellipse rx="10" ry="4" fill="none" stroke="#8d4c22" stroke-width="3"/><rect x="-44" y="-51" width="88" height="91" fill="transparent"/></g>');
 const loft=kind==='loft',cliff=kind==='beacon';
 const {waves,stars,pines,deck,rope}=paintedHarbor();
 if(kind==='lockhouse'){
   const watch=x=>'<g transform="translate('+x+' 0)">'+
     '<path fill="#112237" d="M-28 181V76H-36L0 27L36 76H28V181Z"/>'+
     '<path fill="#32445a" d="M-23 178V79H-3V178Z"/><path fill="#91544a" d="M-28 72L0 32L-6 72Z"/>'+
     '<path d="M-31 77H31M-29 123H29M0 42V16" stroke="#0e1b30" stroke-width="5"/>'+
     '<circle cy="99" r="39" fill="url(#keeper)"/><path fill="#ffce78" d="M-14 108V95L-9 89L-4 95V108ZM5 108V95L10 89L15 95V108Z"/>'+
     '<path d="M-5 183L3 181L-2 212L-10 197ZM2 218L-6 233L2 224Z" fill="#eeb777" opacity=".75"/></g>';
   return '<svg class="a-plate" viewBox="0 0 720 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+
     '<defs><linearGradient id="flood" x2="0" y2="1"><stop stop-color="#121c3e"/><stop offset="1" stop-color="#9d92a6"/></linearGradient>'+
     '<radialGradient id="keeper"><stop stop-color="#ffb24c" stop-opacity=".9"/><stop offset="1" stop-color="#ffb24c" stop-opacity="0"/></radialGradient></defs>'+
     '<path fill="url(#flood)" d="M0 0H720V175H0Z"/><g fill="#f9efde">'+stars+'<circle cx="447" cy="64" r="34"/></g>'+
     '<path fill="#39435f" d="M0 123L104 66L183 108L247 79L351 123L446 86L517 114L626 43L720 98V170H0Z"/>'+
     '<g fill="#182c43">'+pines+'</g><path fill="#123240" d="M0 145H720V260H0Z"/>'+
     '<path fill="#112237" d="M0 113L720 126V167L0 174ZM265 91H555V183H265Z"/>'+
     '<path fill="#3c566b" d="M294 99H516V186H494V151Q482 122 455 112Q422 125 422 151V186H398V151Q385 123 363 112Q327 127 327 151V186H294Z"/>'+
     '<path fill="#55989e" d="M328 150H397Q396 191 426 204H290Q335 176 328 150M425 160H490Q491 190 528 198H402Q435 182 425 160"/>'+
     '<path stroke="#9bddd8" stroke-width="3" fill="none" d="M338 153Q342 185 317 199M363 154V198M446 163L442 194M481 163L489 190M284 205H419M426 198H535M334 215H396"/>'+
     '<g opacity=".7">'+waves+'</g>'+watch(285)+watch(531)+
     '<path fill="#0a1928" d="M0 162L203 181L0 246ZM720 174L619 188L720 215ZM0 258L182 224L277 260H0Z"/>'+
     '<path stroke="#091b27" stroke-width="11" d="M57 211V147M123 196V157M164 194V166M685 190V156M636 191V166"/></svg>';
 }
 const tower='<path fill="#142430" d="M68 186L93 69H147L162 182Z M80 68V58H160V68Z M84 28L120 4L155 28Z"/><rect x="91" y="30" width="59" height="26" fill="#e1a159"/><path stroke="#162334" stroke-width="6" d="M91 29v30m18 -30v30m22 -30v30m19 -30v30"/><path fill="#ffcf75" d="M115 92h8v24h-8zM119 142h10v33h-10z"/><path fill="#ffe09b" opacity=".22" d="M150 37L505 -16L475 77L150 49Z"/>';
 const lamp='<circle r="67" fill="url(#hlamp)"/><path d="M-15 -11L0 -23L15 -11L11 17H-11Z" fill="#1d2529"/><path d="M-10 -9H10L7 13H-7Z" fill="#ffbc51"/><path d="M-2 -6H4V11H-2Z" fill="#fff4bf"/>';
 return '<svg class="a-plate" viewBox="0 0 720 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+
 '<defs><linearGradient id="hsky" x2="0" y2="1"><stop stop-color="#0b2339"/><stop offset=".4" stop-color="#426676"/><stop offset=".67" stop-color="#ebb074"/><stop offset="1" stop-color="#e88d50"/></linearGradient><linearGradient id="hwater" x2="0" y2="1"><stop stop-color="#55808c"/><stop offset="1" stop-color="#0d2638"/></linearGradient><radialGradient id="hlamp"><stop stop-color="#ffd58d" stop-opacity=".86"/><stop offset="1" stop-color="#ffad3a" stop-opacity="0"/></radialGradient></defs>'+
 '<path fill="url(#hsky)" d="M0 0H720V261H0Z"/><g fill="#ffe6c1" opacity=".65">'+stars+'</g>'+
 '<circle cx="458" cy="78" r="105" fill="url(#hlamp)"/><circle cx="458" cy="78" r="31" fill="#ffe6ae"/>'+
 '<path d="M0 103L116 62L177 108L257 67L346 122L399 99L452 119L520 70L575 96L682 26L728 57V168H0Z" fill="#496274"/>'+
 '<g fill="#233f4e">'+pines+'<path d="M0 112Q135 142 232 141L332 155H0ZM492 154Q603 98 730 102V153Z"/></g>'+
 '<path d="M0 154H720V262H0Z" fill="url(#hwater)"/><g opacity=".42">'+waves+'</g>'+
 '<path fill="#ecdfbe" opacity=".27" d="M0 141Q174 146 345 138T720 137V154Q361 145 0 164Z"/>'+
 (cliff?'<path fill="#101e2a" d="M0 157L189 95L272 137L322 193L500 260H0Z"/><g transform="translate(50 -1)">'+tower+'</g>':
 ended?'':'<g fill="#172738"><path d="M374 151L459 146L444 161H393ZM392 147V130H416V148Z"/><path stroke="#152836" stroke-width="3" d="M421 149V91"/><path fill="#ecd2a4" d="M425 96L448 138L425 136Z"/><path fill="#ffc979" d="M395 134h6v7h-6zm10 0h6v7h-6z"/></g>')+
 (loft?'<g fill="#10212e"><path d="M0 0H720V18H0ZM149 0H186V260H128ZM555 0H605L618 260H571ZM0 225H720V260H0Z"/><path d="M335 0V48H384V0Z"/></g><path d="M283 149Q312 133 315 81C319 27 405 27 410 81Q413 133 441 149V157H283Z" fill="#93532e" stroke="#372a26" stroke-width="6"/><path d="M322 98Q327 49 364 52Q342 62 340 98ZM307 131H411L424 145H296Z" fill="#eba448"/><path d="M363 156V260" stroke="#d1975f" stroke-width="7"/><circle cx="362" cy="165" r="12" fill="#372a26"/>':
 (cliff?'':'<g>'+deck+rope+'</g><g stroke="#101f29" stroke-width="10" fill="none"><path d="M194 260V93Q194 68 220 68H255M243 68V100"/></g><g transform="translate(243 117)">'+lamp+'</g>'))+ladder+token+target('ring','<path fill="transparent" d="M274 30H445V255H274Z"/>')+'</svg>';
}

// Two original, locally synthesized motifs. Audio is opt-in. The browser plays
// one looping buffer with no JS polling, network access or background timer.
// Compare committed outcomes, never draft labels or the number of log lines.
// A hidden opponent changing off-screen must not disclose a new location.
function adventureCue(before,next){
 // A repeated view, older snapshot or different adventure has no new sound.
 if(!before||!next||before.map!==next.map||before.mapVersion!==next.mapVersion||
    before.startSeed!==next.startSeed||!(next.revision>before.revision))return null;
 if(before.floor!==next.floor)return 'arrive';
 if(before.itemOwner!==next.itemOwner)return 'item';
 const command=next.history.at(-1);
 if(command?.kind==='walk'||command?.kind==='passage'&&next.walk)return 'step';
 if(command?.kind!=='tactic')return null;
 const party=Object.keys(before.actors);
 const delta=id=>next.actors[id].hp-before.actors[id].hp;
 if(party.some(id=>delta(id)>0))return 'heal';
 if(party.some(id=>delta(id)<0))return 'hit';
 if(next.battle?.castId)return 'spell';
 if(before.foe?.hp>next.foe?.hp)return 'hit';
 if(party.some(id=>before.positions[id]&&next.positions[id]&&
   !SquareMap.same(before.positions[id],next.positions[id])))return 'step';
 return null;
}

function adventureAudio(){
 const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
 const rate=16000,bank=new Map(),live=new Set();
 let ctx=null,score=null;
 function buffer(id){
   if(bank.has(id))return bank.get(id);
   const music=id==='harbor'||id==='battle';
   const clip=ctx.createBuffer(1,Math.round(rate*(music?16:.64)),rate);
   const pcm=clip.getChannelData(0);
   function note(start,duration,key,level,rise=.025,decay=2){
     const freq=440*2**((key-69)/12),step=2*Math.PI*freq/rate;
     const count=Math.round(duration*rate),first=Math.round(start*rate);
     for(let i=0;i<count;i++){
       const t=i/rate,angle=i*step;
       const env=Math.min(1,t/rise,(duration-t)/.035)*Math.exp(-decay*i/count);
       pcm[(first+i)%pcm.length]+=level*env*(Math.sin(angle)+.24*Math.sin(2*angle)+.08*Math.sin(3*angle));
     }
   }
   if(music){
     const combat=id==='battle';
     const bass=combat?[38,38,34,36]:[38,41,36,33];
     const theme=combat?[62,65,69,65,64,62,57,60,58,65,62,60,55,60,64,57]:[69,72,76,74,69,65,67,64];
     bass.forEach((root,i)=>{
       note(i*4,4.5,root,.034,.55,.9);
       note(i*4+.3,3.7,root+7,.017,.75,1.3);
       if(combat)for(let j=0;j<8;j++)note(i*4+j*.5,.4,root-7,j%4?.035:.07,.008,5);
     });
     theme.forEach((pitch,i)=>note(i*16/theme.length,combat?1.5:3.25,pitch,.04,.065,3.5));
   }else{
     const cues={step:[42,49],item:[74,81],hit:[43,38],ring:[74,86],arrive:[62,69,77],
       spell:[69,81,88],heal:[64,71,76]};
     for(const [i,k] of cues[id].entries()){
       if(id==='step'){
         // A short higher tap keeps the footfall distinct from the low score.
         note(.105*i,.10,k,.12,.008,4);
         note(.105*i,.085,k+21,.075,.002,4);
       }else note(.105*i,.39,k,.105,.008,4);
     }
   }
   bank.set(id,clip);
   return clip;
 }
 function stop(){
   score=null;
   for(const {source,gain} of live){
     source.onended=null;source.stop();source.disconnect();gain.disconnect();
   }
   live.clear();
   if(ctx&&ctx.state!=='closed')ctx.suspend().catch(()=>{});
 }
 function play(id,loop){
   const source=ctx.createBufferSource(),gain=ctx.createGain();
   source.buffer=buffer(id);source.loop=loop;
   const clip={source,gain,id};source.connect(gain);gain.connect(ctx.destination);
   source.onended=()=>{live.delete(clip);source.disconnect();gain.disconnect()};
   if(loop){
     // Switching scenes again before a fade finishes must not stack loops.
     // The outgoing track was already scheduled to stop. Disconnect it now.
     for(const old of live)if(old!==score&&old.source.loop){
       old.source.onended=null;
       old.source.disconnect();old.gain.disconnect();live.delete(old);
     }
     const at=ctx.currentTime;
     gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(1,at+.45);
     if(score){
       score.gain.gain.cancelAndHoldAtTime(at);
       score.gain.gain.linearRampToValueAtTime(0,at+.45);score.source.stop(at+.46);
     }
     score=clip;
   }
   live.add(clip);source.start();
 }
 function sync(enabled,battle,cue,unlock=false){
   try{
     if(!Audio||!enabled||document.hidden){if(live.size)stop();return}
     if(!ctx){if(!unlock)return;ctx=new Audio()}
     if(ctx.state==='suspended'){
       if(!unlock)return;
       ctx.resume().catch(()=>{});
     }
     const next=battle?'battle':'harbor';
     if(score?.id!==next)play(next,true);
     if(cue&&live.size<5)play(cue,false);
   }catch{
     // A device without audio support must still be able to save and play.
     try{stop()}catch{}
   }
 }
 return {available:!!Audio,sync};
}
