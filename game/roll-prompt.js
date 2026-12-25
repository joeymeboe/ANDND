// Own one visible offer. Acknowledgement, retry and recovery belong to the
// session. No gesture may dispatch twice, including on a delayed reply.
window.RollPrompt=(()=>{
 'use strict';
 let active=null,enabled=false;
 const key='andnd.roll.shake.1';
 try{enabled=localStorage.getItem(key)==='on'}catch{}
 function mount(container,{token,current=()=>true,onRoll,onCancel}){
   active?.dispose();
   if(typeof token!=='string'||!token||typeof onRoll!=='function'||typeof onCancel!=='function')
     throw Error('Missing roll offer');
   const bridge=window.ShakeRoll;
   const controls=document.createElement('section');
   controls.className='roll-prompt';
   let busy=false,ticket=null,hardware=false;
   try{hardware=bridge?.available()===true}catch{}
   function button(label,cls,fn){
     const b=document.createElement('button');
     b.type='button';b.className='ar-wide '+cls;b.textContent=label;b.onclick=fn;
     controls.append(b);return b;
   }
   const roll=button('Roll','ar-main',submit);
   const cancel=button('Cancel','ar-line',back);
   const toggle=button('Shake to roll','ar-line',()=>{
     if(!eligible()||!hardware)return;
     enabled=!enabled;
     try{localStorage.setItem(key,enabled?'on':'off')}catch{}
     refresh();
   });
   const note=document.createElement('p');
   note.setAttribute('role','status');controls.append(note);
   container.append(controls);
   function eligible(){
     return active===handle&&!busy&&controls.isConnected&&current(token)===true;
   }
   function foreground(){
     const box=roll.getBoundingClientRect();
     return !document.hidden&&document.hasFocus()&&box.height>0&&box.bottom>0&&box.top<innerHeight&&
       box.left<innerWidth&&box.right>0&&getComputedStyle(roll).visibility==='visible'&&
       !controls.closest('[hidden],[inert],[aria-hidden="true"]');
   }
   function stop(){
     const id=ticket;ticket=null;
     if(id)try{bridge.disarm(id)}catch{}
   }
   function refresh(){
     if(active!==handle)return;
     stop();
     const live=eligible();
     roll.disabled=toggle.disabled=!live;
     cancel.disabled=busy;
     toggle.hidden=!hardware;
     toggle.textContent=enabled?'Shake to roll · On':'Shake to roll · Off';
     toggle.setAttribute('aria-pressed',String(enabled));
     if(!live){note.textContent=busy?'Waiting for the desktop…':'This roll is no longer available.';return}
     if(enabled&&hardware&&foreground()){
       try{
         const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
         if(bridge.arm(id)===true)ticket=id;
       }catch{}
     }
     note.textContent=ticket?'Hold still briefly, then shake once or tap Roll.':
       hardware&&!enabled?'Tap Roll, or turn on shake for future rolls.':'Tap Roll to continue.';
   }
   function unavailable(id){
     if(!ticket||ticket!==id)return;
     hardware=false;refresh();
   }
   function shake(id){
     if(!ticket||ticket!==id)return;
     if(!eligible()||!foreground()){stop();return}
     try{if(!bridge.consume(id)){refresh();return}}catch{unavailable(id);return}
     submit();
   }
   function submit(){
     if(!eligible()||!foreground()){globalThis.AppTrace?.mark(55,5,21);stop();return}
     globalThis.AppTrace?.mark(55);
     busy=true;refresh();
     function failed(){
       globalThis.AppTrace?.mark(55,2,30);
       if(active===handle)note.textContent='Result unavailable. Reopen the campaign to check the roll.';
     }
     try{Promise.resolve(onRoll(token)).catch(failed)}catch{failed()}
   }
   function back(){
     if(active===handle&&!busy){const live=eligible();dispose();if(live)onCancel(token)}
     return true;
   }
   function dispose(){
     if(active!==handle)return;
     active=null;stop();observer.disconnect();visibility?.disconnect();
     document.removeEventListener('visibilitychange',refresh);
     window.removeEventListener('blur',stop);
     window.removeEventListener('focus',refresh);
     window.removeEventListener('pagehide',stop);
     window.removeEventListener('pageshow',refresh);
     controls.remove();
   }
   const visibility=typeof IntersectionObserver==='function'?new IntersectionObserver(()=>{
     if(active===handle&&enabled&&hardware&&!busy&&Boolean(ticket)!==foreground())refresh();
   }):null;
   visibility?.observe(roll);
   const observer=new MutationObserver(()=>{
     if(!controls.isConnected){dispose();return}
     if(ticket&&(!foreground()||!eligible()))refresh();
   });
   observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,
     attributeFilter:['hidden','inert','aria-hidden']});
   const handle=active={dispose,refresh,back,shake,unavailable};
   document.addEventListener('visibilitychange',refresh);
   window.addEventListener('focus',refresh);
   window.addEventListener('blur',stop);
   window.addEventListener('pagehide',stop);
   window.addEventListener('pageshow',refresh);
   refresh();
   if(!controls.isConnected)queueMicrotask(refresh);
   return handle;
 }
 return Object.freeze({mount,refresh:()=>active?.refresh(),shake:id=>active?.shake(id),
   unavailable:id=>active?.unavailable(id)});
})();
