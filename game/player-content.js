// Reviewed data, never code. The hero carries only the chosen definitions.
// Imports and saves use the same contract. Legacy actors have no custom field.
const PlayerContent=(()=>{
 'use strict';
 const kinds={class:'Class',subclass:'Subclass',race:'Race',subrace:'Subrace',background:'Background',
   feat:'Feat',item:'Equipped item',spell:'Bonus spell'};
 const labels={hp:'maximum HP',ac:'AC',speed:'ft of movement',secondWind:'HP on Second Wind',spellAttack:'spell attack'};
 const name=x=>typeof x==='string'&&x.length<=48&&x.trim()===x&&/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’()–-]*$/u.test(x);
 const get=(pack,kind)=>pack?.options.find(o=>o.kind===kind);
 // Each supported independent rules edition has a reviewed implementation and
 // a canonical definition hash. No source pages or user files enter the app.
 const independent=pack=>pack?.format==='andnd-class-2';
 const editions=Object.freeze({'pugilist@35':'7d6d83c6126c720ef2ae2f8b2732bdf8f5c939c9a96524e06748c13a052a9acc'});
 const compatible=(o,cls,selected)=> (!o.base||o.base===cls)&&(!o.parent||selected.some(p=>p.id===o.parent));
 function validate(pack,cls){
   const {keys,id,integer,valid}=Area;
   if(independent(pack)){
     valid(cls===undefined||cls===pack.id);
     valid(editions[pack.id+'@'+pack.revision]===Area.hash(Area.canonical(pack)),'Unreviewed class or revision');
     return pack;
   }
   valid(cls!=='pugilist');
   keys(pack,'format id revision source options');
   valid(pack.format==='andnd-player-1'&&id(pack.id)&&integer(pack.revision)&&name(pack.source));
   valid(Array.isArray(pack.options)&&integer(pack.options.length,1,64));
   const ids=new Set(),kindsUsed=new Set();
   for(const o of pack.options){
     valid(o&&Object.hasOwn(kinds,o.kind)&&typeof o.kind==='string');
     const spell=o.kind==='spell',background=o.kind==='background',sub=o.kind==='subrace';
     const profiled=['class','subclass','spell'].includes(o.kind);
     keys(o,'id kind name page'+(spell?' level range dice die':background?' skills':' traits')+
       (profiled?' base':'')+(sub?' parent':''),o.kind==='subclass'?'parent':'');
     valid(id(o.id)&&!ids.has(o.id)&&name(o.name)&&integer(o.page,1,9999));
     ids.add(o.id);
     if(profiled)valid(['wizard','fighter'].includes(o.base));
     if(o.parent!==undefined){
       const parent=pack.options.find(p=>p?.id===o.parent);
       valid(parent?.kind===(sub?'race':'class')&&(sub||parent.base===o.base));
     }
     if(spell){
       valid(o.base==='wizard'&&integer(o.level,0,3)&&integer(o.range,5,120)&&o.range%5===0&&
         integer(o.dice,1,8)&&[4,6,8,10].includes(o.die));
     }else if(background){
       valid(Array.isArray(o.skills)&&o.skills.length===2&&new Set(o.skills).size===2&&
         o.skills.every(k=>typeof k==='string'&&Object.hasOwn(Characters.skillAbilities,k)));
     }else{
       valid(Array.isArray(o.traits)&&integer(o.traits.length,1,4));
       for(const t of o.traits){
         keys(t,'level name stat amount');
         valid(integer(t.level,1,6)&&name(t.name)&&typeof t.stat==='string'&&Object.hasOwn(labels,t.stat));
         const limit={hp:12,ac:2,speed:10,secondWind:6,spellAttack:2}[t.stat];
         valid(integer(t.amount,1,limit)&&(t.stat!=='speed'||t.amount%5===0));
         if(t.stat==='secondWind')valid(o.base==='fighter');
         if(t.stat==='spellAttack')valid(o.base==='wizard');
       }
     }
     if(cls!==undefined){
       valid(!kindsUsed.has(o.kind)&&compatible(o,cls,pack.options));
       kindsUsed.add(o.kind);
     }
   }
   return pack;
 }
 function read(raw){return validate(Area.parse(raw,65536,8))}
 function select(pack,cls,choices){
   if(independent(pack)){
     if(pack.id!==cls)return undefined;
     validate(pack,cls);
     const picks=choices===undefined?{}:choices;
     Area.valid(picks&&typeof picks==='object'&&!Array.isArray(picks)&&
       Object.entries(picks).every(([kind,id])=>pack.options.some(o=>o.kind===kind&&o.id===id)),
       'That choice is unavailable in this edition.');
     return Area.copy(pack);
   }
   const options=[];
   for(const kind of Object.keys(kinds)){
     const o=pack.options.find(x=>x.kind===kind&&x.id===choices[kind]);
     if(o&&compatible(o,cls,options))options.push(o);
   }
   return options.length?validate(Area.copy({...pack,options}),cls):undefined;
 }
 function describe(o){
   if(o.progression)return o.progression.slice(4,6).map(([level,,die,points])=>'Level '+level+' · d'+die+' · '+points+' Moxie').join(' / ');
   if(o.counterCost)return 'Cross Counter · '+o.counterCost+' Moxie. Level 6 adds a follow-up.';
   if(o.kind==='background')return 'Trained in '+o.skills.join(' and ');
   if(o.kind==='spell')return (o.level?'Level '+o.level:'Cantrip')+' · Action · '+o.range+' ft · '+o.dice+'d'+o.die+' on a ranged spell hit';
   return o.traits.map(t=>'Level '+t.level+' · '+t.name+' +'+t.amount+' '+labels[t.stat]).join(' / ');
 }
 function apply(actor,profile){
   const pack=actor.custom;
   if(!pack)return profile;
   for(const o of pack.options){
     if(o.kind==='class')profile.className=o.name;
     for(const t of o.traits||[]){
       if(t.level>actor.level)continue;
       if(t.stat==='hp')profile.maxHp+=t.amount;
       else if(t.stat==='speed')profile.speed+=t.amount/5;
       else profile[t.stat]=(profile[t.stat]||0)+t.amount;
     }
     if(o.kind==='spell'){
       const damage=o.dice+'d'+o.die;
       const id='pack-'+pack.id+'-'+pack.revision+'-'+o.id;
       profile.bonusSpell={id,name:o.name,level:o.level,action:'Action',range:o.range+' ft',dice:o.dice,die:o.die,
         summary:damage+' on hit',detail:'Make a ranged spell attack against one enemy. Deal '+damage+
         ' damage on a hit. Higher slots do not increase damage.',icon:SpellData[0].icon};
       profile.prepared.push(id);
     }
   }
   return profile;
 }
 return {kinds,get,compatible,independent,validate,read,select,describe,apply};
})();
