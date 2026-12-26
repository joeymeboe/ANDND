// The current reader runs on the phone once the House and this save are ready.
function CampaignUI(ui){
 'use strict';
 const {show,button,page,homePage,cap,copy,esc,note,settings}=ui;
 const link=DMConnect,storage='andnd.campaign.bookmarks.1';
 const looks=typeof HeroAppearance==='undefined'?null:HeroAppearance;
 const portraits=typeof LocalPortraits==='undefined'?null:LocalPortraits;
 let placement=null,inline=null,sheetAppearance=null;
 let panel=null,installer=null,prompt=null,dice=null,picker=null,comparison=null;
 const rollKey=id=>'andnd.roll.pending.1.'+id;
 function latestRoll(id){
   try{
     const operation=localStorage.getItem(rollKey(id));
     if(operation&&DMLink.hex(operation,32))return operation;
   }catch{}
 }
 let chart=null,room=null,magic=null,call=null,current=null,play=null,handOwner=null;
 let hud=null,returnHud=null,lastScene=null,combatCamera=null;
 const cameras=new Map();
 const observations=new WeakMap();
 function observe(id,v,prior){
   if(typeof GameLog!=='undefined')GameLog.observe(id,v,link.local?.writing?.(id));
   if(typeof RoomMemory==='undefined'||!id||!v)return;
   // Keep the entire chain of accepted stamps, even when a pending
   // decision or walking receipt contains no visible scene.
   if(!observations.has(v))observations.set(v,RoomMemory.observe(id,v.dark?{...v,frame:null}:v,prior).catch(()=>[]));
   return observations.get(v);
 }
 let holding=false;
 const btn=(name,label,main=false)=>button('session-'+name,label,'ar-wide '+(main?'ar-main':'ar-line'));
 const token=()=>DMLink.token().slice(0,32);
 const ruleEditor=OptionalRulesUI(ui);
 let newPace=1;
 const paceKey=id=>'andnd.exploration.pace.1.'+id;
 const paceCache=new Map();
 function paceFor(id){
   if(paceCache.has(id))return paceCache.get(id);
   try{return localStorage.getItem(paceKey(id))==='3'?3:2}catch{return 2}
 }
 function rememberPace(id,rate){
   paceCache.set(id,rate===3?3:2);
   try{
     if(rate===3)localStorage.setItem(paceKey(id),'3');
     else localStorage.removeItem(paceKey(id));
   }catch{/* Storage may be full. Retain the selected pace for this session. */}
 }
 const creator=CampaignCreator({...ui,editOptionalRules:(value,onApply,onBack)=>
   ruleEditor.open({value,rate:newPace,onApply:(v,rate)=>{newPace=rate;onApply(v)},onBack,effects:link.ruleEffects===true})});
 const growth=typeof GrowthEditor==='function'?GrowthEditor(ui):null;
 const ask=link.ask?AskDM47({...ui,btn,link,display,choose,context:()=>({view:current,play}),reload:()=>resume(play)}):null;
 const el=id=>document.getElementById('session-'+id);
 const playable=id=>!!link.playable?.(id);
 // A save notification may change labels and the exit guard only. It must
 // never display a scene or rebind movement to an earlier reader reply.
 let warning,leaving=false;
 const rollsToClear=new Map();
 function clearRolls(){
   for(const [id,op] of rollsToClear){
     if(link.local?.writing?.(id))continue;
     try{if(latestRoll(id)===op)localStorage.removeItem(rollKey(id))}catch{}
     rollsToClear.delete(id);
   }
 }
 function saveNotice(){
   clearRolls();
   const id=play,failed=id&&link.local?.failed?.(id);
   if(id&&!link.local?.writing?.(id))globalThis.GameLog?.release?.(id);
   if(!failed&&!leaving){warning?.remove();warning=null;return}
   if(!warning){
     warning=document.createElement('button');
     warning.type='button';warning.id='session-save-warning';
     warning.style.cssText='position:fixed;top:calc(78px + env(safe-area-inset-top));left:4%;width:72%;opacity:1;z-index:9999;background:#532f20;color:white;border:1px solid #ffc98d;border-radius:12px;padding:12px;font:600 15px sans-serif';
     document.body.append(warning);
   }
   warning.textContent=failed?link.local.label(id)+' · Tap to retry':'Saving on phone… Keep the app open.';
   warning.disabled=!failed||leaving;
   warning.onclick=()=>{if(id===play&&!leaving)link.local.retrySave(id)};
 }
 function drain(){
   if(play&&link.local?.writing?.(play))link.local.retrySave(play);
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)drain()});
 globalThis.addEventListener?.('pagehide',drain);
 function paintConnection(){
   saveNotice();endingSave();
   globalThis.SceneSound?.connected?.(playable(play));
   if(!playable(play))globalThis.SceneSpeech?.stop();
   panel?.refresh();prompt?.refresh();
   const status=el('connection');
   if(status){
     status.textContent=link.status(status.dataset.campaign?play:undefined);
     status.classList.toggle('connected',link.linked());
   }
   if(el('save-state')&&play)el('save-state').textContent=link.local?.label(play)||'';
   if(el('ask-slot')&&current){
     const slot=el('ask-slot'),available=link.canAsk?.(play)??link.dm;
     if(!available)slot.replaceChildren();
     else if(!slot.childElementCount)slot.innerHTML=ask?.entry()||'';
   }
   hud?.refresh();
   if(link.local&&el('state-0')){
     let ids=[];try{ids=list()}catch{}
     ids.forEach((id,i)=>{const label=el('state-'+i);if(label)label.textContent=link.local.label(id)});
   }
   const action=el('link');
   if(action)action.querySelector('span').textContent=link.linked()?'Disconnect desktop':'Reconnect desktop';
   const launch=el('pair')||el('start');
   if(launch){
     const canStart=playable()&&creator.ready();
     launch.id=launch.dataset.area=canStart?'session-start':'session-pair';
     launch.textContent=canStart?'Start campaign':'Reconnect desktop';
   }
 }
 link.watch?.(paintConnection);
 let waitingResume=null;
 document.addEventListener('house-bookmarks',()=>{if(el('new')&&!play&&!current&&!call&&!waitingResume)home()});
 function cleanup(keep=false,retainHud=keep){
   waitingResume?.trace?.finish(3);waitingResume=null;
   hud?.dispose(retainHud);hud=null;
   inline=null;placement=null;sheetAppearance=null;
   picker=null;
   comparison=null;
   globalThis.SceneSpeech?.stop();
   portraits?.cancel();
   holding=false;
   prompt?.dispose();prompt=null;
   dice?.dispose();dice=null;
   panel?.dispose();panel=null;
   ask?.cleanup();
   if(call){call.abort();call=null}
   magic?.dispose();magic=null;
   room?.dispose(keep);room=null;chart?.destroy();chart=null;
 }
 function back(){
   if(typeof GameLog!=='undefined'&&GameLog.dismiss())return true;
   if(panel)return panel.back();
   if(leaving||holding)return true;
   if(picker?.remove){picker.remove();picker=null;return true}
   if(hud?.combat&&hud.dismiss())return true;
   if(prompt)return prompt.back();
   if(inline){choose(current,inline.cancel.id);return true}
   if(hud?.dismiss())return true;
   return !!(chart?.back()||room?.back?.());
 }
 function list(){
   const raw=localStorage.getItem(storage);
   const data=raw===null?[]:JSON.parse(raw);
   Area.valid(Array.isArray(data)&&data.every(x=>DMLink.hex(x,32))&&new Set(data).size===data.length);
   return data;
 }
 let archived=[];
 function earlier(){
   if(typeof LegacyRecovery==='undefined')return '';
   try{archived=LegacyRecovery.legacy()}catch{return note('Earlier saves could not be read. No changes were made.')}
   return archived.length?btn('earlier','Earlier saves · '+archived.length):'';
 }
 function earlierPanel(){
   show('sessionEarlier',page('Earlier saves',copy('View or copy saved data without replacing a campaign. Desktop copies require a connection.')+
     archived.map((row,i)=>cap(row.kind+' · '+(i+1)+(row.previous?' · Previous copy':''))+copy(row.reason)+
       (row.backup?note('Backup · '+row.backup):'')+(row.missing?'':btn('inspect-save-'+i,'View saved data'))+
       (row.backupEligible&&link.readBackup?btn('backup-current-'+i,'View desktop backup')+
         btn('backup-previous-'+i,'View previous desktop backup')+
         '<div id="session-backup-status-'+i+'" role="status"></div>':'')+
       (row.link&&link.local?.linkedSource?btn('check-source-'+i,'Check original House save')+
         '<div id="session-source-'+i+'" role="status"></div>':'')).join('')),()=>home());
 }
 async function verifySource(i,reopen=false){
   const row=archived[i],slot=el('source-'+i),button=el('check-source-'+i);
   if(!row?.link||!slot||!button||button.disabled)return;
   button.disabled=true;
   slot.textContent='Checking saved history…';
   let ok=false;
   try{ok=await link.local.linkedSource(row.link)===true&&link.local.local(row.link.play)}catch{}
   if(slot!==el('source-'+i)||row!==archived[i])return;
   if(!LegacyRecovery.unchanged(row))ok=false;
   button.disabled=false;
   if(!ok){slot.textContent='Could not verify the original House save. Both copies remain unchanged.';return}
   if(reopen){
     if(link.local.conflict?.(row.link.play)){slot.textContent='Resolve the original save conflict before reopening.';return}
     play=row.link.play;
     request({op:'resume',linkedSource:row.link});
     return;
   }
   slot.innerHTML=note('Later expedition decisions remain archived separately.')+btn('open-source-'+i,'Resume original House save');
 }
 function exportText(title,text,relation=''){
   if(typeof text!=='string')throw Error();
   show('sessionSavedData',page(title,(relation?note(relation):'')+
     copy('This text may contain private campaign information. Copy it only to a location you trust.')+
     '<textarea readonly spellcheck="false" id="session-raw" aria-label="Original saved data" rows="12" style="width:100%"></textarea>'+
     btn('select-save','Select text')),earlierPanel);
   el('raw').value=text;
 }
 async function inspectBackup(i,branch){
   const row=archived[i],status=el('backup-status-'+i);
   if(!row?.backupEligible||!link.readBackup||!status||status.dataset.busy)return;
   const buttons=['current','previous'].map(b=>el('backup-'+b+'-'+i));
   status.dataset.busy='1';
   buttons.forEach(b=>b.disabled=true);
   status.textContent='Checking the desktop copy…';
   try{
     const result=await link.readBackup(row.key,branch);
     if(status!==el('backup-status-'+i)||row!==archived[i])return;
     if(!['Same as this phone.','Different copy. Kept separate.','No readable local copy.'].includes(result.relation))throw Error();
     exportText(branch==='previous'?'Previous desktop backup':'Desktop backup',result.raw,
       result.relation+' For export only. Nothing on this phone was replaced.');
   }catch{
     status.textContent='Could not read that copy. Check the desktop connection and backup availability. Nothing was replaced.';
   }finally{
     delete status.dataset.busy;
     buttons.forEach(b=>b.disabled=false);
   }
 }
 function inspectSave(i){
   const row=archived[i];
   if(!row||row.missing)return;
   try{
     exportText('Saved data',LegacyRecovery.exportSlot(row.key));
   }catch{home('The original save could not be read. No changes were made.')}
 }
 function home(error=''){
   if(leaving)return;
   if(play&&link.local?.writing?.(play)){
     const id=play;
     leaving=true;saveNotice();
     link.local.retrySave(id).then(ok=>{
       leaving=false;saveNotice();
       if(ok&&id===play&&!link.local.writing(id))home(error);
     });
     return;
   }
   globalThis.WalkDebug?.resuming?.finish(3);
   returnHud=lastScene=combatCamera=null;portraits?.clearFaces?.();
   if(play)link.local?.flush?.(play);
   current=null;creator.clear();growth?.clear();play=null;
   let ids=[],damaged=false;
   try{ids=list()}catch{damaged=true}
   const linked=link.linked(),recover=link.recovery();
   const restore=recover&&!ids.includes(recover);
   const status=link.status?link.status():linked?'Desktop connected':link.available?
     (ids.length?'Link your desktop to resume.':'Build your party now. Link your desktop to play.'):
     'Preview your party here. Play on Android with a linked desktop.';
   const resumes=link.available?ids.map((id,i)=>btn('resume-'+i,
     'Resume campaign'+(ids.length>1?' '+(i+1):''),!restore&&i===ids.length-1)+(link.local?'<small id="session-state-'+i+'">'+esc(link.local.label(id))+'</small>':'')).reverse().join(''):'';
   show('sessionHome',homePage(
     '<p id="session-connection" role="status" class="ca-status'+(linked?' connected':'')+'">'+esc(status)+'</p>'+
     (damaged?note('This phone couldn’t read its bookmarks. Your desktop saves are intact. Use desktop recovery to reopen a campaign.'):'')+
     (error?note(error):'')+
     (restore?btn('recover',damaged?'Resume recovered campaign':'Restore desktop bookmark',true):'')+
     resumes+earlier()+(!damaged?btn('new','New campaign',!resumes&&!restore):'')+
     (link.content&&typeof ContentPackPanel==='function'?btn('content','Game content'):'')+
     (link.status?btn('link',linked?'Disconnect desktop':'Reconnect desktop'):
       linked?btn('unlink','Disconnect desktop'):link.available?btn('link','Link desktop',damaged):'')),null);
   link.refresh?.();
 }
 function connect(next){
   link.show({review:next});
 }
 function resumeCover(importing,trace){
   const sky=document.getElementById('campaignSky')?.innerHTML||'';
   show('sessionWait',page('Campaign','<section class="cp-resume" id="session-wait">'+
     (sky?'<div class="ca-sky" aria-hidden="true">'+sky+'</div>':'')+
     '<div class="cp-return"><div id="session-load-step" role="status">'+
     (importing?'Setting up offline play…':'Checking the current decision…')+'</div>'+
     '<div class="cp-track"><progress id="session-load-meter" aria-label="Campaign loading" aria-describedby="session-load-step"></progress></div>'+
     (trace?'<p id="resume-debug"></p>':'')+
     '<div id="session-load-count" aria-hidden="true"></div>'+
     (importing?'<p id="session-connection" role="status">'+esc(link.status())+'</p>':'')+
     '<p>You can go back and resume later.</p></div></section>'),()=>home());
 }
 // Stage numbers come from the existing resume protocol. Only replay has
 // a measurable denominator. Background checkpoint writes never delay play.
 const resumeSteps={4:'Setting up offline play…',6:'Checking your save…',7:'Checking your save…',
   8:'Reading campaign history…',9:'Checking save copies…',10:'Restoring your game…',
   11:'Replaying decisions…',12:'Opening your game…',20:'Waiting for your desktop…',
   23:'Opening the campaign…'};
 function resumeProgress(stage,count,total){
   const meter=el('load-meter'),step=el('load-step'),label=el('load-count');
   if(!meter||!step||!label||stage===21)return;
   // Diagnostics supply their own phase and elapsed time below the bar.
   const detail=document.getElementById('resume-debug')?.textContent;
   const text=detail&&stage!==4&&stage!==20?'Checking the current decision…':
     resumeSteps[stage]||'Checking the current decision…';
   if(step.textContent!==text)step.textContent=text;
   if(stage===11&&Number.isSafeInteger(total)&&total>0&&
      Number.isSafeInteger(count)&&count>=0&&count<=total){
     meter.max=total;
     meter.value=count;
     label.textContent=count+' of '+total+(total===1?' decision':' decisions');
     meter.setAttribute('aria-valuetext',label.textContent);
   }else{
     meter.removeAttribute('value');
     meter.removeAttribute('aria-valuetext');
     label.textContent='';
   }
 }
 function resume(id,reconnected=false){
   if(waitingResume?.id===id)return;
   const trace=globalThis.WalkDebug?.resume?.(reconnected||!!el('retry'));
   if(link.local?.loading){
     if(!room?.walking)resumeCover(false,trace);
     const ticket=waitingResume={id,trace};
     link.local.loaded(id).then(()=>{
       if(waitingResume!==ticket)return;
       waitingResume=null;
       openSave(id,reconnected,trace);
     });
     return;
   }
   waitingResume=null;
   openSave(id,reconnected,trace);
 }
 function openSave(id,reconnected,trace){
   if(link.local?.conflict(id)){
     trace?.finish(5);
     play=id;
     link.local.branches(id).then(({digest})=>{
       if(play!==id)return;
       show('sessionCopies',page('Choose a save',note('Your phone and desktop took different paths. Both copies will be kept.')+
         copy('Continue on your phone to keep uploads paused. Choose the desktop to resume syncing from its save.')+
         btn('copy-phone','Continue phone copy')+btn('copy-desktop','Use desktop copy')+btn('home','Back')),()=>home());
       for(const choice of ['phone','desktop'])el('copy-'+choice).onclick=e=>{
         e.stopPropagation();
         if(play!==id)return;
         link.local.resolve(id,choice,digest).then(()=>{if(play===id)resume(id)},()=>home('Both copies kept. Try again.'));
       };
     },()=>home('Both copies kept. Try again.'));
     return;
   }
   if(!playable(id)){trace?.finish(4);connect(()=>resume(id,reconnected));return}
   play=id;request({op:'resume'},reconnected);
 }
 function remember(id){
   let write;
   try{
     const bookmarks=list();
     if(!DMLink.hex(id,32))throw Error();
     if(bookmarks.includes(id))return true;
     const raw=JSON.stringify([...bookmarks,id]);
     write=globalThis.AppTrace?.begin(72,50);
     localStorage.setItem(storage,raw);
     if(localStorage.getItem(storage)!==raw)throw Error();
     globalThis.AppTrace?.end(write);
     return true;
   }catch{
     if(write)globalThis.AppTrace?.end(write,2,31);else globalThis.AppTrace?.mark(72,2,31);
     const message='Could not save a bookmark. Free some phone storage before starting.';
     if(play===id&&creator.submission()){play=null;creator.review(message)}
     else home(message);
     return false;
   }
 }
 function start(){
   const draft=creator.submission();
   if(!draft)return;
   if(!playable()||!creator.ready()){creator.review();return}
   const optionalRules=creator.optionalRules();
   const changed=!OptionalRules.equal(optionalRules,OptionalRules.defaults());
   if(changed&&link.rules!==true){
     creator.review(link.rulesUnavailable===true?
       'The desktop cannot access rule preferences right now. Your selections are still here. Reconnect and try again.':
       'Update the desktop to save optional rule preferences before starting this campaign.');
     return;
   }
   // Reserve an identifier before sending. After a lost reply, resume by that
   // identifier instead of sending another creation command.
   play=token();
   if(!creator.savePortraits(play)){
     play=null;creator.review('Couldn’t save the party portraits. Free space or remove the images and try again.');return;
   }
   const reserved=play;
   const rollback=looks?.reserve(play,creator.appearance());
   if(looks&&!rollback){
     portraits?.removeOwner(reserved);play=null;
     creator.review('Couldn’t save your 3D figures on this phone. Your choices are still here. Check storage and try again.');return;
   }
   if(!remember(play)){rollback?.();portraits?.removeOwner(reserved);return}
   if(optionalRules.values.fastRun)rememberPace(play,newPace);
   const campaign=creator.campaign();
   request({op:'new',draft,...(campaign!=='house'?{campaign}:{}),...(changed?{optionalRules}:{})});
 }
 // A companion-only sighting adds a read-only card in the original
 // initiative order. Keep the reader's actual target and action tables.
 function partyReply(state){
   const b=state.combat,c=state.contact;
   if(!state.encounter||b?.v!==1||c?.id!=='guardian'||c.side!=='enemy'||
      !Array.isArray(c.after)||b.units.some(u=>u.id===c.id))return state;
   const {after,point,...unit}=c;
   if(b.positioned&&Array.isArray(point)&&point.length===3&&point.every(Number.isFinite))unit.point=point;
   else unit.offMap=true;
   const units=b.units.slice(),hidden=units.findIndex(u=>u.anonymous&&u.side==='enemy');
   if(hidden>=0)units[hidden]=unit;
   else units.splice(units.filter(u=>after.includes(u.id)).length,0,unit);
   return {...state,combat:{...b,units,order:units.map(u=>u.id),
     active:hidden>=0&&b.active==='unseen'?unit.id:b.active}};
 }
 function validReply(state){
   Area.valid(DMLink.hex(state.stamp)&&Number.isSafeInteger(state.revision)&&state.revision>=0&&
     ['hero','ally'].includes(state.actor)&&Array.isArray(state.actions)&&state.actions.length<=512&&
     state.actions.every(a=>typeof a.label==='string'&&typeof a.id==='string'&&a.id.trim())&&
     new Set(state.actions.map(a=>a.id)).size===state.actions.length);
 }
 const comparisonOrigins=new WeakMap();
 const inInventory=(v,a)=>typeof ObjectSession!=='undefined'&&ObjectSession.inventoryAction(v,a);
 async function request(command,reconnected=false,restoreRules=null,confirming=false){
   if(leaving||command.op!=='resume'&&link.local?.failed?.(play)){saveNotice();return}
   const id=play,priorViewer=current?.actor;
   const trace=command.op==='resume'?globalThis.WalkDebug?.resuming:null;
   const origin=current&&comparisonOrigins.get(current);
   if(current)comparisonOrigins.delete(current);
   globalThis.SceneSpeech?.stop();
   const pair=command.op==='choose'&&confirmation(current);
   const rolling=pair&&current?.rollPrompt?.choice===pair.confirm.id&&command.choice===pair.confirm.id;
   if(rolling){
     try{localStorage.setItem(rollKey(id),command.operation)}catch{}
   }
   const recovery=command.op==='resume'&&link.rolls&&latestRoll(id);
   if(recovery)command.rollOperation=recovery;
   const cancelled=pair&&command.choice===pair.cancel.id?{actor:current.actor,label:pair.confirm.label,
     kept:current.encounter&&pair.cancel.label.startsWith('Keep ')?pair.cancel.label.slice(5):null}:null;
   // Named enter/leave actions have no walkable endpoint. Only these
   // story decisions and ordinary speech can use the immediate answer.
   const from=command.op==='choose'&&current?.stamp===command.stamp?current:null;
   const selected=from?.actions.find(a=>a.id===command.choice);
   const inventory=!!(selected&&el('inventory')&&(inline||inInventory(from,selected)));
   const packOrigin=inventory&&returnHud?.view===from&&['portrait0','book','menu','all'].includes(returnHud.kind)?returnHud.kind:null;
   const automatic=selected&&!confirming&&!from.pending&&!from.encounter&&
     !selected.rollers&&!selected.carry&&(selected.verb==='talk'||selected.verb==='go'&&
       selected.exterior===true)?from:null;
   const keep=command.op==='resume'&&room?.walking||!!(from&&el('room'))||inventory;
   current=null;
   const resuming=!keep&&command.op==='resume';
   if(keep)holding=true;
   else{
     const importing=link.local&&!link.local.local(id)&&
       (command.op==='resume'||command.op==='new'&&!link.local.ready);
     if(resuming)resumeCover(importing,trace);
     else show('sessionWait',page('Campaign','<div id="session-wait">'+
       note(importing?'Setting up offline play…':'Checking the current decision…')+'</div>'+
       (trace?'<p id="resume-debug"></p>':'')+
       (importing?'<p id="session-connection" role="status">'+esc(link.status())+'</p>':'')+
       '<p>If interrupted, resume to check your last save.</p>'),()=>home());
   }
   if(!keep)trace?.wait();
   const controller=call=new AbortController();
   const actionSpan=trace?0:globalThis.AppTrace?.begin(inventory?51:from?.encounter?62:selected?.verb==='give'?51:64,47);
   if(trace)controller.signal.addEventListener('abort',()=>trace.finish(3),{once:true});
   try{
     const response=await link.play({...command,play:id,width:innerWidth<370?320:390},controller.signal,()=>{
       if(controller!==call||controller.signal.aborted)return;
       if(resuming)resumeProgress(20);
       else if(!keep&&el('wait'))el('wait').innerHTML=note('Checking campaign history. You can go back safely.');
     },resuming?(stage,count,total)=>{
       if(controller===call&&!controller.signal.aborted)resumeProgress(stage,count,total);
     }:undefined);
     if(controller.signal.aborted||controller!==call){globalThis.AppTrace?.end(actionSpan,3,52);return}
     trace?.step(14);
     validReply(response);
     const state=partyReply(response);
     globalThis.AppTrace?.applied(actionSpan);
     trace?.step(15);
     if(command.op==='rules'&&restoreRules?.play===id&&restoreRules.rate&&
        !!state.rulePreferences?.values?.fastRun===(restoreRules.rate>1))rememberPace(id,restoreRules.rate);
     observe(id,state,command.stamp);
     call=null;
     if(rolling||recovery){
       rollsToClear.set(id,recovery||command.operation);
       clearRolls();
     }
     current=state;creator.clear();
     looks?.observe(play,state);
     if(inventory&&state.actor===priorViewer&&id===play&&state.place===from.place&&
        !state.encounter&&!state.paused&&!state.outcome&&!state.aiming&&!state.rollPrompt&&!state.rollResult){
       if(packOrigin)returnHud={view:state,kind:packOrigin};
       if(!from.pending&&confirmation(state)){
         inlineDecision(state,el('inventory'));
         inline.packLabel=selected.label;
         return;
       }
       if(!state.pending){
         const label=cancelled&&inline?.packLabel;
         journal(false,display,true,cancelled?'':state.journal.at(-1));
         // Restore focus only. A fresh decision always uses the fresh offer.
         if(label){
           const rows=state.actions.filter(a=>a.label===label&&inInventory(state,a));
           if(rows.length===1){
             const i=state.actions.indexOf(rows[0]);
             const button=el('give-'+i)||el('action-'+i);
             button?.focus({preventScroll:true});button?.scrollIntoView({block:'nearest'});
           }
         }
         return;
       }
     }
     const answer=automatic&&confirmation(state);
     if(answer&&id===play&&!document.hidden&&state.actor===automatic.actor&&
        state.revision===automatic.revision+1&&state.stamp!==automatic.stamp&&
        !state.encounter&&!state.paused&&!state.outcome&&!state.rollPrompt){
       return request({op:'choose',stamp:state.stamp,choice:answer.confirm.id,operation:token()},false,null,true);
     }
     if(keep&&from&&!from.pending&&!from.encounter&&!state.encounter&&state.actor===from.actor&&id===play&&!origin&&confirmation(state)&&el('room')){
       hud?.suspend();
       inlineDecision(state);return;
     }
     if(origin&&state.actor===priorViewer&&id===play){
       if(cancelled&&!state.pending&&powerRows(state).length){
         comparePowers(state,origin.journal,origin.label);
         return;
       }
       if(!pair&&command.op==='choose'&&confirmation(state))comparisonOrigins.set(state,origin);
     }
     trace?.step(16);
     display(command.op==='choose'||!!recovery,keep);
     if(command.op==='resume'&&id===play&&state===current)resumeArea(state);
     trace?.displayed(()=>id===play&&state===current,()=>!call&&
       [...document.querySelectorAll('.oh-hud button,button[id^="session-action-"],#session-area-use,#session-journal,#session-roll button')]
       .some(b=>!b.disabled&&!b.closest('[hidden],[inert]')&&b.getClientRects().length&&getComputedStyle(b).visibility==='visible'),
       state.pending?14:state.encounter?13:12);
     if(command.op==='choose'&&state.speech&&state.actor===priorViewer)
       void globalThis.SceneSpeech?.reveal(id,state,el('speech'),()=>current===state&&play===id&&playable(play));
     if(command.op==='rules'&&restoreRules&&restoreRules.play===play&&restoreRules.actor===state.actor){
       const target=el('optional-rules'),scroller=target?.closest('.ar-page');
       if(scroller){
         scroller.scrollTop=restoreRules.scroll;
         target.focus({preventScroll:true});
         target.scrollIntoView({block:'nearest'});
       }
     }
     if(cancelled&&cancelled.actor===state.actor&&!state.pending){
       // Only restore the opener. A label is never authority to submit a choice.
       const matches=state.actions.flatMap((a,i)=>
         ['ability','tactic'].includes(a.verb)&&('Confirm · '+a.label===cancelled.label||
           cancelled.kept&&a.verb==='tactic'&&
           [' · Cast ',' · '].some(join=>'Replace '+cancelled.kept+join+a.label===cancelled.label))?[i]:[]);
       if(matches.length===1){
         if(hud&&(hud.combat||state.actions[matches[0]].verb==='ability')){
           hud.restorePowers(matches[0]);
           return;
         }
         const opener=el('action-'+matches[0]),group=opener?.closest('details');
         if(group)group.open=true;
         opener?.focus();
       }
     }
   }catch(error){
     globalThis.AppTrace?.end(actionSpan,controller.signal.aborted?3:2,controller.signal.aborted?52:30);
     if(controller.signal.aborted)return;
     trace?.finish(2);
     call=null;
     if(command.linkedSource){home('Could not verify the original House save. Both copies remain unchanged.');return}
     if(error.message==='FORK'){resume(id);return}
     const problem={
       LOCAL_QUOTA:'Phone storage is full. Free space without clearing ANDND data, then resume.',
       LOCAL_STORAGE:'Phone storage is unavailable. Resume to reopen the last saved decision.',
       LOCAL_READ:'The phone save copies could not be verified. Both copies were kept.',
       LOCAL_RESTORE:'Couldn’t verify this campaign’s history. Keep the app data. Your saved decisions are still on this phone.',
       LOCAL_DECISION:'This action could not finish. Resume from the last saved decision.',
       LOCAL_SAVE:'The phone save is unavailable. Keep the app data and resume to retry.'
     };
     const localFailure=Object.hasOwn(problem,error.message);
     const interrupted=error.message==='IMPORT_INTERRUPTED';
     const denied=localFailure||interrupted||error.message==='CAMPAIGN_UNAVAILABLE';
     const detail=interrupted?'The first download was interrupted. Keep ZeroTier on and this app open. When the save says Ready offline, tap Resume campaign.':
       localFailure?problem[error.message]:denied?'The desktop could not open this decision. Check the campaign revision and resume.':
       'The reply was interrupted. Check the desktop host or reconnect. Resume to see the last saved decision.';
     if(link.status){
       show('sessionRetry',page('Campaign paused',note(detail)+
         '<p id="session-connection" data-campaign="1" role="status">'+esc(link.status(id))+'</p>'+
         btn('retry','Resume campaign',true)+btn('home','Return to campaign menu')),()=>home());
       // If a move may already be committed, reconnect by reading only.
       if(!denied&&!reconnected&&link.phase!=='denied')connect(()=>resume(id,true));
     }else show('sessionRetry',page('Campaign paused',note(detail)+btn('retry','Resume campaign',true)+btn('relink','Link desktop again')),()=>home());
   }
 }
 function choose(view,id,reviewed=false,crossed=false,clock){
   // A tray, marker, menu item and DM reference all consume this same
   // current offer. The desktop alone decides whether a prompt remains.
   if(!view||view!==current||call||document.hidden||leaving||link.local?.failed?.(play))return;
   const matches=view.actions.filter(a=>a.id===id);
   if(matches.length!==1)return;
   if(!reviewed){
     for(const g of areaGroups(view)){
       const point=g.points.find(p=>p.id===id);
       if(point){openArea(view,g,point);return}
     }
   }
   if(matches[0].carry?.blocked){
     const status=el('carry');
     if(status){
       status.textContent=carryNote(matches[0]);
       status.scrollIntoView({block:'center'});
     }
     return;
   }
   const {verb,rollers,passageKey,atSite}=matches[0];
   if(!view.pending&&!view.encounter&&matches[0].threshold&&!crossed){
     if(link.local?.local(play)&&room?.cross?.(id,()=>choose(view,id,true,true),clock))return;
     return blockedMove('There is no clear route to that destination.');
   }
   if(!view.pending&&!view.encounter&&passageKey&&atSite===false){
     if(link.local?.local(play)&&room?.approach?.(id))return;
     return blockedMove('No measured approach is available from here.');
   }
   // All ways to select a movement choice (including a DM suggestion
   // and an accessible label) resolve to the same mounted route.
   if(!view.pending&&!view.encounter&&
      (verb==='step'||verb==='go'&&!matches[0].exterior&&!crossed)){
     if(!link.local?.local(play))return blockedMove('Finish downloading this save before walking.');
     if(view.dark&&WaypointTree.remembered(view,matches[0])){
       return request({op:'choose',stamp:view.stamp,choice:id,operation:token()});
     }
     if(verb==='step'?room?.manual?.(id):room?.travelToChoice?.(id))return;
     return blockedMove('There is no clear route to that destination.');
   }
   if(rollers){
     const {first,second,rank}=rollers;
     const hint=(who,p,best)=>who+' · '+(p.bonus>=0?'+':'')+p.bonus+
       (p.mode==='normal'?'':' · '+p.mode)+(rank===0?' · Tied':best?' · Suggested':'');
     const question=copy(matches[0].label)+note('One attempt. You keep control of '+view.name+'.')+
       btn('roller-current',hint(view.name+' (current)',first,rank<0))+
       btn('roller-other',hint(view.other+' (companion)',second,rank>0));
     if(el('room')){
       hud?.suspend();
       const panel=document.createElement('section');
       panel.className='ca-decision';
       panel.innerHTML=cap('Who tries?')+question+btn('roller-cancel','Cancel');
       const siblings=[...el('room').closest('.ar-inner').children].filter(n=>n.tagName!=='HEADER'&&!n.inert);
       const before=el('room').closest('.ar-page'),top=before.scrollTop;
       siblings.forEach(n=>n.inert=true);
       el('room').after(panel);
       picker={view,id,other:rollers.choice,remove(){
         panel.remove();siblings.forEach(n=>n.inert=false);before.scrollTop=top;
       }};
       panel.scrollIntoView({block:room?.board?'end':'nearest'});
       if(hud)panel.querySelector('button')?.focus({preventScroll:true});
     }else{
       show('sessionRoller',page('Who tries?',question),()=>{if(current===view)display()});
       picker={view,id,other:rollers.choice};
     }
     return;
   }
   if(verb==='advance'){
     if(advanceOffer(view)!==matches[0])return;
     const sheet=el('inventory')&&sheetReturn();
     const list=hud&&!hud.combat?{view,kind:'all',index:view.actions.indexOf(matches[0])}:null;
     growth.open(view,advance=>{
       if(view===current&&advanceOffer(view)===matches[0])
         request({op:'choose',stamp:view.stamp,choice:id,operation:token(),advance});
     },()=>{
       if(view!==current)return;
       if(sheet){sheet();return}
       returnHud=list;display();
     });
     return;
   }
   if(verb==='ability'&&view.role==='tarocchi')handOwner=play+'/'+view.actor;
   else if(!['confirm','cancel'].includes(verb))handOwner=null;
   request({op:'choose',stamp:view.stamp,choice:id,operation:token()});
 }
 function confirmation(v){
   if(!v?.pending||v.actions.length!==2)return;
   const confirm=v.actions.find(a=>a.verb==='confirm'),cancel=v.actions.find(a=>a.verb==='cancel');
   if(confirm&&cancel&&confirm.id!==cancel.id)return {confirm,cancel};
 }
 // The current field reader marks the active character's own concentration.
 // Use only that public line and retain every target, cost and duration from
 // the pending offer. Older and ambiguous views keep the original controls.
 function focusChoice(v,pair){
   if(!pair||v.sheet.creator!==2||!Array.isArray(v.sheet.effects))return;
   const action=pair.confirm.label.match(/^Confirm · ((?:Guidance|Resistance|Dancing Lights|Silent Image|Comprehend Languages|Illusory Script|Ceremony|Protection from Evil and Good|Detect Magic|Detect Poison and Disease|Detect Evil and Good|Identify|Store Identify|Prayer of Healing|Shield of Faith|Barkskin|Comforting Aura) · .+)$/)?.[1];
   if(!action)return;
   const aura=action.startsWith('Comforting Aura · ');
   // Only the room reader emits this explicit warning on personal
   // cantrips. Tactical replacement choices already come from the host.
   if(v.encounter&&!aura&&(!/^(Guidance|Resistance) · /.test(action)||!action.includes(' · Action · Cantrip')))return;
   const marked=v.sheet.effects.filter(s=>typeof s==='string'&&s.includes(' · concentrating'));
   if(marked.length!==1)return;
   const name=marked[0].match(/^([A-Za-z][A-Za-z’' -]*) · concentrating · (?:(?:\d+m(?: \d+s)?|\d+s) left|until combat or rest)$/)?.[1];
   if(!name)return;
   const warnings=action.split(' · ').filter(t=>t.startsWith('Ends '));
   if(warnings.length!==1)return;
   const token=warnings[0];
   const witnessed=/^(Silent Image|Comprehend Languages|Illusory Script|Ceremony|Protection from Evil and Good) · /.test(action);
   if(witnessed){
     if(token!=='Ends concentration'||v.encounter)return;
     if(action.startsWith('Ceremony · ')&&
        !/ · (?:Slot [1-9] · 1 h|Ritual · 70 min · no slot) · Ends concentration$/.test(action))return;
     // Inscription with a slot takes a minute. The normal ritual takes
     // eleven. A quick ritual, reading or inspecting an existing note never
     // warrants this replacement prompt.
     if(action.startsWith('Illusory Script · ')&&
        !/ · Spend 10 gp ink · 10 days · (?:Slot [1-9] · 1 min|Ritual · 11 min · no slot) · Ends concentration$/.test(action))return;
     // Comprehend Languages displaces focus only on the full ritual.
     if(action.startsWith('Comprehend Languages · ')&&
        !action.includes(' · Ritual · 10m 6s · no slot · Ends concentration'))return;
   }else if(token!=='Ends current concentration'){
     // An aura or a stored card may name the outgoing spell. Require an
     // exact match against the active caster's own public effect line.
     const stored=!v.encounter&&name==='Comforting Aura'&&/^(Resistance|Detect Magic) · /.test(action)&&
       action.includes(' · Activate ')&&action.includes('’s Kitty · ');
     if((!aura&&!stored)||token.toLowerCase()!=='ends '+name.toLowerCase())return;
   }
   const warning=' · '+token;
   const verb=aura?'Use ':action.startsWith('Store ')?'':'Cast ';
   return {cancel:'Keep '+name,confirm:'Replace '+name+' · '+verb+action.replace(warning,'')};
 }
 function carryNote(a){
   const c=a.carry;
   if(!c)return '';
   const load=c.recipient?'Recipient · '+CarryWeight.format(c.recipient):'';
   const weight=c.weight===null?'Weight unlisted':c.weight===undefined?'':c.weight/100+' lb';
   return [weight,load,c.blocked?'Too heavy. Lighten the load or change Carry weight.':''].filter(Boolean).join(' · ');
 }
 // Use only offers in this exact view. A shared heading is a navigation
 // convenience, never an identifier for payment, target or cast method.
 // Keep the original button and offer index for map taps and fallback readers.
 function combatWalk(v,a){
   return v.encounter&&!v.pending&&!v.aiming&&(
     v.combat?.moves?.some(m=>m.id===a.id)||
     a.verb==='tactic'&&/^Move (?:to |· )/.test(a.label));
 }
 function powerRows(v){
   if(!v||v.pending||v.aiming||v.sheet.creator!==2)return [];
   return v.actions.filter(a=>!inInventory(v,a)&&!combatWalk(v,a)&&
     (a.verb==='ability'||v.encounter&&a.verb==='tactic'));
 }
 // Long comparisons page locally. Keep original row indices across
 // searches, and let the normal offer and confirmation own all payment.
 function quotePage(c,previous){
   const matches=c.rows.flatMap((a,i)=>a.label.toLowerCase().includes(c.query)?[i]:[]);
   const index=previous?matches.indexOf(c.rows.findIndex(a=>a.label===previous)):-1;
   if(index>=0)c.start=index-index%12;
   const end=Math.min(c.start+12,matches.length),size=matches.length;
   el('quote-count').textContent=size?(c.start+1)+'–'+end+' of '+size:'No matching choices';
   el('quote-prev').disabled=!c.start;el('quote-next').disabled=end===size;
   el('quote-page').innerHTML=matches.slice(c.start,end).map(i=>
     button('session-quote-'+i,c.rows[i].label,'ar-wide ar-line','aria-pressed="'+(c.selected===c.rows[i])+'"')).join('');
 }
 function comparePowers(v,fromJournal,previous){
   if(!v||v!==current||call||document.hidden)return;
   const rows=powerRows(v);
   if(!rows.length)return;
   const groups=new Map();
   rows.forEach((a,i)=>{
     const name=a.label.split(' · ')[0];
     if(!groups.has(name))groups.set(name,[]);
     groups.get(name).push(i);
   });
   const paged=rows.length>24;
   const choices=paged?'<label>Find a choice<input id="session-quote-search" class="cp-quote-search" type="search" maxlength="80"></label>'+
     '<div class="ar-row">'+btn('quote-prev','Previous')+btn('quote-next','Next')+'</div>'+
     '<div id="session-quote-count" role="status"></div><div id="session-quote-page"></div>':[...groups].map(([name,indexes])=>
     '<details class="cp-moves"'+(groups.size===1||indexes.some(i=>rows[i].label===previous)?' open':'')+
       '><summary>'+esc(name)+(indexes.length>1?' · '+indexes.length+' options':'')+'</summary>'+
       indexes.map(i=>button('session-quote-'+i,rows[i].label,'ar-wide ar-line','aria-pressed="false"')).join('')+'</details>').join('');
   const body=cap(v.name+' · '+v.role+' · Level '+v.sheet.level)+
     note('Tap an option to compare it. Nothing is spent while you browse.')+
     choices+'<div id="session-quote-detail" aria-live="polite"></div>';
   const restoreSheet=fromJournal&&el('inventory')?sheetReturn():journal;
   show('sessionCompare',page('Compare options',body),()=>{
     if(current!==v)return;
     if(fromJournal){restoreSheet();return}
     display();
     const group=el('compare')?.closest('details');
     if(group)group.open=true;
     el('compare')?.focus();
   });
   const c=comparison={view:v,fromJournal,rows,paged,query:'',start:0};
   if(paged){
     quotePage(c,previous);
     el('quote-search').oninput=e=>{
       if(comparison!==c)return;
       c.query=e.target.value.trim().toLowerCase();c.start=0;c.selected=null;
       el('quote-detail').replaceChildren();quotePage(c);
     };
   }
   if(previous){
     const match=rows.findIndex(a=>a.label===previous);
     if(match>=0)el('quote-'+match)?.focus();
   }
 }
 function compareAction(id){
   const c=comparison;
   if(c.view!==current||call||document.hidden)return;
   if(c.paged&&(id==='quote-prev'||id==='quote-next')){
     const control=el(id);if(control.disabled)return;
     c.start+=id==='quote-prev'?-12:12;c.selected=null;
     el('quote-detail').replaceChildren();quotePage(c);
     el('quote-page').querySelector('button')?.focus();return;
   }
   if(id==='quote-use'){
     if(!c.selected||!current.actions.includes(c.selected))return;
     comparisonOrigins.set(current,{journal:c.fromJournal,label:c.selected.label});
     choose(current,c.selected.id);
     return;
   }
   const row=/^quote-(\d+)$/.exec(id);
   if(!row||!c.rows[row[1]]||!el(id))return;
   c.selected=c.rows[row[1]];
   c.rows.forEach((a,i)=>el('quote-'+i)?.setAttribute('aria-pressed',String(c.selected===a)));
   const detail=el('quote-detail');
   detail.innerHTML=cap('Selected for '+current.name)+copy(c.selected.label)+btn('quote-use','Continue',true);
   el('quote-use').focus({preventScroll:true});
   detail.scrollIntoView({block:'nearest'});
 }
 // A compact, caster-relative diagram. Only witnessed, measured bearings
 // with an exact public action get a marker. List-only offers stay usable.
 function aimView(v){
   const a=v.aiming;
   if(!a||!Array.isArray(a.marks)||!Array.isArray(a.selected))return '';
   const cells=new Map(),empty='<span aria-hidden="true"></span>';
   for(const m of a.marks){
     if(!Number.isInteger(m.dx)||!Number.isInteger(m.dy)||!Number.isInteger(m.number)||
        (!!m.dx===!!m.dy))continue;
     const i=v.actions.findIndex(r=>r.id===m.id&&r.verb==='tactic');
     if(i<0)continue;
     const index=4+Math.sign(m.dx)+3*Math.sign(m.dy);
     if(cells.has(index)){cells.set(index,empty);continue}
     const repeats=a.selected.filter(n=>n===m.number).length;
     cells.set(index,button('session-aim-'+i,'#'+m.number+(repeats?' ×'+repeats:''),
       'ar-line ar-wide','aria-label="'+esc(v.actions[i].label)+'"'));
   }
   const area=cells.size?'<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:center;text-align:center;gap:4px">'+
     Array.from({length:9},(_,i)=>i===4?'<span>You</span>':cells.get(i)||empty).join('')+'</div>':'';
   return cap(a.spell+' · '+a.selected.length+' / '+a.total)+
     note(a.selected.length?a.selected.map(n=>'#'+n).join(' → '):'Pick targets in order. You can choose the same one again.')+
     area;
 }
 // Optional 4 × 3 room board. Geometry and occupants belong to the
 // individual offer. Never infer coverage from the shape or nearby offers.
 function areaGroups(v){
   const data=v?.areaAim,valid=([q,r])=>Number.isInteger(q)&&q>=0&&q<4&&Number.isInteger(r)&&r>=0&&r<3;
   const coord=a=>Array.isArray(a)&&a.length===2&&valid(a);
   if(!v||v.pending||!coord(data?.at)||!Array.isArray(data.groups))return [];
   const available=new Set(v.actions.filter(a=>a.verb==='tactic').map(a=>a.id)),seen=new Set(),groups=[];
   for(const g of data.groups){
     if(!g||!['cone','front-cube','cube','sphere','line'].includes(g.shape)||typeof g.name!=='string'||
        !Number.isInteger(g.slot)||g.slot<0||!Array.isArray(g.points)||!g.points.length||g.points.length>12)continue;
     const points=new Set(),ids=new Set();
     if(!g.points.every(p=>{
       if(!p||!valid([p.q,p.r])||points.has(p.r*4+p.q)||!available.has(p.id)||seen.has(p.id)||ids.has(p.id))return false;
       points.add(p.r*4+p.q);ids.add(p.id);
       return [p.cells,p.friends,p.foes].every(a=>Array.isArray(a)&&a.every(coord));
     }))continue;
     ids.forEach(id=>seen.add(id));
     groups.push(g);
   }
   return groups;
 }
 const areaTitle=g=>g.name+(g.slot?' · Slot '+g.slot:'');
 // Save a local preview, never a command, label or target position. Rebuild
 // the diagram only from a new desktop reply for the same decision.
 const aimKey=()=> 'andnd.aim.1.'+play;
 function forgetArea(){
   try{localStorage.removeItem(aimKey())}catch{}
 }
 function resumeArea(view){
   let mark;
   try{mark=JSON.parse(localStorage.getItem(aimKey()))}catch{}
   forgetArea();
   if(!mark||mark.actor!==view.actor||mark.stamp!==view.stamp||
      !['aim','action','compare','journal'].includes(mark.from)||
      !Array.isArray(mark.ids)||!mark.ids.length||mark.ids.length>12)return;
   const g=areaGroups(view).find(x=>x.points.some(p=>p.id===mark.ids[0]));
   if(!g)return;
   const history=mark.ids.map(id=>g.points.findIndex(p=>p.id===id));
   if(history.includes(-1))return;
   const point=g.points[history.at(-1)];
   if(mark.from==='compare'||mark.from==='journal'){
     const selected=view.actions.find(a=>a.id===point.id);
     comparisonOrigins.set(view,{journal:mark.from==='journal',label:selected.label});
   }
   openArea(view,g,mark.from==='action'?point:null,{history,from:mark.from});
 }
 function openArea(view,g,initial,resumed){
   if(!g||view!==current||call||document.hidden)return;
   const from=resumed?.from??(comparison?(comparison.fromJournal?'journal':'compare'):initial?'action':'aim');
   const opener='session-place-'+areaGroups(view).indexOf(g),prior=comparisonOrigins.get(view);
   const origin=initial?view.actions.findIndex(a=>a.id===initial.id):-1;
   function close(){
     if(view!==current)return;
     forgetArea();
     comparisonOrigins.delete(view);
     if(prior){comparePowers(view,prior.journal,prior.label);return}
     display();
     const b=origin>=0?el('action-'+origin):document.getElementById(opener);
     const group=b?.closest('details');
     if(group)group.open=true;
     b?.focus();
   }
   const choices=g.points.map(p=>view.actions.find(a=>a.id===p.id));
   const cells=Array.from({length:12},(_,i)=>{
     const n=g.points.findIndex(p=>p.r*4+p.q===i),label=(i%4)+','+Math.floor(i/4);
     return n<0?'<div role="img"><span>'+label+'</span></div>':button('session-area-point-'+n,label,'ar-line');
   }).join('');
   const rows=choices.map((a,i)=>btn('area-row-'+i,a.label)).join('');
   const shape=['Entangle','Grease'].includes(g.name)?'ground square':{line:'line','front-cube':'forward cube',sphere:'sphere',cube:'cube',cone:'cone'}[g.shape];
   const body='<section class="cp-area">'+cap(view.name+' · '+shape)+
     '<div id="session-area-grid" role="group" aria-label="Placement grid">'+cells+'</div>'+
     '<div id="session-area-info" aria-live="polite"></div>'+
     '<div class="cp-area-tools">'+btn('area-undo','Undo')+btn('area-cancel','Cancel')+btn('area-use','Continue',true)+'</div>'+
     cap('Placements')+rows+'</section>';
   show('sessionArea',page(areaTitle(g),body),close);
   const state=placement={view,g,choices,close,from,history:resumed?.history??[]};
   if(initial&&!resumed)state.history.push(g.points.indexOf(initial));
   drawArea(state);
 }
 function drawArea({view,g,history,choices,from}){
   forgetArea();
   if(history.length)try{
     localStorage.setItem(aimKey(),JSON.stringify({actor:view.actor,stamp:view.stamp,from,
       ids:history.slice(-12).map(i=>g.points[i].id)}));
   }catch{}
   const pick=history.at(-1),p=g.points[pick],info=el('area-info');
   const key=([q,r])=>r*4+q,at=key(view.areaAim.at);
   const cells=new Set(p?.cells.map(key)),friends=new Set(p?.friends.map(key)),foes=new Set(p?.foes.map(key));
   for(const [i,tile] of [...el('area-grid').children].entries()){
     const index=g.points.findIndex(pt=>pt.r*4+pt.q===i);
     const who=[at===i?'You':'',friends.has(i)&&at!==i?'Ally':'',foes.has(i)?'Foe':''].filter(Boolean).join(' ');
     tile.classList.toggle('in-area',cells.has(i));
     tile.classList.toggle('at-risk',friends.has(i));
     tile.querySelector('span').textContent=(i%4)+','+Math.floor(i/4)+(who?'\n'+who:'');
     const description=index>=0?choices[index].label:'Square '+(i%4)+','+Math.floor(i/4);
     tile.setAttribute('aria-label',description+(who?' · '+who:'')+(cells.has(i)?' · Affected':''));
     if(index>=0){
       tile.setAttribute('aria-pressed',String(index===pick));
       el('area-row-'+index).setAttribute('aria-pressed',String(index===pick));
     }
   }
   el('area-use').disabled=!p;el('area-undo').disabled=!history.length;
   const warn=friends.size?'<strong>Friendly fire risk · '+esc(p.friends.map(pos=>
     (key(pos)===at?'You':'Ally')+' at '+pos.join(',')).join(' · '))+'</strong>':'';
   info.innerHTML=p?warn+copy(choices[pick].label)+
     '<small>'+cells.size+' highlighted · Visible foe squares '+foes.size+'</small>':
     copy('Tap a marked square or a placement below to preview the area. Nothing is spent.');
 }
 function areaAction(id){
   const a=placement;
   if(!a||a.view!==current||call||document.hidden)return;
   if(id==='area-cancel'){a.close();return}
   if(id==='area-use'){
     const point=a.g.points[a.history.at(-1)];
     if(point&&areaGroups(current).includes(a.g)){
       forgetArea();
       choose(current,point.id,true);
     }
     return;
   }
   if(id==='area-undo')a.history.pop();
   else{
     const match=/^area-(row|point)-(\d+)$/.exec(id);
     if(!match||!a.g.points[match[2]])return;
     const i=Number(match[2]);
     if(a.history.at(-1)!==i)a.history.push(i);
     if(match[1]==='row')el('area-point-'+i).focus();
   }
   drawArea(a);
   el('area-grid').scrollIntoView({block:'nearest'});
 }
 function decisions(v,pair){
   if(!v.actions.length)return '';
   const ordinary=[],moves=[],powers=[],party=[],destinations=new Map(),focus=focusChoice(v,pair);
   const companion=v.actions.some(a=>a.verb==='follow'||a.verb==='stay');
   v.actions.forEach((a,i)=>{
     if(companion&&a.verb==='group')return;
     if(inInventory(v,a))return;
     if(a.verb==='follow'||a.verb==='stay'){
       party.push(btn('action-'+i,v.other+' · '+a.label));return;
     }
     const html=btn('action-'+i,focus?.[a.verb]??a.label,a.verb==='confirm')+(a.carry?note(carryNote(a)):'');
     // Only show destinations the desktop actually offered. No inferred
     // terrain, unobserved occupants or guessed range in initiative.
     const cell=v.encounter&&a.verb==='tactic'&&a.label.match(/^(.+?) to -?\d+,-?\d+\b/);
     if(combatWalk(v,a))moves.push(html);
     else if(cell&&v.sheet.creator===2){
       if(!destinations.has(cell[1]))destinations.set(cell[1],[]);
       destinations.get(cell[1]).push(html);
     }
     else if(a.verb==='ability')powers.push(html);
     else ordinary.push(html);
   });
   const heading=v.aiming?'Choose targets':v.actions.some(a=>a.verb==='confirm')?'Decision pending':v.encounter?'Encounter choices':'Your choices';
   const showPowers=handOwner===play+'/'+v.actor||v.actions.some(a=>a.verb==='page');
   const cells=Array.from(destinations,([name,rows])=>'<details class="cp-moves cp-targets"><summary>'+esc(name)+
     ' · '+rows.length+' '+(rows.length===1?'choice':'choices')+'</summary>'+rows.join('')+'</details>').join('');
   return '<div class="ar-rule">'+cap(heading)+party.join('')+aimView(v)+
     areaGroups(v).map((g,i)=>btn('place-'+i,'Aim · '+areaTitle(g))).join('')+
     (powers.length?'<details class="cp-moves cp-powers"'+(showPowers?' open':'')+'><summary>Class abilities &amp; spells · '+powers.length+
       '</summary>'+(powerRows(v).length>1?btn('compare','Compare options'):'')+powers.join('')+'</details>':'')+
     (!powers.length&&powerRows(v).length>1?btn('compare','Compare options'):'')+ordinary.join('')+
     (moves.length&&v.combat?.positioned?'<div hidden class="cp-walk">'+moves.join('')+'</div>':
     moves.length?'<details class="cp-moves cp-walk"><summary>Move · '+moves.length+' destinations</summary>'+
       moves.join('')+'</details>':'')+cells+'</div>';
 }
 // The stored pending choice replaces the authority of every earlier button,
 // but keep the actual board, camera and choices in place for context.
 function inlineDecision(v,slot=el('room')){
   const pair=confirmation(v);
   const group=document.createElement('section');
   group.setAttribute('aria-label','Confirm action');group.setAttribute('role','group');
   group.className='ca-decision';group.id='session-inline';
   const body=slot.closest('.ar-inner');
   for(const node of body.children){
     if(node.tagName!=='HEADER')node.inert=true;
     for(const b of [node,...node.querySelectorAll('[id^="session-action-"]')]){
       if(b.id.startsWith('session-action-')){b.removeAttribute('id');b.removeAttribute('data-area')}
     }
   }
   group.innerHTML=decisions(v,pair);
   if(slot===el('inventory'))slot.before(group);
   else slot.after(group);
   holding=false;inline=pair;
   if(link.rolls&&v.rollPrompt?.choice===pair.confirm.id&&!focusChoice(v,pair)&&typeof RollPrompt!=='undefined'){
     const block=document.createElement('div');group.prepend(block);
     block.innerHTML=copy(pair.confirm.label.replace(/^Confirm · /,''));
     try{
       const bound=[play,v.actor,v.stamp,pair.confirm.id].join('/');
       prompt=RollPrompt.mount(block,{token:bound,current:key=>key===bound&&current===v&&!call&&playable(play),
         onRoll:()=>choose(v,pair.confirm.id),onCancel:()=>choose(v,pair.cancel.id)});
       v.actions.forEach((_,i)=>el('action-'+i).hidden=true);
       group.querySelector('.ar-rule').hidden=true;
     }catch{block.remove()}
   }
   // If the player chose an action deep in the list, reveal as much of the
   // map as fits above its confirmation. Do not resize the board to fit.
   group.scrollIntoView({block:room?.board?'end':'nearest'});
   if(hud||slot===el('inventory'))group.querySelector('button:not([hidden])')?.focus({preventScroll:true});
 }
 function blockedMove(message){
   if(hud?.message){hud.message(message,true);return}
   const host=el('room')||el('actions');
   if(!host)return;
   const status=host.querySelector('.route-error')||document.createElement('p');
   status.className='route-error';status.setAttribute('role','status');
   status.textContent=message;host.append(status);
 }
 
 
 // Observer-relative darkness has no map, exits, memory, inferred
 // coordinates or companion markers. Keep only the active model and HUD.
 function unlitView(){
   const width=innerWidth<370?320:390;
   const orbit={v:1,points:[[0,0,0]],xyz:[[0,0,-.03]],tri:[],rgb:[],cuts:[],lights:[]};
   for(let ring=1;ring<=8;ring++){
     const k=ring-1,first=1+k*24;
     orbit.rgb.push([35-3*k,46-4*k,52-4*k]);
     for(let j=0;j<24;j++){
       const a=j*Math.PI/12,i=first+j,n=first+(j+1)%24;
       orbit.xyz.push([Math.cos(a)*ring*.22,Math.sin(a)*ring*.22,-.03]);
       orbit.tri.push([k?i-24:0,i,n,k,-1]);
       if(k)orbit.tri.push([i-24,n,n-24,k,-1]);
     }
   }
   return {width,height:Math.round(width*.86),vector:1,actors:[0],portals:[],orbit,
     dark:true,floor:{v:1,key:'000000000000000000000000',offset:[0,0],cells:[],walls:[]}};
 }
 // A loss line or zero HP alone is never a terminal decision.
 function partyDefeat(v){
   return v?.outcome==='Defeat'&&!v.actions.length&&!v.encounter&&!v.paused&&
     !v.pending&&!v.aiming&&!v.rollPrompt;
 }
 function defeatMembers(v){
   // Use the published outcome and this observer's evidence only. Do not
   // attribute a blow to a character by proximity to a journal entry.
   const group=Array.isArray(v.gameLog)&&v.gameLog.find(g=>g?.revision===v.revision);
   const rows=Array.isArray(group?.rows)?group.rows:[];
   const distinct=v.name&&v.other&&v.name!==v.other;
   return [v.name,v.other].map((name,i)=>{
     const slot=i?(v.actor==='hero'?'ally':'hero'):v.actor;
     const label=slot==='hero'?'Hero':'Companion';
     if(!name)return {label,slot,detail:'No individual record'};
     const stats=i?v.companion:v,role=stats?.role;
     const hp=stats?.hp??stats?.sheet?.hp,max=stats?.max??stats?.sheet?.max;
     const health=Number.isInteger(hp)&&hp>=0&&Number.isInteger(max)&&max>0?hp+' / '+max+' HP':'';
     const fallen=distinct&&(v.journal.includes(name+' has fallen.')||rows.some(r=>r?.line===name+' has fallen.'));
     const last=fallen&&rows.slice().reverse().find(r=>r?.kind==='Save'&&r.title===name+' · Death save');
     const detail=last?.outcome==='Failed'?'Last death save failed':null;
     return {slot,name,label:distinct?name:name+' · '+label,role,health,detail,status:fallen?'Fallen':'Defeated'};
   });
 }
 function endingSave(){
   const hint=el('ending-save');
   if(!hint||!play)return;
   const blocked=link.local?.failed?.(play)||link.local?.writing?.(play);
   hint.textContent=blocked?'Keep this screen open until the ending is saved.':
     'Resume reopens this ending and your journal. A new campaign has its own save.';
   if(el('ending-new'))el('ending-new').disabled=!!blocked;
 }
 function endingPortraits(v){
   const faces=[];
   try{
     const models=looks?.models(play,v);
     for(const [i,p] of defeatMembers(v).entries()){
       const face=el('ending-face-'+i);
       if(!p.name||!face||portraits?.showFace?.(face,play,p.slot,p.name))continue;
       if(p.role&&models?.[i])faces.push({face,model:models[i]});
     }
     if(faces.length&&typeof ObjectSession!=='undefined')ObjectSession.illustrate(faces);
   }catch{/* Text and initials remain available without a portrait. */}
 }
 function endingPage(v){
   const members=defeatMembers(v);
   const rows=members.map(({name,label,role,health,detail,status},i)=>
     '<li><span class="cp-effigy" id="session-ending-face-'+i+'" aria-hidden="true">'+
       esc(name?Array.from(name)[0]:'–')+'</span><div><h2>'+esc(label)+'</h2>'+
       (role?'<span class="cp-profession">'+esc(role.replaceAll('-',' '))+'</span>':'')+
       (detail?'<div class="cp-cause">'+esc(detail)+'</div>':'')+'</div>'+
       '<div class="cp-fate">'+(status?'<strong>'+esc(status)+'</strong>':'')+
       (health?'<span>'+esc(health)+'</span>':'')+'</div></li>').join('');
   let create='';
   try{if(list().includes(play))create=btn('ending-new','New campaign')}catch{/* The menu owns bookmark recovery. */}
   // Original broken sword, a crescent of leaves and a fading sun.
   const crest='<svg class="cp-crest" viewBox="0 0 300 114" aria-hidden="true">'+
     '<defs><linearGradient id="cp-sunset" x2="0" y2="1"><stop stop-color="#eb9b6c"/><stop offset="1" stop-color="#9e4542" stop-opacity=".06"/></linearGradient>'+
     '<path id="cp-laurel" d="M135 89Q100 81 92 50M108 75Q99 77 88 66Q98 68 108 75M100 65Q89 64 83 52Q96 58 100 65M96 56Q88 53 90 39Q96 47 96 56M101 65Q97 57 104 46Q105 57 101 65M114 79Q106 73 110 60Q115 69 114 79M127 86Q113 89 103 83Q115 82 127 86"/>'+
     '<path id="cp-star" d="M0-5 1 0 0 5-1 0ZM-4 0 0-1 4 0 0 1Z"/></defs>'+
     '<circle cx="150" cy="58" r="36" fill="url(#cp-sunset)"/>'+
     '<g fill="none" stroke="#dd9b76"><path opacity=".6" d="M110 54a40 40 0 0 1 80 0M116 81a42 42 0 0 0 68 0"/>'+
     '<path opacity=".36" d="M103 34Q131-11 174 15M197 34Q187 17 171 13M11 88H85L94 92M289 88H215L206 92"/></g>'+
     '<g fill="#d9a578" stroke="#e6b785" stroke-width=".7"><use href="#cp-laurel"/><use href="#cp-laurel" transform="translate(300 0) scale(-1 1)"/></g>'+
     '<g fill="#ffe2ad"><use href="#cp-star" x="76" y="46"/><use href="#cp-star" x="211" y="26"/><use href="#cp-star" x="65" y="88"/><use href="#cp-star" x="235" y="88"/>'+
     '<circle cx="118" cy="18" r="1.3"/><circle cx="195" cy="41" r="1"/><circle cx="87" cy="31" r="1"/><circle cx="222" cy="53" r="1.5"/></g>'+
     '<g stroke="#2a222a" stroke-linejoin="round" stroke-width="1.6">'+
     '<path fill="#bb754b" d="M146 18H154V37H146Z"/><path fill="#ffd598" d="M150 5 157 12 150 21 143 12ZM146 32 150 27 154 32 173 29 179 39 172 36 154 41 150 47 146 41 128 36 121 39 127 29Z"/>'+
     '<path fill="#ffe7c1" d="M143 41 150 46 157 41 156 61 149 55 146 62 143 60Z"/>'+
     '<path fill="#b8b8bb" d="M150 47 157 41 156 61 150 55Z"/>'+
     '<path fill="#e7d2b0" d="M145 70 149 72 153 64 158 71 152 101 146 91Z"/>'+
     '<path fill="#989aa4" d="M153 65 158 71 152 101 151 92Z"/></g>'+
     '<g fill="#ffd184"><path d="m139 63 4 5-8-2ZM160 61l5-5-1 6ZM163 67l7 5-6-1Z"/><circle cx="150" cy="36" r="2.5" fill="#a54435"/></g></svg>';
   return '<section class="cp-ending" aria-labelledby="areaTitle">'+
     '<div class="cp-epilogue">'+button('areaBack','Back','ar-line ar-small')+crest+
     (v.place?cap(v.place):'')+'<h1>Party defeated</h1>'+
     '<p>No adventurer was left to continue.</p></div>'+
     '<ul aria-label="Party outcome">'+rows+'</ul>'+
     '<div class="cp-record"><p id="session-ending-save"></p>'+
     (link.local?'<p id="session-save-state" role="status">'+esc(link.local.label(play))+'</p>':'')+'</div>'+
     '<div class="cp-next">'+btn('journal','Review journal',true)+btn('home','Campaign menu')+create+'</div></section>';
 }
 function display(fresh=false,continuous=false,arrival=false){
   let v=current;
   const ended=partyDefeat(v);
   if(ended)returnHud=lastScene=null;
   let frame=v.dark===true&&!v.encounter?(ended?null:unlitView()):v.frame;
   if(!frame&&v.actions.some(a=>a.verb==='go')&&typeof RoomOrbit!=='undefined'){
     const warm=()=>{if(current===v&&!call&&!document.hidden)RoomOrbit.warm?.(innerWidth<370?320:390)};
     if(globalThis.requestIdleCallback)requestIdleCallback(warm,{timeout:300});
     else setTimeout(warm,0);
   }
   // Keep the drawing canvas and camera while the actions and turn order
   // change. The old decision's listeners are still disposed synchronously.
   const handoff=frame?.orbit&&continuous?room?.handoff?.():null;
   let previous=null,scroll=0;
   if(continuous&&room?.board&&frame){
     const board=room.board;
     scroll=board.closest('.ar-page')?.scrollTop||0;
     const source=board.closest('.rv-room');
     // Vector arrivals paint in the same task. Copying the old canvas
     // forces a GPU readback and an extra layout for a never-shown frame.
     if(source&&!handoff&&frame.vector!==1){
       previous=source.cloneNode(true);
       previous.inert=true;previous.setAttribute('aria-hidden','true');
       previous.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
       previous.querySelector('.rv-board').getContext('2d').drawImage(board,0,0);
     }
   }
   const pair=confirmation(v);
   const canRoll=link.rolls&&pair&&v.rollPrompt?.choice===pair.confirm.id&&!focusChoice(v,pair)&&
     typeof RollPrompt!=='undefined';
   const result=fresh===true&&v.rollResult&&typeof RollDice!=='undefined';
   const last=v.encounter?null:v.journal.at(-1);
   const plainStep=frame?.walk&&/^Step (north|south|east|west)\.$/.test(last);
   const caption=(slot,markup)=>v.speech?.cue?.slot===slot?
     markup.replace(/^<(p|div) /,'<$1 id="session-speech" '):markup;
   let visuals='';
   try{if(v.magic&&typeof MagicPlayer!=='undefined')visuals=MagicPlayer.html(v)}catch{}
   const contents=ended?endingPage(v)+
     (result?'<div id="session-dice"></div>':'')+
     '<div id="session-map"></div><div id="session-room"></div>'+visuals+
     (v.contentNeeded?note(v.contentNeeded):'')+
     '<details class="cp-moves cp-archive"><summary>Campaign details</summary>'+
     (v.sheet.carry?'<div id="session-carry">'+note('Load · '+CarryWeight.format(v.sheet.carry))+'</div>':'')+
     btn('optional-rules','Optional rules')+
     (globalThis.WalkDebug?.active&&globalThis.AppTrace?btn('report','Report issue'):'')+
     (globalThis.SceneSound?'<details class="cp-moves scene-settings"><summary>Sound settings</summary>'+SceneSound.panel()+'</details>':'')+
     '</details>':cap(v.encounter?'Party encounter':v.name+' · '+v.role+' · Level '+v.sheet.level+(v.grouped?' · Together':''))+
     (result?'<div id="session-dice"></div>':'')+
     '<div id="session-map"></div><div id="session-room"></div>'+visuals+
     (canRoll?'<div id="session-roll">'+copy(pair.confirm.label.replace(/^Confirm · /,''))+'</div>':'')+
     (v.paused?note('Save limit reached. Your journal and desktop save are safe. This visit is paused.'):'')+
     (v.sheet.carry?'<div id="session-carry" role="status">'+note('Load · '+CarryWeight.format(v.sheet.carry))+'</div>':'')+
     (v.contentNeeded?note(v.contentNeeded):'')+caption(last===v.text&&v.speech?.cue?.slot==='last'?'last':'text',copy(v.text))+(
       
       last&&last!==v.text&&!plainStep?caption('last',note(last)):'')+
     (v.outcome&&v.outcome!==last&&v.outcome!==v.text?copy(v.outcome):'')+decisions(v,pair)+
     (link.local?'<p class="ca-status" id="session-save-state">'+esc(link.local.label(play))+'</p>':'')+
     '<div id="session-ask-slot">'+(ask?.entry()||'')+'</div>'+btn('optional-rules','Optional rules')+
     btn('journal','Journal & belongings')+
     (globalThis.WalkDebug?.active&&globalThis.AppTrace?btn('report','Report issue'):'')+
     (globalThis.SceneSound?'<details class="cp-moves scene-settings"><summary>Sound settings</summary>'+SceneSound.panel()+'</details>':'')+
     btn('home','Save and leave');
   // Save and leave preserves a pending decision. Back uses the current
   // host's explicit cancellation and cannot accidentally confirm a cast.
   const stay=!ended&&ui.keepBoard&&continuous&&handoff;
   const retainHud=stay&&hud&&!hud.combat&&!v.encounter&&!v.pending&&!v.aiming&&!v.paused&&!v.outcome&&
     !frame.battle&&frame.floor;
   // Keep the mounted input controller through an ordinary accepted landing.
   // Reader actions and HUD decisions below still bind to the new observer.
   const retained=arrival&&retainHud&&room?.canRefresh?.(v)?room:null;
   if(retained)room=null;
   show('sessionPlay',ended?contents:page(v.place,contents),()=>pair?choose(v,pair.cancel.id):
     v.aiming?.cancel?choose(v,v.aiming.undo||v.aiming.cancel):home(),stay?handoff.board:null,!!retainHud);
   if(ended){endingSave();endingPortraits(v)}
   if(retained)room=retained;
   globalThis.SceneSound?.commit(play,v,fresh);
   if(result){
     try{dice=RollDice.mount(el('dice'),v.rollResult,{reduced:settings().still,onDone:()=>{}})}
     catch{el('dice').replaceChildren()}
   }
   if(canRoll){
     try{
       const bound=[play,v.actor,v.stamp,pair.confirm.id].join('/');
       prompt=RollPrompt.mount(el('roll'),{token:bound,
         current:key=>key===bound&&v===current&&!call&&playable(play),
         onRoll:()=>choose(v,pair.confirm.id),onCancel:()=>choose(v,pair.cancel.id)});
       for(const [i] of v.actions.entries())el('action-'+i).hidden=true;
     }catch{prompt?.dispose();prompt=null;el('roll').replaceChildren()}
   }
   function renderIssue(){
     const host=el('room');
     if(host&&current===v){
       const status=document.createElement('p');status.className='ca-status';status.setAttribute('role','alert');
       status.textContent='3D view unavailable. Use the listed actions or reopen this save.';
       host.replaceChildren(status);
     }
   }
   if(!v.encounter)combatCamera=null;
   if(v.encounter&&v.combat?.v===1&&!v.paused&&!v.outcome&&typeof CombatHUD!=='undefined'){
     try{
       if(combatCamera?.play!==play||combatCamera.place!==v.place)combatCamera={play,place:v.place};
       hud=CombatHUD.mount({v,play,photos:portraits,models:looks?.models(play,v),el,camera:combatCamera,
         restore:returnHud?.view===v?returnHud.combat:null,
         leave:combat=>{returnHud={view:v,combat}},
         live:()=>current===v&&!call&&!holding&&!inline&&!picker&&!document.hidden});
       returnHud=null;
       prompt?.refresh();
     }catch{/* Retain the complete original encounter screen on failure. */}
   }
   if(!hud&&v.chart&&!(ended&&v.dark)){
     try{
       const exits=v.pending||v.encounter||v.aiming?[]:v.actions.filter(a=>a.verb==='go');
       const source=ContextMap.mount(el('map'),{exits,onPassage:(id,revision)=>{
         if(current!==v||source!==chart||revision!==v.chart.revision)return;
         const i=v.actions.findIndex(a=>a.id===id);
         if(i<0||room&&!room.offers(id)&&v.actions[i].verb!=='go')return;
         act('action-'+i);
       }});
       chart=source;
       chart.update(v.chart);
     }catch{chart?.destroy();chart=null}
   }
   if((!hud||hud.combat)&&frame&&globalThis.RoomView){
     try{
       const models=looks?.models(play,v);
       if(typeof ObjectSession!=='undefined'&&frame.orbit&&frame.floor&&
          (!v.pending||pair)&&!v.aiming&&!v.encounter&&!v.paused&&!v.outcome&&!frame.battle){
         const prior=lastScene,changed=!prior||prior.place!==v.place||prior.actor!==v.actor;
         const feedback=fresh&&last&&!plainStep&&last!==prior?.last&&
           !last.startsWith('You reach ')&&!last.startsWith('You return ');
         const notice=feedback?{text:last,important:!!v.rollResult}:
           changed||v.text!==prior?.text?{text:v.text}:null;
         lastScene={place:v.place,actor:v.actor,last,text:v.text};
         hud=ObjectSession.mount({v,play,models,photos:portraits,act,el,carryNote,notice,
           restore:returnHud?.view===v?returnHud:
             el('room').closest('.ar-inner').querySelector('.cp-powers[open]')?{kind:'powers'}:null,
           leave:kind=>{returnHud={view:v,kind}},
           allowed:()=>current===v&&!call&&!holding&&!inline&&!picker&&!document.hidden,
           blocked:()=>!!(inline||picker||holding)});
       }
       returnHud=null;
       // The desktop offer supplies both the name and the decision. Ignore
       // an obsolete or renamed marker even if its point is still on screen.
       function allowed(c){
         if(current!==v)return false;
         const match=v.actions.filter(a=>a.id===c.choice);
         return match.length===1&&match[0].label===c.label;
       }
       let advanced=false;
       function land(view){
         if(!hud?.land||!room?.canLand?.(view)||pair||magic||dice||prompt||inline||picker||holding||
            view.rollResult||view.magic||view.speech||view.contentNeeded||confirmation(view)||
            !chart||!view.chart||chart.expanded)return false;
         // A new model, condition, spell or observer requires a normal
         // handoff. Only the local worker can retain these exact inputs.
         const dynamic=['revision','stamp','place','text','journal','actions','frame','chart','inventoryActions','gameLog'];
         for(const key of new Set([...Object.keys(v),...Object.keys(view)]))
           if(!dynamic.includes(key)&&view[key]!==v[key])return false;
         const line=view.journal.at(-1);
         const feedback=line&&line!==lastScene?.last&&!/^Step (north|south|east|west)\.$/.test(line)&&
           !line.startsWith('You reach ')&&!line.startsWith('You return ');
         const notice=feedback?{text:line}:view.place!==v.place||view.text!==v.text?{text:view.text}:null;
         try{
           chart.arrive(view.chart,view.actions.filter(a=>a.verb==='go'));
           if(!hud.land(view,notice))return false;
           v=view;frame=v.frame;advanced=true;
           lastScene={place:v.place,actor:v.actor,last:line,text:v.text};
           // The hidden text fallback may be shown if the context is lost.
           // Rebuild it from the latest authoritative observer on demand.
           if(!active.land(view,observe(play,view)))return false;
           globalThis.SceneSound?.commit(play,v,true);
           return true;
         }catch{return false}
       }
       const active=room=RoomView.mount(el('room'),frame,(id,crossed=false)=>{
         if(room===active&&current===v&&active.offers(id))choose(v,id,false,crossed);
       },{map:chart,hud,handoff,retained,hints:hud?.hints,topDown:hud?.topDown,still:settings().still,allowed,cameras,play,view:v,rate:paceFor(play),models,
         saveBlocked:()=>leaving||!!link.local?.failed?.(play),
         blocked:blockedMove,memory:frame.dark?null:observe(play,v),
         immediate:!frame.dark&&typeof RoomMemory!=='undefined'?RoomMemory.immediate(play,v):null,
         recover(){
           if(room!==active||current!==v||call)return;
           if(active.walking){request({op:'resume'});return}
           if(advanced){display();return}
           // Repeated renderer failure must leave an actionable text view.
           hud?.dispose();hud=null;active.dispose();room=null;renderIssue();
           v.actions.forEach((a,i)=>{const b=el('action-'+i);if(b)b.hidden=false});
         },
         submitRoute:link.local?.travel&&link.local.local(play)?(route,limit)=>{
           if(!play||room!==active||current!==v||call||document.hidden||leaving||link.local?.failed?.(play))throw Error('Expired route');
           const id=play,controller=new AbortController();
           let prior=v;
           // A doorway may contribute both the passage and its confirmation.
           const within=count=>count<=route.length*(route.target||route.redirected?2:1);
           function receive(rows){
             if(controller.signal.aborted||controller!==call||play!==id)throw Error('Move interrupted');
             Area.valid(Array.isArray(rows)&&rows.length>0&&rows.length<=8);
             const parent=prior.stamp;
             for(const row of rows){
               validReply(row);
               Area.valid(row.stepReceipt===true&&row.actor===v.actor&&row.revision===prior.revision+1&&
                 row.stamp!==prior.stamp&&within(row.revision-v.revision+1));
               prior=row;
             }
             if(typeof RoomMemory!=='undefined')RoomMemory.steps(id,rows,parent);
           }
           const trip=link.local.travel({op:'walk',play:id,width:frame.width,stamp:v.stamp,
             choice:route.choice,target:route.target??route.path.at(-1),operation:token()},limit,receive);
           call=controller;
           const reply=trip.reply.then(next=>{
             if(controller.signal.aborted||controller!==call||play!==id)throw Error('Move interrupted');
             validReply(next);
             if(prior===v&&next.stopped&&next.stamp===v.stamp&&next.revision===v.revision)return v;
             Area.valid(within(next.revision-v.revision)&&next.revision===prior.revision+1&&next.stamp!==prior.stamp);
             observe(id,next,prior.stamp);
             return next;
           }).finally(()=>{if(controller===call)call=null});
           return {reply,reach:trip.reach,redirect:trip.redirect,landing:trip.landing,continue:trip.continue,release(){
             if(controller===call){controller.abort();call=null}
           }};
         }:null,
         settled(view,intent,input){
           if(room!==active||current!==v)return;
           // Stop during a short reply needs the full committed view. Read
           // it once, keeping the current camera and never replaying a move.
           if(!view||view.stepReceipt){request({op:'resume'});return}
           current=view;
           if(intent&&!document.hidden&&!view.stopped&&!view.pending&&!view.encounter&&
              !view.outcome&&!view.paused&&!view.rollPrompt&&!view.aiming&&!view.dark&&
              view.actor===v.actor&&view.frame?.worldId===frame.worldId&&
              view.frame?.floorId===frame.floorId){
             const at=view.frame?.orbit?.points[view.frame.actors[0]];
             const next=view.actions.filter(a=>a.passageKey===intent.key&&a.verb===intent.verb&&a.atSite===true);
             if(at&&intent.cell.every((n,i)=>n===at[i])&&next.length===1){
               if(next[0].threshold){
                 display(true,true);
                 const mount=room;
                 mount?.ready.then(ok=>{
                   if(ok&&current===view&&room===mount&&!call&&!holding&&!inline&&!picker&&!document.hidden)
                     choose(view,next[0].id,false,false,intent.clock);
                 });
               }else choose(view,next[0].id);
               return;
             }
           }
           if(intent||!land(view))display(true,true,!intent);
           if(input&&!view.stopped&&!view.pending&&!view.paused&&!view.encounter&&!view.rollPrompt&&
              !view.outcome&&!view.aiming&&!view.dark&&view.actor===v.actor&&
              view.frame?.worldId===frame.worldId&&
              (view.frame?.floorId===frame.floorId||input.world&&frame.worldId&&
               frame.floor?.world&&view.frame?.floor?.world)){
             const mount=room;
             mount?.ready.then(ok=>{
               if(ok&&current===view&&room===mount&&!call&&!document.hidden&&!inline&&!picker&&!holding)
                 mount.resumeInput(input);
             });
           }
         }
       });
       // A restored confirmation has no prior HUD. Use the live decision
       // controls over this frame and block the world until it is resolved.
       if(pair&&hud&&!hud.combat){
         prompt?.dispose();prompt=null;
         hud.suspend();
         inlineDecision(v);
       }
       if(previous){
         el('room').prepend(previous);
         el('room').closest('.ar-page').scrollTop=scroll;
       }
       active.ready.then(ok=>{
         previous?.remove();
         if(room!==active||current!==v)return;
         if(!ok){hud?.dispose();hud=null;room=null;renderIssue();return}
         if(hud){
           try{hud.connect(active)}catch{
             hud.dispose();hud=null;active.dispose();room=null;renderIssue();return;
           }
         }
         if(scroll)active.board.closest('.ar-page').scrollTop=scroll;
         // The matching tray labels remain accessible. The normal text
         // buttons stay available on a decode failure or a withheld target.
         v.actions.forEach((a,i)=>{
           if(inInventory(v,a))return;
           if(a.verb==='step'&&active.canTapStep(a.id))el('action-'+i).hidden=true;
           if(!a.carry&&['go','inspect','check','take'].includes(a.verb)&&active.pinned(a.id))el('action-'+i).hidden=true;
         });
       });
     }catch{hud?.dispose();hud=null;room?.dispose();room=null;renderIssue()}
   }
   if(visuals){
     try{magic=MagicPlayer.mount(document,v,{fresh:fresh===true,room,still:settings().still})}
     catch{/* Optional art must never block the current decision. */}
   }
 }
 function optionalRules(){
   const v=current,preferences=v?.rulePreferences;
   const target=el('optional-rules');
   const scroll=target?.closest('.ar-page')?.scrollTop||0;
   const capable=link.rules===true&&preferences&&preferences.v===1&&
     Number.isSafeInteger(preferences.revision)&&preferences.revision>=0;
   let value=OptionalRules.defaults(),valid=!!capable;
   if(capable){
     try{value=OptionalRules.normalize({v:preferences.v,values:preferences.values})}
     catch{valid=false}
   }
   const busy=!!(v?.pending||v?.encounter||v?.paused);
   const reason=link.rulesUnavailable===true?'The desktop could not read this campaign’s saved preferences. Try reconnecting.':
     link.rules!==true?'The desktop needs an update before it can save these preferences.':
     !valid?'The desktop could not read this campaign’s saved preferences. Try reconnecting.':
       busy?'Finish the current decision before changing these preferences.':'';
   ruleEditor.open({value,rate:paceFor(play),effects:v.ruleEffects===1,readOnly:!valid||busy,reason,example:!valid,onBack:()=>display(),
     onApply:(selection,rate)=>{
       if(current!==v||!valid||busy)return;
       // 2× ↔ 3× changes only the local clock. Avoid a redundant rules
       // operation and preserve the original save revision.
       if(OptionalRules.equal(value,selection)){
         rememberPace(play,rate);display();return;
       }
       request({op:'rules',stamp:v.stamp,revision:preferences.revision,
         operation:token(),values:selection.values},false,{play,actor:v.actor,scroll,rate});
     }});
 }
 // Eligibility comes from the reader, never from an inferred level or the
 // other member's portrait. GrowthEditor validates the actual progression.
 function advanceOffer(v){
   const draft=v.advance?.draft;
   if(!growth||!draft||draft.name!==v.name||draft.cls!==v.role||!Array.isArray(v.advance.advances)||
      v.pending||v.paused||v.encounter||v.aiming||v.outcome||!(v.sheet.hp>0))return;
   const offers=v.actions.filter(a=>a.verb==='advance');
   if(offers.length===1)return offers[0];
 }
 function sheetReturn(){
   const view=current,pack=el('inventory'),top=pack?.closest('.ar-page').scrollTop;
   return ()=>{
     if(current!==view)return;
     journal(false,display,pack?.hasAttribute('data-bag'));
     if(pack){
       el('inventory').open=pack.open;
       el('inventory').closest('.ar-page').scrollTop=top;
     }
   };
 }
 function sheetHeader(v,other,h,role){
   const name=other?v.other:v.name;
   const origin=[role,'Level '+h.level,h.background?.replace(/([a-z])([A-Z])/g,'$1 $2')].filter(Boolean);
   const hint=other?v.name+' remains in control':v.place;
   const travel=v.grouped?'Traveling together':v.together?'Traveling separately':'Not with you';
   const portrait=returnHud?.view===v&&returnHud.kind?.startsWith('portrait');
   const orders=(portrait||other)&&!v.pending&&!v.aiming&&!v.encounter&&!v.paused&&
     typeof ObjectSession!=='undefined'?ObjectSession.partyOrders(v):[];
   const level=!other&&advanceOffer(v);
   const stat=(label,value)=>'<div><dt>'+label+'</dt><dd>'+esc(value)+'</dd></div>';
   return '<section class="cp-member" aria-label="'+esc(name)+'">'+
     '<h2>'+esc(name)+'</h2>'+cap(origin.join(' · '))+
     '<p>'+esc(hint)+(other?' · '+esc(travel):'')+'</p>'+
     '<dl>'+stat('HP',h.hp+' / '+h.max)+stat('AC',h.ac)+
       (Number.isFinite(h.speed)?stat('Speed',h.speed+' ft'):'')+'</dl>'+
     (level?btn('sheet-level','Level up',true):'')+
     (orders.length?'<div class="cp-party-orders" role="group" aria-label="Party controls">'+
       orders.map(a=>btn('action-'+v.actions.indexOf(a),a.label)).join('')+'</div>':'')+'</section>';
 }
 // A label can identify a row for presentation only. Never infer a transfer
 // from an item name, a weight, or the existence of another sheet.
 function giftName(v,a){
   if(!v.other||!['give','transfer'].includes(a.verb)||!inInventory(v,a))return '';
   const suffix=' to '+v.other;
   return a.label.startsWith('Give ')&&a.label.endsWith(suffix)?a.label.slice(5,-suffix.length):'';
 }
 function inventoryMarkup(v,other,h,open,feedback){
   const owner=other?v.other:v.name,bag=other?[]:v.bag;
   const offers=[],extras=[],links=new Map();
   if(!other)v.actions.forEach((a,i)=>{
     if(!inInventory(v,a))return;
     const name=giftName(v,a);
     if(!name){
       extras.push(btn('action-'+i,a.label)+(a.carry?note(carryNote(a)):''));
       return;
     }
     // The reader may append a stack count or condition. Keep it in the
     // visible row. Avoid matching a gift to an ambiguous display label.
     const matches=bag.filter(row=>row===name||row.startsWith(name+' × ')||row.startsWith(name+' · '));
     const key=matches.length===1?matches[0]:null;
     const blocked=!!a.carry?.blocked;
     const control=button('session-give-'+i,blocked?'Too heavy':'Give',blocked?'cp-limit':'ar-line',
       'aria-haspopup="dialog" aria-label="'+esc((blocked?'Weight limit for ':'Give ')+name)+'"');
     if(key&&!links.has(key))links.set(key,control);
     else offers.push([name,control]);
   });
   const section=(label,rows)=>rows?.length?'<section class="cp-pocket"><h3>'+esc(label)+'</h3><ul>'+
     rows.map(([name,control])=>'<li><span>'+esc(name)+'</span>'+(control||'')+'</li>').join('')+'</ul></section>':'';
   const simple=rows=>rows?.map(name=>[name]);
   const money=h.creator===2?h.copper/100+' gp':'';
   const load=h.carry?CarryWeight.format(h.carry):h.creator===2?h.loadHundredths/100+' / '+h.capacity+' lb':'';
   return '<details class="cp-moves cp-inventory" id="session-inventory"'+(open?' open data-bag':'')+'>'+
     '<summary>Inventory · '+esc(owner)+'</summary>'+
     (feedback?note(feedback):'')+
     (load?'<div class="cp-load"><span>'+esc(load)+'</span><b>'+esc(money)+'</b></div>':'')+
     section('Collected',bag.map(name=>[name,links.get(name)]))+
     section('Give an item',offers)+
     section('Adventure items',h.cargo?.map(x=>[x.name+' × '+x.quantity]))+
     (extras.length?'<div class="cp-pack-actions">'+extras.join('')+'</div>':'')+
     section('Equipped',simple(h.equipment))+
     section('In pack',simple(h.carried))+
     section('Supplies left',simple(h.supplies))+
     (other&&v.actions.some(a=>a.verb==='switch')?'<p class="cp-owner-hint">'+esc('Control '+owner+' to see collected items and available actions.')+'</p>':'')+
     '</details>';
 }
 function giveItem(v,i){
   const a=v.actions[i],opener=el('give-'+i);
   if(!a||!opener||!el('inventory')?.open||call||document.hidden||!giftName(v,a))return;
   const box=document.createElement('dialog'),c=a.carry;
   box.className='cp-recipient';box.setAttribute('aria-labelledby','session-gift-title');
   const weight=c?.weight==null?'Weight unlisted':c.weight/100+' lb';
   box.innerHTML=cap('Give item')+'<h2 id="session-gift-title">'+esc(giftName(v,a))+'</h2>'+
     '<p>'+esc(v.name+' · '+weight)+'</p>'+
     '<div class="cp-destination">'+cap('Recipient')+
       '<strong>'+esc(v.other)+'</strong>'+
       (c?.recipient?'<p>'+esc(CarryWeight.format(c.recipient))+'</p>':'')+'</div>'+
     (c?.blocked?note('Too heavy for '+v.other+'. Lighten their load or change Carry weight.'):'')+
     btn('give-select','Give to '+v.other,true)+btn('give-back','Back');
   const entry=picker={gift:a,view:v,remove(){
     box.close();box.remove();
     if(opener.isConnected)opener.focus({preventScroll:true});
   }};
   opener.closest('.ar-page').append(box);
   el('give-select').disabled=!!c?.blocked;
   box.oncancel=e=>{e.preventDefault();if(picker===entry)back()};
   box.showModal();
 }
 function journal(other=false,backTo=display,openInventory=false,feedback=''){
   const v=current;
   const member=other?v.companion:v;
   if(!member?.sheet)return;
   const lines=(heading,items)=>'<div class="ar-rule">'+cap(heading)+
     (items.length?items.map(s=>'<p>'+esc(s)+'</p>').join(''):'<p>None yet</p>')+'</div>';
   const h=member.sheet;
   const scores=h.scores?Characters.abilities.map(k=>k.toUpperCase()+' '+h.scores[k]).join(' · '):'';
   const title=id=>id.replaceAll('-',' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
   const slot=other?(v.actor==='hero'?'ally':'hero'):v.actor;
   const describe=(id,ritual=false)=>{
     const key=id.toLowerCase().replaceAll(' ','-');
     const grant=ritual===true?'ritual-'+key:key;
     const why=v.unavailable?.find(row=>row.actor===slot&&row.id===grant);
     return title(key)+(why?' · '+why.reason:'');
   };
   const spell=name=>h.creator===2?describe(name):h.scores?creator.journalSpell(name):name;
   const details=h.creator===2?
     copy([h.origin,h.subclass&&title(h.subclass)].filter(Boolean).join(' · '))+
     note(h.hitDice+' / '+h.level+' Hit Dice · d'+h.hitDie)+
     (h.effects?.length?lines('Active effects',h.effects):'')+
     (h.counters.length?lines('Class resources',h.counters.map(x=>describe(x.id)+' · '+x.left+' / '+x.max)):'')+
     lines('Features',h.features.map(describe))+
     (h.cantrips.length?lines('Cantrips',h.cantrips.map(spell)):'')+
     (h.innate?.length?lines('Innate spells',h.innate.map(name=>
       (typeof RacialFeat10!=='undefined'&&RacialFeat10.innateName?.(h.features,name.replaceAll(' ','-')))||spell(name))):'')+
     (h.rituals?.length?lines('Rituals',h.rituals.map(id=>describe(id,true))):''):'';
   const inventory=inventoryMarkup(v,other,h,openInventory,feedback);
   const sheetTitle=other||returnHud?.kind==='portrait0'||openInventory&&!returnHud?'Character sheet':'Journal';
   show(other?'sessionCompanionSheet':'sessionJournal',page(sheetTitle,
     sheetHeader(v,other,h,member.role)+
     (h.conditions?.length?lines('Conditions',h.conditions):'')+
     inventory+
     (!other&&v.companion?.sheet?btn('journal-other','View '+v.other+'’s sheet'):'')+
     (!other&&powerRows(v).length?btn('journal-compare','Compare abilities & spells'):'')+
     (looks&&member.role?btn('appearance','3D appearance · '+looks.label(member.role,looks.read(play)[slot]?.pick)):'')+
     (scores?copy(scores):'')+details+
     (h.languages?.length?lines('Languages',[h.languages.join(' · ')]):'')+
     (h.tools?.length?lines('Tool proficiencies',h.tools):'')+
     lines('Skills',h.skills)+
     (h.prepared.length?lines(h.features?.includes('card-shark')?'Known spells':'Prepared spells',h.prepared.map(spell))+
       (h.maxSlots&&!h.maxSlots.some(Boolean)?'':note('Slots remaining · '+(h.maxSlots?h.maxSlots.map((n,i)=>n?'Level '+(i+1)+' · '+h.slots[i]+' / '+n:'').filter(Boolean).join(' · '):
         h.slots.slice(0,Math.ceil(h.level/2)).join(' / ')))):'')+
     (!other&&v.adventure?lines('Adventure credits',['title','author','source','adaptation','license','rules'].map(k=>v.adventure[k]).filter(Boolean)):'')+
     (v.sight?lines((v.sight.name||'Companion')+' · '+v.sight.place,
       [v.sight.text,...v.sight.people,...v.sight.items].filter(Boolean)):'')+
     (v.people?.length||v.items?.length?lines(v.place,[...v.people??[],...v.items??[]]):'')+
     lines('Discoveries',v.facts)+
     (other?'':(typeof GameLog!=='undefined'?btn('game-log','Game Log'):lines('Recent events',v.journal.slice().reverse())))),backTo);
   // The viewed member can differ from the active actor. Only the sheet
   // that opened the editor knows how to restore its own Back destination.
   if(looks&&el('appearance'))sheetAppearance=()=>{
     const bookmark=play,opener=el('appearance'),top=opener.closest('.ar-page').scrollTop;
     const expanded=el('inventory')?.open,rows=looks.read(bookmark),pick=rows[slot].pick;
     const gear=typeof HeroEquipment==='undefined'?[]:HeroEquipment.party(v)[other?1:0];
     looks.picker(ui,{cls:member.role,name:other?v.other:v.name,pick,gear,
       apply:value=>{
         if(current!==v||play!==bookmark)return false;
         rows[slot].pick=value;
         return looks.write(bookmark,rows);
       },back:()=>{
         if(current!==v||play!==bookmark)return;
         journal(other,backTo,openInventory,feedback);
         if(el('inventory'))el('inventory').open=expanded;
         const target=el('appearance');
         target.closest('.ar-page').scrollTop=top;
         target.focus({preventScroll:true});
       }});
   };
   if(other)return;
   v.actions.forEach((a,i)=>{
     if(a.carry?.blocked&&inInventory(v,a)&&!giftName(v,a))el('action-'+i).disabled=true;
   });
   if(openInventory){
     const heading=el('inventory').querySelector('summary');
     heading.focus({preventScroll:true});
     heading.scrollIntoView({block:'start'});
   }
   const owner=play,restore=sheetReturn();
   portraits?.bind(ui,el('appearance'),portraits.saved(owner),v.actor,v.name,()=>{
     portraits.clearFaces?.();
     if(current===v&&play===owner)restore();
   });
 }
 function act(id){
   if(id==='report'&&globalThis.AppTrace&&el('report')){
     el('report').textContent=AppTrace.report();return;
   }
   if(leaving||holding||room?.walking&&!inline&&!picker){globalThis.AppTrace?.mark(35,5,21);return}
   if(id==='refresh-actions'&&current&&!current.actions.length&&!call){request({op:'resume'});return}
   if(inline){
     if(id==='home'){home();return}
     const action=/^action-[01]$/.test(id)&&current?.actions[+id.slice(7)];
     if(action===inline.confirm||action===inline.cancel)choose(current,action.id);
     return;
   }
   if(placement){areaAction(id);return}
   if(id.startsWith('place-')&&current){openArea(current,areaGroups(current)[+id.slice(6)]);return}
   if(comparison){compareAction(id);return}
   if(id==='compare'||id==='journal-compare'){comparePowers(current,id==='journal-compare');return}
   if(picker){
     if(picker.gift){
       if(id==='give-back'){back();return}
       const {view,gift}=picker;
       if(id==='give-select'&&view===current&&!call&&!document.hidden&&
          !gift.carry?.blocked&&view.actions.includes(gift)&&giftName(view,gift)){
         picker.remove();picker=null;choose(view,gift.id);
       }
       return;
     }
     if(id==='roller-cancel'&&picker.remove){picker.remove();picker=null;return}
     if(!call&&!document.hidden&&picker.view===current&&['roller-current','roller-other'].includes(id)){
       const choice=id==='roller-current'?picker.id:picker.other;
       picker.remove?.();picker=null;
       request({op:'choose',stamp:current.stamp,choice,operation:token()});
     }
     return;
   }
   if(ruleEditor.act(id))return;
   if(id.startsWith('dm-')){ask?.act(id.slice(3));return}
   if(id==='link'){
     if(link.status&&link.linked()){link.disconnect();home();return}
     connect(()=>home());return;
   }
   if(id==='content'&&link.content&&typeof ContentPackPanel==='function'){
     try{
       installer??=ContentPackInstaller(Area,{exchange:q=>link.content(q),storage:localStorage});
       show('sessionContent',page('Game content','<div id="session-packs"></div>'),()=>home());
       panel=ContentPackPanel({installer,online:()=>link.packs,back:()=>home(),
});
       el('packs').append(panel);
     }catch{home('Game content storage is unavailable. Your campaigns are unchanged.')}
     return;
   }
   if(id==='recover'){
     const id=link.recovery();
     if(!id)return;
     // A host-selected recovery may still be opened without replacing an unreadable list.
     try{list()}catch{resume(id);return}
     if(remember(id))resume(id);
     return;
   }
   if(id==='unlink'){link.disconnect();home();return}
   if(id==='home'){home();return}
   if(id==='pair'){
     if(creator.submission())connect(creator.review);
     return;
   }
   if(id==='earlier'){earlierPanel();return}
   const backup=/^backup-(current|previous)-(\d+)$/.exec(id);
   if(backup){inspectBackup(Number(backup[2]),backup[1]);return}
   const linkedSave=/^(check|open)-source-(\d+)$/.exec(id);
   if(linkedSave){verifySource(Number(linkedSave[2]),linkedSave[1]==='open');return}
   if(/^inspect-save-\d+$/.test(id)){inspectSave(Number(id.slice(13)));return}
   if(id==='select-save'&&el('raw')){el('raw').focus();el('raw').select();return}
   if(id==='ending-new'){
     const prior=play;
     if(!prior||!el(id)||!partyDefeat(current)||call||link.local?.writing?.(prior)||link.local?.failed?.(prior))return;
     // Flush and clear exactly as for the campaign menu. On cancellation
     // re-open the same bookmark through the regular verified resume.
     home();
     if(!play&&!current&&el('new')){
       newPace=1;creator.open(()=>resume(prior));
     }
     return;
   }
   if(id==='new'){newPace=1;creator.open(home);return}
   if(growth?.act(id)||creator.act(id))return;
   if(id==='start'){start();return}
   if(id==='retry'){resume(play);return}
   if(id==='relink'){connect(()=>resume(play));return}
   if(id.startsWith('resume-')){resume(list()[+id.slice(7)]);return}
   if(id.startsWith('aim-')&&current?.aiming){
     const action=current.actions[+id.slice(4)];
     if(action&&current.aiming.marks.some(m=>m.id===action.id))choose(current,action.id);
     return;
   }
   if(id.startsWith('action-')&&current){
     const action=current.actions[+id.slice(7)];
     if(!action){globalThis.AppTrace?.mark(64,5,22);return}
     choose(current,action.id);return
   }
   if(id==='optional-rules'&&current){optionalRules();return}
   if(current&&/^give-\d+$/.test(id)){giveItem(current,+id.slice(5));return}
   if(id==='sheet-level'&&current&&el('sheet-level')){
     const offer=advanceOffer(current);
     if(offer)choose(current,offer.id);
     return;
   }
   if(id==='appearance'&&current&&play){sheetAppearance?.();return}
   if(id==='game-log'&&current&&typeof GameLog!=='undefined'){GameLog.show(play);return}
   if(id==='journal'&&current)journal();
   if(id==='inventory'&&current)journal(false,display,true);
   if(id==='companion-sheet'&&current)journal(true);
   if(id==='journal-other'&&current)journal(true,sheetReturn());
 }
 return {home,act,back,cleanup};
}

// The normal campaign owns every decision. This screen can only request a
// projection or hand one current offer back to the ordinary confirmation flow.
function AskDM47(ui){
 'use strict';
 const {show,page,cap,copy,esc,note,btn,link,display,choose,context,reload}=ui;
 const questions=['What can I see?','What should I do next?','Can I open the door?','Where can I go?'];
 const messages={
   'signed-out':'ChatGPT is signed out. Connect it on the desktop to use this feature.',
   'sign-in-required':'Sign in again on the desktop and allow ANDND to use your ChatGPT plan.',
   limit:'ANDND has reached its local request limit on this desktop.',
   'play-limit':'This campaign has reached its local Ask the DM limit. Quick answers still work.',
   rejected:'ChatGPT rejected the desktop request before returning an answer.',
   refused:'ChatGPT declined to answer this question.',
   incomplete:'The response ended before the desktop received a complete answer.',
   'stream-error':'The desktop couldn’t read the response from ChatGPT.',
   unavailable:'ChatGPT is unavailable on this desktop.',
   stale:'The decision or desktop account has changed. Return to the current choices.',
   'no-context':'There is no approved detail for this question. Try another question or use the game choices.',
   expired:'This request expired. You can return to your question.',
   cancelled:'Request cancelled. Any reply will be discarded.',
   'cancel-interrupted':'The desktop did not confirm cancellation. This phone will discard the reply.',
   unknown:'The desktop cannot verify this request. It will not be sent again.',
   invalid:'The desktop couldn’t verify this question against the current scene.',
   storage:'This phone could not save a recovery reference. The request was stopped.',
   interrupted:'The connection was interrupted. Check for a reply or return to play.'
 };
 let view,play,ref,draft='',answer,call,timer,reads=0;
 let follow=null,following=false,disclosed=false;
 const button=(id,title,main)=>btn('dm-'+id,title,main);
 const key=()=> 'andnd.ask.47.'+play;
 const base=()=>({play,actor:view.actor,stamp:view.stamp});
 const active=()=>view===context().view&&play===context().play;
 function cleanup(){
   clearTimeout(timer);timer=null;
   if(call){call.abort();call=null}
 }
 function entry(){
   const {view:v,play:id}=context();
   if(!(link.canAsk?.(id)??link.dm)||v?.sheet?.creator!==2||v.paused||v.outcome||v.pending||!v.actions.length)return '';
   if(play!==id||view?.stamp!==v.stamp||view?.actor!==v.actor){
     draft='';follow=null;following=false;answer=null;
   }
   return button('open','Ask the DM');
 }
 function load(){
   try{
     const saved=JSON.parse(localStorage.getItem(key()));
     if(saved?.actor===view.actor&&saved.stamp===view.stamp&&DMLink.hex(saved.operation,32)&&DMLink.hex(saved.review))
       return {operation:saved.operation,review:saved.review};
     if(saved)localStorage.removeItem(key());
   }catch{}
   return null;
 }
 function forget(){
   ref=null;answer=null;follow=null;following=false;
   try{localStorage.removeItem(key())}catch{}
 }
 function screen(id,title,body,back=display){
   if(!active())return;
   show('sessionDM'+id,page(title,'<section class="cp-ask">'+cap(view.name+' · '+view.role)+body+
     (id==='Edit'?'':button('leave','Return to game'))+'</section>'),back);
 }
 const question=()=>draft.replace(/[\r\n\t]+/g,' ').trim();
 // Presets read only the same visible decision already on the phone. There
 // is no review, provider request, action submission or draft access here.
 function quick(i){
   if(!Number.isInteger(i)||!questions[i])return;
   const moves=view.actions.filter(a=>a.verb==='go'||a.verb==='step');
   const doors=view.actions.filter(a=>/\b(?:door|doorway|lock|unlock)\b/i.test(a.label));
   const options=view.actions.filter(a=>!['switch','group','follow','stay','step'].includes(a.verb));
   const rows=i===0?[]:i===1?(options.length?options:view.actions):i===2?doors:moves;
   const labels=[...new Set(rows.map(a=>a.label))];
   const summary=i===0?view.text:i===1?'Here are your current choices.':
     i===2?(labels.length?'These options are available here.':'There is no door action available here.') :
       labels.length?'You can move using these routes.':'No route is available from here.';
   screen('Local',questions[i],cap('From your game')+copy(summary)+
     (labels.length?'<ul>'+labels.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>':'')+
     button('edit','Ask another question'),compose);
 }
 function compose(){
   disclosed=link.reasoning===true;
   if(!disclosed&&following)return error({state:'stale',used:false});
   if(!following)answer=null;
   screen('Edit','Ask the DM',
     '<div class="dm-heading"><label for="session-dm-text">'+(following?'Your follow-up':'Your question')+'</label><span id="dm-length"></span></div>'+
     '<textarea id="session-dm-text" maxlength="400" rows="3" autocomplete="off" aria-describedby="dm-description" placeholder="What could I do here?"></textarea>'+
     '<p id="dm-description">'+(disclosed?
       'Send shares your question, relevant character knowledge, recent observations and current choices with ChatGPT.'+
         (following?' This question continues the previous reply.':''):
       'Send shares your question and relevant visible facts and choices with ChatGPT.')+'</p>'+
     (link.plan==='ready'?'<p class="dm-plan">Using ChatGPT plan</p>':
       messages[link.plan]?note(messages[link.plan]):'')+
     button('send','Send to ChatGPT',true)+
     (following?button('new','Start a new topic'):'')+
     '<div class="dm-quick">'+cap('Quick answers · No AI')+
     questions.map((q,i)=>button('quick-'+i,q)).join('')+'</div>',following?reply:display);
   const box=document.getElementById('session-dm-text');
   box.value=draft;
   box.oninput=()=>{
     draft=box.value;
     document.getElementById('dm-length').textContent=draft.length+' / 400';
     document.getElementById('session-dm-send').disabled=!question();
   };
   box.oninput();
 }
 function error(r){
   const recover=r.state==='interrupted'&&!!ref;
   if(!recover)forget();
   const stale=r.state==='stale';
   const counted=r.used&&Number.isSafeInteger(r.attempt)&&r.attempt>0;
   const ceiling=counted&&Number.isSafeInteger(r.maxAttempts)&&r.attempt<=r.maxAttempts?' of '+r.maxAttempts:'';
   const reason=r.used&&r.state==='invalid'?'The reply didn’t match the visible facts or available choices.':
     r.used&&r.state==='limit'?'ChatGPT reported a usage or rate limit.':
     messages[r.state]||messages.unavailable;
   const usage=!r.used?'Nothing was sent to ChatGPT.':
     counted?'ANDND counted attempt '+r.attempt+ceiling+' for this campaign. ChatGPT plan usage is unknown.':
     ['unknown','interrupted','cancel-interrupted','unavailable'].includes(r.state)?
       'The phone couldn’t confirm submission. Plan usage is unknown.':
       'The desktop submitted this request. ChatGPT plan usage is unknown.';
   screen('Notice','Ask the DM',note(reason)+'<p>'+usage+'</p>'+
     (recover?button('check','Check reply',true)+button('cancel','Cancel request'):
      stale?button('reload','Refresh choices',true):button('edit','Edit question')),
     recover||stale?display:compose);
 }
 function reply(){
   if(!answer)return;
   following=false;
   const a=answer;
   const suggestion=()=>cap('Suggested action')+(link.routine===true?
     button('action',a.label,true)+button('dismiss','Decline suggestion'):
     copy(a.label)+button('action','Review action',true));
   const body=a.kind==='facts'?a.facts.map(copy).join(''):
     a.kind==='action'?suggestion():
     a.kind==='explain'?copy(a.text)+(a.choice?suggestion():''):
     copy('I can’t tell from what’s visible here. Try naming the person, object or action you mean.');
   screen('Reply','DM reply',body+'<p>Nothing has changed in the game.</p>'+
     (follow?button('follow','Ask a follow-up'):'')+
     button('new',a.kind==='clarify'?'Edit question':a.kind==='explain'?'Start a new topic':'Ask another question'));
 }
 function inspect(){
   screen('Action','Review action',copy(answer.label)+
     '<p>The game will ask you to confirm before applying this choice.</p>'+
     button('choose','Continue to confirmation',true)+button('decline','Decline suggestion'),reply);
 }
 function waiting(){
   screen('Wait','Ask the DM',note('Waiting for the desktop. You can return to play and check this reply later.')+
     (reads>=8||document.hidden?button('check','Check reply',true):'')+button('cancel','Cancel request'));
   if(reads<8&&!document.hidden)timer=setTimeout(()=>{
     if(document.hidden||!active())return;
     reads++;exchange('dm-status');
   },Math.min(4000,800+reads*400));
 }
 function receive(r,apply){
   if(r.state==='pending')return waiting();
   if(r.state!=='complete')return error(r);
   const a=r.result;
   const explanation=a?.kind==='explain';
   if(explanation&&(link.reasoning!==true||!r.used||typeof a.text!=='string'||!a.text.trim()||
      (r.follow!==undefined&&!DMLink.hex(r.follow,32))))return error({state:'invalid',used:r.used});
   if(a?.kind==='action'||explanation&&('choice' in a||'label' in a)){
     const matches=view.actions.filter(o=>o.id===a.choice);
     const option=matches[0];
     if(matches.length!==1||option.label!==a.label||
        !(['go','inspect','check','ability','tactic'].includes(option.verb)||
          explanation&&(option.verb==='talk'||option.verb==='take'&&link.routine===true&&option.routine===true))||
        link.routine===true&&view.actions.some(o=>o!==option&&o.label===a.label)||
        apply&&(answer?.choice!==a.choice||answer.label!==a.label||answer.kind!==a.kind||
        explanation&&answer.text!==a.text))return error({state:'stale',used:r.used});
     if(apply){
       if(document.hidden)return reply();
       forget();choose(view,option.id);return;
     }
   }else if(apply||!(explanation||a?.kind==='clarify'||a?.kind==='facts'&&Array.isArray(a.facts)&&a.facts.length)){
     return error({state:'invalid',used:r.used});
   }
   if(a.kind!=='clarify')draft='';
   follow=explanation?r.follow:null;
   answer=a;reply();
 }
 async function exchange(op,apply=false){
   if(!active()||op!=='dm-review'&&!ref)return;
   const reviewing=op==='dm-review',cancelling=op==='dm-cancel';
   const request={op,...base(),...(reviewing?{question:question(),typed:true}:ref)};
   if(reviewing&&disclosed){
     if(link.reasoning!==true)return error({state:'stale',used:false});
     request.reasoning=1;
     if(link.routine===true)request.routine=1;
     if(following){
       request.follow=follow;
       forget();
     }
   }
   // Discard the recovery handle first. A lost cancellation acknowledgment
   // or a backgrounded app must never bring the unwanted reply back.
   if(cancelling)forget();
   if(reviewing)screen('Load','Ask the DM',note('Checking this decision…'),compose);
   else if(op!=='dm-status'||!reads||apply)screen('Load','Ask the DM',
     note(cancelling?'Cancelling…':apply?'Checking this choice…':'Checking the desktop…')+
     (cancelling||apply?'':button('cancel','Cancel request')),apply?reply:display);
   const controller=call=new AbortController();
   const askSpan=globalThis.AppTrace?.begin(79);
   try{
     const r=await link.ask(request,controller.signal);
     globalThis.AppTrace?.end(askSpan,call===controller&&active()?1:3,62);
     if(call!==controller||!active())return;
     call=null;
     if(reviewing&&r.state==='reviewed'){
       if(document.hidden||request.question!==question()||r.packet?.question!==request.question||
          !Array.isArray(r.packet.facts)||!Array.isArray(r.packet.actions)||
          !DMLink.hex(r.operation,32)||!DMLink.hex(r.review))return error({state:'invalid',used:false});
       return send(r);
     }
     if(cancelling&&r.state!=='cancelled')return error({state:'cancel-interrupted',used:true});
     receive(r,apply);
   }catch{
     globalThis.AppTrace?.end(askSpan,call===controller?2:3,33);
     if(call!==controller||!active())return;
     call=null;
     error({state:cancelling?'cancel-interrupted':'interrupted',used:!reviewing});
   }
 }
 function send(review){
   ref={operation:review.operation,review:review.review};
   try{
     const value=JSON.stringify({actor:view.actor,stamp:view.stamp,...ref});
     localStorage.setItem(key(),value);
     if(localStorage.getItem(key())!==value)throw Error();
   }catch{return error({state:'storage',used:false})}
   reads=0;exchange('dm-send');
 }
 function act(id){
   if(id==='open'){
     ({view,play}=context());answer=null;follow=null;following=false;ref=load();
     if(ref){reads=0;exchange('dm-status')}else compose();
     return;
   }
   if(!active())return;
   if(id.startsWith('quick-'))return quick(Number(id.slice(6)));
   switch(id){
     case 'leave':return display();
     case 'reload':return reload();
     case 'follow':
       if(answer?.kind==='explain'&&follow&&ref){following=true;compose()}
       return;
     case 'new':
       if(answer?.kind==='explain'&&!following)draft='';
       forget();return compose();
     case 'edit':return compose();
     case 'send':
       if(!call&&(!ref||following)&&question()&&!document.hidden&&document.getElementById('session-dm-text'))return exchange('dm-review');
       return;
     case 'cancel':return exchange('dm-cancel');
     case 'check':reads=0;return exchange('dm-status');
     case 'action':
       if(!answer||call||document.hidden)return;
       return link.routine===true?exchange('dm-status',true):inspect();
     case 'dismiss':{
       if(!answer||call)return;
       const text=answer.kind==='explain'?copy(answer.text):'';
       forget();
       return screen('Reply','DM reply',text+copy('Suggestion declined. Nothing has changed in the game.')+
         button('new','Ask another question'));
     }
     case 'decline':forget();return display();
     case 'choose':return exchange('dm-status',true);
   }
 }
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden&&active()&&document.querySelector('.cp-ask')&&ref&&(timer||call)&&!answer){
     cleanup();reads=8;waiting();
   }
 });
 return {entry,act,cleanup};
}
