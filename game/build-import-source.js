// Brainstorm Club schema 2, dnd5e only. See N50 for the exact public exporter
// pin. Project into the current creator, never hydrate a sheet from a file.
const BuildImportSource=(()=>{
 'use strict';
 const A=typeof Area==='undefined'?require('./area.js'):Area;
 const keys=['str','dex','con','int','wis','cha'];
 const fields='id variant name playerName race subrace feat className subclass level background alignment experiencePoints abilityScores racialBonuses skillProficiencies skillExpertise savingThrowProficiencies languages proficienciesOther weapons armor shield equipment coins personalityTraits ideals bonds flaws featuresTraits backstory age height weight eyes hair skin allies treasure spellcastingClass spellcastingAbility cantrips spellsKnown spellsPrepared hitDie maxHp currentHp tempHp speed brawlingMoves misdeeds size whacksLevel mark markSpirit virtue sin humanity sessionNotes classes spellsKnownLimit hpManual armorClassOverride armorId featureEntries schemaVersion';
 const check=v=>{if(!v)throw Error('Incompatible build')};
 const slug=s=>s.toLowerCase().replaceAll(' ','-');
 const list=(a,max)=>Array.isArray(a)&&a.length<=max&&a.every(v=>typeof v==='string'&&/^[a-z0-9-]{1,60}$/.test(v))&&new Set(a).size===a.length;
 const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&b.every(x=>a.includes(x));
 const cantripIds=new Set('acid-splash blade-ward chill-touch dancing-lights fire-bolt light mage-hand mending message minor-illusion poison-spray prestidigitation ray-of-frost shocking-grasp true-strike'.split(' '));
 const levelOneIds=new Set('alarm burning-hands charm-person color-spray comprehend-languages detect-magic disguise-self expeditious-retreat false-life feather-fall floating-disk fog-cloud grease hideous-laughter identify illusory-script jump longstrider mage-armor magic-missile protection-from-evil-and-good shield silent-image sleep thunderwave unseen-servant'.split(' '));
 const deny=message=>({canApply:false,rows:[],message});
 function validate(d){
   A.keys(d,fields);
   check(d.variant==='dnd5e'&&d.schemaVersion===2&&typeof d.id==='string'&&
     /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(d.id)&&
     d.level===1&&d.race==='human'&&d.subrace===''&&d.feat===''&&d.subclass===''&&
     list(d.classes,0)&&list(d.skillExpertise,0)&&list(d.spellsPrepared,0)&&d.spellsKnownLimit===0);
   check(typeof d.name==='string'&&/^[\p{L}][\p{L}\p{M} ’'-]{0,29}$/u.test(d.name)&&d.name===d.name.trim());
   const mage=d.className==='wizard';
   check(mage||d.className==='fighter');
   check(d.background===(mage?'acolyte':'soldier')&&d.hitDie===(mage?6:10)&&
     d.spellcastingClass===(mage?'wizard':'')&&d.spellcastingAbility===(mage?'int':'')&&
     same(d.savingThrowProficiencies,mage?['int','wis']:['str','con']));
   const traits=mage?['spellcasting-wizard','arcane-recovery']:['fighting-style-fighter','second-wind'];
   check(Array.isArray(d.featureEntries)&&d.featureEntries.length===3&&Array.isArray(d.featuresTraits)&&
     d.featuresTraits.length===3&&['extra-language',...traits].every((id,i)=>{
       const e=d.featureEntries[i];
       return e.id===id&&e.sourceId===(i?d.className:'human')&&e.source===(i?'class':'race')&&
         e.level===(i?1:0)&&e.count===1&&typeof e.name==='string'&&e.name===d.featuresTraits[i];
     }));
   A.keys(d.abilityScores,keys.join(' '));A.keys(d.racialBonuses,keys.join(' '));
   check(keys.every(k=>A.integer(d.abilityScores[k],3,18)&&d.racialBonuses[k]===1));
   check(list(d.skillProficiencies,4)&&list(d.cantrips,mage?3:0)&&list(d.spellsKnown,mage?6:0)&&
     d.cantrips.every(v=>cantripIds.has(v))&&d.spellsKnown.every(v=>v.startsWith('1-')&&levelOneIds.has(v.slice(2)))&&Array.isArray(d.languages));
 }
 function plan(d,K,seat){
   validate(d);
   const cls=d.className,mage=cls==='wizard',background=mage?'Acolyte':'Soldier';
   const ability={method:'manual',base:Object.fromEntries(keys.map(k=>[k,d.abilityScores[k]])),rolls:[]};
   let draft=K.adjust({...K.defaults(cls),name:d.name,origin:'Human',background,ability});
   const rows=[],agreements=[],add=(field,state,reason)=>rows.push({field,state,reason});
   const field=id=>K.options(draft).fields.find(f=>f.id===id);
   function pick(id,requested){
     const f=field(id),pool=Object.keys(f.options).filter(k=>!Object.hasOwn(f.disabled||{},k));
     const keep=requested.filter(k=>pool.includes(k)).slice(0,f.count);
     const values=Array.from(new Set([...keep,...draft.picks[id],...pool])).filter(k=>pool.includes(k)).slice(0,f.count);
     check(values.length===f.count);
     draft=K.adjust({...draft,picks:{...draft.picks,[id]:values}});
     check(same(draft.picks[id],values));
     return keep;
   }
   const skills=Object.keys(field('class-skills').options);
   const mapped=pick('class-skills',d.skillProficiencies.map(k=>skills.find(x=>slug(x)===k)));
   if(mage){
     const cantrips=pick('class-cantrips',d.cantrips);
     // The exporter's prepared-caster UI stores selected spells in
     // spellsKnown. It does not document the remaining six-book choices.
     const selected=d.spellsKnown.map(v=>v.slice(2));
     const book=pick('class-book',selected);
     const prepared=pick('class-prepared',book);
     const missing=[...d.cantrips.filter(k=>!cantrips.includes(k)),...selected.filter(k=>!prepared.includes(k))];
     if(missing.length)add('Unavailable or over limit','Unsupported',missing.map(k=>k.replaceAll('-',' ')).join(', '));
     add('Wizard selections','Review',cantrips.length+' cantrips and '+prepared.length+' prepared spells matched. '+
       'The file does not establish a full spellbook.');
     agreements.push('Use the listed cantrips, spellbook and prepared spells, including replacements');
   }
   const {actor,profile}=K.review(draft,seat);
   check(actor.level===1&&actor.cls===cls&&keys.every(k=>actor.scores[k]===ability.base[k]+1));
   add('Character','Matched',draft.name+' · Human '+K.classes[cls]+' 1 · '+background);
   add('Scores','Review',keys.map(k=>k.toUpperCase()+' '+ability.base[k]+' → '+actor.scores[k]).join(' · ')+
      '. Manual base scores with +1 each. No dice history.');
   agreements.push('Use these base scores and apply Human bonuses once');
   const exact=same(profile.trained.map(slug),d.skillProficiencies)&&mapped.length===2;
   add('Training',exact?'Matched':'Review',profile.trained.join(', ')+(exact?'':'. Includes proposed local training.'));
   for(const f of K.options(draft).fields){
     if(f.id.startsWith('note-')||f.id==='class-skills'||f.id==='bg-plan')continue;
     const names=draft.picks[f.id].map(v=>f.options?.[v]??v);
     if(names.length)add(f.label,'Review',names.join(', '));
   }
   add('Starting values','Rebuilt','HP '+actor.hp+' · AC '+profile.ac+'. Equipment and languages use the choices shown above.');
   add('Left out','Unsupported','Personal notes, appearance, current health, money, foreign gear, formulas and extra features are never copied.');
   agreements.push('Use the listed training, languages, class options and starting gear');
   return {canApply:true,message:'Brainstorm Club · 2014 · schema 2. Check every replacement before editing.',rows,draft,agreements};
 }
 function read(raw,K,seat,fallback){
   let d;
   try{d=A.parse(raw,131072,16)}catch{return fallback()}
   if(!d||typeof d!=='object'||!Object.hasOwn(d,'variant')&&!Object.hasOwn(d,'schemaVersion'))return fallback();
   if(d.variant!=='dnd5e'||d.schemaVersion!==2)return deny('This rules edition or file version is unsupported. Use a 2014 Brainstorm Club export with schema 2.');
   if(A.size(raw)>16384)return deny('This build exceeds the 16 KiB import limit.');
   try{return plan(A.parse(raw,16384,8),K,seat)}catch{
     return deny('Cannot verify this build. Choose an unmodified level 1 Human Fighter (Soldier) or Wizard (Acolyte) with one class and complete base scores.');
   }
 }
 return Object.freeze({read});
})();
if(typeof module!=='undefined')module.exports=BuildImportSource;
