// Android 0.44 connects directly. Older hosts and fixtures use the file bridge.
const DMConnect=(()=>{
 'use strict';
 if(globalThis.ZeroLink&&typeof ZeroConnect44==='function')return ZeroConnect44(globalThis.ZeroLink);
 const L=DMLink,folder=globalThis.DMFolder;
 const available=!!(folder&&globalThis.crypto?.subtle);
 let key=null,picker=null,flight=null,dialog=null,job=null,campaignPair=null,recovery=null,rules=false,rulesUnavailable=false;
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const fail=()=>{throw Error('Link unavailable')};
 const folderIssues={
   GRANT:'Choose a folder in internal storage and allow read and write access.',
   FOLDER:'Android could not list the folder or create files in it.',
   EXTRA:'This folder contains another file. Choose the dedicated desktop folder.',
   DOCUMENT:'Android returned a file outside the selected folder.',
   TYPE:'Android reported an unexpected file type for a DM file.',
   FLAGS:'Android reported a duplicate, incomplete or unavailable DM file.',
   ASK_OPEN:'Android could not open the existing request file.',
   REPLY_OPEN:'Android could not open the desktop reply file.',
   FILE:'A DM file is too large or is not a regular file.',
   LOCATION:'Android could not verify the location of a DM file.',
   CONTENT:'A DM file is empty, incomplete or unreadable.',
   WRITE:'Android could not save the request in this folder.',
   INTERRUPTED:'Folder access was interrupted. Keep the game open while linking.'
 };
 const folderIssue=(code,fallback)=>Object.hasOwn(folderIssues,code)?folderIssues[code]:fallback;
 function connected(){try{return !!key&&folder.ready()}catch{return false}}
 window.dmFolderPicked=status=>{if(picker)picker(status)};
 window.dmFolderDone=(id,status,body)=>{
   if(flight?.id===id)flight.finish(status,body);
 };
 async function io(body){
   if(flight)await flight.idle;
   return new Promise((resolve,reject)=>{
     if(!connected()||flight){reject(Error());return}
     let done;
     const id=L.token(),idle=new Promise(r=>{done=r});
     const finish=(status,data)=>{
       if(flight?.id!==id)return;
       clearTimeout(timer);flight=null;done();
       if(status==='ok'||status==='empty')resolve(data||'');
       else reject(Error(status));
     };
     const timer=setTimeout(()=>finish('timeout'),4000);
     flight={id,finish,idle};
     try{if(!(body?folder.write(id,body):folder.read(id)))finish('error')}
     catch{finish('error')}
   });
 }
 function close(){
   if(!dialog)return false;
   job=null;picker=null;
   const former=dialog;dialog=null;
   former.close();former.remove();return true;
 }
 function current(j){return job===j&&dialog===j.panel&&!document.hidden&&j.panel.open}
 function node(tag,text,cls=''){
   const el=document.createElement(tag);el.className=cls;
   if(text)el.textContent=text;
   return el;
 }
 function disconnect(){
   key=null;campaignPair=null;recovery=null;rules=false;rulesUnavailable=false;
   try{folder?.forget()}finally{close()}
 }
 function linked(){return !!campaignPair&&connected()}
 async function play(request,signal,onReplay){
   if(!linked()||dialog||job||!['resume','rules-capability'].includes(request.op))fail();
   const pair=campaignPair,owner=key;
   const guard=()=>{if(signal.aborted||key!==owner||pair!==campaignPair||document.hidden||!linked())fail()};
   const gzip=typeof DecompressionStream==='function';
   let token='',count=1,compressed=false,encoded='';
   for(let n=0;n<count;n++){
     const id=L.token(),message=n?{kind:'more',id,pair,token,n}:{kind:'campaign',id,pair,request,gzip};
     const wire=await L.seal(owner,'ask',message);
     guard();
     await io(wire);
     let deadline=Date.now()+15000,replaying=false,result;
     while(Date.now()<deadline){
       guard();await delay(replaying?1100:290);guard();
       const text=await io();
       if(!text)continue;
       let packet;
       try{packet=await L.open(owner,'reply',text)}catch{continue}
       if(packet.id!==id)continue;
       if(packet.kind==='replaying'&&request.op==='resume'&&!n){
         Area.keys(packet,'kind id');
         if(!replaying){
           replaying=true;deadline=Date.now()+600000;onReplay?.();
         }
         continue;
       }
       result=packet;break;
     }
     guard();
     if(result?.kind==='unavailable')throw Error('CAMPAIGN_UNAVAILABLE');
     Area.keys(result,'kind id token n count compressed data');
     if(!n)({token,count,compressed}=result);
     if(result.kind!=='page'||!L.hex(token,40)||token!==result.token||n!==result.n||
       count!==result.count||!Area.integer(count,1,52)||typeof compressed!=='boolean'||
       compressed!==result.compressed||compressed&&!gzip||typeof result.data!=='string'||result.data.length>5200)fail();
     encoded+=result.data;
   }
   let bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
   if(compressed){
     const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
     const out=new Uint8Array(192000);
     let used=0;
     try{
       for(;;){
         const {value,done}=await stream.read();
         if(done)break;
         out.set(value,used);used+=value.length;
       }
     }finally{await stream.cancel()}
     bytes=out.subarray(0,used);
   }
   guard();if(bytes.length>192000)fail();
   return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 }
 function show({review}){
   if(!available||dialog)return;
   const box=dialog=node('dialog','','dm-connect');
   const title=node('h2','Desktop DM');
   const section=node('div','','link-body');
   title.setAttribute('aria-live','polite');
   const back=node('button','Back','link-back');
   const head=node('header');
   head.append(title,back);back.onclick=close;
   box.append(head,section);box.ariaLabel='Desktop DM';
   // Inside the game root to retain the same modal and focus boundary.
   document.getElementById('areaRoot').append(box);
   box.oncancel=e=>{e.preventDefault();close()};
   function content(name){
     title.textContent=name;section.replaceChildren();box.scrollTop=0;
     if(box.open)back.focus({preventScroll:true});
   }
   function line(text,cls=''){section.append(node('p',text,cls))}
   function button(text,fn,cls=''){
     const b=node('button',text,cls);b.type='button';b.onclick=fn;
     section.append(b);return b;
   }
   function fallback(text){
     content('Couldn’t link desktop');
     line(text,'link-status');
     button('Try again',setup,'link-gold');
     button('Back to campaign',close);
   }
   function setup(){
     content('Link desktop');
     line('Start the campaign host on your computer. Enter its temporary code, then choose Documents/ANDND/DM on your phone.');
     const label=node('label','Pairing code');
     const input=node('input');input.type='password';input.autocomplete='off';
     input.autocapitalize='off';input.maxLength=39;input.spellcheck=false;
     input.placeholder='32 hex digits';label.append(input);section.append(label);
     const message=node('p','','link-status');message.setAttribute('role','status');section.append(message);
     // Only keep the non-exportable key for this dialog. Editing invalidates it.
     let pendingKey=null;
     input.oninput=()=>{pendingKey=null;input.placeholder='32 hex digits';message.textContent=''};
     const choose=button('Choose shared folder',async()=>{
       if(choose.disabled||picker)return;
       choose.disabled=true;
       try{
         pendingKey=pendingKey||await L.pairing(input.value);
         input.value='';input.placeholder='Code ready — type to replace';
       }catch{message.textContent='Enter the 32 digits and letters shown on your desktop.';choose.disabled=false;return}
       if(dialog!==box)return;
       message.textContent='';
       picker=status=>{
         picker=null;
         if(dialog!==box)return;
         choose.disabled=false;
         if(status!=='ok'){
           message.textContent=status==='cancel'?'Folder selection cancelled.':
             folderIssue(status,'Choose a local subfolder containing only the two DM files, or an empty one.');
           return;
         }
         key=pendingKey;pendingKey=null;campaignPair=null;recovery=null;
         verify();
       };
       try{if(!folder.choose())picker('error')}catch{picker?.('error')}
     },'link-gold');
   }
   async function verify(){
     const j=job={id:L.token(),pair:key,end:Date.now()+15000,panel:box};
     content('Checking desktop');
     line('Verifying your shared folder. No words or choices are sent.','link-status');
     button('Cancel',close);
     const valid=()=>current(j)&&j.pair===key&&Date.now()<=j.end;
     let reason='Android could not write the connection check. Choose the dedicated folder again.';
     try{
       const wire=await L.seal(j.pair,'ask',{kind:'campaign-pair',version:1,id:j.id});
       if(!valid())fail();
       await io(wire);
       reason='No new reply appeared within 15 seconds. Check that the desktop is using the same folder.';
       while(valid()){
         await delay(480);
         if(!valid())break;
         let data;
         try{data=await io()}catch(error){
           reason=error.message==='timeout'?'Android took too long to read the shared folder.':
             'Android could not read the reply. Disconnect and select the dedicated folder again.';
           throw error;
         }
         if(!data)continue;
         let p;
         try{p=await L.open(j.pair,'reply',data)}catch{
           reason='A reply arrived but could not be verified. Check the current desktop code.';
           continue;
         }
         if(!valid()||p.id!==j.id){
           reason='The reply was late or belonged to an earlier connection check.';
           continue;
         }
         reason='The reply format did not match. Check the phone and desktop versions.';
         const hasRecovery=Object.hasOwn(p,'recover');
         Area.keys(p,'kind version id pair'+(hasRecovery?' recover':''));
         if(hasRecovery&&!L.hex(p.recover,32))fail();
         if(p.kind!=='campaign-ready'||p.version!==1||!L.hex(p.pair,40))fail();
         job=null;campaignPair=p.pair;recovery=p.recover??null;rules=false;rulesUnavailable=false;close();
         // This is a read-only query after the legacy pairing exchange.
         // Older hosts refuse it and remain fully usable for ordinary play.
         const owner=campaignPair,signal=new AbortController().signal;
         try{
           const capability=(await play({op:'rules-capability'},signal)).rules;
           rules=capability===1;rulesUnavailable=capability===0;
         }catch{}
         if(owner===campaignPair&&linked())review();
         return;
       }
       fail();
     }catch(error){
       if(current(j)){job=null;fallback(folderIssue(error.message,reason))}
     }
   }
   setup();
   box.showModal();
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&job)close()});
 window.addEventListener('pagehide',disconnect);
 return {show,close,available,linked,playable:id=>!!id&&linked(),play,disconnect,get rules(){return rules&&linked()},get rulesUnavailable(){return rulesUnavailable&&linked()},recovery:()=>linked()?recovery:null};
})();
