// Phone-local portraits only. Never return a thumbnail or work handle to a
// rules object, character build, journal, transport command or localStorage.
const LocalPortraits=(()=>{
 'use strict';
 const owners=new WeakMap();
 let active=null;
 const seat=k=>k==='hero'||k==='ally';
 const native=(method,...args)=>{
   try{return globalThis.PortraitPicker?.[method](...args)}catch{return undefined}
 };
 const saved=play=>typeof play==='string'&&/^[0-9a-f]{32}$/.test(play)?'p'+play:'';
 const handle=id=>typeof id==='string'&&/^[wp][0-9a-f]{32}$/.test(id);
 const operation=()=>DMLink.token().slice(0,32);
 function work(party,edition,raw=''){
   if(!party||![1,2].includes(edition))return '';
   if(!owners.has(party)){
     const token=native('begin','d'+edition,raw?Area.hash(raw):'');
     if(typeof token==='string'&&/^w[0-9a-f]{32}$/.test(token))owners.set(party,token);
   }
   return owners.get(party)||'';
 }
 function forget(party){
   const id=owners.get(party);
   if(!id)return;
   native('discard',id);owners.delete(party);
 }
 function persist(party,edition,raw){
   // A newly saved, untouched pair must also replace any previous photos.
   const id=work(party,edition);
   return !id||native('save',id,'d'+edition,Area.hash(raw))===true;
 }
 function launch(party,play){
   const id=owners.get(party);
   return !id||!!saved(play)&&native('save',id,saved(play),'')===true;
 }
 function removeOwner(play){return !!saved(play)&&native('erase',saved(play))===true}
 function noDraft(edition){if([1,2].includes(edition))native('erase','d'+edition)}
 function cancel(){
   const a=active;active=null;
   if(a)native('cancel',a.id,a.actor,a.op);
 }
 function initials(name){
   return String(name||'').trim().split(/\s+/u).slice(0,2).map(n=>Array.from(n)[0]).join('').toUpperCase()||'?';
 }
 function image(node,data,name,onFailure){
   const fallback=()=>{node.textContent=initials(name);onFailure?.()};
   if(typeof data!=='string'||data.length>262144||!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(data)){
     fallback();return false;
   }
   const img=document.createElement('img');
   img.alt='';
   img.onerror=()=>{if(node.contains(img))fallback()};
   img.src='data:image/jpeg;base64,'+data;
   node.replaceChildren(img);
   return true;
 }
 function bind(ui,anchor,id,actor,name,back){
   if(!anchor||!seat(actor))return;
   const row=document.createElement('div');
   row.className='lp-row';
   const button=document.createElement('button'),icon=document.createElement('span'),label=document.createElement('span');
   button.type='button';button.id='portrait-'+actor;button.className='lp-button ar-line';
   icon.className='lp-thumb';icon.setAttribute('aria-hidden','true');
   button.append(icon,label);row.append(button);
   const enabled=handle(id)&&typeof globalThis.PortraitPicker?.pick==='function';
   const has=image(icon,enabled?native('read',id,actor):null,name);
   label.textContent=!enabled?'Portrait · Initials':has?'Replace portrait':'Choose portrait';
   button.disabled=!enabled;
   anchor.after(row);
   const open=remove=>{
     if(!button.isConnected||!enabled||active)return;
     const restore=()=>{
       cancel();back();
       const origin=document.getElementById(button.id);
       origin?.focus({preventScroll:true});origin?.scrollIntoView({block:'nearest'});
     };
     ui.show('sessionPortrait',ui.page(remove?'Remove portrait?':'Character portrait',
       '<div class="lp-editor"><div class="lp-square" id="portrait-preview"></div>'+
       ui.copy(name||'Adventurer')+ui.copy(remove?'Use initials on this phone.':'Preview the square crop. Only this thumbnail stays on your phone.')+
       '<p role="status" id="portrait-status"></p>'+
       '<button type="button" class="ar-wide ar-main" id="portrait-apply" hidden>'+(remove?'Remove portrait':'Use portrait')+'</button>'+
       '<button type="button" class="ar-wide ar-line" id="portrait-retry" hidden>Choose another</button>'+
       '<button type="button" class="ar-wide ar-line" id="portrait-cancel">Cancel</button></div>'),restore);
     const el=k=>document.getElementById('portrait-'+k);
     const preview=el('preview'),apply=el('apply'),retry=el('retry'),status=el('status');
     const visible=()=>preview.isConnected&&apply.isConnected;
     el('cancel').onclick=()=>{if(visible())restore()};
     const prior=()=>image(preview,native('read',id,actor),name);
     prior();
     function start(){
       if(!visible())return;
       cancel();
       const op=operation();
       const a=active={op,id,actor};
       const valid=()=>active===a&&visible();
       const failed=message=>{
         if(!valid())return;
         cancel();prior();apply.hidden=true;retry.hidden=remove;status.textContent=message;
       };
       status.textContent='';apply.hidden=!remove;retry.hidden=true;
       apply.onclick=()=>{
         if(!valid()||apply.hidden)return;
         apply.disabled=true;
         if(native(remove?'remove':'accept',id,actor,op)===true){active=null;restore();return}
         apply.disabled=false;failed('Couldn’t save this change. Your previous portrait is still here.');
       };
       if(remove)return;
       status.textContent='Waiting for an image…';
       a.reply=code=>{
         if(!valid())return;
         if(code==='cancel'){restore();return}
         const bad=()=>failed('Choose a readable local JPEG, PNG or WebP up to 16 MB.');
         if(code!=='preview'){bad();return}
         const data=native('preview',id,actor,op);
         if(!image(preview,data,name,bad))return;
         const img=preview.querySelector('img');
         status.textContent='Checking preview…';
         img.onload=()=>{
           if(!valid()||!preview.contains(img))return;
           if(img.naturalWidth!==256||img.naturalHeight!==256){bad();return}
           status.textContent='';apply.hidden=retry.hidden=false;apply.focus({preventScroll:true});
         };
       };
       if(native('pick',id,actor,op)!==true)failed('Image selection is unavailable. Try again or go back.');
     }
     retry.onclick=start;start();
   };
   button.onclick=()=>open(false);
   if(has){
     const clear=document.createElement('button');clear.type='button';clear.className='ar-line lp-remove';
     clear.id=button.id+'-remove';clear.textContent='Remove';clear.onclick=()=>open(true);row.append(clear);
   }
 }
 globalThis.andndPortraitResult=(op,code)=>{
   const a=active;
   if(a&&a.op===op&&a.reply){
     const reply=a.reply;delete a.reply;reply(code);
   }
 };
 globalThis.addEventListener('pagehide',cancel);
 // Read only once per seat and open campaign. Changing a portrait or
 // returning to the home screen drops both cached local thumbnails.
 const faces=new Map();
 function showFace(node,play,actor,name,fallback){
   const id=saved(play);
   if(!id||!seat(actor))return false;
   const key=id+actor;
   if(!faces.has(key))faces.set(key,native('read',id,actor));
   return image(node,faces.get(key),name,fallback);
 }
 return Object.freeze({work,forget,persist,launch,saved,removeOwner,noDraft,cancel,bind,showFace,clearFaces:()=>faces.clear()});
})();
