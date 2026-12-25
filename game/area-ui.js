// Adventure shelf and filtered reader. Both use the same transaction and Back path.
const AreaUI=(()=>{
 'use strict';
 const S=AreaStore,P=AreaPlay,root=document.getElementById('areaRoot');
 const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const button=(id,label,style='',symbol='')=>'<button type="button" class="'+style+'" id="'+id+'" data-area="'+id+'">'+
   (symbol?icon(symbol):'')+'<span>'+esc(label)+'</span></button>';
 const row=html=>'<div class="ar-row">'+html+'</div>';
 const note=text=>'<div class="ar-result" role="status">'+esc(text)+'</div>';
 const cap=x=>'<div class="ar-cap">'+esc(x)+'</div>';
 const title=x=>'<h1>'+esc(x)+'</h1>';
 const copy=x=>'<p class="ar-copy">'+esc(x)+'</p>';
 const head=(t,action='')=>'<header>'+title(t)+action+'</header>';
 const closeButton=button('areaBack','Back','ar-line ar-small','back');
 const page=(t,x)=>head(t,closeButton)+x;
 const ferry=Area.read(FerryData);
 const beacon=Area.read(Area.pack({format:1,campaign:'beacon-watch',area:'quay',revision:1,rules:'5e-2014',title:'Beacon Watch',
    entry:'quay',places:[{id:'quay',name:'Watch post',text:'The watch has gone quiet. Find the amber lens and clear the way for the next keeper.'}],
    items:[],people:[],routes:[],events:[],facts:[],clock:null,encounter:{at:'quay',label:'Explore the watch',map:SquareDemo}}));
 const floodgate=Area.read(Area.pack({...LockhouseStory,encounter:{at:LockhouseStory.entry,
   label:'Enter the lockhouse',map:LockhouseMap,victoryFact:'power-restored'}}));
 const settings=()=>vault.data;
 const slot=()=>vault.current;
 const audio=adventureAudio();
 // Focus and visibility can arrive in either order. A cold page has
 // no permission to start audio until a player gesture on this shelf.
 let focused=true,interacted=false;
 const sound=(cue,unlock=false)=>audio.sync(focused&&visible()&&vault&&!settings().muted,screen==='board'&&!!slot()?.board?.battle,cue,unlock);
 // Keep the caller, never its DOM subtree, text, or a player's typed words.
 const callers=new Map();
 let activating='',returning=false;
 const builtins=[floodgate,ferry,beacon];
 const publicDigests=builtins.map(a=>a.digest);
 function desktop(mode){
   const b=slot();
   if(b?.play.partyBuild||b?.board?.heroBuild||!DMConnect.available||!publicDigests.includes(b.area.digest)||b.play.writer!=='app')return null;
   const play=b.play.play;
   return text=>{
     Area.valid(slot().play.play===play&&screen===(mode==='story'?'ask':'board'));
     return DMLink.task(slot(),text,publicDigests,mode);
   };
 }
 let vault=null,prior=null,screen='',backTo=null,pattern='',notice='',pending=null,busy=false,draftTimer,io=null;
 let unsaved=null;
 const visible=()=>!root.hidden;
 const campaign=CampaignUI({show,button,page,cap,copy,row,esc,note,savedBuild,settings,
   leave:()=>shelf(false)});
 function open(){
   if(!visible()){
     prior={paused,focus:document.activeElement};
     cancelInput();Joystick.release();paused='area';
     for(const e of document.body.children)if(e!==root&&e.tagName!=='SCRIPT'&&!e.inert){e.inert=true;e.dataset.areaHidden='1'}
     root.hidden=false;
   }
 }
 function unmount(){
   campaign.cleanup();
   if(typeof Atlas!=='undefined')Atlas.unmount();
   callers.clear();audio.sync(false);
   DMConnect.close();
   if(SquareUI.active)SquareUI.unmount();
   clearTimeout(draftTimer);root.replaceChildren();root.hidden=true;
   for(const e of document.querySelectorAll('[data-area-hidden]')){e.inert=false;delete e.dataset.areaHidden}
   paused=prior.paused;dirty=true;prior.focus?.focus({preventScroll:true});prior=null;
   screen='';pending=null;notice='';backTo=null;unsaved=null;managed=null;
   syncStreetFrame();
 }
 function leave(){
   if(vault&&!vault.recovered&&(!vault.revision||vault.data.mode!=='lane'))vault.commit({...settings(),mode:'lane'});
   unmount();
 }
 function show(name,html,back,wide=false){
   campaign.cleanup();
   if(typeof Atlas!=='undefined')Atlas.unmount();
   DMConnect.close();
   if(SquareUI.active)SquareUI.unmount();
   const prior=screen,top=root.querySelector('.ar-page')?.scrollTop||0;
   if(!returning&&prior!==name&&activating)callers.set(prior,{id:activating,top});
   screen=name;backTo=back;
   root.classList.toggle('ar-large',!!vault?.data.large);
   root.classList.toggle('ar-still',!!vault?.data.still);
   const alert=notice?'<div class="ar-warning" role="alert">'+esc(notice)+'</div>':'';
   notice='';
   root.innerHTML='<main tabindex="-1" class="ar-page"><div class="ar-inner'+(wide?' ar-spread':'')+'">'+alert+html+'</div></main>';
   const main=root.firstChild,heading=root.querySelector('h1');
   if(heading){heading.id='areaTitle';main.setAttribute('aria-labelledby',heading.id)}
   const origin=returning?callers.get(name):prior===name&&['options','rings'].includes(name)?{id:activating,top}:null;
   const opener=origin?.id&&el(origin.id);
   if(opener&&root.contains(opener)&&!opener.disabled){
     main.scrollTop=origin.top;
     opener.focus({preventScroll:true});opener.scrollIntoView({block:'nearest'});
   }else main.focus({preventScroll:true});
   sound();
 }
 const fullSave=error=>error?.message==='Save too large'||error?.name==='QuotaExceededError';
 const writeFailure=error=>fullSave(error)||error?.message==='Could not commit'||error?.message==='Save readback failed';
 function returnDraft(){
   vault=S.open();
   const b=slot();
   // Never carry a failed edit into a different turn, author or play.
   if(unsaved&&b&&b.play.writer==='app'&&b.draft===unsaved.prior&&
      Area.hash(Area.canonical(b.play))===unsaved.turn){
     const text=unsaved.text;
     unsaved=null;ask();el('areaText').value=text;el('areaText').focus();return;
   }
   unsaved=null;shelf(false);
 }
 function failure(error){
   busy=false;
   if(error?.message==='No room for a follow-up'){
     notice='One turn remains. This choice needs another turn to finish. Export the current play from Menu.';
     read();return;
   }
   const full=fullSave(error),editable=writeFailure(error)&&vault?.data.slots.length;
   if(editable&&screen==='ask'&&el('areaText')&&el('areaText').value!==slot().draft){
     clearTimeout(draftTimer);
     unsaved={turn:Area.hash(Area.canonical(slot().play)),prior:slot().draft,text:el('areaText').value};
   }
   show('error',head('Adventure paused')+copy(error?.newer?
     'This save needs a newer version of ANDND. Both copies are preserved.':
     full?'There isn’t enough space to save this choice. Your last saved turn is safe. Export a play before removing it to free space.':
     'Your last saved turn is still on this device. Check available space and reopen your adventures before continuing.')+
     (editable&&unsaved?note('Your latest edit is only in memory. Return to the draft before leaving or reloading.')+
       button('returnDraft','Return to draft','ar-wide ar-main','undo'):'')+
     (editable?button('manageSaves','Manage saves','ar-wide ar-line','journal'):'')+
     button('areaReload','Reopen adventures','ar-wide ar-main','undo')+button('areaLane','Back to Bell Lane','ar-wide'),
     editable&&unsaved?returnDraft:unmount);
 }
 
 function savedBuild(){
   try{return PartyLedger.loadDraft()?.draft||null}catch{return null}
 }
 function shelf(){throw Error('Retired adventure selector')}
 function locationOf(b){
   const board=b.board;
   if(b.play.ending)return 'Finished';
   if(board&&b.area.encounter.map.encounters){
     if(board.outcome==='defeat')return 'Party fell';
     if(b.play.cleared)return b.area.digest===floodgate.digest?'Back on the quay':'Objective complete';
     return b.area.encounter.map.floors.find(f=>f.id===board.floor).name;
   }
   return board?board.battle?'In combat':board.outcome==='victory'?'Cleared':board.outcome==='defeat'?'Party fell':'Exploring':
     b.play.ending?'Finished':b.area.places.find(l=>l.id===b.play.at[b.play.actor]).name;
 }
 function noRoom(){
   if(settings().slots.length<12)return false;
   notice='All 12 plays are in use. Open a saved play and remove it from its menu to make room.';
   shelf(false);return true;
 }
 function heldElsewhere(book){
   if(book.play.writer==='app')return false;
   notice='This play is with the desktop journal. Return control to the app to continue.';
   shelf(false);return true;
 }
 
 
 
 const types={milestone:'people',carouse:'people',resumeActivity:'people',stopActivity:'close',socialRest:'moon',camp:'moon',resumeCamp:'moon',breakCamp:'close',go:'route',resume:'route',return:'route',talk:'say',take:'bag',show:'check',give:'people',ring:'bell',check:'target',finish:'flag',inspect:'pin',
    confirm:'check',cancel:'close',advance:'moon',draw:'journal',reveal:'map',pay:'bag'};
 function landmarks(local,journal=false){
   if(!local)return '';
   const detail=local.familiar?
     (local.places.length?'Public places · '+local.places.join(' · '):'No public landmarks listed.'):
     'Carousing · '+local.progress+' of 8 h';
   return '<aside class="ar-local">'+cap(local.name)+'<p>'+esc(detail)+'</p>'+
     (local.familiar?'<small>You know your way around unless magic misleads you.</small>':'')+
     (journal&&local.directions.length?'<div class="ar-rule">'+cap('From here')+
       local.directions.map(d=>'<p>'+esc(d.place)+'</p><small>'+esc(d.label)+'</small>').join('')+'</div>':'')+'</aside>';
 }
 
 
 
 
 
 
 
 function saveDraft(){
   clearTimeout(draftTimer);
   const field=el('areaText');
   if(field&&field.value!==slot().draft)vault.commit(S.update(settings(),{...slot(),draft:field.value}));
 }
 
 
 let optionsBack;
 function options(){
   const d=settings();
   show('options',page('Reading options',button('areaLarge','Larger text · '+(d.large?'On':'Off'),'ar-wide')+
     button('areaStill','Reduce motion · '+(d.still?'On':'Off'),'ar-wide')+
     (audio.available?button('areaSound','Sound and music · '+(d.muted?'Off':'On'),'ar-wide'):'')+
     (slot()?button('areaBackup','Export selected save','ar-wide','journal')+fileStatus():'')+
     (window.localAndroid?button('areaUpdate','Local updates','ar-wide'):'')+
     '<p>'+d.slots.length+' / 12 saved plays · '+Math.ceil(vault.bytes/1024)+' / 2048 KiB</p>'+
     (d.slots.length?button('manageSaves','Manage saves','ar-wide ar-line','journal'):'')+
     '<p>ANDND · __AREA_VERSION__</p>'),optionsBack);
   for(const [id,state] of [['areaLarge',d.large],['areaStill',d.still],['areaSound',!d.muted]]){
     const control=el(id);
     if(control){
       control.setAttribute('aria-pressed',String(state));
       control.setAttribute('aria-label',control.textContent.split(' · ')[0]);
     }
   }
 }
 let revisionPreview=null;
 function revisionFile(){
   const b=slot();
   revisionPreview=null;
   file('player',null,(status,raw)=>{
     if(screen!=='menu'||b!==slot()||status==='cancel')return;
     try{
       Area.valid(status==='ok');
       const branch=S.revise(b,raw),old=b.play.partyBuild.custom,next=branch.play.partyBuild.custom;
       const rows=next.options.map(o=>{
         const prev=old.options.find(p=>p.kind===o.kind);
         return Area.canonical(prev)===Area.canonical(o)?'':
           copy(PlayerContent.kinds[o.kind]+' · '+prev.name+' → '+o.name)+
           note(PlayerContent.describe(prev)+' → '+PlayerContent.describe(o));
       }).join('');
       revisionPreview={branch,b};
       show('revision',page('Review player options',copy(old.source+' · Revision '+old.revision+' → '+next.revision)+
         (rows||copy('Your selected options are unchanged.'))+
         copy('Your current play stays in Adventures. Open it at any time to go back.')+
         button('areaMigrate','Save as a separate play','ar-wide ar-main')+button('areaCancel','Cancel','ar-wide')),
         ()=>{revisionPreview=null;menu()});
     }catch{
       const message=el('cryptStatus');
       if(message)message.textContent='Choose a compatible newer edition that preserves your choices and results. Your save is unchanged.';
     }
   });
 }
 
 function fileStatus(){
   return '<div role="status" id="cryptStatus"></div>';
 }
 // A full vault may have no room to switch the active play. Inspect and
 // export other slots without committing a single byte to the vault.
 let storageBack,managed;
 function manageSaves(){
   const d=settings(),sizes=vault.sizes();
   managed=null;
   const rows=d.slots.map((b,i)=>button('stored-'+i,(i+1)+' · '+b.area.title+
     (b===slot()?' · Selected':'')+' · '+Math.ceil(sizes[i]/1024)+' KiB · '+
     (b.play.partyBuild?.name||P.nameOf(b.play,b.play.actor))+' · '+locationOf(b),'ar-wide ar-line','journal'));
   show('manage',page('Manage saves',copy(Math.ceil(vault.bytes/1024)+' of 2048 KiB used. Choose a play to back it up or free space.')+
     rows.join('')),storageBack);
 }
 const canRemove=b=>!b.reserved&&b.play.writer==='app';
 function savedDetails(b){
   const index=settings().slots.indexOf(b);
   Area.valid(index>=0);
   managed=b;
   const blocked=!canRemove(b);
   show('stored',page('Saved play '+(index+1),title(b.area.title)+
     copy(locationOf(b)+' · Decision '+b.play.revision+' · Adventure revision '+b.area.revision)+
     (blocked?note(b.reserved?'Resume the pending roll first.':'Return control to the app before exporting this play.'):
     copy('Keep the matching adventure with the exported file. Anyone with the file can read the save.')+
     button('exportStored','Export save','ar-wide ar-main','journal')+fileStatus()+
     button('removeStored','Remove this play','ar-wide ar-link'))),manageSaves);
 }
 function confirmRemove(b,fromStorage=false){
   Area.valid(settings().slots.includes(b)&&canRemove(b));
   managed=b;
   show(fromStorage?'removeStored':'remove',page('Remove play?',copy(b.area.title+' · '+locationOf(b))+
     note('This removes play '+(settings().slots.indexOf(b)+1)+' and its progress from Adventures. Back it up first if you want to keep it.')+
     button('areaCancel','Keep this play','ar-wide ar-main')+button('removeConfirmed','Remove this play','ar-link ar-wide')),
     fromStorage?()=>savedDetails(b):menu);
 }
 function legacyBackup(){
   show('restore',page('Open older save',
     copy('This file was encrypted when it was saved. New exports open without a password.')+
     '<label for="areaPass">Original password</label><input id="areaPass" autocomplete="off" type="password" maxlength="256">'+
     button('areaCrypt','Open save','ar-wide ar-main')+fileStatus()),()=>shelf(false));
   el('areaPass').focus();
 }
 async function exportPlay(book=slot()){
   const status=el('cryptStatus');
   busy=true;status.textContent='Preparing save…';
   try{
     const bytes=await S.backup(book);
     if(globalThis.AreaDisk){file('save',bytes);return}
     const url=URL.createObjectURL(new Blob([bytes],{type:'application/json'})),link=document.createElement('a');
     link.href=url;link.download='ANDND-play.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
     status.textContent='Save file sent to Downloads.';
   }catch(e){
     status.textContent=e.message==='Backup too large'?'This save exceeds the 2 MiB file limit.':'Could not export. Your game is unchanged.';
   }finally{busy=false}
 }
 async function restorePlay(pass){
   const status=el('cryptStatus');
   busy=true;status.textContent='Opening save…';
   try{
     const b=await S.restore(pending,pass,builtins.concat(settings().slots.map(x=>x.area)));
     const prior=settings().slots.find(x=>x.play.play===b.play.play);
     // Keep a different point in the same play as a separate branch.
     const restored=!prior?b:Area.canonical(b)===Area.canonical(prior)?prior:S.fork(b);
     select(restored);pending=null;
   }catch(e){
     if(writeFailure(e)){pending=null;failure(e);return}
     status.textContent=e.message==='Missing content'?'Import the matching adventure revision first. Your saves are unchanged.':
       pass!==undefined?'Could not open this older save. Check the original password and file.':
       'Could not open this save. Check the file and available space. Your saves are unchanged.';
     if(pass===undefined)pending=null;
   }finally{busy=false}
 }
 function file(kind,bytes,receive){
   if(io)return;
   // The file picker can return after the button's click handler has finished.
   // Remember this opener while the shelf still has the correct scroll position.
   if((kind==='import'||kind==='restore')&&activating)
     callers.set(screen,{id:activating,top:root.querySelector('.ar-page')?.scrollTop||0});
   const id=S.code();io={kind,id,receive};
   if(globalThis.AreaDisk){
     const ok=kind==='save'?AreaDisk.exportPlay(id,bytes):AreaDisk.pick(id);
     if(!ok)areaDocument(id,'error','');
     return;
   }
   const input=document.createElement('input');input.type='file';input.accept='.json,.andnd,application/json';
   input.oncancel=()=>areaDocument(id,'cancel','');
   input.onchange=async()=>{
     try{
       const f=input.files[0];Area.valid(f&&f.size<=2097152);
       const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
       areaDocument(id,'ok',text);
     }catch{areaDocument(id,'error','')}
   };
   input.click();
 }
 const areaDocument=(id,status,text)=>{
   if(!io||io.id!==id)return;
   const {kind,receive}=io;io=null;
   if(receive){receive(status,text);return}
   if(!visible())return;
   if(status==='cancel'){
     if(kind==='save'&&el('cryptStatus'))el('cryptStatus').textContent='Export cancelled.';
     return;
   }
   if(kind==='save'){
     if(el('cryptStatus'))el('cryptStatus').textContent=status==='ok'?'Save exported.':'Save was not exported.';
     return;
   }
   try{
     Area.valid(status==='ok');
     if(kind==='restore'){pending=text;if(S.needsPassword(text))legacyBackup();else restorePlay();return}
     const a=Area.read(text);
     Area.valid(!builtins.some(x=>x.campaign===a.campaign));
     const matches=settings().slots.filter(x=>x.area.campaign===a.campaign&&x.area.area===a.area);
     if(matches.some(x=>x.area.digest===a.digest)){notice='Already imported. Choose your saved play.';shelf(false);return}
     if(!matches.length&&noRoom())return;
     Area.valid(matches.every(x=>x.area.revision<a.revision));
     const old=matches.find(x=>x===slot()&&x.play.partyBuild)||matches.at(-1);
     const separate=!!old?.play.partyBuild;
     if(separate&&noRoom())return;
     if(old&&heldElsewhere(old))return;
     const b=old?S.upgrade(old,a):S.fresh(a);
     const draft=!old&&savedBuild();
     pending={old,b,separate,draft:P.canBuild(a,draft)?draft:null};
     const details=separate?copy(old.play.partyBuild.name+' · Revision '+old.area.revision+' → '+a.revision)+
       copy('Keep your party and decisions in a separate play. The original stays in Adventures as play '+(settings().slots.indexOf(old)+1)+'.'):
       copy(old?'Keep your decisions and update this play?':'Start this adventure in a separate play?');
     show('preview',page('Import adventure',title(a.title)+details+
       (pending.draft?button('importWithDraft','Start with '+pending.draft.name,'ar-wide ar-line','people'):'')+
       button('acceptArea',separate?'Save as a separate play':old?'Apply revision':'Start adventure','ar-main ar-wide')+
       button('areaCancel','Cancel','ar-wide')),()=>shelf(false));
   }catch{notice='Cannot use this file or revision. Your saves are unchanged.';shelf(false)}
 };
 function back(){
   if(!visible())return false;
   if(DMConnect.close())return true;
   if(campaign.back())return true;
   if(io||busy)return true;
   if(typeof Atlas!=='undefined'&&Atlas.back())return true;
   try{
     returning=true;
     if(SquareUI.active)SquareUI.back();
     else backTo?.();
   }catch(error){failure(error)}finally{returning=false}
   return true;
 }
 
 throw Error('Retired area selector');
})();
