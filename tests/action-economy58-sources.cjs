'use strict';
// Focused consumer cases for the accounting model. Each original reader
// produces and pays its own effects. No mock grant or paid entitlement.
const A=require('node:assert/strict'),path=require('node:path');
const api=name=>require(path.resolve(name+'.cjs'));
const G=api('campaign/unified-combat').ActionEconomy;
function spell(){
 const H=api('campaign/spell-levels/3/haste');
 const {fixture,pay,event,change,dismiss,p}=api('tests/spell-levels/3/haste');
 const f=fixture('hero',H.id,3),{s,other}=f;
 s.units[other].position=p(6,0);
 const cast=pay(f).next;
 A.equal(G.spellGrant(H,cast,other),null);
 const t=change(cast,other),grant=G.spellGrant(H,t,other);
 A.equal(grant.kind,'spell');
 A.equal(G.spellGrant(H,{...t,pending:{}},other),null);
 const use=event(t,other,'extra','hero',{option:'run',use:'dash',turn:t.turnNo,effectiveSpeed:60});
 A.throws(()=>G.useSpell(H,t,{...use,use:'attack',count:2,weapon:true}));
 A.throws(()=>G.useSpell(H,t,{...use,use:'cast'}));
 const after=G.useSpell(H,t,use);
 A.equal(after.units[other].remaining-t.units[other].remaining,60);
 A.equal(after.turn.actions,t.turn.actions);
 A.throws(()=>G.useSpell(H,after,{...use,revision:after.revision}));
 A.equal(G.spellGrant(H,dismiss(after,'hero'),other),null);
}
function board(){
 // Same approved Poker payment and deck as the focused fixture in poker44.
 const {Characters:C,TarocchiDeck44:D,ExpandedClasses44:X,Square:S,createTactics}=api('campaign/game-runtime');
 const source=require(path.resolve('campaign/square.json'));
 const doc={...source,startLevel:1,rest:true,encounter:{...source.encounter,at:[2,4],template:'dire-wolf'}};
 const K=C.creator2,tarot=K.defaults('tarocchi');
 tarot.picks['class-known']=['magic-missile','cure-wounds'];
 const input=K.party(tarot,{...K.defaults('fighter'),name:'Nova'});
 const s=api('tests/class-board54').actors(doc,230,'tarocchi',input);
 let a=s.actors.hero;
 for(const level of [2,3]){
   const picks=level===3?{'growth-subclass':['poker']}:{};
   a=C.growth.apply(a,{level,picks:C.growth.options(a,level,picks).picks});
 }
 s.actors.hero=a;a.hp--;
 a.cards=D.step(D.create(42,'hero'),X.profile(C.profile(a)),{kind:'draw'}).state;
 const grid=S.map(doc).adapter(s),T=createTactics(grid);
 let b=T.create(s,s.floor,{guardian:undefined});
 T.validate(b,s);
 const act=(action,args={})=>{b=T.step(b,T.owner(b),{kind:'act',aim:{action,...args}})};
 const value=()=>G.budget({actor:'hero',sheets:s.actors,members:{hero:{status:'alive'}},fight:{party:s.members,board:b}});
 A.equal(value().granted,0);
 act('card-ready-34');act('card-flush-haste');act('cure-wounds',{slot:1,target:'hero'});
 A.equal(value().granted,1);A.equal(value().action,0);
 A(!G.permits(G.boardGrant(b,b.units.hero),'hero',b.round,'cast'));
 require('./action-economy58-other-turn.cjs')(s,b,T,grid);
 const before=b.units.hero.move;
 act('poker-dash');
 A.equal(b.units.hero.move-before,60);
 A.equal(value().granted,0);
 A.throws(()=>act('poker-disengage'));
}
function field(){
 const {fixture,list,step}=require('./action-economy58-fixture.cjs');
 const take=(s,action,extra=false)=>step(s,list(s).find(c=>c.key.action===action&&!!c.key.granted===extra));
 const grant=s=>{
  step(s,list(s).find(c=>G.isGrant(c.key)&&c.key.key==='ally'),true);
  take(s,'end');
 };
 const pal=fixture('paladin',18);
 grant(pal);take(pal,'strike',true);
 A.equal(pal.fight.strikeChoice.kind,'divine-smite');
 A.equal(G.budget(pal),null);
 const saved=JSON.parse(JSON.stringify(pal)),slot=pal.sheets.ally.slots[0];
 take(pal,'divine-smite');take(saved,'decline-strike');
 A.equal(pal.sheets.ally.slots[0],slot-1);A.equal(saved.sheets.ally.slots[0],slot);
 for(const s of [pal,saved]){
   A.deepEqual(G.budget(s),{v:1,action:1,bonus:1,attacks:0,granted:0});
   take(s,'dodge');A.equal(G.budget(s).action,0);
 }
 const fighter=fixture('fighter');
 grant(fighter);take(fighter,'dodge');
 const surge=fighter.sheets.ally.surge;
 A.equal(G.budget(fighter).action,0);
 take(fighter,'surge');
 A.equal(fighter.sheets.ally.surge,surge-1);
 A.equal(G.budget(fighter).action,1);
 A.equal(G.budget(fighter).granted,1);
 take(fighter,'disengage',true);
 A.equal(G.budget(fighter).granted,0);A.equal(G.budget(fighter).action,1);
}
function later(){
 const {fixture,list,step}=require('./action-economy58-fixture.cjs');
 const s=fixture(),f=s.fight;
 // The ally already acted in the current round, before the caster.
 f.order=['ally','hero','enemies'];f.index=1;
 step(s,list(s).find(c=>G.isGrant(c.key)&&c.key.key==='ally'),true);
 A.equal(f.effects.ally.extraTime.turn,f.round+1);
 A.equal(G.budget(s).granted,0);
 step(s,list(s).find(c=>c.key.action==='end'));
 while(f.reaction){
  A.equal(G.budget(s),null);
  step(s,list(s).find(c=>c.key.action==='decline'));
 }
 A.equal(f.round,2);A.equal(s.actor,'ally');
 A.equal(G.budget(s).granted,1);
 const choose=list(s).find(c=>c.key.action==='dash'&&c.key.granted);
 step(s,choose);A.equal(G.budget(s).granted,0);
 A.equal(G.budget(s).action,1);
}
for(const fn of [spell,board,field,later]){
 if(process.argv.length>2&&!process.argv.slice(2).includes(fn.name))continue;
 fn();console.log('PASS '+fn.name);
}
