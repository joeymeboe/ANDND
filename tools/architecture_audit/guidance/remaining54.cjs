'use strict';
// Same predecessor and same granted ID, never zip neighboring classes or
// conflate gear carried by a field-cast wrapper with a spell.
const fs=require('node:fs'),A=require('node:assert/strict'),{hash}=require('./policy.cjs');
const root='private/architecture-audit/5.4/',inputs={},read=p=>{const b=fs.readFileSync(root+p+'.json');inputs[p]=hash(b);return JSON.parse(b)};
const x=read('ui/exposure'),e=read('ui/earned').rows,other=read('code/activation'),groups={},matches={};
const loaded=new Set([...x.actions,...x.modes]);
const held=new Set(x.held),observed=new Set(x.completed);
A.equal(other.length,15);
for(const row of other){
 const r=e.filter(p=>p.head===row.head&&p.phase==='encounter'&&p.cls===row.cls&&p.slot===row.slot);
 A.equal(r.length,1);
 for(const cast of row.casts){
   if(!loaded.has(cast.id)||!r[0].actions.includes(cast.id))continue;
   A.notEqual(cast.head,row.head);A(row.field.includes(cast.id));
   (matches[cast.id]??=[]).push({from:row.head,...cast});observed.add(cast.id);
 }
 if(row.activation?.bonus==='cunning-dash'){
   const o=r[0].offers.find(a=>a.id===row.activation.bonus);
   A(o.control&&o.label.startsWith('Cunning Action')&&r[0].actions.includes('cunning-action'));
   A(row.activation.paid&&row.activation.restored&&row.activation.staleRefused);
   matches['cunning-action']=[{from:row.head,choice:o.key,scope:'Dash variant only'}];observed.add('cunning-action');
 }
}
for(const id of [...loaded].sort()){
 const kind=observed.has(id)?'executed sample':held.has(id)?'explicitly inactive':
 /^ritual-/.test(id)?'extended ritual':/^(sneak-attack|colossus-slayer|martial-arts|open-hand-technique|divine-smite)$/.test(id)?'attack rider or follow-up':
 /^(end-rage|flurry-of-blows|reckless-attack|action-surge|pug-.*)$/.test(id)?'turn or position prerequisite':
 /^(shield|hellish-rebuke|feather-fall)$/.test(id)?'reaction trigger':
 /^(cure-wounds|healing-word|lesser-restoration|mend-wounds|restore-health|lay-on-hands|revivify|spare-the-dying)$/.test(id)?'injury or condition':
 /^(force-a-card|discard-card)$/.test(id)?'hand selection':'targeted or field interaction';
 (groups[kind]??=[]).push(id);
}
const result={inputs,matches,groups,total:loaded.size,observed:observed.size,inactive:held.size,unresolved:loaded.size-observed.size-held.size,
 missingControls:x.unbound,scope:'Distinct default profile IDs with at least one committed restored example. Other seats, grades and variants remain separate. Prerequisite classifications guide tests only. Unobserved does not imply unavailable. A trigger or a rider need not be an independent button.'};
fs.writeFileSync(root+'ui/remaining.json',JSON.stringify(result,null,1));console.log(result.total,result.observed,result.inactive,result.unresolved,Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length])));
