// Only the additional ordered pairs. Existing 12x12 results belong to Reader 5.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {Area:A,Characters:C,Square:S,DMTactics:DM}=require('../campaign/game-runtime.cjs');
const rules=require('../campaign/production-rules.cjs').createRules(C);
const K=C.house43.creator,origins=Object.keys(K.origins),backgrounds=Object.keys(K.backgrounds);
const doc={...require('../campaign/square.json'),startLevel:1,start:{hero:[2,1],ally:[2,2]}};
const cold=x=>JSON.parse(A.canonical(x)),roles=['hero','ally'];
const evidence='../evidence/production/death-house/';
const signed=require(evidence+'class-coverage43.json'),original=Object.keys(require(evidence+'classes43-options.json').groups);
const files=['tests/production-party-matrix43.cjs','evidence/production/death-house/class-coverage43.json',
 'evidence/production/death-house/classes43-options.json','game/house-choices43.js','game/creator-growth43.js',
 'campaign/magic-spells-readers.cjs','campaign/production-rules.cjs','game/tactics.js','game/square.js'];
const inputs=Object.fromEntries(files.map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..',f))).digest('hex')]));
const pins=fs.readFileSync(path.join(__dirname,evidence,'paired5.sha256'),'utf8');
for(const f of files.slice(0,2))assert(pins.includes(inputs[f]+'  '+f));
const roster=Object.keys(K.classes);
assert.equal(original.length,12);
assert.deepEqual(roster.filter(k=>!original.includes(k)).sort(),['pugilist','tarocchi']);
assert(original.every(k=>roster.includes(k)));
const inventory=require('../campaign/magic-spells-readers.cjs').inventory();
const gaps=signed.effects.filter(e=>e.status!=='verified').map(({id,status,classes,remaining})=>{
 const rows=inventory.filter(r=>r.id===id);
 const offered=rows.filter(r=>r.status==='playable').map(r=>r.mode);
 return {id,classes,status,remaining,reader:C.house43.inactive(id)?'inactive':offered.length?'route':
   rows.length?'held':'no exact reader row',offered};
});
const rows=[],profiles={};
function person(cls,i,id){
 return K.adjust({...K.defaults(cls),name:id==='hero'?'Uma':'Kai',
   origin:origins[i%origins.length],background:backgrounds[i%backgrounds.length]});
}
function progress(member,id){
 let actor=K.actor(member,id);
 const gains=[],first=C.profile(actor),bonus=first.maxHp-first.hitDie-first.mods.con;
 for(const level of [2,3]){
   const prev=C.profile(actor),step={level,picks:C.house43.level(actor,level).picks};
   C.house43.checkAdvance(actor,step);
   const next=C.growth.apply(actor,step);
   assert.equal(next.id,id);assert.equal(next.level,level);
   assert.equal(next.hp-actor.hp,Math.max(1,Math.floor(prev.hitDie/2)+1+prev.mods.con)+bonus);
   assert.deepEqual(next.inventory,actor.inventory);
   assert.deepEqual(C.validate(cold(next)),next);
   assert.throws(()=>C.growth.apply(next,step));
   gains.push(next.hp-actor.hp);actor=next;
 }
 return gains;
}
function check(draft,id,member){
 const other=id==='hero'?'ally':'hero',seed=id==='hero'?1356:2;
 const state=S.step(doc,S.create(doc,seed,draft.cls,draft),{kind:'engage'});
 assert.equal(DM.owner(state),id);
 const actor=state.actors[id],p=C.profile(actor);
 assert.equal(p.cls,member.cls);
 const expected=10+p.skills.Perception>=11;
 const trial={kind:'skill',ability:'wis',skill:'Perception',dc:11};
 const actual=rules.compare(actor,trial,[10]);
 assert.equal(actual.actor,id);
 assert.equal(actual.modifier,p.skills.Perception);assert.equal(actual.success,expected);
 assert.throws(()=>rules.compare(actor,{...trial,skill:'Invalid'},[10]));
 const cmd={kind:'tactic',actorId:id,intent:{kind:'act',aim:{action:'dodge'}},revision:state.revision};
 assert.throws(()=>S.step(doc,state,{...cmd,actorId:other}));
 const next=S.step(doc,state,cmd);
 const unit=next.battle.units[id];
 assert.equal(unit.dodge,true);assert.equal(unit.action,false);
 assert.deepEqual(next.actors[other],state.actors[other]);
 assert.throws(()=>S.step(doc,next,cmd));
 const restored=cold(next);
 assert.deepEqual(S.validate(cold(doc),restored),next);
 restored.actors[other].slots[0]++;
 assert.throws(()=>S.validate(cold(doc),restored));
 if(!original.includes(member.cls))profiles[member.cls]=[...new Set([...(profiles[member.cls]||[]),...p.actions,...p.features])].sort();
 return {origin:member.origin,background:member.background,modifier:actual.modifier,expected,observed:actual.success,
   dodge:unit.dodge,action:unit.action,gains:progress(member,id)};
}
// Isolated mode for new class fields, without replaying the board matrix.
if(process.argv.includes('--options')){
 const choices=[];
 for(const cls of roster.filter(k=>!original.includes(k))){
   const seen=new Set();
   for(const background of backgrounds){
     const d=K.adjust({...K.defaults(cls),background});
     for(const f of K.options(d).fields.filter(f=>f.id.startsWith('class-'))){
       for(const option of Object.keys(f.options)){
         const key=f.id+':'+option;
         if(seen.has(key))continue;
         seen.add(key);
         const picks={...d.picks,[f.id]:[option,...d.picks[f.id].filter(x=>x!==option)].slice(0,f.count)};
         const held=f.disabled?.[option];
         if(held)assert.throws(()=>C.house43.checkParty({...d,picks,ally:K.defaults('fighter')}));
         else{
           const choice=K.adjust({...d,picks});
           assert(choice.picks[f.id].includes(option));
           for(const id of roles){
             const actor=K.actor(choice,id);
             assert.equal(actor.id,id);
             assert(C.validate(cold(actor)).picks[f.id].includes(option));
           }
         }
         choices.push({cls,background,field:f.id,option,...(held?{held}:{roles})});
       }
     }
   }
 }
 console.log(JSON.stringify({choices},null,2));
 return;
}
for(const hero of roster)for(const ally of roster){
 if(original.includes(hero)&&original.includes(ally))continue;
 const i=rows.length,members={hero:person(hero,i,'hero'),ally:person(ally,51-i,'ally')};
 const draft=K.party(members.hero,members.ally),row={hero,ally};
 for(const role of roles){
   try{row[role+'Check']=check(draft,role,members[role])}
   catch(e){console.error(hero,ally,role);throw e}
 }
 rows.push(row);
}
assert.equal(rows.length,52);
for(const role of roles){
 assert.equal(new Set(rows.map(r=>r[role])).size,roster.length);
 assert.equal(new Set(rows.map(r=>r[role+'Check'].origin)).size,origins.length);
 assert.equal(new Set(rows.map(r=>r[role+'Check'].background)).size,backgrounds.length);
}
const counts={};
for(const g of gaps)counts[g.reader]=(counts[g.reader]||0)+1;
console.log(JSON.stringify({inputs,original,historicalPairs:144,additionalPairs:rows.length,roles:rows.length*2,
 expected:{dodge:true,action:false,refusals:['unknown skill','wrong actor','stale action','altered slots','duplicate growth']},
 rows,profiles,counts,gaps},null,2));
