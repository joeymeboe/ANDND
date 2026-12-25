'use strict';

// Focused desktop comparisons, using the public defaults from the class
// coverage and mixed-party fixtures. No saved campaign or devices.
const assert=require('node:assert/strict');
const {Characters:C}=require('../../game-runtime.cjs');
const {keyOf}=require('../validate.cjs');
const {create}=require('../engine.cjs');
const classes=require('./index.cjs');
const {project}=require('./reader.cjs');
const {rows,evaluate}=create([classes]);
const H=C.house43,K=H.creator,G=C.growth;
const get=id=>rows.find(r=>r.id===id);
const approved=[...new Set(rows.filter(r=>r.route!=='held').map(r=>r.source.digest))];
const run=(id,c,picks)=>evaluate(keyOf(get(id)),c,picks);
function accept(id,c,picks){
  const initial=structuredClone({c,picks});
  const result=run(id,c,picks);
  assert(result.eligible,id+' '+c.level+' '+result.reasons.join(', '));
  assert.deepEqual({c,picks},initial);
  for(const g of result.grants){
    assert.equal(g.actor,c.actor);
    assert.deepEqual(g.provider,keyOf(get(id)));
    assert.equal(g.acquisition,c.acquisition);
  }
  return Object.fromEntries(result.grants.map(g=>[g.effect.type,g.effect]));
}
function deny(id,c,picks){
  const result=run(id,c,picks);
  assert(!result.eligible&&result.reasons.length,id+' must deny');
  assert.deepEqual(result.grants,[]);
}
const start=(cls,actor='hero')=>({actor,seat:actor,draft:K.defaults(cls),level:1,approved,
  pin:get(cls).revision,spent:[],acquisition:'start-'+actor});
const earned=(sheet,level=sheet.level+1,source='house')=>{
  const actor=sheet.id,id=actor+'-'+level;
  return {actor,seat:actor,sheet,level,approved,pin:get(sheet.cls).revision,spent:[],
    acquisition:id,award:{verified:true,id,actor,level,kind:'level',source}};
};
const paths=rows.filter(r=>r.parent&&r.data.entry!==null);
assert.equal(rows.filter(r=>!r.parent&&r.data.entry===1).length,14);
assert.equal(paths.length,53);
assert.equal(paths.filter(r=>r.route==='held').length,15);
assert.equal(rows.filter(r=>r.data.entry===null&&r.route==='held').length,52);
const seen=new Set(),totals={};
for(const row of rows){
  totals[row.route]=(totals[row.route]??0)+1;
  const {levels,heldLevels,implementation,entry}=row.data;
  assert.deepEqual([...levels,...heldLevels].sort((a,b)=>a-b),Array.from({length:20},(_,i)=>i+1));
  if(entry!==null)assert.equal(implementation[0],entry);
  if(row.parent&&entry!==null)assert(get(row.parent).data.paths.includes(row.id));
  if(row.route!=='held'){
    assert.deepEqual(row.grants.map(g=>g.level),levels);
    assert(heldLevels.includes(6));
  }
  for(const ref of row.refs){
    const k=ref.group+'/'+ref.index;
    assert(!seen.has(k),k);
    seen.add(k);
  }
}
const groups=require('../../dm-spell-grants.json').groups.filter(g=>g.class);
assert.deepEqual(seen,new Set(groups.flatMap(g=>g.routes.map((_,i)=>g.id+'/'+i))));
assert.equal(get('mastermind').parent,'rogue');
assert.deepEqual(get('mastermind').data.levels,[3,4,5]);
console.log(rows.length,'class keys',totals,paths.length,'paths',groups.length,'providers',seen.size,'routes');

const first=start('fighter'),picks=first.draft.picks;
const actual=accept('fighter',first,picks);
const f=project(get('fighter'),first,picks,[]);
const expected=C.creator2.review(first.draft,'hero');
assert.deepEqual(f.start,expected);
assert.deepEqual(f.next,expected.actor);
assert.deepEqual(actual.training.skills,expected.training.skills);
assert.deepEqual(actual.equipment.items,expected.actor.inventory.slice(0,-expected.origin.backgroundGear.length));
assert(!actual.training.features.includes('action-surge'));
deny('fighter',first,{...picks,'class-skills':[...picks['class-skills'],'History']});
deny('fighter',first,{...picks,'class-skills':['Acrobatics','Acrobatics']});
deny('fighter',first,{...picks,'gear-primary':['club']});
deny('fighter',first,{...picks,'origin-language':['Giant']});
deny('fighter',earned(f.next,3),{});
deny('fighter',{...earned(f.next),actor:'ally',seat:'ally'},{});
const second=earned({...f.next,hp:8,wind:0});
const two=accept('fighter',second,{});
assert.deepEqual(two.training.features,['action-surge']);
assert.equal(two.level.resources['second-wind'].remaining,0);
assert.equal(two.level.hp,8+two.level.hpGain);
deny('fighter',{...second,spent:[second.acquisition]},{});
const sheet=G.apply(f.next,{level:2,picks:{}});
const third=earned(sheet),champion={'growth-subclass':['champion']};
const evolved=project(get('champion'),third,champion,[]);
const rebuilt=G.rebuild(C.creator2.review(first.draft),[
  {level:2,picks:{}},{level:3,picks:champion}
],1);
assert.deepEqual(evolved.next,rebuilt.actor);
assert.deepEqual(evolved.profile,rebuilt.profile);
assert(accept('champion',third,champion).training.features.includes('improved-critical'));
deny('battle-master',third,champion);
deny('champion',{...third,approved:[get('champion').source.digest]},champion);
deny('champion',earned(evolved.next,4,'fixture'),{});
console.log('Fighter draft, kit, fixed HP, spent resource, level history, ownership and pick refusals passed');

const wizard=start('wizard','ally');
const spell=accept('wizard',wizard,wizard.draft.picks).casting;
assert.deepEqual([spell.book.length,spell.prepared.length,spell.pools['slot-1'].remaining],[6,4,2]);
assert.deepEqual(spell.known,spell.book);
assert(spell.payments.some(g=>g.id==='detect-magic'&&g.mode==='ritual'&&g.pool===null));
assert(spell.payments.some(g=>g.id==='detect-magic'&&g.mode==='slot'&&g.pool==='slot-1'));
assert(!spell.payments.some(g=>g.id==='burning-hands'));
const prior=K.actor(wizard.draft,'ally');
prior.slots[0]--;
const study=H.level(prior,2).picks;
const grown=accept('school-of-evocation',earned(prior),study).casting;
assert.deepEqual([grown.book.length,grown.prepared.length,grown.nextPrepared.length],[8,4,5]);
assert.deepEqual([grown.pools['slot-1'].remaining,grown.pools['slot-1'].max],[2,3]);
deny('school-of-illusion',earned(prior),{...study,'growth-subclass':['school-of-illusion']});
deny('wizard',earned(prior),{...study,'growth-subclass':['school-of-illusion']});
const previous=G.apply(prior,{level:2,picks:G.options(prior,2,{'growth-subclass':['school-of-illusion']}).picks});
assert.equal(C.profile(previous).subclass,'school-of-illusion');
deny('wizard',earned(previous),H.level(previous,3).picks);
deny('wizard',wizard,C.creator2.defaults('wizard').picks);
assert(get('wizard').refs.some(r=>r.group==='class-wizard'&&r.index===0));
console.log('Wizard spellbook, current and planned preparations, rituals, slot limits and House restrictions passed');

for(const [cls,id,owner] of [['rogue','mastermind','Mastermind44'],['pugilist','hand-of-dread','Pugilist44'],
  ['tarocchi','poker','TarocchiDeck44']]){
  const context=start(cls,cls==='pugilist'?'ally':'hero');
  let a=K.actor(context.draft,context.actor);
  const initial=accept(cls,context,context.draft.picks);
  assert(!initial.mastermind);
  if(cls==='tarocchi'){
    assert.equal(initial.cards.owner,owner);
    assert.deepEqual(initial.casting.pools,{});
  }
  for(let n=2;n<=5;n++){
    const req=n===3?{'growth-subclass':[id]}:n===4?{'growth-asi-one':['con'],'growth-asi-two':['con']}:{};
    const p=H.level(a,n,req).picks;
    const c=earned(a,n,n>3?'fixture':'house'),key=n>=3?id:cls;
    if(n===2)deny(id,c,p);
    if(n===4){
      deny(id,earned(a),p);
      deny(id,{...c,award:{...c.award,kind:'feat'}},p);
      deny(id,{...c,spent:[c.acquisition]},p);
    }
    if(n===3&&cls==='pugilist')a.resources.moxie=0;
    const grants=accept(key,c,p);
    if(n===3&&cls==='pugilist'){
      assert.equal(grants.pugilist.moxie,0);
      assert.equal(grants.casting.cantrips.length,3);
      assert.equal(grants.casting.payments.length,0);
    }
    if(n>=3)assert(Object.values(grants).some(g=>g.owner===owner));
    assert.deepEqual(grants.level.improved,n===4?{con:2}:{});
    assert.equal(grants.level.proficiency,n===5?3:2);
    a=G.apply(a,{level:n,picks:p});
    if(n===4)deny(id,{...c,sheet:a},p);
  }
  deny(id,earned(a,6,'fixture'),{});
}
console.log('Custom class owners, Mastermind entry, synthetic ASI, proficiency and no level 6 passed');

const sample=require('./example.cjs');
const {row,context}=sample;
const demo=create([{inventory:()=>[{...keyOf(row),source:row.source}],compile:()=>[row],bindings:{}}]);
assert(!get(row.id));
assert.deepEqual(demo.evaluate(keyOf(row),context).grants.map(g=>g.effect),row.grants);
for(const changed of [{level:2},{cls:'rogue'},{spent:[context.acquisition]}])
  assert.deepEqual(demo.evaluate(keyOf(row),{...context,...changed}).grants,[]);
console.log('Isolated proficiency at level 3 only, with class and receipt checks passed');
