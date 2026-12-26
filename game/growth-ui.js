// Keep the existing select's value, focus and change handler. Android's
// system popup can fill the phone, leaving no reliable outside tap target.
function bindSpellPicker(select){
 const name=select.parentElement.firstChild.textContent;
 for(const option of select.options)if(option.disabled)option.hidden=true;
 select.setAttribute('aria-haspopup','dialog');
 select.onmousedown=event=>event.preventDefault();
 select.onclick=open;
 select.onkeydown=event=>{
   if(['Enter',' ','ArrowUp','ArrowDown','F4','Home','End','PageUp','PageDown'].includes(event.key)||
     event.key.length===1&&!event.ctrlKey&&!event.metaKey)open(event);
 };
 function open(event){
   event.preventDefault();
   if(!select.isConnected||document.querySelector('.cr-spell-picker[open]'))return;
   select.focus({preventScroll:true});
   const box=document.createElement('dialog'),head=document.createElement('div');
   const list=document.createElement('div'),close=document.createElement('button');
   box.className='cr-spell-picker';
   box.setAttribute('aria-label',name);
   close.type='button';close.textContent='Back';close.onclick=()=>box.close();
   head.append(name,close);box.append(head,list);
   box.onclose=()=>box.remove();
   box.onclick=e=>{if(e.target===box)box.close()};
   for(const option of select.options){
     if(option.disabled||option.hidden)continue;
     const row=document.createElement('button');
     row.type='button';row.textContent=option.textContent;
     row.setAttribute('aria-pressed',String(option.selected));
     row.autofocus=option.selected;
     row.onclick=()=>{
       box.close();
       if(!select.isConnected||option.disabled||option.selected)return;
       select.value=option.value;
       select.dispatchEvent(new Event('change'));
     };
     list.append(row);
   }
   select.closest('.ar-page').append(box);
   box.showModal();
   const picked=list.querySelector('[aria-pressed=true]');
   if(picked)list.scrollTop=picked.offsetTop-(list.clientHeight-picked.offsetHeight)/2;
 }
}

// Temporary level choices for a single offer. The host checks the actor,
// offer and revision again when accepting the one submitted selection.
function GrowthEditor(ui){
 'use strict';
 const {esc,page,show,button}=ui;
 let edit=null;
 const clone=x=>JSON.parse(JSON.stringify(x));
 const policy=Characters.house43;
 const options=policy?.level??Characters.growth.options;
 const label=id=>String(id).replace(/[-_]/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase())
   .replace(/\b(Of|The|And|With|To|From|Or)\b/g,c=>c.toLowerCase())
   .replace(/^(Aganazzar|Snilloc)s /,'$1’s ').replace(/^Tashas /,'Tasha’s ').replace(/^Tensers /,'Tenser’s ');
 const list=ids=>(ids||[]).map(label).join(' · ');
 function spellLabel(id,name,ritual=false){
   if(id==='none')return name;
   const active=ritual?PlayableRituals43:PlayableSpells43;
   if(!active.includes(id))return name+(policy?' (inactive)':' (book only)');
   if(id==='chromatic-orb')return name+' (needs a 50 gp diamond)';
   if(id==='identify')return name+' (needs a 100 gp pearl and a focus or component pouch)';
   return name;
 }
 const spellsList=(ids,ritual=false)=>(ids||[]).map(id=>spellLabel(id,label(id),ritual)).join(' · ');
 const added=(now=[],old=[])=>now.filter(k=>!old.includes(k));
 const row=(name,value)=>value?'<div><dt>'+esc(name)+'</dt><dd>'+esc(value)+'</dd></div>':'';
 const action=(id,text,main=false)=>button('session-growth-'+id,text,main?'ar-main':'ar-line');
 const fieldId=(f,i)=>'session-'+f.id+'-'+i;
 const get=id=>document.getElementById(id);
 function focus(id,top){
   const control=get(id);
   if(!control)return;
   if(top!==undefined)control.closest('.ar-page').scrollTop=top;
   control.focus({preventScroll:true});
   control.scrollIntoView({block:'nearest'});
 }
 function clear(){edit=null}
 function leave(e){
   if(edit!==e)return;
   clear();e.cancel();
 }
 function open(view,onSubmit,onCancel){
   const e=edit={submit:onSubmit,cancel:onCancel,mode:'edit',prior:view.advance?.legacyClasses===true};
   try{
     if(!['hero','ally'].includes(view.actor))throw Error();
     const {draft,advances,preparedAt=1}=view.advance;
     let actor=Characters.creator2.actor(clone(draft),view.actor,view.advance.creationRules);
     for(const advance of advances){
       actor=Characters.growth.apply(actor,clone(advance));
       if(actor.level===preparedAt)actor=Characters.longRest(actor);
     }
     if(!Number.isInteger(preparedAt)||preparedAt<1||preparedAt>actor.level)throw Error();
     if(actor.id!==view.actor||actor.level!==view.sheet.level)throw Error();
     if(actor.cls==='mystic'&&view.rulePreferences?.values?.triplePsi){
       actor.triplePsi=true;actor.resources.psi*=3;
     }
     if(actor.cls==='pugilist'&&view.rulePreferences?.values?.tripleMoxie){
       actor.tripleMoxie=true;if(actor.level>=2)actor.resources.moxie*=3;
     }
     e.actor=actor;e.before=Characters.profile(actor);e.level=actor.level+1;
     e.role=actor.id==='hero'?'Hero':'Companion';
     e.complete=view.advance.visitComplete===true;
     e.held=Array.isArray(view.advance.heldSpells)?view.advance.heldSpells:[];
     e.browse=policy&&!e.prior&&view.ruleEffects===1&&e.level<=3&&
       ['cleric','wizard','druid','paladin','ranger','warlock','bard','sorcerer','tarocchi','fighter'].includes(actor.cls);
     e.filters={};
     // Keep a previously scheduled list as the starting draft. It still
     // goes through the full host-equivalent repair and legality checks.
     const draftPicks=e.browse&&actor.nextPrepared?.length&&
       ['cleric','wizard','druid','paladin'].includes(actor.cls)?
         {'growth-spell-prepared':actor.nextPrepared.slice()}:{};
     e.plan=options(actor,e.level,draftPicks,e.held);
   }catch{
     e.mode='error';
     show('sessionGrowth',page('Level up','<div class="gr-shell"><p role="alert">This level is unavailable. Return to the campaign and reopen the character sheet.</p>'+
       action('cancel','Return to campaign')+'</div>'),()=>leave(e));return;
   }
   renderEdit(e);
 }
 function heading(e){
   const a=e.actor;
   return '<div class="gr-character"><span class="gr-level" aria-hidden="true">'+e.level+'</span><div>'+
     '<div class="ar-cap">'+esc(e.role)+' · '+esc(Characters.creator2.classes[a.cls])+'</div><h2>'+esc(a.name)+'</h2>'+
     '<span>Level '+a.level+' → '+e.level+'</span></div></div>'+
     (e.complete?'<p>This visit is over. Your choices update your character sheet. There are no more encounters this visit.</p>':'');
 }
 // Describe the selected path beside the choice, before committing a level.
 const paths={
   mastermind:'Help as a bonus action. Choose a foe within 30 ft to aid your companion’s next attack against it.',
   blackjack:'Hits add cards to a separate pile. Reach exactly 21 to move them into your hand.',
   euchre:'At a long rest, remove low ranks for temporary HP and a smaller deck.',
   mau:'Match the last card’s rank or suit when you cast.',
   poker:'Play a five-card hand to add an effect to a spell.',
   spades:'Set aside a spell in a card for a companion to use.',
   'arena-royale':'Adopt a fighting persona. Charisma sets its uses per long rest.',
   'bloodhound-bruisers':'Gain detective skills and improve your initiative.',
   'dog-and-hound':'Gain a hound that grows with you and shares your Moxie.',
   'hand-of-dread':'Learn three cantrips that use Constitution and choose a language.',
   'piss-and-vinegar':'Use a bonus action to distract a foe with Salty Salute.',
   'squared-circle':'Specialize in grappling and pinning your opponent.',
   'sweet-science':'Spend Moxie to reduce a melee hit with Cross Counter.'
 };
 function guidance(e){
   if(e.actor.cls==='mystic'){
     if(e.level===2)return 'Gain Telepathy and Mystical Recovery. Spend a bonus action immediately after eligible psi spending to recover HP.';
     if(e.level===3){
       if(e.plan.fields.some(f=>f.id==='mystic-talents'))return 'Choose one new discipline and one new talent. Talents cost no psi.';
       return 'Choose one new discipline. You also learn '+MysticBuilder.talentName(e.plan.picks)+'.';
     }
     if(e.level===4)return 'Add two ability points. Strength of Mind lets you change your Wisdom save proficiency after a rest.';
     return 'Choose a new discipline. You can now spend up to 5 psi on a power.';
   }
   const id=e.plan.picks['growth-subclass']?.[0];
   if(id&&Object.hasOwn(paths,id))return paths[id];
   if(e.actor.cls==='tarocchi'){
     if(e.level===2)return 'Choose one trained skill for Expertise. You also gain Expertise with playing cards.';
     if(e.level===5)return 'Queens can now power level 3 spells. Ace in the Hole lets you cast from the deck once per long rest.';
   }
   if(e.actor.cls==='pugilist'){
     if(e.level===2)return 'Spend Moxie on special moves. Recover it on a short or long rest.';
     if(e.level===5)return 'Fisticuffs increases to d8. You can strike twice with the Attack action.';
   }
   if(e.actor.subclass==='mastermind'&&e.level===5)
     return 'Uncanny Dodge uses your reaction to halve damage from an attack by a foe you can see.';
   return '';
 }
 // A new slot is independent of preparation. Leave earlier reader
 // holds, active spells and separate grants alone.
 function deferred(e,f){
   if(!policy||e.actor.cls!=='cleric'||e.level!==3||f?.id!=='growth-spell-prepared')return [];
   return ['aid','prayer-of-healing'].filter(id=>Object.hasOwn(f.options,id)&&
     !Object.hasOwn(f.disabled||{},id)&&!e.before.prepared.includes(id)&&!e.before.innate?.includes(id));
 }
 // Display metadata for the ordinary House's level 2–3 chooser. Only
 // annotate keys the existing filtered level plan has already supplied.
 function spellRows(e,f){
   if(!e.browse||f.group!=='Spells')return null;
   const a=e.actor,cls=a.cls,book=f.id==='growth-spell-book',prep=f.id==='growth-spell-prepared';
   const entries=Object.entries(f.options).filter(([id])=>!Object.hasOwn(f.disabled||{},id)).map(([id,name])=>{
     if(id==='none')return {id,text:name,tags:[]};
     const meta=CreatorGrowthSpells.describe(cls,e.plan.picks['growth-subclass']?.[0]||a.subclass,id);
     if(!meta)return null;
     const {rank}=meta,level=rank?'Level '+rank:'Cantrip';
     const source=f.id==='growth-spell-rituals'?'Book of Ancient Secrets':
       cls==='warlock'&&rank===0?'Pact of the Tome':meta.source;
     const ritual=PlayableRituals43.includes(id);
     const needs=f.id==='growth-spell-replace'?[]:policy?.missingGear?.(a,id)||[];
     let status;
     if(book)status=ritual&&!needs.length?'Book · Ritual':'Book only';
     else if(f.id==='growth-spell-replace')status='Known';
     else if(f.id==='growth-spell-rituals')status='Ritual';
     else if(!prep)status=e.complete?'Learn for your sheet':'Learn now';
     else if(a.prepared.includes(id))status='Prepared now';
     else if(!e.before.casting)status='Prepare now';
     else status=cls==='wizard'&&ritual&&!needs.length?'Long rest · Ritual from book':'Long rest';
     if(needs.length)status+=' · '+needs.join(' · ');
     if(e.before.innate?.includes(id))status+=' · Also innate';
     const tags=[level,source,status.split(' · ')[0]];
     const board=!e.complete&&['green-flame-blade','mind-sliver','booming-blade','thunderclap','infestation','lightning-lure','chaos-bolt','ice-knife','gust','frostbite','sword-burst','word-of-radiance'].includes(id);
     const field=!e.complete&&({'compelled-duel':'Board · WIS save · ally damage or harmful spells end it',
       'zephyr-strike':'Board · move safely · optional attack boost · ends on exit',
       'searing-smite':'Tactical board · melee hit · release on exit after hit',
       'ensnaring-strike':'Tactical board · weapon hit · release on exit after hit',
       'thunderous-smite':'Tactical board · melee hit · release before room combat',
       'hail-of-thorns':'Tactical board · ranged hit · party at risk · release before room combat',
       'mirror-image':'Room combat against sighted foes only','frost-fingers':'Board · free hand · cold cone · party risk',
       'tashas-caustic-brew':'Board · free hand and focus or pouch · concentration · party risk',
       entangle:'Board · free hand · concentration · party risk',
       grease:'Board · focus or pouch · party risk','absorb-elements':'Board reaction · free hand · elemental hit',
       'protection-from-evil-and-good':'Self · consumes 1 holy water · confirmed spirits only',
       'comprehend-languages':'Companion speech · unfamiliar language',
       'hellish-rebuke':'Room reaction · keep a hand free, for example by readying a dagger · visible attacker only',
       'silvery-barbs':'Reaction · visible slam or measured room hit on you · optional advantage',
       'disguise-self':'Traveler disguise · nearby companion · 1 h',
       'jims-magic-missile':'Measured fight only · keep 1 gp per cast · slot 1 · a kept 1 backfires for 3 force',
   'ceremony':cls==='paladin'?'Bless Water · 1 hour · 1 slot · no ritual · drains one skin · free hand':
         'Bless Water only · buy powdered silver (25 gp), vial and full waterskin · drains skin · free hand',
   'illusory-script':'A note for your companion or yourself · spends 10 gp ink',
       'silent-image':'Fixed painted shade · adjacent witness','dancing-lights':'Stationary dim light · compact rooms',
       'minor-illusion':'Chime · adjacent companion'})[id];
     return {id,tags,text:[name,level,source,status].join(' · ')+(board?' · Tactical board only':field?' · '+field:'')};
   });
   if(entries.some(v=>!v))return null;
   const tags=[...new Set(entries.flatMap(v=>v.tags))].filter(t=>entries.some(v=>!v.tags.includes(t)));
   const filter=tags.includes(e.filters[f.id])?e.filters[f.id]:'';
   const rows=entries.filter(v=>!filter||v.tags.includes(filter)||e.plan.picks[f.id].includes(v.id));
   const html=tags.length?'<label class="gr-field">Filter · '+esc(f.label)+
     '<select id="session-filter-'+esc(f.id)+'"><option value="">All spells</option>'+
     tags.map(t=>'<option value="'+esc(t)+'"'+(filter===t?' selected':'')+'>'+esc(t)+'</option>').join('')+
     '</select></label>':'';
   return {html,rows};
 }
 function fields(e){
   const {fields,picks}=e.plan;
   const help=guidance(e);
   if(!fields.length)return '<p>'+esc(help||'Your class gains its new abilities automatically. Review the changes before you confirm.')+'</p>';
   let html='',group='';
   for(const f of fields){
     if(group!==f.group){
       group=f.group;html+='<h2 class="gr-group">'+esc(group)+'</h2>';
       if(group==='Spells')html+=policy?'<p>Some spells need special gear or a valid target.</p>':
         '<p>“Book only” spells stay on your sheet. You can’t cast them in this preview.</p>';
       if(group==='Spells'&&e.browse){
         html+=e.complete?'<p>Filters keep your picks visible.</p>':'<p>Filters keep your picks visible. Learn now takes effect on confirmation. Casting still needs a valid target and payment.</p>';
         if(fields.some(x=>x.id==='growth-spell-prepared')&&e.before.casting)
           html+='<p>New preparations need a long rest, unavailable during this visit. Already prepared spells stay active.</p>';
       }
       if(group==='Ability score improvement')html+='<p>Raise one score twice or two scores once each. The maximum is 20.</p>';
     }
     if(f.locked){html+='<p>'+esc(f.locked)+'</p>';continue}
     const later=deferred(e,f);
     if(later.length)html+='<p>To prepare '+esc(later.map(label).join(' and '))+
       ', you need a long rest. You can’t take one during this visit.</p>';
     const chosen=picks[f.id],browser=spellRows(e,f);
     if(browser)html+=browser.html;
     for(let i=0;i<f.count;i++){
       const active=chosen[i],id=fieldId(f,i);
       html+='<label class="gr-field" for="'+esc(id)+'">'+esc(f.label)+(f.count>1?' · '+(i+1)+' of '+f.count:'')+
         '<select id="'+esc(id)+'">'+(browser?browser.rows.map(({id:key,text})=>{
           const other=key!==active&&!f.repeat&&chosen.includes(key);
           return '<option value="'+esc(key)+'"'+(key===active?' selected':other||Object.hasOwn(f.disabled||{},key)?' disabled':'')+'>'+
             esc(text+(other?' · Already selected':''))+'</option>';
         }).join(''):Object.entries(f.options).filter(([id])=>!e.prior||id!=='mastermind').map(([key,text])=>
           '<option value="'+esc(key)+'"'+(key===active?' selected':Object.hasOwn(f.disabled||{},key)||!f.repeat&&chosen.includes(key)?' disabled':'')+'>'+
           esc(Object.hasOwn(f.disabled||{},key)?text+' · '+f.disabled[key]:group==='Spells'?spellLabel(key,text,f.id==='growth-spell-rituals')+
             (later.includes(key)?' · Long rest':''):text)+'</option>').join(''))+'</select></label>';
     }
     if(help&&f.id==='growth-subclass')html+='<p aria-live="polite">'+esc(help)+'</p>';
   }
   if(e.actor.cls==='mystic'){
     const m=e.before.mystic.learning;
     if(e.plan.fields.some(f=>f.id==='mystic-talents'))html+='<p>'+esc(MysticBuilder.talentHint(picks))+'</p>';
     const locked=m.origins.filter(v=>v.via==='fixed').map(v=>MysticBuilder.description(v.id));
     if(locked.length)html+='<p>Fixed by your Order · '+esc(locked.join(' · '))+'</p>';
     for(const id of ['mystic-disciplines','mystic-to'])if(picks[id])
       html+='<p>'+esc(MysticBuilder.description(picks[id][0]))+'</p>';
   }
   return help&&!picks['growth-subclass']?'<p>'+esc(help)+'</p>'+html:html;
 }
 function alert(message){
   const note=get('session-growth-error');
   if(!note)return;
   note.textContent=message;
   note.focus();note.scrollIntoView({block:'nearest'});
 }
 // Read full labels without depending on the platform's select popup.
 // Build only the opened list, using its native control as the authority.
 function readableOptions(select){
   const panel=document.createElement('details'),summary=document.createElement('summary');
   panel.className='cr-spell-browser';
   summary.textContent='Browse '+select.parentNode.firstChild.textContent;
   panel.appendChild(summary);
   select.parentNode.after(panel);
   panel.ontoggle=()=>{
     if(!panel.open||panel.childElementCount>1)return;
     for(const option of select.options){
       if(option.disabled)continue;
       const row=document.createElement('button');
       row.type='button';row.className='ar-wide ar-line';
       row.textContent=option.textContent;
       row.setAttribute('aria-pressed',String(option.selected));
       row.onclick=()=>{
         if(!select.isConnected||option.disabled)return;
         select.value=option.value;
         select.dispatchEvent(new Event('change'));
       };
       panel.appendChild(row);
     }
   };
 }
 function renderEdit(e,restore='',top){
   if(edit!==e)return;
   e.mode='edit';
   const html=heading(e)+fields(e)+'<div id="session-growth-error" role="alert" tabindex="-1"></div>'+
     '<div class="gr-buttons">'+action('cancel','Cancel')+action('review','Review changes',true)+'</div>';
   show('sessionGrowth',page('Level up','<section class="gr-shell">'+html+'</section>'),()=>leave(e));
   const plan=e.plan;
   if(e.browse)for(const f of plan.fields){
     const id='session-filter-'+f.id,control=get(id);
     if(control)bindSpellPicker(control);
     if(control)control.onchange=()=>{
       if(edit!==e||plan!==e.plan||e.mode!=='edit'||!control.isConnected)return;
       e.filters[f.id]=control.value;
       renderEdit(e,id,control.closest('.ar-page').scrollTop);
     };
   }
   for(const f of plan.fields)if(!f.locked)for(let i=0;i<f.count;i++){
     const id=fieldId(f,i),select=get(id);
     if(f.group==='Spells'){
       bindSpellPicker(select);
       if(e.browse)readableOptions(select);
     }
     select.onchange=()=>{
       if(edit!==e||e.mode!=='edit'||plan!==e.plan||!select.isConnected)return;
       const picks=clone(plan.picks);
       picks[f.id][i]=select.value;
       const scroll=select.closest('.ar-page').scrollTop;
       try{
         e.plan=options(e.actor,e.level,picks,e.held);
       }catch{
         select.value=plan.picks[f.id][i];
         alert('That choice is unavailable. Choose another option.');return;
       }
       renderEdit(e,id,scroll);
     };
   }
   if(restore)focus(get(restore)?restore:'session-growth-review',top);
 }
 // Only newly earned, separate grants on the current level 2–3 plan.
 function grantSummary(e,next){
   const granted=added(next.alwaysPrepared,e.actor.alwaysPrepared);
   if(!granted.length)return '';
   const path=label(next.subclass||next.cls),land=e.plan.picks['growth-land']?.[0];
   let source;
   if(e.level===3){
     if(next.cls==='cleric')source='Level 2 · '+path+' domain';
     if(next.cls==='druid'&&land)source='Level 2 · '+path+' · '+label(land);
     if(next.cls==='paladin')source='Level 1 · '+path;
     if(next.cls==='warlock'&&e.plan.picks['growth-boon']?.[0]==='chain')source='Level 1 · Pact of the Chain';
   }
   return spellsList(granted)+(source?' · '+source+' · No preparation picks used':'');
 }
 function overview(e,next,p){
   const a=e.actor,old=e.before,delta=p.maxHp-old.maxHp;
   const change=(name,before,after)=>before===after?'':row(name,before+' → '+after);
   const improved=p.level>=4?change('Proficiency','+'+old.proficiency,'+'+p.proficiency)+
     change('Armor class',old.ac,p.ac)+change('Attack bonus',old.attack,p.attack)+
     change('Spell save DC',old.dc,p.dc):'';
   const selections=e.plan.fields.filter(f=>!f.locked&&f.group!=='Spells').map(f=>
     row(f.label,e.plan.picks[f.id].map(k=>f.options[k]).join(' · '))).join('');
   const gains=added(p.features,old.features).filter(id=>!policy?.inactive(id));
   const learned=added(next.learned,a.learned).filter(id=>!e.held.includes(id)),forgotten=added(a.learned,next.learned);
   const later=deferred(e,e.plan.fields.find(f=>f.id==='growth-spell-prepared'))
     .filter(id=>learned.includes(id)&&!next.prepared.includes(id)&&!p.innate?.includes(id));
   const pending=next.nextPrepared;
   const changed=pending&&(added(pending,next.prepared).length||added(next.prepared,pending).length);
   const resources=Object.entries(p.resourceLimits||{}).filter(([key,r])=>!policy?.inactive(key)&&r.max!==old.resourceLimits?.[key]?.max)
     .map(([key,r])=>label(key)+' × '+r.max).join(' · ');
   const warnings=e.browse&&policy?.missingGear?[...new Set([...p.rituals,...next.prepared,...learned]
     .filter(id=>!e.held.includes(id)&&PlayableSpells43.includes(id)).flatMap(id=>policy.missingGear(next,id)))]:[];
   const spells=row('Starting gear',warnings.join(' · '))+row('New cantrips',spellsList(added(next.cantrips,a.cantrips)))+
     (e.browse?row('New always-prepared spells',grantSummary(e,next))+
       row('In spellbook only',a.cls==='wizard'?spellsList(next.learned.filter(id=>!next.prepared.includes(id)&&!p.rituals.includes(id)&&!p.innate?.includes(id))):''):'')+
     row('New rituals',spellsList(added(p.rituals,old.rituals),true))+
     (e.browse&&['cleric','paladin','druid'].includes(a.cls)?'':
       row(a.cls==='wizard'?'Added to spellbook':'New spells',spellsList(learned.filter(id=>!later.includes(id)))))+
     row('Require a long rest to prepare',spellsList(later))+
     row('Replaced spells',list(forgotten))+
     (a.cls==='tarocchi'?'':row('Prepared now',spellsList(next.prepared)))+
     (changed?row('Prepared after a long rest',spellsList(pending))+
       '<p>You can’t take a long rest during this visit. Your current spells stay prepared.</p>':'');
   const slots=(p.maxSlots||[]).map((n,i)=>n?'Level '+(i+1)+' × '+n:'').filter(Boolean).join(' · ');
   const psi=a.cls==='mystic'?row('Psi limit',p.mystic.limit+' per power')+
     row('New psionics',e.level===2?'Mystical Recovery · Telepathy':e.level===3?MysticBuilder.talentName(e.plan.picks):
       e.level===4?'Strength of Mind':MysticBuilder.description(e.plan.picks['mystic-disciplines'][0]))+
     row('Talents',p.mystic.learning.talents.map(label).join(' · '))+
     row('Disciplines',p.mystic.learning.disciplines.map(MysticBuilder.description).join(' · ')):'';
   const cards=a.cls==='tarocchi'?row('Cards for spells',e.level===5?'10 · Jack · Queen':e.level>=3?'10 · Jack':'10'):'';
   return heading(e)+'<div class="gr-hp"><span>Maximum HP</span><strong>'+old.maxHp+' → '+p.maxHp+
     ' <span>('+(delta>=0?'+':'')+delta+')</span></strong></div>'+
     '<dl>'+improved+row('New features',list(gains))+row('Class resources',resources)+psi+cards+row('Maximum spell slots',slots)+'</dl>'+
     (selections?'<h2>Choices</h2><dl>'+selections+'</dl>':'')+
     (spells?'<h2>Spell changes</h2><dl>'+spells+'</dl>':'')+
     '<div class="gr-buttons">'+action('edit',e.plan.fields.length?'Edit choices':'Back')+
       action('confirm','Confirm level '+e.level,true)+'</div>';
 }
 function review(e){
   let body;
   try{
     const choice={level:e.level,picks:clone(e.plan.picks)};
     policy?.checkAdvance(e.actor,choice);
     const next=Characters.growth.apply(clone(e.actor),choice);
     body=overview(e,next,Characters.profile(next));
     e.choice=choice;
   }catch{
     alert('Check your level choices before continuing.');return;
   }
   e.mode='review';
   const back=()=>{if(edit===e&&e.mode==='review')renderEdit(e,'session-growth-review')};
   show('sessionGrowthReview',page('Review level '+e.level,'<section class="gr-shell">'+body+'</section>'),back);
 }
 function act(key){
   const e=edit;
   if(!e)return false;
   if(key==='growth-cancel')leave(e);
   else if(key==='growth-review'&&e.mode==='edit')review(e);
   else if(key==='growth-edit'&&e.mode==='review')renderEdit(e,'session-growth-review');
   else if(key==='growth-confirm'&&e.mode==='review'){
     // Retire this offer before the callback, including during asynchronous submission.
     clear();get('session-growth-confirm').disabled=true;
     e.submit(clone(e.choice));
   }else return false;
   return true;
 }
 return {open,act,clear};
}
