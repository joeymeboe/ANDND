// One screen stack. The Android host handles exit and local package updates.
const CampaignApp=(()=>{
 'use strict';
 const root=document.getElementById('areaRoot');
 const displayKey='andnd.display.1';
 const prefs={large:false,still:matchMedia('(prefers-reduced-motion: reduce)').matches};
 const distances={short:[6,14,26],normal:[10,25,50],long:[16,36,72]};
 let drawRange='normal';
 try{
   const stored=JSON.parse(localStorage.getItem(displayKey));
   if(Object.hasOwn(distances,stored?.drawRange))drawRange=stored.drawRange;
   for(const k of Object.keys(prefs))if(typeof stored?.[k]==='boolean')prefs[k]=stored[k];
 }catch{} // A damaged preference must not block access to a campaign.
 if(typeof RoomDistance!=='undefined')RoomDistance.set(distances[drawRange]);
 const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const button=(id,text,style='',attrs='')=>'<button type="button" id="'+id+'" data-area="'+id+'" class="'+style+'" '+attrs+'><span>'+esc(text)+'</span></button>';
 const cap=x=>'<div class="ar-cap">'+esc(x)+'</div>';
 const copy=x=>'<p class="ar-copy">'+esc(x)+'</p>';
 const note=x=>'<div class="ar-result" role="status">'+esc(x)+'</div>';
 const page=(name,body)=>'<header><h1>'+esc(name)+'</h1>'+button('areaBack','Back','ar-line ar-small')+'</header>'+body;
 const android=()=>!!(globalThis.DMFolder||globalThis.localAndroid);
 const version='ANDND · __APP_VERSION__';
 const sky=document.getElementById('campaignSky').innerHTML;
 function homePage(body){
   return '<header class="ca-top"><span class="ca-brand">ANDND</span>'+
     button('areaSettings','Settings','ar-link')+'</header>'+
     '<div class="ca-sky" aria-hidden="true">'+sky+'</div>'+
     '<section class="ca-menu"><h1>Campaign</h1>'+body+'</section>'+
     '<footer><small>'+esc(version)+'</small>'+
       (android()?button('areaUpdate','Updates','ar-link'):'')+'</footer>';
 }
 function savedBuild(){
   try{return PartyLedger.loadDraft()?.draft||null}catch{return null}
 }
 const callers=new Map();
 let unsubscribe;
 let screen='',backTo=null,active='',returning=false;
 const campaign=CampaignUI({show,keepBoard:true,button,page,homePage,cap,copy,note,esc,savedBuild,settings:()=>prefs});
 function show(name,html,back,board=null,retainHud=false){
   unsubscribe?.();unsubscribe=null;
   const top=root.querySelector('.ar-page')?.scrollTop||0;
   if(!returning&&screen!==name&&active)callers.set(screen,{id:active,top});
   const body=board&&name===screen&&screen==='sessionPlay'&&root.querySelector('.ar-page>.ar-inner');
   const scene=body&&body.querySelector(':scope > #session-room');
   const overlay=retainHud&&body&&body.querySelector(':scope > .oh-hud');
   const keep=!!(scene&&scene.contains(board));
   globalThis.WalkDebug?.trace?.screen(keep);
   campaign.cleanup(keep,keep&&retainHud);DMConnect.close();
   if(['sessionHome','sessionRetry','sessionContent','sessionPackPlay'].includes(name))globalThis.SceneSound?.leave();
   screen=name;backTo=back;
   root.classList.toggle('ar-large',prefs.large);
   root.classList.toggle('ar-still',prefs.still);
   if(keep){
     scene.inert=false;if(overlay)overlay.inert=false;
     // Replace the reader controls, but never detach the active map. Even
     // reattaching the very same canvas can discard the compositor layer.
     const fresh=document.createElement('template');fresh.innerHTML=html;
     fresh.content.querySelector('#session-room').remove();
     for(const child of [...body.childNodes])if(child!==scene&&child!==overlay)child.remove();
     body.insertBefore(fresh.content,scene);
   }else{
     root.innerHTML='<main class="ar-page" tabindex="-1" aria-labelledby="areaTitle"><div class="ar-inner'+
       (name==='sessionHome'?' ca-home':'')+'">'+html+'</div></main>';
   }
   const main=root.firstChild;
   main.querySelector('h1').id='areaTitle';
   const origin=returning&&callers.get(name);
   const opener=origin&&document.getElementById(origin.id);
   if(opener&&root.contains(opener)&&!opener.disabled){
     main.scrollTop=origin.top;
     opener.focus({preventScroll:true});
     opener.scrollIntoView({block:'nearest'});
   }else main.focus({preventScroll:true});
   if(name==='sessionHome')callers.clear();
   globalThis.AppTrace?.screen(name);
 }
 function back(){
   globalThis.AppTrace?.back();
   const picker=root.querySelector('dialog.cr-spell-picker[open]');
   if(picker){picker.close();return true}
   if(DMConnect.close()||campaign.back())return true;
   if(!backTo)return false;
   returning=true;
   try{backTo();return true}finally{returning=false}
 }
 const optionName={large:'Larger text',still:'Reduce motion'};
 function rangeLabel(){
   const [near,,far]=distances[drawRange];
   return 'Render distance · '+drawRange+' · '+near+' detailed / '+far+' squares';
 }
 function saveDisplay(){
   const warning=document.getElementById('displayWarning');
   try{localStorage.setItem(displayKey,JSON.stringify({...prefs,drawRange}));warning.textContent=''}
   catch{warning.textContent='This change will last until you close the app.'}
 }
 function lastResume(){
   const report=WalkDebug.lastResume?.()||'No resume recorded yet.';
   const details=report.split('\n').map((line,i)=>{
     if(!i||line.startsWith('Last interruption'))return note(line);
     if(line.startsWith('Slowest'))return '<p class="ca-slowest">'+esc(line)+'</p>';
     if(line.startsWith('Loading screen'))return '<p>'+esc(line).replace(' · ','<br>')+'</p>';
     const parts=line.split(' · ');
     return parts.length===2&&/^[\d.]+ (ms|s)$/.test(parts[1])?
       '<div class="ar-row ca-stage"><span>'+esc(parts[0])+'</span><b>'+esc(parts[1])+'</b></div>':
       '<p>'+esc(line)+'</p>';
   }).join('');
   show('lastResume',page('Last resume',details),settings);
 }
 function uploads(){
   show('reportUploads',page('Report uploads',
     cap('Diagnostics')+
     '<section class="ca-transfer" role="status"><strong id="transferState"></strong>'+
     '<progress id="transferProgress" aria-label="Reports delivered"></progress>'+
     '<div id="transferCount"></div></section>'+
     '<p id="transferTime"></p><p id="transferGaps" class="ca-slowest" hidden></p>'+
     '<div class="ar-row">'+button('areaReportIssue','Report issue','ar-wide ar-line')+
     button('areaUploadNow','Upload now','ar-wide ar-main')+'</div>'+
     '<p id="issueResult" role="status"></p>'+
     '<p>Report issue saves recent timing and device stats. Reports go only to your linked desktop.</p>'+
     '<div class="ar-rule">'+cap('Campaign backup')+'<p id="backupStatus"></p></div>'),settings);
   const byId=id=>document.getElementById(id);
   function update(){
     const s=PerfDelivery.status(),bar=byId('transferProgress');
     const states={idle:'Idle',queued:'Queued',sending:'Sending to desktop…',
       delivered:s.dropped?'Finished with gaps':'Delivered',paused:'Paused · Waiting to resume',
       offline:'Offline · Waiting for desktop',failed:'Failed · Desktop did not confirm',
       retrying:'Retrying · No confirmation yet',incompatible:'Waiting for a desktop update'};
     byId('transferState').textContent=states[s.state];
     bar.hidden=!s.total;
     bar.max=s.total||1;
     if(s.state==='sending'&&s.total===1)bar.removeAttribute('value');
     else bar.value=s.delivered;
     byId('transferCount').textContent=s.total?
       s.delivered+' of '+s.total+' '+(s.total===1?'report':'reports')+' delivered · '+s.remaining+' remaining'+
       (s.dropped?' · '+s.dropped+' discarded':'')+
       (s.pending>s.remaining?' · '+(s.pending-s.remaining)+' next batch':''):'No reports waiting';
     byId('transferTime').textContent=s.last?'Last confirmed · '+new Date(s.last).toLocaleString():
       'No delivery confirmed yet';
     const gaps=byId('transferGaps');
     gaps.textContent=[s.losses?s.losses+' discarded since recording began.':'',
       s.temporary?'Storage unavailable. Changes may be lost on restart.':''].filter(Boolean).join(' ');
     gaps.hidden=!gaps.textContent;
     byId('areaUploadNow').disabled=!s.pending||s.state==='sending';
     byId('backupStatus').textContent=PerfDelivery.backup();
   }
   unsubscribe=PerfDelivery.subscribe(update);update();
 }
 function settings(){
   show('settings',page('Settings',cap('Display')+
     Object.entries(optionName).map(([key,name])=>button('toggle-'+key,name,
       'ar-wide ar-line ca-setting','aria-pressed="'+prefs[key]+'"')).join('')+
     (typeof RoomDistance!=='undefined'?button('areaDistance',rangeLabel(),'ar-wide ar-line','aria-live="polite"'):'')+
     '<p id="displayWarning" role="status"></p>'+
     (globalThis.WalkDebug?cap('Diagnostics')+
       button('areaDebug','Debug mode · '+(WalkDebug.active?'On':'Off'),'ar-wide ar-line','aria-pressed="'+WalkDebug.active+'"')+
       '<p class="ar-copy" id="debugStatus" role="status">'+esc(WalkDebug.label())+'</p>'+
       '<div id="debugDetails"'+(WalkDebug.active?'':' hidden')+'>'+
       button('areaResumeReport','Last resume','ar-wide ar-line')+
       (globalThis.PerfDelivery?button('areaReportUploads','Report uploads','ar-wide ar-line'):'')+'</div>':'')+
     (globalThis.SceneSound?cap('Campaign audio')+SceneSound.panel():'')),()=>campaign.home());
   if(globalThis.PerfDelivery&&globalThis.WalkDebug)
     unsubscribe=PerfDelivery.subscribe(()=>{document.getElementById('debugStatus').textContent=WalkDebug.label()});
 }
 function toggle(key){
   if(!Object.hasOwn(optionName,key))return;
   prefs[key]=!prefs[key];
   root.classList.toggle(key==='large'?'ar-large':'ar-still',prefs[key]);
   document.getElementById('toggle-'+key).setAttribute('aria-pressed',String(prefs[key]));
   saveDisplay();
 }
 root.addEventListener('click',e=>{
   const target=e.target.closest('button[data-area]');
   if(!target||target.disabled||!root.contains(target))return;
   const id=active=target.dataset.area;
   globalThis.AppTrace?.control(id);
   try{
     if(id==='areaBack')back();
     else if(id==='areaUpdate'&&android())location.href='andnd://updates';
     else if(id==='areaSettings')settings();
     else if(id==='areaResumeReport'&&WalkDebug.active)lastResume();
     else if(id==='areaReportUploads'&&WalkDebug.active)uploads();
     else if(id==='areaReportIssue'&&WalkDebug.active){
       const ok=WalkDebug.manual();
       const message=document.getElementById('issueResult');
       if(ok||!message.textContent)message.textContent=ok?'Issue recorded.':'No additional report saved.';
     }
     else if(id==='areaUploadNow'&&WalkDebug.active)PerfDelivery.upload();
     else if(id==='areaDebug'){
       WalkDebug.toggle();
       target.querySelector('span').textContent='Debug mode · '+(WalkDebug.active?'On':'Off');
       target.setAttribute('aria-pressed',String(WalkDebug.active));
       document.getElementById('debugStatus').textContent=WalkDebug.label();
       document.getElementById('debugDetails').hidden=!WalkDebug.active;
     }
     else if(id==='areaDistance'){
       const keys=Object.keys(distances);
       drawRange=keys[(keys.indexOf(drawRange)+1)%keys.length];
       RoomDistance.set(distances[drawRange]);
       target.querySelector('span').textContent=rangeLabel();
       saveDisplay();
     }
     else if(id.startsWith('toggle-'))toggle(id.slice(7));
     else if(id.startsWith('session-'))campaign.act(id.slice(8));
   }finally{active=''}
 });
 window.briarBack=back;
 window.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!e.defaultPrevented&&back())e.preventDefault();
 });
 campaign.home();
 return {get screen(){return screen},back};
})();
