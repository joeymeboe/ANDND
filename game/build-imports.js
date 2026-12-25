// Comparison fallback. A recognizable envelope is not evidence
// that the exporting program, version and rule choices have been verified.
const BuildImports=(()=>{
 'use strict';
 const A=typeof Area==='undefined'?require('./area.js'):Area;
 const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const fail=message=>({message,rows:[],canApply:false});
 const invalid=()=>fail('Choose a single character in a plain JSON file. This file could not be checked.');
 const version=()=>fail('This system, version or rules edition could not be verified. Mixed editions are unsupported.');
 const lookup=()=>fail('This looks like a lookup ID. Select a local JSON export. The app never looks up IDs.');
 const other=()=>fail('Pathfinder 2e uses different character rules. Rebuild this character manually in 5e.');
 const keys=['str','dex','con','int','wis','cha'];
 const skills={ath:'Athletics',itm:'Intimidation'};
 const levels={fighter:'Fighter',wizard:'Wizard'};
 function inspect(raw,sheet){
   // Defensive diagnostic limits only. No accepted import formats.
   if(typeof raw!=='string'||raw.length>131072||A.size(raw)>131072)
     return fail('Choose a file of 128 KiB or less for this check.');
   if(/^\s*"?\d+"?\s*$/.test(raw))return lookup();
   if(raw.startsWith('%PDF'))return fail('A PDF does not establish base scores or a rules edition. Use the sheet for manual review.');
   let doc;
   try{doc=A.parse(raw,131072,16)}catch{return invalid()}
   if(!record(doc))return invalid();
   const meta=doc._stats;
   if(meta?.systemId==='pf2e'||typeof doc.success==='boolean'&&record(doc.build)&&
      typeof doc.build.ancestry==='string'&&typeof doc.build.class==='string')return other();
   if(doc.type!=='character'||!record(meta)||!record(doc.system)||!Array.isArray(doc.items)||
      doc.items.length>256||doc.build!==undefined||doc.characters!==undefined)return invalid();
   const pinned=m=>record(m)&&m.systemId==='dnd5e'&&m.systemVersion==='3.3.1'&&
     typeof m.coreVersion==='string'&&/^12\.\d{1,4}$/.test(m.coreVersion);
   if(!pinned(meta)||meta.exportSource!==undefined&&!pinned(meta.exportSource))return version();
   const ids=new Map(),byType=type=>doc.items.filter(i=>i.type===type);
   for(const item of doc.items){
     if(!record(item)||typeof item.type!=='string'||!record(item.system))return invalid();
     if(item._stats!==undefined&&!pinned(item._stats))return version();
     if(item._id!==undefined){
       if(typeof item._id!=='string'||!item._id||ids.has(item._id))return invalid();
       ids.set(item._id,item);
     }
   }
   for(const item of [doc,...doc.items]){
     for(const value of [item.edition,item.rules,item.system.edition,item.system.rules,item.system.source?.rules]){
       if(value!==undefined&&value!=='2014'&&value!==2014)return version();
     }
   }
   const classes=byType('class');
   if(classes.length!==1)return fail('Only one class can be compared. Check for a missing class or a multiclass build.');
   const cls=classes[0].system.identifier;
   if(typeof cls!=='string'||!Object.hasOwn(levels,cls)||classes[0].system.levels!==1)
     return fail('This check covers a level 1 Fighter or Wizard only.');
   const {actor:a,profile:p}=sheet,rows=[];
   const add=(field,state,reason)=>rows.push({field,state,reason});
   const compare=(field,same,text)=>add(field,same?'Matches':'Review',text);
   compare('Class item',a.cls===cls&&a.level===1,levels[cls]+' · level 1');
   compare('Name',typeof doc.name==='string'&&doc.name===a.name,'Keep or edit the name in Build.');
   const d=doc.system.details;
   for(const [type,title,selected] of [['race','Race',a.origin],['background','Background',a.background]]){
     const value=d?.[type],ref=ids.get(value),items=byType(type);
     const name=ref?.type===type&&items.length===1?ref.name:
       !items.length&&!ref&&value===selected?value:null;
     add(title,'Review',!name?'Missing or ambiguous local reference. Choose manually.':
       name===selected?'The names agree. Verify the exact option and its grants.':'Check the identity and any missing options manually.');
   }
   const scores=doc.system.abilities;
   for(const k of keys){
     const value=scores?.[k]?.value;
     if(!Number.isInteger(value)||value<1||value>30)add(k.toUpperCase(),'Review','No comparable score.');
     else compare(k.toUpperCase(),value===a.scores[k],'File '+value+' · Character '+a.scores[k]);
   }
   add('Base scores','Review','Check the method, starting scores and bonuses separately. File values may include bonuses.');
   for(const [key,name] of Object.entries(skills)){
     const value=doc.system.skills?.[key]?.value;
     if(value===undefined)continue;
     if(![0,1].includes(value))add(name,'Unsupported','Check the proficiency level manually.');
     else compare(name,p.trained.includes(name)===!!value,(value?'Trained':'Untrained')+' in file. Check the source of training.');
   }
   const spells=byType('spell');
   if(cls==='wizard'||spells.length){
     const seen=new Set(),known=new Set([...a.learned,...a.cantrips]);
     let unknown=0;
     for(const {system:i} of spells){
       const id=i.identifier,prep=i.preparation;
       if(!known.has(id)||seen.has(id)||i.level!==(a.cantrips.includes(id)?0:1)||
         i.level===1&&(prep?.mode!=='prepared'||typeof prep.prepared!=='boolean')){unknown++;continue}
       seen.add(id);
       const cantrip=i.level===0;
       compare(id.replaceAll('-',' '),cantrip||a.prepared.includes(id)===prep.prepared,
         cantrip?'Cantrip in file.':prep.prepared?'Prepared in file.':'In the book, unprepared in file.');
     }
     if(unknown||seen.size!==known.size)add('Spell list','Review','Check missing, repeated or unsupported spells and preparation modes.');
   }
   add('Gear, languages and features','Review','Verify each starting choice and any missing content in the editor.');
   add('Other file data','Unsupported','Effects, formulas, images, links, charges and current resources are ignored.');
   return {message:'Foundry 12 · dnd5e 3.3.1 candidate. Format unverified. Compare by hand. Nothing will be applied.',
     canApply:false,rows};
 }
 // AreaDocuments checks a single local URI and issues a one-use callback.
 // Keep the operation bound to the same editor and seat while the picker is open.
 let active=null;
 function available(){return typeof globalThis.AreaDisk?.pick==='function'}
 function cancel(){
   if(active&&globalThis.areaDocument===active.done)delete globalThis.areaDocument;
   active=null;
 }
 function pick(sheet,report,read){
   if(active||!available()||globalThis.areaDocument!==undefined)return false;
   const id='build-'+DMLink.token();
   const done=(token,status,raw)=>{
     if(token!==id||active?.done!==done)return;
     cancel();
     if(status==='cancel'){report(null);return}
     let result;
     try{result=status==='ok'?(read?read(raw,()=>inspect(raw,sheet)):inspect(raw,sheet)):invalid()}catch{result=invalid()}
     report(result);
   };
   active={done};globalThis.areaDocument=done;
   try{if(globalThis.AreaDisk.pick(id))return true}catch{}
   cancel();return false;
 }
 return Object.freeze({inspect,available,pick,cancel});
})();
if(typeof module!=='undefined')module.exports=BuildImports;
