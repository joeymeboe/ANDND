'use strict';
// Synthetic fixtures only. Run from project root, without network or player data.
const assert=require('node:assert/strict');
const get=name=>require(require('node:path').resolve('campaign',name+'.cjs'));
const {Characters:C,DMRules:R}=get('game-runtime');
const E=get('dm-house-events43'),B=get('dm-house-battle43'),K=C.house43.creator;
const copy=v=>JSON.parse(JSON.stringify(v));
const build=K.adjust({...K.defaults('mystic'),origin:'Elf',picks:{
 'mystic-bonus':['exp-mastery-of-stars'],'mystic-order':['faceless'],
 'mystic-disciplines':['exp-mastery-of-life-and-death']}});
const other={...K.defaults('fighter'),name:'Ember'};
const partyBuild=K.party(build,other);
const {x}=get('combat-space').read();
const s=E.start(x,{play:'e'.repeat(32),seed:17,partyBuild});
function grow(a){
 for(let level=2;level<=5;level++)
  a=C.growth.apply(a,{level,picks:C.house43.level(a,level).picks},
   {level:level-1,queue:[{level,cause:'fixture',actor:a.id}]});
 return a;
}
const early=C.creator2.members(K.party(other,build)).ally;
const hero=s.sheets.hero=grow(s.sheets.hero);
const cha={kind:'ability',ability:'cha',dc:10};
for(const a of [early,hero]){
 const p=C.profile(a),sheet=copy(R.fromCharacter(C,copy(a)));
 assert.notEqual(p.mods.int,p.mods.cha);
 assert.equal(R.preview(sheet,cha).modifier,p.mods.int);
 for(const skill of ['Deception','Intimidation','Performance','Persuasion']){
  const q={...cha,skill,kind:'skill'};
  assert.equal(R.resolve(sheet,q,[11]).total,11+p.skills[skill]);
  assert.equal(R.preview(sheet,{...q,kind:'passive'}).modifier,p.skills[skill]);
 }
 for(const ability of ['cha','dex','int','con'])
  assert.equal(R.preview(sheet,{...cha,kind:'save',ability}).modifier,p.saves[ability]);
 const athletics={...cha,kind:'skill',ability:'str',skill:'Athletics'};
 assert.equal(R.preview(sheet,athletics).modifier,p.skills.Athletics);
 assert.equal(R.preview(sheet,{...athletics,ability:'cha',effects:{alternate:true}}).modifier,
   p.mods.cha+(p.trained.includes('Athletics')?p.proficiency:0));
}
const ordinary=R.fromCharacter(C,s.sheets.ally);
assert.equal(R.preview(ordinary,cha).modifier,C.profile(s.sheets.ally).mods.cha);
assert.throws(()=>R.fromCharacter(C,hero,{facelessTraining:true}),{code:'fields'});
assert.throws(()=>R.preview(ordinary,{...cha,facelessTraining:true}),{code:'fields'});
assert.throws(()=>R.preview({...ordinary,facelessTraining:true},cha),{code:'training'});
assert.throws(()=>R.fromCharacter(C,{...hero,subclass:'avatar'}));
for(const [field,key] of [['skills','Deception'],['skills','Perception'],['saves','cha']]){
 const p=copy(C.profile(hero));p[field][key]++;
 assert.throws(()=>R.fromCharacter({profile:()=>p},hero),{code:'profile'});
}
const stripped=copy(C.profile(hero));stripped.mystic.features=[];
assert.throws(()=>R.fromCharacter({profile:()=>stripped},hero),{code:'training'});
// Recreate the self-including area save that originally rejected the entire actor.
const P=get('encounter-placement');
const {id,slot,place,trigger}=P.inventory().find(r=>r.id==='pack'&&!r.reason),p=x.profiles.profiles[id];
Object.assign(s.members.hero,{place,position:trigger,light:{kind:'test',until:600},cells:[trigger],seen:[place],visited:[place]});
const f=s.fight={id,slot,place,party:['hero'],hp:Array(p.count).fill(p.hp),returnable:true};
assert(P.begin(s,f,p));B.create(s,f,p);f.index=f.order.indexOf(s.actor);
hero.hp-=5;
const outcomes=[];
for(const mode of ['exp-energy-burst-negative','exp-solar-flare']){
 const state=copy(s),rows=[],recover=mode==='exp-energy-burst-negative';
 let selected;
 B.options(state,p,(op,c)=>{if(c.mode===mode&&c.key==='hero'&&!!c.recover===recover)selected=c});
 assert(selected,mode);
 B.advance(state,state.fight,p,selected,rows);
 assert.equal(state.sheets.hero.resources.psi,hero.resources.psi-5);
 assert.equal(!!state.fight.bonus,recover);
 assert.deepEqual(rows.filter(r=>r.cause==='personal.mystical-recovery').map(r=>r.data.healed),recover?[5]:[]);
 assert(rows.some(r=>r.cause.startsWith('mystic.celestial.')));
 outcomes.push({mode,psi:5,recovery:recover?5:0});
}
console.log(JSON.stringify({fixture:'faceless',roles:['ally L1','hero L5'],socialSkills:4,negativeChecks:8,outcomes}));
