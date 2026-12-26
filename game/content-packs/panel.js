// No HTML from content. Only public, installer-verified records may be
// displayed. Checking an offer never starts a download or changes a draft.
function ContentPackPanel(options){
 'use strict';
 const {installer,online,back}=options;
 const make=(tag,cls,text)=>{
   const node=document.createElement(tag);
   if(cls)node.className=cls;
   if(text!==undefined)node.textContent=text;
   return node;
 };
 const root=make('section','pack-panel'),status=make('p','pack-status');
 status.setAttribute('role','status');
 const controls=make('div'),local=make('section','ar-rule');
 root.append(status,controls,local);
 let offer=null,installed=null,prior=null,busy='',disposed=false,message='',retry=false,connected;
 const kinds={spell:'Spell',map:'Map',class:'Class',background:'Background'};
 const errors={
   offline:'Reconnect to a compatible desktop to check for content.',
   stale:'The desktop offer changed. Check again before downloading.',
   busy:'Finish the current action, then try again.',
   quota:'Free some storage on this phone, then try again.',
   cancelled:'Download cancelled.',
   version:'This content needs a newer version of ANDND.',
   capability:'Update ANDND and the desktop before using this content.',
   unapproved:'The desktop no longer approves this content.'
 };
 const bytes=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
 function button(label,onClick,primary=false){
   const btn=make('button','ar-wide '+(primary?'ar-main':'ar-line'),label);
   btn.type='button';
   btn.onclick=()=>{if(!disposed&&root.contains(btn))onClick()};
   return btn;
 }
 function rows(index,definitions){
   const list=make('div','pack-list');
   for(const entry of index.entries){
     const {name,source,kind,id,page,levels:[low,high],revision}=entry;
     const row=make('details'),title=make('summary');
     title.append(make('strong','',name),make('span','',kinds[kind]));
     const scope=low===high?'Level '+low:'Levels '+low+'–'+high;
     row.append(title,make('p','',source+' · p. '+page),make('p','',scope+' · Revision '+revision+' · '+bytes(entry.bytes)));
     const data=definitions?.[id]?.data;
     if(data){
       if(kind==='spell')row.append(make('p','','Spell level '+data.level+' · '+data.range+' ft'));
       if(kind==='background')row.append(make('p','',data.skills.join(' · ')));
       if(kind==='class'){
         row.append(make('p','','Hit die d'+data.hitDie+' · '+data.feature.name),
           make('p','','Choose '+data.choose+' skills from '+data.skills.join(', ')+'.'));
       }
       if(kind==='map'){
         const swatches=make('div','pack-swatches');
         swatches.setAttribute('aria-label','Map colors');
         for(const color of data.palette){
           const dot=make('span');dot.style.backgroundColor=color;swatches.append(dot);
         }
         row.append(swatches);
       }
     }
     list.append(row);
   }
   return list;
 }
 function read(){
   try{installed=installer.read();prior=installer.previous?.()}catch{installed=prior=null;message='Couldn’t verify the content on this phone.'}
   local.replaceChildren(make('div','ar-cap','On this phone'));
   if(installed)local.append(make('h2','',installed.index.campaign),rows(installed.index,installed.definitions));
   else local.append(make('p','','No downloaded content yet.'));
 }
 function render(){
   if(disposed||busy)return;
   controls.replaceChildren();
   connected=online();
   if(!connected){
     offer=null;
     status.textContent='Offline. Browse downloaded content here. Connect to a compatible desktop for downloads.';
     controls.append(button('Check connection',()=>{if(online())run('check');else render()}));
     return;
   }
   status.textContent=message||'Check your desktop for content. Existing campaigns keep their original rules.';
   if(offer){
     controls.append(make('div','ar-cap','Available · '+offer.index.campaign),
       button(offer.reconnect?'Reconnect installed set':'Download set · '+bytes(offer.total),()=>run('install'),true),rows(offer.index));
   }else controls.append(button(retry?'Retry':'Check for content',()=>run('check'),true));
   if(prior){
     const old=make('details','pack-prior');
     old.append(make('summary','','Previous set · '+prior.index.campaign),
       rows(prior.index),button('Use previous set',()=>run('rollback')));
     controls.append(old);
   }
 }
 function cancel(){
   if(busy!=='install')return;
   busy='stopping';
   const stopped=installer.cancel();
   status.textContent=stopped?'Cancelling download…':'Finishing installation…';
   controls.querySelector('button').disabled=true;
 }
 async function run(action){
   if(busy||disposed)return;
   if(!online()){globalThis.AppTrace?.mark(41,5,30);render();return}
   const span=globalThis.AppTrace?.begin(41);
   busy=action;retry=false;controls.replaceChildren();
   try{
     if(action==='check'){
       status.textContent='Checking the desktop…';
       const result=await installer.check();
       if(disposed)return;
       read();
       offer=result.state==='offer'&&(result.reconnect||result.index.set!==installed?.digest)?result:null;
       message=offer?.reconnect?'The desktop needs a new receipt for this saved set.':
         offer?'Download the complete set for '+offer.index.campaign+'. Existing saves keep their original rules.':
         result.state==='empty'?'No new content is available.':'The latest set is already installed.';
     }else if(action==='rollback'){
       offer=null;
       status.textContent='Verifying the previous set…';
       await installer.rollback();
       if(disposed)return;
       read();message='Previous set restored. Existing campaigns keep their original rules.';
     }else{
       const selected=offer;offer=null;
       const meter=make('progress');meter.max=selected.total;meter.value=0;
       meter.setAttribute('aria-label','Download progress');
       status.textContent='Downloading…';
       controls.append(meter,button('Cancel download',cancel));
       await installer.install(selected,({received,total})=>{
         if(disposed||busy!=='install')return;
         meter.max=total;meter.value=received;
         status.textContent='Downloading · '+bytes(received)+' of '+bytes(total);
       });
       if(disposed)return;
       read();message='Content installed. Existing saves keep their original rules.';
     }
   }catch(e){
     if(disposed)return;
     offer=null;read();retry=true;
     message=Object.hasOwn(errors,e?.code)?errors[e.code]:'Couldn’t verify the download. Check again.';
   }finally{
     globalThis.AppTrace?.end(span,disposed?3:retry?2:1,disposed?28:retry?30:45);
     busy='';render()
   }
 }
 root.refresh=()=>{
   if(connected===online()||busy||disposed)return;
   message='';render();
 };
 root.dispose=()=>{
   if(disposed)return;
   disposed=true;
   if(busy==='install')installer.cancel();
 };
 root.back=()=>{
   if(!disposed){root.dispose();back()}
   return true;
 };
 async function show(){
   busy='opening';
   status.textContent='Opening saved content…';
   try{await installer.ready?.()}
   catch{message='Saved content is unavailable. Reopen this panel to retry.'}
   if(disposed)return;
   busy='';read();render();
 }
 show();return root;
}
if(typeof module!=='undefined')module.exports=ContentPackPanel;
