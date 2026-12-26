// One editor for both roles. Only an explicit Save draft persists choices.
// Rules, legal adjustments, dice and actor construction belong to Characters.
function CampaignCreator(ui){
 'use strict';
 const {show,page,esc,savedBuild,editOptionalRules}=ui,C=Characters;
 const looks=typeof HeroAppearance==='undefined'?null:HeroAppearance;
 const files=typeof BuildImports==='undefined'?null:BuildImports;
 const catalog=typeof CampaignCatalog==='undefined'?[{id:'house',title:'Death House'}]:CampaignCatalog;
 let adventure=catalog[0];
 const ready=()=>adventure.id==='house'||(adventure.id==='mine'&&DMConnect.local?.mineReady===true);
 const campaign=()=>adventure.id;
 const selection=()=>catalog.length>1?field('adventure','Adventure',Object.fromEntries(catalog.map(a=>[a.id,a.title])),campaign())+
   (adventure.summary?hint(adventure.summary):'')+
   (adventure.startLevel>1?hint('Start at level 1. In All actions, choose Prepare party, then Advance to level '+adventure.startLevel+'. Switch characters to train your companion.'):'')+
   (!ready()?hint('Finish downloading game content before starting this adventure. Your party draft stays on this device.'):'')+
   (adventure.credits?'<details class="cr-section"><summary>Credits and license</summary>'+hint(adventure.credits)+
     (adventure.licenseURL?hint(adventure.licenseURL):'')+'</details>':''):'';
 const expedition=ui.expedition===true;
 const portraits=typeof LocalPortraits==='undefined'?null:LocalPortraits;
 function appearance(){
   if(!looks||!party)return null;
   const row=k=>({base:looks.resolve(party[k].value.cls),pick:looks.value(party.models?.[k])});
   return {hero:row('hero'),ally:row('ally')};
 }
 const draftKey=()=>expanded()?'andnd.campaign.creator.draft.2':'andnd.campaign.creator.draft.1';
 // A legacy namespace can supply an import, never a write destination.
 const readDraft=()=>localStorage.getItem(draftKey())??
   (expedition&&ui.expeditionKey?localStorage.getItem(ui.expeditionKey+'.draft.1'):null);
 const enabled=()=>C.house43?.creator??(C.creator2?.enabled===true?C.creator2:C.creator);
 let K=enabled();
 const expanded=()=>K!==C.creator;
 const abilityNames={str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'};
 const keys=Object.keys(abilityNames);
 const methods={standard:'Standard array',point:'Point buy',roll:'Roll 4d6',manual:'Manual entry'};
 const roles={hero:'Hero',ally:'Companion'},peer=k=>k==='hero'?'ally':'hero';
 const title=s=>s.replace(/[-_]/g,' ').replace(/\b[a-z]/g,x=>x.toUpperCase());
 const tactical=new Set(SpellData.map(s=>s.id));
 const spellLabel=(key,name)=>name+(tactical.has(key)?'':' (book only)');
 const journalSpell=name=>spellLabel(name.toLowerCase().replaceAll(' ','-'),title(name));
 const signed=n=>n>0?'+'+n:String(n);
 const clone=x=>JSON.parse(JSON.stringify(x));
 const el=k=>document.getElementById('session-'+k);
 const id=k=>'id="session-'+esc(k)+'"';
 const action=k=>id(k)+' data-area="session-'+esc(k)+'"';
 const button=(key,label,style='')=>'<button type="button" '+action(key)+' class="cr-button '+style+'">'+esc(label)+'</button>';
 const label=s=>'<div class="cr-label">'+esc(s)+'</div>';
 const hint=s=>'<p class="cr-hint">'+esc(s)+'</p>';
 const sub=(name,body,group,count)=>'<section class="cr-section" '+id('group-'+group)+'>'+
   '<h2>'+esc(name)+(count?'<span>'+esc(count)+'</span>':'')+'</h2>'+body+'</section>';
 const field=(key,name,options,selected,disabled=()=>false)=>
   '<label class="cr-field"><span>'+esc(name)+'</span><select '+id(key)+'>'+
   Object.entries(options).map(([k,text])=>'<option value="'+esc(k)+'"'+
     (String(selected)===k?' selected':'')+(disabled(k)?' disabled':'')+'>'+esc(text)+'</option>').join('')+'</select></label>';
 const foot=(body,save=false)=>'<div class="cr-foot"><div id="session-error" role="alert" tabindex="-1"></div>'+
   (save?'<div class="cr-actions">'+button('save-draft','Save draft','ar-line')+body+'</div>':body)+'</div>';
 const grid=body=>'<div class="cr-fields">'+body+'</div>';
 const keyValue=(name,value)=>value?'<div class="cr-line"><dt>'+esc(name)+'</dt><dd>'+esc(value)+'</dd></div>':'';
 const small=s=>'<span class="cr-small">'+esc(s)+'</span>';
 const message=e=>e?.message||'Review the highlighted choices.';
 const traits={
   mystic:['Spend psi to protect, heal or attack','M2 16Q16 -3 30 16Q16 35 2 16Z M10 16a6 6 0 1 0 12 0a6 6 0 1 0 -12 0 M16 12v8m-4-4h8'],
   tarocchi:['Draw cards to power spells','M4 9l14-6 10 20-14 6z M13 14l3-4 5 5-3 5z M6 14l-3 11 9 2'],
   pugilist:['Brawl up close and spend Moxie','M5 16V9a3 3 0 0 1 6 0V6a3 3 0 0 1 6 0v2a3 3 0 0 1 6 0v3a3 3 0 0 1 6 0v7l-6 7v4H10v-4l-7-8 2-3h11v4h-6'],
   fighter:['Strong defense and close combat','M16 3 28 8v8c0 7-5 11-12 14C9 27 4 23 4 16V8z M16 9v13 M10 14h12'],
   wizard:['Prepare spells from a spellbook','M16 11C13 8 9 7 3 8v17c6-1 10 0 13 3 3-3 7-4 13-3V8c-6-1-10 0-13 3v17 M8 13l4 1m-4 4 4 1m8-5 4-1m-4 6 4-1 M16 2v4'],
   rogue:['Specialize in skills and stealth','M16 3a9 9 0 0 0-5 16l-3 9h16l-3-9a9 9 0 0 0-5-16z M16 9a3 3 0 1 0 .01 0 M16 15v7']
 };
 function crest(cls){
   const path=traits[cls]?.[1]||'M16 3 28 16 16 29 4 16z M16 10v12m-6-6h12';
   return '<span class="cr-crest"><svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8"><path d="'+path+'"/></svg></span>';
 }
 function showPanel(name,heading,body,back){
   rememberPanel();
   screen=name;
   show(name,page(heading,'<div class="cr-shell">'+body+'</div>'),back);
 }
 function focus(key,align='nearest'){
   const target=el(key);
   if(!target)return;
   target.focus({preventScroll:true});target.scrollIntoView({block:align});
 }
 function preserve(render,key){
   const scroller='.cr-panel,.ar-page';
   const top=el(key)?.closest(scroller)?.scrollTop||0;
   render();
   const target=el(key);
   if(target){
     target.closest(scroller).scrollTop=top;
     focus(key);
   }
 }
 function error(text,key){
   const alert=el('error');
   if(!alert)return;
   alert.textContent=text;
   const input=key&&el(key);
   if(input){input.setAttribute('aria-invalid','true');input.focus();input.scrollIntoView({block:'center'})}
   else alert.focus({preventScroll:true});
 }
 function status(text){
   const m=el('notice');if(m)m.textContent=text;
 }
 const histories=new Map();
 let screen='',exit=null,saved=null,party=null,who='hero',origin='new',last='hero',savedParty=null,commitSave=null,scoreCaller='';
 let optionalRules=OptionalRules.defaults();
 const racial=typeof RacialFeat10==='undefined'?null:RacialFeat10;
 function removeDisabledFeats(){
   if(!racial||creationRules().racialFeat===true)return;
   for(const group of histories.values())for(const role of ['hero','ally']){
     for(const row of [group[role],...group.cache[role].values()]){
       if(racial.clear(row.value))row.value=K.adjust(row.value);
     }
   }
 }
 const creationRules=()=>DMConnect.ruleEffects===true?optionalRules.values:{};
 const current=()=>party[who].value;
 function clear(){
   files?.cancel();
   if(portraits)for(const sheet of histories.values())portraits.forget(sheet);
   screen=scoreCaller='';exit=saved=party=savedParty=commitSave=null;who=last='hero';origin='new';histories.clear();K=enabled();
   optionalRules=OptionalRules.defaults();adventure=catalog[0];
 }
 function slot(draft){
   const value=clone(draft),method=value.ability.method;
   return {value,method,methods:new Map([[method,clone(value.ability)]]),unfinished:false,corrections:{},invalidNotes:{},funds:{},tab:'build'};
 }
 function profile(d,k){
   const actor=K.actor(d,k,creationRules());
   return {actor,p:expanded()?K.profile(actor):C.profile(actor)};
 }
 function speed(d,p){
   const feet=p.speed*5,reduced=d.cls==='fighter'&&d.scores.str<13&&feet<30;
   return '<p class="cr-speed'+(reduced?' cr-reduced':'')+'">Speed '+feet+' ft'+
     (reduced?' · Chain mail slows you until Strength reaches 13.':'')+'</p>';
 }
 function wizardBlocked(group,role){
   return !expanded()&&group?.[peer(role)].value.cls==='wizard'&&(role==='ally'||group.allyEdited);
 }
 // The optional local draft is independent of desktop campaign bookmarks
 // and earlier saved character blueprints. Neither is written by this editor.
 function snapshot(){
   const pack=({value,method,methods,unfinished,corrections,invalidNotes,funds,tab})=>({
     value,method,methods:Object.fromEntries(methods),unfinished,corrections,invalidNotes,funds,tab
   });
   const body={edition:current().creator,who,hero:pack(party.hero),ally:pack(party.ally),
     ...(party.models&&looks?{models:party.models}:{}),
     ...(OptionalRules.equal(optionalRules,OptionalRules.defaults())?{}:{optionalRules})};
   return JSON.stringify({body,digest:Area.hash(Area.canonical(body))});
 }
 function decode(raw){
   const {body,digest}=Area.parse(raw,131072,16);
   Area.keys(body,'edition who hero ally','optionalRules models');
   Area.valid(Object.hasOwn(roles,body.who)&&[1,2].includes(body.edition)&&Area.hash(Area.canonical(body))===digest);
   const rules=body.edition===1?C.creator:(C.house43?.creator??C.creator2);
   Area.valid(rules&&(body.edition===1||rules.enabled===true));
   function read(s,role){
     Area.keys(s,'value method methods unfinished corrections invalidNotes funds tab');
     const d=s.value;
     Area.valid(d.creator===body.edition&&typeof d.name==='string'&&d.name.length<=30&&
       typeof s.unfinished==='boolean'&&s.methods[s.method]&&Object.hasOwn(methods,s.method)&&
       s.corrections&&typeof s.corrections==='object'&&!Array.isArray(s.corrections)&&
       Object.values(s.corrections).every(v=>typeof v==='string'&&v.length<500));
     Area.valid(s.invalidNotes&&s.funds&&typeof s.tab==='string'&&
       Object.entries(s.invalidNotes).every(([k,v])=>/^note-(personality|ideals|bonds|flaws)$/.test(k)&&
          typeof v==='string'&&v.length<=80)&&
       Object.entries(s.funds).every(([k,v])=>/^gear-die-[0-9]+$/.test(k)&&Array.isArray(v)&&v.length===1&&
         typeof v[0]==='string'&&/^[1-4]$/.test(v[0])));
     const sheet={...d,name:'Traveler'};
     if(body.edition===2)rules.review(sheet,role);else rules.actor(sheet,role);
     const plans=new Map(Object.entries(s.methods));
     for(const [method,plan] of plans){
       Area.valid(method===plan.method&&Object.hasOwn(methods,method));
       if(method==='manual'){
         Area.keys(plan.base,keys.join(' '));
         Area.valid(plan.rolls?.length===0&&Object.values(plan.base).every(n=>n===''||Number.isFinite(n)));
       }else rules.abilityPlan(plan,d);
     }
     Area.valid(s.unfinished?s.method==='manual':Area.canonical(s.methods[s.method])===Area.canonical(d.ability));
     return {...s,methods:plans,value:body.edition===2&&C.house43?rules.adjust(d):d};
   }
   return {rules,who:body.who,models:looks&&body.models?{hero:looks.value(body.models.hero),ally:looks.value(body.models.ally)}:undefined,hero:read(body.hero,'hero'),ally:read(body.ally,'ally'),
     optionalRules:OptionalRules.normalize(body.optionalRules??OptionalRules.defaults())};
 }
 function saveParty(){
   const from=screen,back=()=>{
     commitSave=null;
     if(from==='sessionReview')review();else edit();
     focus('save-draft');
   };
   try{
     const key=draftKey(),raw=snapshot(),previous=localStorage.getItem(key);
     const parsed=decode(raw);
     const write=()=>{
       const draftSpan=globalThis.AppTrace?.begin(78,50);
       try{
         if(localStorage.getItem(key)!==previous)throw Error();
         localStorage.setItem(key,raw);
         if(localStorage.getItem(key)!==raw)throw Error();
         if(portraits&&!portraits.persist(party,current().creator,raw)){
           if(previous===null)localStorage.removeItem(key);else localStorage.setItem(key,previous);
           throw Error();
         }
         savedParty=parsed;
         globalThis.AppTrace?.end(draftSpan);
         back();
         el('save-draft').textContent='Draft saved';
       }catch{globalThis.AppTrace?.end(draftSpan,2,31);error('Could not save this draft. Your edits are still here.')}
     };
     if(!previous||raw===previous){write();return}
     commitSave=write;
     const names=savedParty?[savedParty.hero.value.name,savedParty.ally.value.name].join(' and '):'the saved party';
     showPanel('sessionReplace','Replace draft?',hint('This replaces '+names+' on this device. Your campaigns and earlier character builds stay unchanged.')+
       foot(button('replace-draft','Replace draft','ar-main')+button('cancel-save','Keep editing','ar-line')),back);
     el('cancel-save').onclick=back;
   }catch{error('Could not save both adventurers. Check your scores and available storage.')}
 }
 function restoreParty(){
   try{
     const raw=readDraft(),rest=decode(raw);
     K=rest.rules;who=last=rest.who;origin='new';optionalRules=rest.optionalRules;
     party={hero:rest.hero,ally:rest.ally,models:rest.models,named:{hero:true,ally:true},allyEdited:true,cache:{hero:new Map(),ally:new Map()}};
     portraits?.forget(histories.get('new'));
     portraits?.work(party,current().creator,raw);
     histories.set('new',party);
     removeDisabledFeats();
     edit();focus('switch-'+who);
   }catch{error('The saved draft is unavailable. Your campaigns are unchanged.')}
 }
 function suggestedAlly(cls){
   const fallback=cls==='wizard'?'fighter':'wizard';
   return Object.hasOwn(K.classes,fallback)?fallback:Object.keys(K.classes).find(k=>k!=='wizard');
 }
 function chooseClass(cls){
   const source=cls==='draft'?'draft':'new';
   if(!histories.has(source)){
     const hero=source==='draft'?clone(saved):K.defaults(cls);
     histories.set(source,{hero:slot(hero),ally:slot(K.defaults(suggestedAlly(hero.cls))),cache:{hero:new Map(),ally:new Map()},
       named:{hero:source==='draft',ally:false},allyEdited:false});
   }
   party=histories.get(source);
   removeDisabledFeats();
   who=last='hero';origin='new';
   if(source==='new')selectClass(cls);
   edit();
 }
 function list(){
   K=enabled();
   const blocked=wizardBlocked(histories.get('new'),'hero');
   const build=histories.get('draft')?.hero.value||saved;
   const choices=Object.entries(K.classes).map(([cls,name])=>
     '<button type="button" class="cr-class" '+action(cls)+(cls==='wizard'&&blocked?' disabled':'')+'>'+crest(cls)+
     '<span class="cr-role"><b>'+esc(name)+'</b>'+small(traits[cls]?.[0]||'Level 1 adventurer')+'</span>'+
     '<span class="cr-arrow" aria-hidden="true">›</span></button>').join('');
   let resume='';
   try{
     const raw=readDraft();
     if(raw===null)portraits?.noDraft(expanded()?2:1);
     savedParty=raw?decode(raw):null;
     if(savedParty)resume=button('resume-draft','Open draft · '+[savedParty.hero.value.name,savedParty.ally.value.name].join(' & '),'cr-saved');
   }catch{savedParty=null;resume=hint('This device could not read your party draft. Your campaigns are unchanged.')}
   showPanel('sessionNew','New campaign',label('Level 1 · Two adventurers')+selection()+resume+
     '<h2 class="cr-title">Choose your hero</h2>'+hint('Start with a complete build. You can edit both characters before you play.')+
     (build?button('draft','Use '+build.name+' · '+K.classes[build.cls],'cr-saved'):'')+
     (blocked?hint('Your companion is a wizard. Change their class in party review to play a wizard yourself.'):'')+
     '<div class="cr-list'+(expanded()?' cr-many':'')+'">'+choices+'</div>'+button('optional-rules','Optional rules','ar-line')+
     hint('Your existing campaigns stay saved.')+
     '<div id="session-error" role="alert" tabindex="-1"></div>',()=>{clearAndLeave()});
   if(el('adventure'))el('adventure').onchange=e=>{
     const next=catalog.find(row=>row.id===e.target.value);
     if(next){adventure=next;list();focus('adventure')}
   };
 }
 function clearAndLeave(){const close=exit;clear();close()}
 function open(close){
   clear();exit=close;
   const build=savedBuild();
   if(build)try{saved=K.fromDraft(build)}catch{saved=null}
   list();
 }
 function replaceClass(role,cls){
   const old=party[role],cache=party.cache[role];
   cache.set(old.value.cls,old);
   const next=cache.get(cls)||slot(K.defaults(cls));
   if(party.named[role])next.value.name=old.value.name;
   if(expanded()){
     const d=old.value;
     const picks={...next.value.picks};
     racial?.clear({picks});
     for(const [key,values] of Object.entries(d.picks)){
       if(!cache.has(cls)||!key.startsWith('class-')||!Object.hasOwn(picks,key))picks[key]=values.slice();
     }
     const input={...next.value,origin:d.origin,background:d.background,ability:clone(d.ability),picks};
     const value=K.adjust(input);
     const replacement={...next,value,method:old.method,methods:old.methods,tab:old.tab,unfinished:old.unfinished,
       invalidNotes:old.invalidNotes};
     party[role]=replacement;
     noteChanges(replacement,input);
     return;
   }
   // Class changes keep the character's independent training and identity.
   next.value=K.adjust({...next.value,origin:old.value.origin,language:old.value.language,background:old.value.background});
   // The same character keeps the same dice pool across every class.
   const rolled=old.methods.get('roll');
   if(rolled){
     next.methods.set('roll',rolled);
     if(next.method==='roll'||(!cache.has(cls)&&old.method==='roll')){
       next.method='roll';
       next.value=K.adjust({...next.value,ability:clone(rolled)});
     }
   }
   party[role]=next;
 }
 function selectClass(cls){
   if(cls===current().cls||!Object.hasOwn(K.classes,cls))return;
   if(cls==='wizard'&&wizardBlocked(party,who))return;
   if(!expanded()&&who==='hero'&&!party.allyEdited){
     const other=suggestedAlly(cls);
     if(other!==party.ally.value.cls)replaceClass('ally',other);
   }
   replaceClass(who,cls);
 }
 function changeClass(cls){
   try{selectClass(cls)}catch(e){preserve(edit,'class');error(message(e),'class');return}
   preserve(edit,'class');
 }
 function assign(key,fn){
   const node=el(key);
   if(node)node.onchange=()=>fn(node.value);
 }
 function changed(key,patch){
   const old=current();
   try{
     const input={...old,...patch};
     if(expanded()&&input.picks['gear-mode']?.[0]==='funds')input.picks={...party[who].funds,...input.picks};
     const revised=K.adjust(clone(input));
     party[who].value=revised;
     if(expanded()){
       const s=party[who];
       for(const [id,v] of Object.entries(revised.picks))if(id.startsWith('gear-die-'))s.funds[id]=v;
       const lostPick=noteChanges(s,input);
       preserve(edit,key);
       if(supplyTrip&&key===pickKey('gear-mode'))focus('supply-plan','start');
       else if(s.tab==='gear'&&lostPick){
         // Repacking a bag can move several purchase rows. Keep the spell
         // change visible even when the other adjustments are collapsed.
         const details=el('notice')?.querySelector('details');
         if(details)details.open=true;
         focus('check-'+lostPick,'center');
       }
       if(revised.cls==='mystic'&&key.startsWith('pick-class-skills-')){
         const repaired=Object.keys(s.corrections).find(k=>k.startsWith('pick-mystic-skills-'));
         if(repaired)focus('check-'+repaired,'center');
       }
       return;
     }
     const reset=['skills','expertise','prepared'].filter(k=>JSON.stringify(input[k])!==JSON.stringify(revised[k]));
     preserve(edit,key);
     if(reset.length)status('Updated '+reset.map(k=>k==='prepared'?'prepared spells':k).join(' and ')+' to match your choices.');
   }catch(e){preserve(edit,key);error(message(e),key)}
 }
 function swap(key,index,name,field){
   const v=current()[key].slice(),from=v.indexOf(name);
   if(from!==-1)v[from]=v[index];
   v[index]=name;
   changed(field,{[key]:v});
 }
 function scores(values){
   return '<div class="cr-stats">'+keys.map(k=>'<div><span>'+k.toUpperCase()+'</span><strong>'+esc(values[k])+
     '</strong><small>'+signed(Math.floor((values[k]-10)/2))+'</small></div>').join('')+'</div>';
 }
 function appearanceButton(key,k){
   if(!looks)return '';
   const d=party[k].value;
   return '<button type="button" '+action(key)+' class="cr-button cr-look ar-line">'+
     '<span>3D appearance</span><b>'+esc(looks.label(d.cls,party.models?.[k]))+'</b><span aria-hidden="true">›</span></button>';
 }
 function members(){
   return '<div class="cr-members" role="group" aria-label="Edit party member">'+Object.keys(roles).map(role=>{
     const d=party[role].value;
     return '<button type="button" '+action('switch-'+role)+' aria-pressed="'+(role===who)+'">'+
       '<span>'+roles[role]+'</span><b '+id('member-'+role)+'>'+esc(d.name.trim()||'Unnamed')+'</b></button>';
   }).join('')+'</div>';
 }
 function switchRole(role){
   if(role===who)return;
   who=role;
   if(who==='ally')party.allyEdited=true;
   if(party[who].scoresOpen){
     scoreCaller='sessionHero';
     abilities(party[who].scoreOpener);
   }else edit();
   focus('switch-'+role);
 }
 function sections(items){
   return '<nav class="cr-nav" aria-label="Character sections">'+items.map(([key,label])=>
     '<button type="button" '+action('jump-'+key)+'>'+esc(label)+'</button>').join('')+'</nav>';
 }
 function entries(o){
   return [
     ['skills','skill','Skill',o.skillCount,o.skills],
     ['expertise','expertise','Expertise',o.expertiseCount,o.expertise],
     ['prepared','spell','Spell',o.prepareCount,o.spells]
   ].filter(row=>row[3]>0);
 }
 const pickKey=(id,i=0)=>'pick-'+id+'-'+i;
 const names=items=>(items||[]).map(v=>typeof v==='string'?title(v):v.name||title(v.id)).join(' · ');
 // Edition 2 only. Keep the selected value and the rule-owned option map intact.
 const spellField=f=>f.group==='Spells'||f.id==='origin-cantrip'||f.id==='class-nature-cantrip';
 const requirements={
   frostbite:'a free hand',gust:'a free hand and an aligned Medium sentinel',
   'primal-savagery':'a free hand and an adjacent foe',
   'toll-the-dead':'a free hand',
   'word-of-radiance':'a holy symbol or component pouch',
   'green-flame-blade':'a melee weapon worth at least 1 sp · optional leap may hurt a companion',
   'mind-sliver':'speech · armor ignores psychic damage but can suffer −1d4 on its next save',
   'booming-blade':'an equipped melee weapon worth at least 1 sp',
   infestation:'a free hand and a focus or pouch · immune armor can still move',
   thunderclap:'a free hand · also hits nearby allies',
   'frost-fingers':'board · free hand · cold cone can hit allies',
   'tashas-caustic-brew':'board · free hand and focus or pouch · concentration · acid line can hit allies',
   entangle:'measured board · free hand · concentration · can restrain allies',
   grease:'measured board · focus or pouch · allies can slip',
   'absorb-elements':'board reaction · free hand · incoming elemental damage · next turn melee hit',
   'protection-from-evil-and-good':'buy holy water (25 gp) or make it with Ceremony · self only · confirmed spirit attacks and possession',
   'comprehend-languages':'focus or pouch · listen to an adjacent companion in an unfamiliar language',
   'hellish-rebuke':'Room reaction · keep a hand free, for example by readying a dagger · visible attacker only',
   'silvery-barbs':'reaction · reroll a visible slam or measured room hit on you · optional advantage',
   'disguise-self':'nearby companion · appear as a taller traveler for 1 h',
   'jims-magic-missile':'Measured fight only · keep 1 gp per cast · slot 1 · a kept 1 backfires for 3 force',
   'ceremony':'Bless Water only · buy powdered silver (25 gp), vial and full waterskin · drains skin · free hand',
   'illusory-script':'buy lead-based ink (10 gp per note), ink pen and paper or parchment · choose who can read',
   'silent-image':'focus or pouch · stationary painted shade for a nearby companion · concentration',
   'dancing-lights':'focus or pouch · compact room only · stationary dim light · concentration',
   'minor-illusion':'focus or pouch · soft chime for an adjacent companion only',
   'control-flames':'your lit torch or candle and a free hand · extinguish only',
   'chaos-bolt':'a free hand · single target only',
   'ice-knife':'a free hand and focus or pouch · burst can hit allies',
   'aganazzars-scorcher':'a free hand and focus or pouch',
   'snillocs-snowball-swarm':'a free hand and focus or pouch',
   'chromatic-orb':'a 50 gp diamond',
   identify:'a 100 gp pearl and a focus or component pouch'
 };
 const inactive=C.house43?' (inactive)':' (book only)';
 const previewSpell=(id,name=title(id))=>PlayableSpells43.includes(id)?name:name+inactive;
 function spellOption(id,name){
   if(C.house43&&PlayableSpells43.includes(id)&&['green-flame-blade','mind-sliver','booming-blade','thunderclap','infestation','lightning-lure','chaos-bolt','ice-knife','gust','frostbite','sword-burst','word-of-radiance'].includes(id))
     name+=' · Tactical board only';
   if(id==='sword-burst'&&PlayableSpells43.includes(id))return name+' (also hits nearby allies)';
   return Object.hasOwn(requirements,id)&&PlayableSpells43.includes(id)?
     name+' (needs '+requirements[id]+')':previewSpell(id,name);
 }
 const previewSpells=items=>(items||[]).map(id=>previewSpell(id)).join(' · ');
 function previewAction(id,p){
   if(id==='pug-jab')return 'Bonus strike';
   if(id==='pug-clinch')return 'Bonus grapple';
   if(id.startsWith('ritual-'))return title(id)+(PlayableRituals43.includes(id.slice(7))?'':inactive);
   if(C.house43?.inactive(id))return title(id)+inactive;
   return p.prepared.includes(id)?previewSpell(id):title(id);
 }
 const classTraits=t=>t.traits.filter(name=>!t.traits.some(other=>
   other.toLowerCase().startsWith(name.toLowerCase()+' · '))).map(name=>
     C.house43?.inactive(name.toLowerCase().replaceAll(' ','-'))||C.house43&&name.startsWith('Favored terrain ·')?
       name+inactive:name).join(' · ');
 const expertise=p=>p.expertise.map(name=>p.toolNames[p.tools.indexOf(name)]||name).join(' · ');
 const group=f=>{
   if(f.group==='Story')return 'story';
   if(f.group==='Spells'||f.id==='class-casting')return 'spells';
   if(f.group==='Gear'||f.group==='Equipment'||f.id.startsWith('gear-')||f.id.endsWith('-item'))return 'gear';
   if(f.group==='Class'||/skills?|expertise|replacement/.test(f.id))return 'skills';
   return 'build';
 };
 function noteChanges(s,input){
   const warnings=s.corrections={};
   let lostPick='';
   for(const f of K.options(s.value).fields){
     if(f.type==='text')continue;
     const from=input.picks[f.id]||[],to=s.value.picks[f.id]||[];
     if(!from.length||from.every((v,j)=>v===to[j])&&to.length===from.length)continue;
     const diff=to.findIndex((v,i)=>from[i]!==v);
     const lost=spellField(f)&&from.find(id=>f.disabled?.[id]&&!to.includes(id));
     if(lost){
       const key=pickKey(f.id,Math.max(0,diff));
       lostPick=lostPick||key;
       warnings[key]=f.options[lost]+' removed. '+f.disabled[lost]+'.';
       continue;
     }
     const why=from.some(v=>!Object.hasOwn(f.options,v))?'a choice no longer applies':
       from.length!==to.length?'the required count changed':'the selections overlap';
     warnings[pickKey(f.id,Math.max(0,diff))]=f.label+' changed because '+why+'.';
   }
   return lostPick;
 }
 function jumpTo(key){
   const s=party[who];
   if(expanded()){
     const f=K.options(s.value).fields.find(f=>key.slice(0,key.lastIndexOf('-'))==='pick-'+f.id);
     s.tab=f&&s.value.cls==='mystic'&&f.id.startsWith('mystic-')&&!f.id.endsWith('-skills')?'class':
       f?group(f):key==='gear'?'gear':'build';
   }
   edit();
   focus(key,'center');
 }
 function notices(s){
   const notices=Object.entries(s.corrections).map(([key,text])=>button('check-'+key,text+' Review ›','ar-link'));
   return '<div class="cr-notice" id="session-notice" role="status">'+(notices.length>2?
     '<details><summary>'+notices.length+' choices adjusted · Review</summary>'+notices.join('')+'</details>':notices.join(''))+'</div>';
 }
 function choiceControls(f,d){
   if(f.locked)return hint(f.locked);
   if(f.id==='gear-mode'&&d.cls==='pugilist'&&!Object.hasOwn(f.options,'funds'))
     return '<div '+id(pickKey(f.id))+' tabindex="-1">'+
       hint('Pugilists start with a kit. Any gold comes from your background.')+'</div>';
   const values=d.picks[f.id]||[];
   if(f.type==='text'){
     const invalid=party[who].invalidNotes[f.id];
     return '<label class="cr-field"><span>'+esc(f.label)+'</span><input type="text" '+
       id(pickKey(f.id))+' maxlength="'+esc(f.maxlength)+'" autocomplete="off" aria-invalid="'+(invalid!==undefined)+
       '" value="'+esc(invalid??values[0]??'')+'"></label>';
   }
   const options=Object.fromEntries(Object.entries(f.options).map(([id,name])=>
     [id,Object.hasOwn(f.disabled||{},id)?name+' · '+f.disabled[id]:spellField(f)?spellOption(id,name):name]));
   const controls=Array.from({length:f.count},(_,i)=>{
     const name=f.count===1?f.label:f.label+' · '+(i+1)+' of '+f.count;
     return field(pickKey(f.id,i),name,options,values[i],id=>Object.hasOwn(f.disabled||{},id));
   }).join('');
   if(f.racialNote)return controls+hint(f.racialNote+' Changing subrace removes this choice.');
   if(f.id===racial?.key)return controls+hint(racial.explain(values[0])+
     ' Changing gear, subrace or learning this cantrip can clear your choice.')+
     f.exclusions.map(hint).join('');
   if(f.id==='class-casting')return controls+hint('Also determines your second saving throw. Force a Card always uses Charisma.');
   if(f.id==='gear-tool'&&d.cls==='pugilist')return controls+hint('Choose what to carry here. Pick your tool proficiency under Skills.');
   if(f.count===1)return controls;
   const count=values.filter(v=>Object.hasOwn(f.options,v)).length;
   return sub(f.label,controls,f.id,count+' / '+f.count);
 }
 function setChoice(f,i,value){
   const d=current(),v=(d.picks[f.id]||[]).slice(),other=v.indexOf(value);
   if(!f.repeat&&other!==-1&&other!==i)v[other]=v[i];
   v[i]=value;
   const picks={...d.picks,[f.id]:v};
   if(f.id==='mystic-order'&&v[0]==='ascetic'&&picks['gear-mode']?.[0]==='kit')picks['gear-wear']=['none'];
   changed(pickKey(f.id,i),{picks});
 }
 function addControls(fields){
   for(const f of fields)for(let i=0;i<f.count;i++){
     const key=pickKey(f.id,i),node=el(key);
     if(!node)continue;
     if(f.type==='text'){
       node.oninput=()=>{
         const d=current(),value=node.value;
         // Invalid notes remain editable without poisoning the rest of the form.
         const invalid=!plain(value,f.maxlength);
         node.setAttribute('aria-invalid',String(invalid));
         if(invalid){party[who].invalidNotes[f.id]=value;el('error').textContent='Use plain text for '+f.label+'.'}
         else{delete party[who].invalidNotes[f.id];el('error').textContent='';d.picks[f.id]=[value]}
       };
     }else{
       if(spellField(f)||f.id===racial?.key)bindSpellPicker(node);
       assign(key,v=>setChoice(f,i,v));
     }
   }
 }
 const plain=(text,limit)=>typeof text==='string'&&text.length<=limit&&
   !/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(text);
 function money(cp){
   return [Math.floor(cp/100)+' gp',Math.floor((cp%100)/10)?Math.floor(cp%100/10)+' sp':'',cp%10?cp%10+' cp':''].filter(Boolean).join(' ');
 }
 function possessions(items){
   const bag=new Map();
   for(const i of items){
     const name=i.name||title(i.type);
     bag.set(name,(bag.get(name)||0)+(i.quantity||i.count||1));
   }
   return [...bag].map(([name,count])=>name+(count>1?' × '+count:'')).join(' · ');
 }
 const vitals=p=>'<div class="cr-vitals"><span>'+p.maxHp+' HP</span><span>AC '+p.ac+'</span><span>'+
   (p.speed*5)+' ft</span><span>Initiative '+signed(p.initiative)+'</span></div>';
 function classHint(cls){
   if(cls==='tarocchi')return hint('Draw up to five cards as a bonus action. Any card pays for a cantrip. A 10 also pays for a level 1 spell.');
   if(cls==='pugilist')return hint('Use Strength for Fisticuffs. Iron Chin gives 12 + your Constitution modifier for AC in light or no armor without a shield.');
   if(cls==='rogue'&&typeof Mastermind44!=='undefined')return hint('At level 3 you can choose Mastermind to Help a companion as a bonus action.');
   return '';
 }
 function spellKit(a){
   if(!C.house43?.missingGear)return '';
   const ids=[...new Set([...a.prepared,...(a.cls==='wizard'?a.learned:[])])];
   const needs=[...new Set(ids.filter(id=>PlayableSpells43.includes(id)).flatMap(id=>C.house43.missingGear(a,id)))];
   return needs.length?hint(needs.join('. ')+'. Check starting gear.'):'';
 }
 function equipment(sheet,editing=false){
   const {gear:g,profile:p}=sheet;
   const damage=(p.dice&&p.die?p.dice+'d'+p.die+(p.damage?' '+signed(p.damage):''):String(Math.max(0,p.damage)));
   const pack=g.inventory.filter(i=>i.contents?.length).map(i=>'<details class="cr-included"><summary>'+
     esc(i.name)+' contents</summary>'+hint(possessions(i.contents))+'</details>').join('');
   const details='<dl>'+keyValue('Carried',possessions(g.inventory))+keyValue('Attack',p.weapon+' '+signed(p.attack)+' to hit · '+damage+' damage')+
     keyValue('Actions',p.actions.map(id=>previewAction(id,p)).join(' · '))+'</dl>'+pack;
   const load=DMConnect.ruleEffects===true?CarryWeight.creation(sheet,creationRules()):null;
   const over=load?load.over:g.overCapacity;
   return '<p class="cr-speed'+(over?' cr-reduced':'')+'">'+esc((load?CarryWeight.format(load):g.load+' / '+g.capacity+' lb')+' · '+money(g.copper))+'</p>'+
     (over?hint('Over capacity. Change your gear or your Strength before you start.'):'')+
     (g.speed<sheet.origin.speed?hint('Your armor reduces speed by '+(sheet.origin.speed-g.speed)+' ft. Check Strength or change armor.'):'')+
     (g.unknownWeights?.length?hint('Weight unavailable for '+g.unknownWeights.join(', ')+'.'):'')+
     (editing?spellKit(sheet.actor):'')+
     (editing?'<details class="cr-included"><summary>Inventory and actions</summary>'+details+'</details>':details);
 }
 function spellsOf(sheet){
   const {actor:a,training:t,profile:p}=sheet;
   if(!p.casting&&!p.innate?.length&&!a.cantrips.length&&!a.prepared.length)return '';
   const preparing=t.fields.some(f=>f.id==='class-prepared');
   const selected=a.prepared.filter(v=>!t.alwaysPrepared.includes(v));
   const materials=Object.keys(requirements).filter(id=>PlayableSpells43.includes(id)&&
     (t.book.includes(id)||a.prepared.includes(id))).map(id=>title(id)+' needs '+requirements[id]+'.');
   const pack=a.cls==='tarocchi'?TarocchiDeck44.view(a.cards,ExpandedClasses44.profile(p)):null;
   return spellKit(a)+'<dl>'+(pack?
     keyValue('Power pack',pack.remaining+' cards · Hand limit '+pack.handSize)+
     keyValue('Force a Card',pack.force+' per long rest · Spend an action to choose a card while your hand has room.'):'')+
     keyValue('Cantrips',previewSpells(a.cantrips))+
     keyValue(t.book.length?'Spellbook':'Known',previewSpells(t.book.length?t.book:preparing?[]:a.learned))+
     keyValue('Prepared',preparing?previewSpells(selected):'')+
     keyValue('Always prepared',previewSpells(t.alwaysPrepared))+keyValue('Innate',(p.innate||[]).map(id=>racial?.innateName?.(p.features,id)||previewSpell(id)).join(' · '))+
     keyValue('Materials',materials.join(' '))+
     keyValue('Spellcasting',p.casting?p.casting.toUpperCase()+' · '+signed(p.spellAttack)+' to hit · DC '+p.dc:'')+
     keyValue('Level 1 slots',a.slots[0]||'')+'</dl>';
 }
 function trainingOf(sheet){
   const {profile:p,origin:o,training:t}=sheet;
   const picked=new Set(Object.entries({...o.picks,...t.picks}).filter(([key])=>
     !key.endsWith('-item')&&key!=='class-expertise').flatMap(([,vs])=>vs));
   const split=(label,ids,labels=ids)=>[false,true].map(chosen=>keyValue((chosen?'Chosen ':'Granted ')+label,
     labels.filter((_,i)=>picked.has(ids[i])===chosen).join(' · '))).join('');
   return '<dl>'+split('skills',p.trained)+split('tools',p.tools,p.toolNames)+split('languages',p.languages)+
     keyValue('Expertise',expertise(p))+keyValue('Class features',classTraits(t))+'</dl>';
 }
 const tabs={build:'Build',race:'Race',class:'Class',scores:'Attributes',skills:'Skills',gear:'Gear',story:'Story',spells:'Spells'};
 // Positions belong to this editing session, never to a saved character.
 function rememberPanel(){
   const panel=el('panel');
   if(panel&&party)party.positions[panel.dataset.section]=panel.scrollTop;
 }
 function editorPanel(tab,body){
   const key=who+'-'+tab;
   let panel=el('panel');
   rememberPanel();
   party.positions??={};
   screen=tab==='scores'?'sessionAbilities':'sessionHero';
   if(!panel){
     const nav='<nav class="cr-nav cr-tabs" aria-label="Character sections">'+Object.entries(tabs).map(([k,name])=>
       '<button type="button" '+action('tab-'+k)+' aria-controls="session-panel">'+name+'</button>').join('')+'</nav>';
     const editor='<div class="cr-shell cr-editor"><header><h1>Edit party</h1>'+members()+
       ui.button('areaBack','Back','ar-line ar-small')+'</header>'+nav+
       '<section class="cr-panel" id="session-panel"></section></div>';
     show('sessionHero',editor,()=>screen==='sessionAbilities'?savePlan(true):
       supplyTrip?returnToSpells():origin==='review'?review():list());
     panel=el('panel');
   }
   for(const role of Object.keys(roles)){
     el('switch-'+role).setAttribute('aria-pressed',String(role===who));
     el('member-'+role).textContent=party[role].value.name.trim()||'Unnamed';
   }
   for(const k of Object.keys(tabs))el('tab-'+k).setAttribute('aria-pressed',String(k===tab));
   el('tab-scores').setAttribute('aria-invalid',String(party[who].unfinished));
   panel.setAttribute('aria-labelledby','session-tab-'+tab);
   panel.dataset.section=key;
   panel.innerHTML=body;
   if(tab==='build'&&files?.available()){
     const item=panel.querySelector('#session-optional-rules');
     item?.insertAdjacentHTML('beforebegin',button('check-build','Import or compare a build','ar-line'));
   }
   panel.scrollTop=party.positions[key]||0;
 }
 function mysticDetails(d,o,tab){
   const talent=MysticBuilder.talentName(d.picks);
   const summary=hint(talent+' costs no psi. '+MysticBuilder.names(d.picks)+'.');
   const fixedIds=[...MysticOrders10.fixed(d.picks['mystic-order'][0]),
     ...(o.fields.some(f=>f.id==='mystic-bonus')?[]:d.picks['mystic-bonus']||[])];
   const grants=fixedIds.map(k=>hint('Order grant · '+MysticBuilder.description(k))).join('');
   const order=d.picks['mystic-order'][0];
   const technique=hint(MysticBuilder.talentHint(d.picks)+
     (order==='clairvoyant'?' You learn the other talent at level 3.':' Choose another talent at level 3.'));
   const help=order==='ascetic'?'Unarmored Defence. Psionic Fists and Brute Strike in room fights. From level 3 each psi spent adds one Resonance, up to 7. Your next unarmed hit spends all stacks for extra damage and healing.':MysticOrders10.help(order)?.replace("bonus ward discipline","bonus discipline").replace("one bonus ward","one bonus discipline")??{avatar:'At level 3 an ally who can see you within 30 feet gains +2 initiative while you can act.',
     faceless:'Choose a bonus discipline. Glamour forms are unavailable.',
     blade:'Includes martial training. Arsenal styles and techniques are unavailable.'}[order];
   if(tab==='spells')return summary+technique+hint('Choose powers under Class. Psychic Focus costs a bonus action and replaces your previous focus. Available targets and powers depend on the encounter.');
   return hint(MysticBuilder.description(d.picks['mystic-disciplines'][0]))+
       (o.fields.some(f=>f.id==='mystic-bonus')?hint(MysticBuilder.description(d.picks['mystic-bonus'][0])):'')+grants+(help?hint(help):"")+technique;
 }
 // Browse the existing House fields. The slot is an editor-only object,
 // separate from the draft hash. Switching roles never shares filters.
 const spellMenus=new WeakMap();
 function browseSpells(s,d,sheet,f){
   const level=f.id==='class-cantrips'?'Cantrip':'Level 1';
   const {training:t,profile:p,actor:a}=sheet;
   const picks=d.picks[f.id],key='browse-'+f.id;
   if(!spellMenus.has(s))spellMenus.set(s,new Map());
   const menus=spellMenus.get(s);
   if(!menus.has(f.id))menus.set(f.id,{index:0,filter:'',open:false});
   const state=menus.get(f.id);
   const wanted=state.wanted;
   delete state.wanted;
   if(state.index>=f.count)state.index=0;
   const entries=Object.entries(f.options).filter(([id])=>!Object.hasOwn(f.disabled||{},id)).map(([spell,name])=>{
     const picked=picks.indexOf(spell);
     const source=t.expanded.includes(spell)?title(a.subclass)+' patron':K.classes[d.cls];
     const book=t.book.includes(spell),ritual=p.rituals?.includes(spell)&&PlayableRituals43.includes(spell);
     let status;
     const needs=C.house43?.missingGear?.(a,spell)||[];
     if(book)status=a.prepared.includes(spell)?'Prepared':ritual&&!needs.length?'Book only · Ritual available':'Book only · Prepare to cast';
     else if(picked>=0)status=f.id==='class-prepared'?'Prepared':f.id==='class-known'?'Known':'Selected';
     else status=f.id==='class-book'?'Add to spellbook':'Selectable';
     if(picked>=0)status+=' · Pick '+(picked+1);
     if(needs.length)status+=' · '+needs.join(' · ');
     const tags=[source];
     if(picked>=0)tags.push('Selected');
     if(book)tags.push(a.prepared.includes(spell)?'Prepared':'Book only');
     else if(picked>=0&&f.id==='class-prepared')tags.push('Prepared');
     return {spell,name,tags,text:[level,source,status].join(' · ')};
   });
   const tags=[...new Set(entries.flatMap(e=>e.tags))].filter(t=>entries.some(e=>!e.tags.includes(t)));
   if(!tags.includes(state.filter))state.filter='';
   const filters=Object.fromEntries(['',...tags].map(k=>[k,k||'All spells']));
   const positions=Object.fromEntries(picks.map((v,i)=>[i,(i+1)+' · '+f.options[v]]));
   const html='<details class="cr-spell-browser" '+id(key)+(state.open?' open':'')+'><summary>'+
     esc('Browse '+f.label+' · '+entries.length)+'</summary>'+
     field(key+'-filter','Filter',filters,state.filter)+
     field(key+'-slot','Change pick',positions,state.index)+
     hint('Tap a spell to change this pick. Choosing another pick swaps the two.')+
     '<div '+id(key+'-list')+'></div></details>';
   function bind(){
     const panel=el(key),list=el(key+'-list');
     function paint(){
       list.innerHTML=entries.filter(e=>!state.filter||e.tags.includes(state.filter)).map(e=>
         '<button type="button" class="ar-wide ar-line" data-spell="'+esc(e.spell)+'"'+
         ' aria-pressed="'+(picks[state.index]===e.spell)+'"><span>'+
         esc(e.name)+'<small>'+esc(e.text)+'</small>'+
         (e.spell===wanted&&!picks.includes(wanted)?'<small>Replaces '+esc(f.options[picks[state.index]])+'</small>':'')+
         '</span></button>').join('');
       if(wanted){
         const target=Array.from(list.children).find(row=>row.dataset.spell===wanted);
         if(target)list.prepend(target);
       }
     }
     panel.ontoggle=()=>{if(panel.isConnected)state.open=panel.open};
     bindSpellPicker(el(key+'-slot'));
     bindSpellPicker(el(key+'-filter'));
     assign(key+'-filter',v=>{state.filter=v;paint()});
     assign(key+'-slot',v=>{state.index=Number(v);paint()});
     list.onclick=event=>{
       const row=event.target.closest('button[data-spell]');
       if(!row||!panel.isConnected||current()!==d||row.disabled)return;
       const spell=row.dataset.spell;
       if(!entries.some(e=>e.spell===spell))return;
       state.open=true;
       setChoice(f,state.index,spell);
       const selected=Array.from(el(key+'-list')?.children||[]).find(b=>b.dataset.spell===spell);
       (selected||el(key+'-filter'))?.focus();
     };
     paint();
   }
   return {html,bind};
 }
 function spellGrants(sheet){
   const {actor:a,training:t,origin:o}=sheet;
   const domain=title(a.subclass||'')+' domain';
   const rows=[
     ...t.alwaysPrepared.map(id=>[id,'Level 1',domain,'Always prepared']),
     ...t.bonusCantrips.map(id=>[id,'Cantrip',domain,'Granted']),
     ...o.spells.map(id=>[id,'Cantrip',[o.subrace,a.origin].filter(Boolean).join(' '),'Innate'])
   ];
   return rows.length?sub('Separate grants',hint('These do not use your class picks.')+
     rows.map(([id,level,source,kind])=>hint([title(id),level,source,kind,
       PlayableSpells43.includes(id)?'':'Unavailable in this playtest'].filter(Boolean).join(' · '))).join(''),'grants'):'';
 }
 // A disabled option is never added to the spell picker. Only equipment
 // restrictions can open this route to the existing, actor-owned Gear form.
 let supplyTrip=null;
 function supplyRows(o){
   return o.fields.flatMap(f=>{
     if(f.group!=='Spells'||!f.count||f.locked)return [];
     return Object.entries(f.disabled||{}).filter(([spell,reason])=>
       reason!=='Unavailable'&&PlayableSpells43.includes(spell)&&Object.hasOwn(f.options,spell))
       .map(([spell,reason])=>({field:f.id,spell,reason,name:f.options[spell]}));
   });
 }
 function supplyList(rows){
   if(!rows.length)return '';
   return '<details class="cr-supplies" id="session-supplies"><summary>Spells that need gear · '+rows.length+'</summary>'+
     rows.map((row,i)=>'<button type="button" '+id('supply-'+i)+'><span><b>'+esc(row.name)+'</b>'+
       '<small>'+esc(row.reason)+'</small></span><span>Gear ›</span></button>').join('')+'</details>';
 }
 // These are suggestions, not an item catalog. The actual purchase row
 // alone supplies options and prices. A player may also shop manually.
 function supplySuggestions(a,spell){
   const owns=type=>a.inventory.some(i=>i.type===type&&i.quantity>0||
     i.contents?.some(j=>j.type===type&&j.quantity>0));
   const focus=[a.cls==='bard'?'flute':'wand','components'];
   switch(spell){
     case 'ceremony':return ['silver-25','vial','water'].filter(type=>!owns(type));
     case 'illusory-script':return ['lead-based-ink','pen',
       ...(!owns('paper')&&!owns('parchment')?['paper','parchment']:[])].filter(type=>!owns(type));
     case 'protection-from-evil-and-good':return ['holy-water'];
     case 'identify':return ['pearl-100'];
     case 'chromatic-orb':return ['diamond-50'];
     case 'jims-magic-missile':return owns('book')?[]:['book'];
     case 'grease':case 'tashas-caustic-brew':case 'silent-image':
     case 'comprehend-languages':case 'minor-illusion':case 'dancing-lights':return focus;
     default:return [];
   }
 }
 function supplyPanel(s,o,sheet){
   const {actor:a,gear:g}=sheet,{field,spell}=supplyTrip;
   const f=o.fields.find(r=>r.id===field);
   if(!f||!Object.hasOwn(f.options,spell)||f.disabled?.[spell]==='Unavailable'){
     supplyTrip=null;return '';
   }
   const reason=f.disabled?.[spell];
   const buy=o.fields.find(row=>row.id.startsWith('gear-buy-')&&s.value.picks[row.id]?.[0]==='none');
   const items=reason&&buy?supplySuggestions(a,spell).filter(id=>Object.hasOwn(buy.options,id)&&!buy.disabled?.[id]):[];
   const next=!reason?'Available to choose. Return to Spells to select it.':
     g.mode==='kit'?'Starting gold replaces your class and background gear. Change Starting gear below to shop.':
     items.length?'':'Check your balance and purchases below.';
   const price=type=>buy.options[type].replace(' for '+f.options[spell]+' ·',' ·').replace(/(\d+) (gp|sp|cp)\b/g,'$1\u00a0$2');
   return '<section id="session-supply-plan" tabindex="-1" class="cr-supplies" aria-label="Spell supplies">'+
     '<h2>'+esc(f.options[spell])+'</h2>'+
     (reason?hint(reason.replace(/^Buy /,'Requires ')+'.'):'')+
     (g.mode==='funds'?'<strong>'+esc(money(g.copper))+' left</strong>':'')+(next?hint(next):'')+
     items.map(type=>button('supply-buy-'+type,'Buy '+price(type),'ar-line')).join('')+
     button('supply-return','Back to spells',reason?'ar-line':'ar-main')+'</section>';
 }
 function returnToSpells(){
   const trip=supplyTrip;supplyTrip=null;
   const s=party[who];
   if(!trip||trip.owner!==s||s.tab!=='gear')return;
   s.tab='spells';
   const menu=spellMenus.get(s)?.get(trip.field);
   const rows=supplyRows(K.options(s.value)),at=rows.findIndex(r=>r.spell===trip.spell&&r.field===trip.field);
   if(at<0&&menu){menu.open=true;menu.filter='';menu.wanted=trip.spell}
   edit();
   if(at>=0&&el('supplies')){
     el('supplies').open=true;
     focus('supply-'+at,'center');return;
   }
   const browser=el('browse-'+trip.field);
   const row=Array.from(browser?.querySelectorAll('button[data-spell]')||[]).find(b=>b.dataset.spell===trip.spell);
   if(!row){focus('tab-spells');return}
   browser.open=true;
   row.focus({preventScroll:true});row.scrollIntoView({block:'center'});
 }
 function bindSupplies(s,d,o,rows){
   const currentForm=node=>node.isConnected&&screen==='sessionHero'&&party[who]===s&&current()===d;
   for(const [i,row] of rows.entries()){
     const node=el('supply-'+i);
     node.onclick=()=>{
       if(!currentForm(node))return;
       supplyTrip={owner:s,field:row.field,spell:row.spell};
       s.tab='gear';edit();focus('supply-plan','start');
     };
   }
   const panel=el('supply-plan');
   if(!panel)return;
   el('supply-return').onclick=event=>{event.stopPropagation();if(currentForm(panel))returnToSpells()};
   const buy=o.fields.find(row=>row.id.startsWith('gear-buy-')&&d.picks[row.id]?.[0]==='none');
   if(!buy)return;
   for(const node of panel.querySelectorAll('button[id^="session-supply-buy-"]')){
     const type=node.id.slice('session-supply-buy-'.length);
     node.onclick=event=>{
       event.stopPropagation();
       if(!currentForm(node)||!Object.hasOwn(buy.options,type)||buy.disabled?.[type])return;
       // A spell can require reserve coins. Never silently sacrifice another
       // selection to make a suggested purchase.
       try{
         const next=K.adjust({...d,picks:{...d.picks,[buy.id]:[type]}});
         if(next.picks[buy.id]?.[0]!==type||o.fields.some(f=>spellField(f)&&
            !K.sameRecord(d.picks[f.id],next.picks[f.id]))){
           error('This purchase would change another spell. Review your gear first.');return;
         }
       }catch{error('Review your gear before adding this item.');return}
       setChoice(buy,0,type);
       focus('supply-plan','start');
     };
   }
 }
 function houseEditor(){
   const s=party[who],d=s.value,o=K.options(d);
   const sheet=K.review({...d,name:'Traveler'},who);
   s.scoresOpen=false;
   const psi=d.cls==='mystic';
   if(s.tab!=='gear'||supplyTrip?.owner!==s)supplyTrip=null;
   const supplies=s.tab==='spells'&&!psi&&C.house43?supplyRows(o):[];
   if(!Object.hasOwn(tabs,s.tab)||s.tab==='scores')s.tab='build';
   const fields=o.fields.filter(f=>{
     if(psi&&f.group==='Class'){
       if(group(f)==='gear')return s.tab==='gear';
       if(f.id.startsWith('replacement-')||f.id.endsWith('-skills'))return s.tab==='skills';
       return s.tab==='class'||s.tab==='build';
     }
     return s.tab==='race'?f.group==='Origin':s.tab==='class'?f.group==='Class'&&group(f)==='skills':group(f)===s.tab;
   });
   const bonus=!psi&&racial?.field(d,sheet,creationRules());
   if(bonus&&['race','build'].includes(s.tab))fields.push(bonus);
   const browsers=[];
   const picks=fields.map(f=>{
     let prefix='';
     if(C.house43&&s.tab==='spells'&&f.group==='Spells'&&!f.locked&&f.count){
       const browser=browseSpells(s,d,sheet,f);
       browsers.push(browser);prefix=browser.html;
     }
     return prefix+choiceControls(f,d);
   }).join('');
   const race=field('origin','Race',o.origins,d.origin),cls=field('class','Class',K.classes,d.cls);
   const racialTraits=keyValue('Race traits',names(sheet.origin.traits.filter(v=>v!==sheet.origin.backgroundFeature)));
   let body='';
   if(s.tab==='build'){
     body=appearanceButton('model-build',who)+'<div class="cr-build">'+
       '<label class="cr-field cr-name"><span>Name</span><input type="text" id="session-name" maxlength="30" autocomplete="off" value="'+esc(d.name)+'"></label>'+
       race+cls+
       field('background','Background',o.backgrounds,d.background)+'</div>'+
       '<button type="button" class="cr-ability" '+action('abilities')+'><span class="cr-spread"><strong>Ability scores</strong><span>Adjust ›</span></span>'+
       scores(sheet.actor.scores)+'</button>'+picks+'<dl>'+racialTraits+
       keyValue('Background',sheet.origin.backgroundFeature)+'</dl>';
   }else if(s.tab==='race')body=race+picks+'<dl>'+racialTraits+'</dl>';
   else if(s.tab==='class')body=cls+classHint(d.cls)+picks+'<dl>'+keyValue('Class features',classTraits(sheet.training))+'</dl>';
   else if(s.tab==='skills')body=picks+trainingOf(sheet);
   else if(psi&&s.tab==='spells')body=mysticDetails(d,o,s.tab);
   else if(s.tab==='spells'){
     const limited=fields.some(f=>spellField(f)&&Object.keys(f.options).some(id=>!PlayableSpells43.includes(id)));
     const spells=(C.house43?spellGrants(sheet):'')+spellsOf(sheet);
     body=!picks&&!spells?hint('This character has no spells at level 1.'):
       (C.house43?hint('Some spells need special gear or a valid target.'):
       limited?hint('You can learn “book only” spells, but can’t cast them in this preview.'):'')+supplyList(supplies)+picks+spells;
   }
   else if(s.tab==='gear')body='<div id="session-gear" tabindex="-1">'+(supplyTrip?supplyPanel(s,o,sheet):'')+equipment(sheet,true)+
     (C.house43&&d.cls==='paladin'?hint('For Bless Water at level 2, use starting gold to buy powdered silver (25 gp), a vial and a full waterskin. Keep a hand free. This rite costs a spell slot.'):'')+
     (sheet.gear.mode==='funds'?button('roll-funds','Roll starting gold','ar-line'):'')+picks+'</div>';
   else if(s.tab==='story')body=hint('Optional. Add only what you want in this character’s story.')+picks;
   if(psi&&['build','class'].includes(s.tab))body+=mysticDetails(d,o,s.tab);
   const caption=label('Level 1 · '+o.origins[d.origin]+' '+K.classes[d.cls]+(psi?' · '+(creationRules().triplePsi?12:4)+' psi':''));
   editorPanel(s.tab,'<div class="cr-content">'+caption+vitals(sheet.profile)+
     notices(s)+(s.tab==='build'?classHint(d.cls):'')+body+button('optional-rules','Optional rules','ar-line')+
     '</div>'+foot(button('preview','Review party','ar-main'),true));
   const input=el('name');
   if(input)input.oninput=()=>{
     d.name=input.value;party.named[who]=true;
     el('member-'+who).textContent=d.name.trim()||'Unnamed';el('error').textContent='';input.removeAttribute('aria-invalid');
   };
   assign('class',changeClass);
   for(const k of ['origin','background'])assign(k,v=>changed(k,{[k]:v}));
   addControls(fields);
   for(const browser of browsers)browser.bind();
   if(supplies.length||supplyTrip)bindSupplies(s,d,o,supplies);
 }
 function edit(){
   if(expanded()){houseEditor();return}
   const d=current(),o=K.options(d);
   const choices=entries(o),trained=K.training(d.background);
   const blocked=cls=>cls==='wizard'&&wizardBlocked(party,who);
   const currentPlan=K.abilityPlan(d.ability);
   const groups=choices.map(([key,base,name,count,dict])=>{
     const help=key==='prepared'?'Choose '+count+' spells. Book-only spells have no combat action.':
       key==='expertise'?'Double your proficiency bonus for these choices.':
       (trained.length?'Your background provides '+trained.join(' and ')+'. ':'')+'Choose '+count+' class skills.';
     const options=key==='prepared'?Object.fromEntries(Object.entries(dict).map(([k,v])=>[k,spellLabel(k,v)])):dict;
     return sub(({skills:'Skills',expertise:'Expertise',prepared:'Prepared spells'})[key],
       hint(help)+grid(Array.from({length:count},(_,i)=>field(base+i,name+' '+(i+1),options,d[key][i])).join('')),
       key,d[key].length+' / '+count);
   }).join('');
   const editStats='<button type="button" class="cr-ability" '+action('abilities')+'>'+
     '<span class="cr-spread"><strong>Ability scores</strong><span>Adjust ›</span></span>'+
     scores(currentPlan.scores)+small(methods[d.ability.method]+' · Includes ancestry bonuses')+'</button>';
   const originField=o.origins&&Object.keys(o.origins).length>1?field('origin','Race',o.origins,d.origin):
     '<div class="cr-fact"><span>Race</span><strong>'+esc(d.origin)+'</strong></div>';
   const heading=who==='hero'?'Your hero':'Companion';
   const gear=Object.keys(o.kits).length===1?
     '<div class="cr-fact"><span>Equipment</span><strong>'+esc(o.kits[d.kit])+'</strong></div>':
     field('kit','Equipment',o.kits,d.kit);
   // Keep the mechanical preview available while the name field is incomplete.
   const stats=profile({...d,name:K.defaults(d.cls).name},who);
   const links=[['name','Build'],['abilities','Scores'],['skill0','Skills']];
   if(o.prepareCount)links.push(['spell0','Spells']);
   links.push(['gear','Gear']);
   const content=members()+sections(links)+appearanceButton('model-build',who)+
     '<div class="cr-build">'+
     '<label class="cr-field cr-name"><span>Name</span><input type="text" id="session-name" maxlength="30" autocomplete="off" spellcheck="false" value="'+esc(d.name)+'"></label>'+
     originField+field('class','Class',K.classes,d.cls,blocked)+
     (blocked('wizard')?hint('Your party can include one wizard.'):'')+
     field('background','Background',o.backgrounds,d.background)+field('language','Extra language',o.languages,d.language)+'</div>'+
     '<div class="cr-notice" id="session-notice" role="status"></div>'+editStats+
     groups+'<section class="cr-gear" id="session-gear" tabindex="-1"><h2>Starting gear</h2>'+gear+
       hint(stats.actor.inventory.map(item=>item.name).join(' · '))+speed(stats.actor,stats.p)+'</section>'+
     foot(button('preview','Review party','ar-main'),true);
   showPanel('sessionHero',heading,content,()=>origin==='review'?review():list());
   const input=el('name');
   input.oninput=()=>{
     d.name=input.value;party.named[who]=true;
     el('member-'+who).textContent=d.name.trim()||'Unnamed';
     input.removeAttribute('aria-invalid');el('error').textContent='';
   };
   assign('class',changeClass);
   for(const k of ['background','language','kit','origin'])assign(k,v=>changed(k,{[k]:v}));
   for(const [key,base,,count] of choices)
     for(let i=0;i<count;i++)assign(base+i,v=>swap(key,i,v,base+i));
 }
 function changeMethod(method){
   const s=party[who];
   if(!s.methods.has(method)&&method!=='roll'){
     const standard=K.defaults(s.value.cls).ability;
     const base=method==='standard'?standard.base:method==='point'?Object.fromEntries(keys.map(k=>[k,8])):s.value.ability.base;
     s.methods.set(method,{method,base:clone(base),rolls:[]});
   }
   s.method=method;
   preserve(abilities,'method');
 }
 function dice(plan){
   if(!plan)return button('roll','Roll ability scores','ar-main');
   return '<details class="cr-rolls"><summary>Six rolls</summary><ol>'+plan.rolls.map(row=>{
     const drop=row.indexOf(Math.min(...row));
     return '<li>'+row.map((d,i)=>i===drop?'<s aria-label="Dropped '+esc(d)+'">'+esc(d)+'</s>':'<span>'+esc(d)+'</span>').join('')+
       '<strong>'+esc(row.reduce((a,b)=>a+b,0)-row[drop])+'</strong></li>';
   }).join('')+'</ol></details>';
 }
 function shift(plan,key,step){
   const base={...plan.base,[key]:plan.base[key]+step};
   const candidate={...plan,base};
   try{K.abilityPlan(candidate,current());return candidate}catch{return null}
 }
 const invalidBase=plan=>keys.find(k=>!Number.isInteger(plan.base[k])||plan.base[k]<3||plan.base[k]>18);
 function abilities(opener='tab-scores'){
   const s=party[who],method=s.method,plan=s.methods.get(method);
   if(screen!=='sessionAbilities'){scoreCaller=screen;s.scoreOpener=opener}
   const buy=method==='point',manual=method==='manual',rolled=method==='roll';
   const help={standard:'Assign each number once. Changing one score swaps the two values.',
     point:'Spend up to 27 points. Raising a score above 13 costs two points per step.',
     roll:'Roll four dice for each score and drop the lowest die. Swap the results to assign them.',
     manual:'Enter six base scores from 3 to 18.'};
   const caption=label(roles[who]+' · '+K.classes[s.value.cls]);
   const methodPicker=field('method','Score method',methods,method)+hint(help[method]);
   const rows=plan?keys.map(k=>{
     let input;
     if(manual){
       input='<input type="number" inputmode="numeric" min="3" max="18" step="1" '+id('base-'+k)+' value="'+esc(plan.base[k])+'">';
     }else if(buy){
       const adjust=(key,word,glyph)=>'<button type="button" '+id(key+'-'+k)+
         ' aria-label="'+word+' '+abilityNames[k]+'">'+glyph+'</button>';
       input='<div class="cr-step">'+adjust('less','Decrease','−')+'<strong '+id('base-'+k)+'></strong>'+
         adjust('more','Increase','+')+'</div>';
     }else{
       const values=Array.from(new Set(Object.values(plan.base))).sort((a,b)=>b-a);
       input='<select '+id('base-'+k)+'>'+values.map(v=>'<option'+(plan.base[k]===v?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
     }
     return '<div class="cr-score">'+(buy?'<span>':'<label for="session-base-'+k+'">')+
       '<abbr title="'+abilityNames[k]+'">'+k.toUpperCase()+'</abbr>'+(buy?'</span>':'</label>')+
       input+'<output '+id('bonus-'+k)+'></output><output '+id('final-'+k)+'></output><output '+id('mod-'+k)+'></output></div>';
   }).join(''):'';
   let body=caption+methodPicker;
   if(rolled)body+=dice(plan);
   if(plan){
     body+=(buy?'<div class="cr-points" role="status" id="session-remaining"></div>':'')+
       '<div class="cr-scores'+(buy?' cr-buy':'')+'"><div class="cr-score cr-head"><span>Ability</span><span>Base</span><span>Race</span><span>Total</span><span>Mod</span></div>'+rows+'</div>';
   }
   const done=plan?foot(button('done','Done','ar-main')):'';
   if(expanded())editorPanel('scores','<div class="cr-content">'+body+'</div>'+done);
   else showPanel('sessionAbilities','Ability scores',body+done,()=>savePlan(true));
   assign('method',changeMethod);
   if(!plan)return;
   function update(){
     let details;
     try{details=K.abilityPlan(plan,s.value)}catch{}
     if(buy)el('remaining').textContent=details.remaining+' of 27 points left';
     for(const k of keys){
       const value=details?.scores[k];
       el('bonus-'+k).textContent=value===undefined?'–':signed(value-plan.base[k]);
       el('final-'+k).textContent=value??'–';
       el('mod-'+k).textContent=value===undefined?'–':signed(Math.floor((value-10)/2));
       if(buy){
         el('base-'+k).textContent=plan.base[k];
         el('less-'+k).disabled=!shift(plan,k,-1);
         el('more-'+k).disabled=!shift(plan,k,1);
       }else el('base-'+k).setAttribute('aria-label',abilityNames[k]+' base score');
     }
   }
   for(const k of keys){
     if(manual){
       const input=el('base-'+k);
       input.oninput=()=>{
         plan.base[k]=input.value===''?'':Number(input.value);
         input.removeAttribute('aria-invalid');el('error').textContent='';update();
       };
     }else if(buy){
       for(const [name,step] of [['less',-1],['more',1]]){
         el(name+'-'+k).onclick=()=>{
           const candidate=shift(plan,k,step);
           if(candidate){plan.base=candidate.base;update()}
         };
       }
     }else{
       assign('base-'+k,value=>{
         const x=keys.find(stat=>plan.base[stat]===Number(value));
         if(x&&x!==k){
           [plan.base[k],plan.base[x]]=[plan.base[x],plan.base[k]];
           el('base-'+x).value=String(plan.base[x]);
           update();
         }
       });
     }
   }
   update();
 }
 function savePlan(back,next){
   const s=party[who],plan=s.methods.get(s.method);
   const finish=()=>{
     if(next){next();return}
     if(scoreCaller==='sessionReview'){review();if(!back)focus('revise-'+who+'-scores');return}
     edit();
     if(expanded())focus(s.scoreOpener);
     else if(!back)focus('abilities');
   };
   if(!plan){s.method=s.unfinished?'manual':s.value.ability.method;finish();return}
   let input,adjusted;
   try{
     K.abilityPlan(plan,s.value);
     input={...clone(s.value),ability:clone(plan)};
     adjusted=K.adjust(input);
     s.value=adjusted;s.unfinished=false;
     if(expanded())noteChanges(s,input);
   }catch(e){
     if(back){
       s.unfinished=true;finish();
       if(screen==='sessionHero'&&party[who]===s){
         const text='Finish the ability scores before reviewing your party.';
         if(expanded())el('error').textContent=text;
         else error(text,'abilities');
       }
     }else{
       const key=invalidBase(plan);
       error(key?'Enter a base score from 3 to 18 for '+abilityNames[key]+'.':message(e),key?'base-'+key:'method');
     }
     return;
   }
   finish();
   if(!expanded()&&input.prepared.length!==adjusted.prepared.length)status('Your new scores allow '+adjusted.prepared.length+' prepared spells. Review your selection.');
 }
 function partyData(){
   const draft=k=>{
     const s=party[k],d=s.value;
     if(s.unfinished)throw Error('Finish the ability scores for your '+roles[k].toLowerCase()+'.');
     if(Object.keys(s.invalidNotes).length)throw Error('Check the notes for your '+roles[k].toLowerCase()+'.');
     return {...clone(d),name:d.name.trim()};
   };
   return K.party(draft('hero'),draft('ally'),creationRules());
 }
 function problem(role){
   const s=party[role],d=s.value;
   if(!d.name.trim()||!plain(d.name,30))return ['name','Enter a name of 1–30 plain characters.'];
   if(d.name.trim().normalize().toLowerCase()===party[peer(role)].value.name.trim().normalize().toLowerCase())
     return ['name','Give your adventurers different names.'];
   if(s.unfinished)return ['abilities','Finish the ability scores.'];
   const first=Object.keys(s.invalidNotes)[0];
   if(first)return [pickKey(first),'Use plain text for '+title(first.slice(5))+'.'];
   if(expanded()){
     try{
       const sheet=K.review({...d,name:d.name.trim()},role);
       if((DMConnect.ruleEffects===true?CarryWeight.creation(sheet,creationRules()).over:sheet.gear.overCapacity))return [pickKey('gear-mode'),'Reduce carried weight or raise Strength.'];
     }catch(e){
       const f=K.options(d).fields.find(f=>message(e).includes(f.label));
       return [f?pickKey(f.id):'class',message(e)];
     }
   }
 }
 function houseCard(k){
   const d=party[k].value;
   const {actor:a,profile:p,origin:o,training:t,gear:g}=K.review({...d,name:'Traveler'},k);
   const o2=K.options(d);
   const note=f=>f.type==='text'?d.picks[f.id][0]:f.options[d.picks[f.id][0]];
   const notes=o2.fields.filter(f=>f.group==='Story'&&d.picks[f.id][0]);
   const modifiers=(items,table)=>items.map(key=>key+' '+signed(table[key])).join(' · ');
   return vitals(p)+scores(a.scores)+
     '<nav class="cr-nav" aria-label="Edit '+roles[k].toLowerCase()+'">'+Object.entries(tabs).map(([key,text])=>
       button('revise-'+k+'-'+key,text,'cr-link')).join('')+'</nav>'+
     '<dl>'+keyValue('Subrace',o.subrace)+keyValue('Subclass',t.subclass?title(t.subclass):'')+
     (a.racialAward?keyValue(...racial.summary(a.racialAward)):'')+
     keyValue('Background',o2.backgrounds[d.background])+keyValue('Feature',p.backgroundFeature)+
     keyValue('Proficiency',signed(p.proficiency))+keyValue('Saving throws',keys.map(key=>key.toUpperCase()+' '+signed(p.saves[key])).join(' · '))+
     keyValue('Skills',modifiers(p.trained,p.skills))+keyValue('Expertise',expertise(p))+
     keyValue('Tools',p.toolNames.join(' · '))+keyValue('Languages',names(p.languages))+
     keyValue('Traits',names(o.traits.filter(v=>v!==o.backgroundFeature)))+keyValue('Class features',classTraits(t))+
     (d.cls==='mystic'?keyValue('Psionics',MysticBuilder.talentName(d.picks)+' · '+MysticBuilder.names(d.picks)):'')+
     keyValue('Resources',Object.entries(t.resources).map(([k,v])=>title(k)+' × '+v.max).join(' · '))+
     notes.map(f=>keyValue(f.label,note(f))).join('')+'</dl>'+
     spellsOf({actor:a,training:t,profile:p})+equipment({actor:a,profile:p,gear:g,origin:o});
 }
 function card(k){
   const s=party[k],d=s.value;
   const editButton=button('edit-'+k,'Edit '+roles[k].toLowerCase(),'ar-line cr-edit');
   let details='';
   if(expanded())details=houseCard(k);
   else try{
     if(s.unfinished)throw Error('Finish the ability scores.');
     const {actor,p}=profile({...d,name:d.name.trim()},k),o=K.options(d);
     const skillNames=p.trained.map(t=>t+' '+signed(p.skills[t]));
     const known=id=>o.spells[id]||title(id);
     const spells=d.prepared.map(key=>spellLabel(key,known(key)));
     const cantrips=p.prepared.filter(id=>!d.prepared.includes(id)).map(known);
     details='<div class="cr-vitals"><span>'+esc(actor.hp)+' HP</span><span>AC '+esc(p.ac)+'</span>'+
       '<span>Proficiency '+signed(p.proficiency)+'</span></div>'+speed(actor,p)+scores(actor.scores)+
       '<dl>'+keyValue('Background',o.backgrounds[d.background])+keyValue('Languages',p.languages.join(' · '))+
       keyValue('Equipment',actor.inventory.map(item=>item.name).join(' · '))+
       keyValue('Saving throws',p.saveProficiencies.map(x=>x.toUpperCase()+' '+signed(p.saves[x])).join(' · '))+
       keyValue('Skills',skillNames.join(' · '))+
       keyValue('Expertise',d.expertise.map(x=>o.expertise[x]).join(' · '))+
       keyValue('Cantrips',cantrips.join(' · '))+keyValue('Prepared',spells.join(' · '))+'</dl>';
   }catch(e){details=hint(message(e))}
   const issue=problem(k);
   const correction=issue?button('fix-'+k,issue[1]+' Fix ›','cr-fix'):'';
   return '<section class="cr-review" '+id('sheet-'+k)+'><div class="cr-person">'+crest(d.cls)+
     '<div class="cr-role">'+label(roles[k])+'<h2>'+esc(d.name.trim()||'Unnamed')+'</h2>'+
     small([d.origin,K.classes[d.cls]].join(' · '))+'</div>'+editButton+'</div>'+correction+details+
     appearanceButton('model-'+k,k)+'</section>';
 }
 function review(notice=''){
   let invalid='';
   try{partyData()}catch(e){invalid=message(e)}
   const linked=!!DMConnect.playable?.()&&ready();
   const launch=linked?button('start','Start campaign','ar-main'):
     DMConnect.available?button('pair',DMConnect.status?'Reconnect desktop':'Link desktop','ar-main'):'';
   const text=linked?'Your campaign saves on this device. Changes sync in the background.':DMConnect.available?
     'Link your desktop to save your party and start playing.':'Party preview only. Start a campaign in the Android app.';
   showPanel('sessionReview','Your party',label(adventure.title+' · Level 1 · Two adventurers')+
     (!ready()?hint('The adventure needs its game content before play. Save this draft to return later.'):'')+
     card('hero')+card('ally')+button('optional-rules','Optional rules','ar-line')+(!invalid?(DMConnect.status?
       '<p id="session-connection" role="status">'+esc(DMConnect.status())+'</p>':hint(text)):'')+foot(invalid?'':launch,true),()=>{
       who=last;origin='new';edit();focus('preview');
     });
   if(portraits){
     const owner=party,local=portraits.work(owner,current().creator);
     for(const k of ['hero','ally'])portraits.bind(ui,el('model-'+k),local,k,owner[k].value.name,()=>{
       if(owner===party)review();
     });
   }
   if(invalid||notice)error(invalid||notice);
 }
 function submission(){
   if(screen!=='sessionReview'||!party)return null;
   try{return partyData()}catch(e){error(message(e));return null}
 }
 function preview(){
   const d=current();
   try{
     if(party[who].unfinished&&!expanded()){error('Finish your ability scores.','abilities');return}
     const v={...d,name:d.name.trim()};
     if(!expanded())profile(v,who);
     party[who].value=v;last=who;review();
   }catch(e){error(message(e),'name')}
 }
 function compareFile(){
   const reader=typeof BuildImportSource==='undefined'?null:BuildImportSource;
   const seat=who,owner=party[seat],original=Area.canonical(owner.value),back=()=>{
     files.cancel();
     if(owner!==party?.[seat]||seat!==who)return;
     edit();focus('check-build');
   };
   const display=(result,waiting=false)=>{
     const rows=(result?.rows||[]).map(r=>keyValue(r.field,r.state+' · '+r.reason)).join('');
     const proposed=result?.canApply===true;
     const choices=proposed?result.agreements.map((text,i)=>button('accept-build-'+i,text,'ar-line')).join(''):'';
     showPanel('sessionBuildFile',proposed?'Review import':'Import or compare',
       label(roles[seat])+
       hint(result?.message||'Choose a local JSON file. Import a level 1 Human Fighter (Soldier) or Wizard (Acolyte) from Brainstorm Club 2014, schema 2. Other formats are comparison only or unsupported.')+
       (rows?'<dl>'+rows+'</dl>':'')+
       (proposed?hint('Applying replaces the unsaved choices and notes for '+roles[seat]+' only. Your saved draft stays unchanged. You can edit these choices before saving.')+
         choices+'<div id="session-error" role="alert" tabindex="-1"></div>'+
         button('apply-build','Apply to '+roles[seat].toLowerCase(),'ar-main'):hint('Your edits and saved draft stay unchanged.'))+
       (waiting?hint('Waiting for file selection…'):button('pick-build',result?'Check another file':'Choose JSON file','ar-main'))+
       button('close-build','Back to character','ar-line'),back);
     el('close-build').onclick=back;
     if(proposed){
       const apply=el('apply-build'),checks=result.agreements.map((_,i)=>el('accept-build-'+i));
       const ready=()=>checks.length>0&&checks.every(e=>e.getAttribute('aria-pressed')==='true');
       apply.disabled=true;
       for(const e of checks){
         const title=e.textContent;
         const set=accepted=>{
           e.setAttribute('aria-pressed',String(accepted));
           e.textContent=(accepted?'✓ Accepted · ':'Accept · ')+title;
           apply.disabled=!ready();
         };
         set(false);e.onclick=()=>set(e.getAttribute('aria-pressed')!=='true');
       }
       apply.onclick=()=>{
         if(!apply.isConnected||!ready()||owner!==party?.[seat]||seat!==who||screen!=='sessionBuildFile')return;
         const d=result.draft,other=party[peer(seat)];
         try{
           Area.valid(Area.canonical(owner.value)===original&&!other.unfinished&&!Object.keys(other.invalidNotes).length);
           Area.valid(Area.canonical(d)===Area.canonical(K.adjust(d)));
           const pair=seat==='hero'?[d,other.value]:[other.value,d];
           K.party(...pair,creationRules());
         }catch{error('Check both characters and give them different names before applying.');return}
         party[seat]=slot(d);
         party.cache[seat].clear();
         party.named[seat]=true;
         if(seat==='ally')party.allyEdited=true;
         edit();focus('name');
       };
     }
     if(!waiting)el('pick-build').onclick=()=>{
       if(owner!==party?.[seat]||seat!==who||screen!=='sessionBuildFile')return;
       let sheet;
       try{sheet=K.review(current(),seat)}catch{
         display({message:'Finish the current character choices before comparing.'});return;
       }
       display(null,true);
       if(!files.pick(sheet,result=>{
         if(screen==='sessionBuildFile'&&owner===party?.[seat]&&seat===who)display(result);
       },reader?(raw,fallback)=>reader.read(raw,K,seat,fallback):undefined))
         display({message:'The file picker is unavailable. Close any other picker and try again.'});
     };
   };
   display(null);
 }
 function act(key){
   if(!screen)return false;
   if(key==='check-build'&&screen==='sessionHero'&&party?.[who]?.tab==='build'&&files?.available()){
     compareFile();return true;
   }
   if(screen==='sessionBuildFile')return true;
   if(key==='optional-rules'&&['sessionNew','sessionHero','sessionReview'].includes(screen)){
     rememberPanel();
     const previous=screen;
     const back=()=>{
       if(previous==='sessionNew')list();
       else if(previous==='sessionReview')review();
       else edit();
       focus('optional-rules');
     };
     editOptionalRules(optionalRules,value=>{optionalRules=value;removeDisabledFeats();back()},back);
     return true;
   }
   const modelBuild=screen==='sessionHero'&&key==='model-build';
   if(looks&&(modelBuild||screen==='sessionReview'&&(key==='model-hero'||key==='model-ally'))&&el(key)){
     const k=modelBuild?who:key.slice(6),owner=party,d=owner[k].value;
     const top=el(key).closest('.cr-panel,.ar-page').scrollTop;
     rememberPanel();
     const gear=typeof HeroEquipment==='undefined'?[]:HeroEquipment.inventory(
       expanded()?K.review({...d,name:'Traveler'},k).gear.inventory:K.actor({...d,name:'Traveler'},k).inventory);
     looks.picker(ui,{cls:d.cls,name:d.name.trim()||roles[k],pick:owner.models?.[k],gear,
       apply:value=>{
         if(owner!==party||d!==party[k].value)return false;
         owner.models={...owner.models,[k]:value};
       },back:()=>{
         if(owner!==party)return;
         if(modelBuild)edit();else review();
         const opener=el(key);
         if(opener){
           opener.closest('.cr-panel,.ar-page').scrollTop=top;
           opener.focus({preventScroll:true});
         }
       }});
     return true;
   }
   if(key==='resume-draft'&&screen==='sessionNew'){restoreParty();return true}
   if(key==='save-draft'&&['sessionHero','sessionReview'].includes(screen)){saveParty();return true}
   if(key==='replace-draft'&&screen==='sessionReplace'&&commitSave){commitSave();return true}
   if(screen==='sessionNew'&&((key==='draft'&&saved)||Object.hasOwn(K.classes,key))){
     chooseClass(key);return true;
   }
   if(screen==='sessionHero'||screen==='sessionAbilities'&&expanded()){
     const scores=screen==='sessionAbilities';
     if(key==='switch-hero'||key==='switch-ally'){
       const role=key.slice(7);
       if(role!==who&&scores)savePlan(true,()=>{party[who].scoresOpen=true;switchRole(role)});
       else switchRole(role);
       return true;
     }
     if(expanded()&&key.startsWith('tab-')){
       const tab=key.slice(4);
       if(!Object.hasOwn(tabs,tab))return false;
       if(tab===(scores?'scores':party[who].tab))return true;
       const open=()=>{
         if(tab==='scores')abilities();
         else{party[who].tab=tab;edit()}
         focus(key);
       };
       if(scores)savePlan(true,open);else open();
       return true;
     }
   }
   if(screen==='sessionHero'){
     if(key==='preview'){preview();return true}
     if(expanded()&&key.startsWith('check-')){jumpTo(key.slice(6));return true}
     if(expanded()&&key==='roll-funds'){
       const d=current();changed(key,{picks:{...d.picks,...K.rollFunds(d.cls)}});return true;
     }
     if(key.startsWith('jump-')&&key!=='jump-abilities'){focus(key.slice(5),'center');return true}
     if(key==='jump-abilities'){abilities();return true}
     if(key==='abilities'){abilities('abilities');return true}
   }
   if(screen==='sessionReview'&&(key==='edit-hero'||key==='edit-ally')){
     who=key.slice(5);
     if(who==='ally')party.allyEdited=true;
     origin='review';edit();return true;
   }
   if(screen==='sessionReview'&&(key.startsWith('fix-')||key.startsWith('revise-'))){
     const [action,role,tab]=key.split('-');
     if(!Object.hasOwn(roles,role))return false;
     who=role;origin='review';
     if(role==='ally')party.allyEdited=true;
     if(action==='fix'){
       const field=problem(role)?.[0]||'name';
       if(field==='abilities'){
         abilities();
         const key=invalidBase(party[who].methods.get('manual'));
         if(key)error('Enter a base score from 3 to 18 for '+abilityNames[key]+'.','base-'+key);
       }else jumpTo(field);
     }else if(tab==='scores')abilities();
     else{party[who].tab=tab;edit();focus('tab-'+tab)}
     return true;
   }
   if(screen==='sessionAbilities'){
     const s=party[who];
     if(key==='done'){savePlan(false);return true}
     if(key==='roll'&&s.method==='roll'&&!s.methods.has('roll')){
       s.methods.set('roll',clone(K.rollAbilities()));abilities();return true;
     }
   }
   return false;
 }
 return {open,act,review,submission,appearance,campaign,ready,savePortraits:id=>!portraits||portraits.launch(party,id),clear,journalSpell,optionalRules:()=>OptionalRules.normalize(optionalRules)};
}
