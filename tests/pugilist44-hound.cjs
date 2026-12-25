'use strict';
// The shared writer, not the class, chooses a free cell on this public square.
const {fixture,act,enemy,assert,eq,copy,cold}=require('./pugilist44-board.cjs');
const {Hound44:H}=require('../campaign/game-runtime.cjs');
const P=require('../game/pugilist44.js');
const path='dog-and-hound',bad=fn=>assert.throws(fn);
const rolls=(b,r)=>r.rolls.slice(b.rolls.length).map(x=>x.kind);
for(const [n,maxHp,ac,attack,damage]of [[3,11,15,6,4],[4,16,15,6,4],[5,22,16,7,5]]){
 const p=P.houndStats(n);eq([p.maxHp,p.ac,p.attack,p.damage],[maxHp,ac,attack,damage]);
 eq(p.saves.str,1+(n===5?3:2));eq(p.saves.int,-4+(n===5?3:2));eq(p.hitDice,n-1);
}
bad(()=>P.houndStats(2));bad(()=>P.houndStats(6));
assert(P.houndPerception('hearing')&&P.houndPerception('smell')&&!P.houndPerception('sight'));
const move=cell=>({kind:'act',aim:{action:'hound-move',cell}});
for(const [id,seed]of [['hero',1356],['ally',123]]){
 const {b,T,step,map:M,validate}=fixture(path,5,{id,seed});
 const owner=s=>s.units[id],dog=s=>owner(s).hound;
 eq(T.owner(b),id);eq(H.tokens(b).length,1);
 eq(H.tokens(b)[0].owner,id);assert(!b.order.includes('hound-'+id));
 const cmds=T.actions(b).filter(x=>x.id.startsWith('pug-hound-')&&!x.reason);
 eq(cmds.length,5);
 const attack=enemy('pug-hound-attack');
 const preview=step(b,{...attack,kind:'aim'});
 const cancel=step(preview,{kind:'cancel'});
 assert(!dog(cancel).acted&&owner(cancel).bonus);eq(cancel.rolls,b.rolls);
 const hit=step(preview,{kind:'confirm'});
 assert(!owner(hit).bonus&&owner(hit).action&&dog(hit).acted);
 eq(rolls(b,hit).filter(k=>k==='hound-attack').length,2);
 eq(owner(hit).resources,owner(b).resources);bad(()=>step(hit,attack));
 if(id==='hero'){
   eq(rolls(b,hit).slice(2),['hound-bite','hound-bite','hound-knockdown']);
   const damage=hit.rolls.slice(b.rolls.length).filter(x=>x.kind==='hound-bite').reduce((s,x)=>s+x.value,5);
   eq(hit.units.guardian.hp,b.units.guardian.hp-damage);
 }
 eq(dog(step(b,act('pug-hound-dash'))).move,80);
 assert(dog(step(b,act('pug-hound-dodge'))).dodge);
 const free=step(b,act('pug-hound-disengage'));
 assert(dog(free).disengaged);
 const helped=step(b,enemy('pug-hound-help'));
 eq(dog(helped).help,'guardian');
 const used=step(helped,enemy('strike'));
 eq(dog(used).help,null);eq(rolls(helped,used).filter(k=>k==='attack').length,2);
 const brace=owner(step(b,act('pug-brace'))).pugilist;
 assert(brace.tempHp>0);eq(brace.hound.tempHp,brace.tempHp);
 for(const cmd of [act('pug-dash'),enemy('pug-shove')]){
   const joint=step(b,cmd);eq(dog(joint).move,80);eq(owner(joint).resources.moxie,2);
   bad(()=>step(joint,attack));
 }
 const destinations=M.neighbors(dog(b)).map(move);
 const safe=destinations.find(({aim})=>{const p=T.preview(b,aim);return !p.reason&&!p.risk});
 const risky=destinations.find(({aim})=>T.preview(b,aim).risk);
 const walked=step(b,safe);eq(dog(walked).move,40-T.preview(b,safe.aim).cost);
 bad(()=>step(b,move({q:owner(b).q,r:owner(b).r})));
 const far=step(b,risky);bad(()=>step(far,attack));bad(()=>step(far,enemy('pug-hound-help')));
 assert(!far.units.guardian.reaction);
 const left=step(free,risky);assert(left.units.guardian.reaction);
 eq(owner(left).pugilist.hound,owner(b).pugilist.hound);
 if(id==='hero')assert(owner(far).pugilist.hound.hp<22);
 const first=step(b,enemy('strike'));
 for(const [mode,n] of [['first',1],['second',1],['both',2]]){
   const pair={kind:'act',aim:{action:'pug-one-two-'+mode,targets:['guardian','guardian']}};
   bad(()=>step(b,pair));
   const result=step(first,pair);
   const dice=rolls(first,result).filter(k=>k==='attack'||k==='hound-attack');
   eq(dice.filter(x=>x==='hound-attack').length,n*2);
   eq(dice[0],mode==='second'?'attack':'hound-attack');
   eq(owner(result).resources.moxie,2);assert(!owner(result).bonus&&dog(result).acted);
   bad(()=>step(result,pair));
 }
 for(const change of [{q:owner(b).q,r:owner(b).r},{move:85},{acted:false,dodge:true},{owner:'other'}]){
   const tmp=copy(b);Object.assign(dog(tmp),change);bad(()=>validate(tmp));
 }
 const api={M,enemy:t=>t.id==='guardian',primary:a=>a.profile.primary,
   attackRow:(a,id)=>a.profile.attacks.find(w=>w.id===id),ac:t=>t.profile.ac,
   roll:(s,u,kind,sides=20)=>{const value=sides===20?15:2;s.rolls.push({actorId:u.id,kind,value,sides});return value},
   testRoll:()=>({total:10}),blessing:()=>0,resisted:(t,n)=>n,log:()=>{},
   hurt:(s,t,n)=>{t.hp=Math.max(0,t.hp-n)}};
 const pets=H.create(api);
 const original=pets.hound(b,owner(b));
 for(const missing of [{hound:undefined},{commandHound:undefined},{hound:()=>null},
   {hound:()=>({...original,owner:'wrong'})},{hound:()=>({...original,hp:1})},{canHear:()=>false}]){
   const hooks=P.create({...api,hound:pets.hound,commandHound:pets.commandHound,...missing});
   const state=copy(b);
   bad(()=>hooks.perform(state,owner(state),act('pug-hound-dodge').aim));
   eq(state,b);
 }
 const next=copy(helped);pets.begin(next,owner(next));assert(!dog(next).help&&!dog(next).acted);
 const fallen=copy(b);owner(fallen).hp=0;owner(fallen).reaction=false;
 eq(P.houndMode(owner(fallen)),'protect');
 pets.begin(fallen,owner(fallen));assert(dog(fallen).dodge&&dog(fallen).acted);
 eq(P.houndMode(owner(b),false),'independent');
 // Isolate a provocation with the owner's reaction already spent.
 const guard=cold(b),foe=guard.units.guardian;owner(guard).reaction=false;
 pets.opportunity(guard,foe,dog(guard));assert(dog(guard).reaction);
 pets.opportunity(guard,foe,{q:0,r:0});assert(!dog(guard).reaction);
 eq(foe.hp,b.units.guardian.hp-9);assert(foe.prone);
 pets.opportunity(guard,foe,{q:0,r:0});eq(foe.hp,b.units.guardian.hp-9);
}
const lost=fixture(path,5,{edit:a=>a.pugilist.hound.hp=0});
eq(H.tokens(lost.b),[]);bad(()=>lost.step(lost.b,act('pug-hound-dodge')));
const injured=copy(lost.b.units.hero);injured.pugilist.hound={hp:22,tempHp:4};
eq(P.houndHurt(injured,7),19);
bad(()=>P.bond(injured,28800,true,false));
eq(P.houndHurt(injured,50),0);assert(!P.houndMode(injured));
for(const args of [[28799,true,false],[28800,false,false],[28800,true,true]])
 bad(()=>P.bond(injured,...args));
P.bond(injured,28800,true,false);eq(injured.pugilist.hound,{hp:22,tempHp:0});
console.log('PASS Dog & Hound · both seats, 3 levels, 5 commands, joint costs, 3 delegation orders, movement, independent reaction, recovery and refusals');
