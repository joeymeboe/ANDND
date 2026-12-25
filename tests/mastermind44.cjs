'use strict';
const {fixture,act,enemy,assert,eq,copy,C,K,cold}=require('./pugilist44-board.cjs');
const R=require('../game/mastermind44.js'),bad=fn=>assert.throws(fn);
const path='mastermind',all=['hero','ally'];
for(const id of all){
 let a=K.actor({...K.defaults('rogue'),name:'Scout'},id);
 for(let level=1;level<=5;level++){
  if(level>1){
   const req={'growth-subclass':[path],'growth-master-languages':['Giant','Orc'],'growth-master-game':['cards']};
   const {picks}=C.growth.options(a,level,req);
   if(level===3){
    const p=C.profile(a);
    const grants=R.resolve({...a,tools:p.tools,languages:p.languages},3,picks);
    eq(grants.picks,picks);eq(grants.languages,['Giant','Orc']);
    for(const invalid of [['Giant','Giant'],['Giant','Common'],['Orc'],['Orc','???']])
      bad(()=>C.growth.apply(a,{level,picks:{...picks,'growth-master-languages':invalid}}));
    bad(()=>C.growth.apply(a,{level,picks:{...picks,'growth-master-game':['disguise']}}));
   }else assert(!picks['growth-master-game']);
   const next=C.growth.apply(a,{level,picks});
   eq(next,C.growth.apply(cold(a),{level,picks:cold(picks)}));
   a=next;
  }
  const profile=C.profile(a);
  assert(profile.features.includes('sneak-attack'));
  eq(R.sneakDice(level),[0,1,1,2,2,3][level]);
  if(level>1)eq(profile.sneakDice,R.sneakDice(level));
  else{
   const {T,b}=fixture(path,1);
   eq(T.preview(b,enemy('strike').aim).sneak,1);
  }
  eq(profile.features.includes('cunning-action'),level>=2);
  eq(profile.features.includes('master-of-intrigue'),level>=3);
  eq(profile.features.includes('master-of-tactics'),level>=3);
  eq(profile.features.includes('uncanny-dodge'),level===5);
  eq(profile.subclass,level<3?null:path);
  if(level>=3){
   for(const key of ['disguise','forgery','cards'])eq(profile.tools.filter(x=>x===key).length,1);
   assert(profile.languages.includes('Giant')&&profile.languages.includes('Orc'));
   assert(!profile.features.some(k=>['assassinate','mage-hand-legerdemain','fast-hands'].includes(k)));
  }
  const sample={listener:id,speaker:'guide',language:'Giant',heardSeconds:60};
  eq(R.canMimic(profile,sample),level>=3);
  for(const change of [{listener:'other'},{speaker:id},{speaker:''},{language:'Unknown'},{heardSeconds:59},{heardSeconds:60.1}])
    eq(R.canMimic(profile,{...sample,...change}),false);
 }
 bad(()=>C.growth.options(a,6));
}
const raw={cls:'rogue',level:2,languages:['Common'],tools:['dice']};
const grants=R.resolve(raw,3);
eq(grants.tools,['disguise','forgery','dragonchess']);eq(grants.languages.length,2);
eq(R.resolve({...raw,tools:['disguise','forgery']},3).tools,['dice']);
bad(()=>R.resolve({...raw,level:1},2));
bad(()=>R.resolve({...raw,level:3,subclass:'thief'},4));
bad(()=>R.resolve(raw,3,{'growth-subclass':['thief']}));
bad(()=>R.sneakDice(6));
for(const [id,seed] of [['hero',1356],['ally',123]]){
 const {T,b,step,validate}=fixture(path,5,{id,seed}),aid=enemy('master-help');
 const other=all.find(k=>k!==id);
 eq(T.owner(b),id);
 const planned=step(b,{...aid,kind:'aim'}),discard=step(planned,{kind:'cancel'});
 assert(!discard.units.guardian.masterHelp&&discard.units[id].bonus);
 const used=step(planned,{kind:'confirm'});
 eq(used.units.guardian.masterHelp,{from:id,to:other,round:1});
 assert(used.units[id].action&&!used.units[id].bonus);
 bad(()=>step(used,aid));bad(()=>step(used,enemy('master-help-action')));
 const regular=step(b,enemy('master-help-action'));
 assert(!regular.units[id].action&&regular.units[id].bonus);
 const forged=copy(used);forged.units.guardian.masterHelp.to=id;bad(()=>validate(forged));
 const own=step(used,enemy('strike'));
 assert(own.units.guardian.masterHelp);
 const pass=step(used,act('end'));
 eq(T.owner(pass),other);
 const next=step(pass,enemy('strike'));
 eq(next.rolls.slice(pass.rolls.length).filter(r=>r.kind==='attack').length,2);
 assert(!next.units.guardian.masterHelp);
}
// Combined builds on both sides of the same public square. A delegated
// bite must not spend the attack Help reserved for the other character.
for(const level of [3,5])for(const [id,seed] of [['hero',1356],['ally',123]]){
 const {b,T,step}=fixture(path,level,{id,seed,partner:'dog-and-hound'});
 const other=all.find(k=>k!==id);
 const helped=step(b,enemy('master-help'));
 const turn=step(helped,act('end'));
 eq(T.owner(turn),other);
 const pet=step(turn,enemy('pug-hound-attack'));
 eq(pet.units.guardian.masterHelp,{from:id,to:other,round:1});
 assert(pet.units[other].hound.acted&&!pet.units[other].bonus);
 const result=step(pet,enemy('strike'));
 eq(result.rolls.slice(pet.rolls.length).filter(r=>r.kind==='attack').length,2);
 assert(!result.units.guardian.masterHelp);
 eq(result.units[other].resources,b.units[other].resources);
 eq(result.units[id].resources,b.units[id].resources);
 if(level===5&&!pet.units.guardian.prone){
   const extra=step(result,enemy('strike'));
   eq(extra.rolls.slice(result.rolls.length).filter(r=>r.kind==='attack').length,1);
 }
}
const {b,step}=fixture(path,5,{solo:true,seed:1357});
bad(()=>step(b,enemy('master-help')));
const hit=step(step(b,act('end')),{kind:'auto'});
eq(hit.pending.kind,'uncanny-dodge');
const accepted=step(hit,{kind:'react',accept:true}),declined=step(hit,{kind:'react',accept:false});
eq(accepted.units.hero.hp-declined.units.hero.hp,Math.ceil(hit.pending.amount/2));
bad(()=>step(accepted,{kind:'react',accept:true}));
const board=copy(fixture(path,5).b);
const a=board.units.hero,t=board.units.guardian,ally=board.units.ally;
const M={sight:(b,u,v)=>({visible:u!==t||!t.blinded,clear:true}),cell:(b,u)=>u,distance:()=>t.feet};
const engine=R.create({M,enemy:u=>u===t,party:()=>[a,ally]});
const can=()=>!engine.target(board,a,'master-help',t);
t.feet=30;assert(can());t.blinded=true;assert(can());
M.sound=()=>false;assert(!can());M.sound=(a,t,d)=>d>=t.feet;assert(can());
a.silence=true;assert(!can());t.feet=5;assert(can());
t.feet=31;assert(!can());t.feet=30;t.blinded=false;assert(can());
t.feet=0;ally.hp=0;assert(!can());ally.hp=1;
engine.perform(board,a,enemy('master-help').aim);
eq(engine.advantage(board,a,t),false);eq(engine.advantage(board,ally,t),true);
const wrap=copy(board);
wrap.order=[ally.id,a.id,t.id];
const clock=R.create({enemy:k=>k.id===t.id});
wrap.active=ally.id;
assert(!clock.advantage(wrap,wrap.units.ally,wrap.units.guardian));
bad(()=>clock.validate(wrap,wrap.units.guardian));
wrap.round++;assert(clock.advantage(wrap,wrap.units.ally,wrap.units.guardian));
wrap.active=t.id;clock.begin(wrap,wrap.units.guardian);
assert(!wrap.units.guardian.masterHelp);
board.round++;engine.begin(board,a);
eq(engine.advantage(board,ally,t),false);
a.bonus=true;
bad(()=>engine.helpCheck(board,a,ally,'Stealth',true,false));
bad(()=>engine.helpCheck(board,a,a,'Stealth',true,true));
engine.helpCheck(board,a,ally,'Stealth',true,true);
eq(engine.consumeCheck(board,ally,'Athletics'),false);
eq(engine.consumeCheck(board,copy(ally),'Stealth'),false);
eq(engine.consumeCheck(board,ally,'Stealth'),true);
eq(engine.consumeCheck(board,ally,'Stealth'),false);
a.reaction=true;
eq(engine.dodge(a,11,true,true,false),11);
for(const args of [[false,true],[true,false]])bad(()=>engine.dodge(a,11,...args,true));
eq(engine.dodge(a,11,true,true,true),5);assert(!a.reaction);
bad(()=>engine.dodge(a,11,true,true,true));
console.log('PASS Mastermind · both roles through 5 · intrigue, Help, expiry, personal reaction, hostile input and cold replay');
