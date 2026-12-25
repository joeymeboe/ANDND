'use strict';
// Authoring only. Emit ordinary creator and growth UI changes at named anchors.
module.exports=add=>{
  const c='game/creator-ui.js',g='game/growth-ui.js';
  add(c,' const traits={',` const traits={
   mystic:['Spend psi to protect, heal or attack','M2 16Q16 -3 30 16Q16 35 2 16Z M10 16a6 6 0 1 0 12 0a6 6 0 1 0 -12 0 M16 12v8m-4-4h8'],`);
  add(c,'   if(party.named[role])next.value.name=old.value.name;',`   if(party.named[role])next.value.name=old.value.name;
   if(expanded()&&(cls==='mystic'||old.value.cls==='mystic')){
     if(!party.named[role]&&cls==='mystic'&&next.value.name===party[peer(role)].value.name)
       next.value.name='Echo';
     next.tab=old.tab==='class'?'class':'build';
     party[role]=next;
     return;
   }`);
  add(c,"   screen=tab==='scores'?'sessionAbilities':'sessionHero';",
    "   screen=tab==='scores'&&current().cls!=='mystic'?'sessionAbilities':'sessionHero';");
  add(c," function abilities(opener='tab-scores'){",` function abilities(opener='tab-scores'){
   if(current().cls==='mystic'){party[who].tab='scores';edit();return}`);
  add(c,' function houseEditor(){',` function mysticEditor(s,d,o,sheet){
   const tab=Object.hasOwn(tabs,s.tab)?s.tab:'build';
   const cls=field('class','Class',K.classes,d.cls);
   const summary=hint('Energy Beam costs no psi. '+MysticBuilder.names(d.picks)+'.');
   const fixed=hint('This starter uses a fixed Human Hermit build. Switching classes keeps your previous build for this editing session.');
   const controls=o.fields.map(f=>choiceControls(f,d)).join('');
   const order=d.picks['mystic-order'][0];
   const help={avatar:'Includes Exaltation and Soothing Presence.',
     faceless:'Choose a bonus discipline. Glamour forms are unavailable.',
     blade:'Includes martial training. Arsenal styles and techniques are unavailable.'}[order];
   let body;
   if(tab==='build'||tab==='class'){
     const name=tab==='build'?'<label class="cr-field"><span>Name</span><input type="text" id="session-name" maxlength="30" autocomplete="off" value="'+esc(d.name)+'"></label>':'';
     body=grid(name+cls+controls)+hint(help)+summary+fixed;
   }else if(tab==='gear')body=equipment(sheet,true);
   else if(tab==='scores')body=scores(sheet.actor.scores)+fixed;
   else if(tab==='skills')body=trainingOf(sheet);
   else if(tab==='race')body=hint('Human · Standard ability scores')+fixed;
   else if(tab==='story')body=hint('Hermit · '+sheet.origin.backgroundFeature)+fixed;
   else body=summary+hint('Choose disciplines under Class. Powers appear when the target, range and psi cost allow them. Tactical board casting is unavailable.');
   editorPanel(tab,'<div class="cr-content">'+label('Level 1 · Mystic · 4 psi')+vitals(sheet.profile)+body+
     button('optional-rules','Optional rules','ar-line')+'</div>'+foot(button('preview','Review party','ar-main'),true));
   const name=el('name');
   if(name)name.oninput=()=>{
     d.name=name.value;party.named[who]=true;el('member-'+who).textContent=d.name.trim()||'Unnamed';
   };
   assign('class',changeClass);
   addControls(o.fields);
 }
 function houseEditor(){`);
  add(c,"   if(!Object.hasOwn(tabs,s.tab)||s.tab==='scores')s.tab='build';",`   if(d.cls==='mystic')return mysticEditor(s,d,o,sheet);
   if(!Object.hasOwn(tabs,s.tab)||s.tab==='scores')s.tab='build';`);
  add(c,"     keyValue('Resources',Object.entries(t.resources)",`     (d.cls==='mystic'?keyValue('Psionics','Energy Beam · '+MysticBuilder.names(d.picks)):'')+
     keyValue('Resources',Object.entries(t.resources)`);
  add(g,' function guidance(e){',` function guidance(e){
   if(e.actor.cls==='mystic')return e.level===2?
     'Mystical Recovery can use your bonus action to restore HP after an eligible psi cost. Spent psi stays spent.':
     'Choose one new discipline. Mind Thrust is available only against a foe with a verified Intelligence save.';`);
  add(g,"   const cards=a.cls==='tarocchi'?",`   const psi=a.cls==='mystic'?row('Psi limit',p.mystic.limit+' per power')+
     row('New psionics',e.level===2?'Mystical Recovery':'Mind Thrust · requires an Intelligence save'):'';
   const cards=a.cls==='tarocchi'?`);
  add(g,"row('Class resources',resources)+cards","row('Class resources',resources)+psi+cards");
};
