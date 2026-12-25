// Disposable boards and room checks. No private sources or saved campaigns.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const E=require('../campaign/dm-house-events43.cjs');
const powers=require('../campaign/session-powers43.cjs').create(E,{targets:()=>[],adjacent:()=>true});
const {Characters:C,Square:S,createTactics,TarocchiDeck44:D,ExpandedClasses44:X}=require('../campaign/game-runtime.cjs');
const {doc,m,K,mk,board,target,missile,hands}=require('./classes-board-fixture.cjs');

test('The shared encounter replays a paid attack and rejects a tampered deck, cross-seat action and duplicate',()=>{
 const party=K.party(K.defaults('tarocchi'),{...K.defaults('pugilist'),name:'Nova'});
 const T=require('./class-board54.cjs');
 let s=T.actors(m,1832,'tarocchi',party);
 C.creator2.seedPack(s.actors.hero,s.seed);
 const doIt=command=>{
   const next=command.kind==='engage'?T.engage(m,s):T.roll(m,s,{...command,revision:s.revision});
   T.verify(structuredClone(m),structuredClone(next));s=next;
 };
 doIt({kind:'engage'});
 const cast=aim=>({kind:'tactic',actorId:'hero',intent:{kind:'act',aim}});
 const paid=cast({action:'magic-missile',...missile});
 assert.throws(()=>doIt(paid));
 assert.throws(()=>doIt({...cast({action:'card-draw'}),actorId:'ally'}));
 doIt(cast({action:'card-draw'}));doIt(cast({action:'card-ready-32'}));
 doIt(cast({action:'card-clear'}));
 assert.deepEqual(s.actors.hero.cards.hand,[32,50,0,38,31]);
 doIt(cast({action:'card-ready-32'}));doIt(paid);
 assert.deepEqual(s.actors.hero.cards.discard,[32]);assert(!s.actors.ally.cards);
 assert.throws(()=>doIt(paid));
 for(const tamper of [c=>c.deck.reverse(),c=>c.owner='ally',c=>c.hand.push(32)]){
   const bad=structuredClone(s);tamper(bad.actors.hero.cards);
   assert.throws(()=>T.verify(structuredClone(m),bad));
 }
});

test('Force, partial draw, redraw, upcast and Ace retain their own action prices',()=>{
 const t=board('tarocchi',5,'mau');
 t.act('card-menu-force');t.act('card-menu-force-8');t.act('card-force-32');
 const h=()=>t.b.units.hero,first=h().cards;
 assert.deepEqual(first.hand,[32]);assert(!h().action&&h().bonus);
 t.act('card-draw-2');assert.equal(h().cards.hand.length,3);assert(!h().bonus);
 const id=h().cards.latest[0];t.act('card-retry-'+id);
 assert(t.ids().every(id=>id.startsWith('card-keep-')));
 t.act('card-keep-'+id);assert.equal(h().cards.choice.length,0);
 const a=board('tarocchi',5,'mau');
 a.act('card-menu-ace');a.act('card-menu-ace-8');a.act('card-ace-32');
 assert.throws(()=>a.act('magic-missile',missile));
 a.act('magic-missile',{...missile,slot:2});
 const u=a.b.units.hero;
 assert(!u.action&&u.bonus);assert.equal(u.cards.aced,1);
 assert.deepEqual(u.cards.discard,[32]);assert.deepEqual(u.slots,[0,0,0]);
});

test('Spades transfer, holder targeting, reversible selection and one-time activation',()=>{
 const c=board('tarocchi',3,'spades');
 c.act('card-draw');c.act('card-ready-32');c.act('card-store-magic-missile');
 const before=c.b.units.guardian.hp;
 c.act('card-pass-hero');assert(!c.ids().includes('card-release-hero'));c.act('end');
 const saved=structuredClone(c.b.units.ally.profile);
 c.act('card-release-hero');assert.deepEqual(c.ids(),['card-clear','magic-missile']);
 c.act('card-clear');assert.equal(c.b.units.hero.cards.kitty.holder,'ally');
 c.act('card-release-hero');
 assert.throws(()=>c.act('magic-missile',{...missile,slot:2}));
 assert.equal(c.b.units.guardian.hp,before);
 c.act('magic-missile',missile);
 assert(c.b.units.guardian.hp<before&&!c.b.units.ally.action);
 assert.deepEqual(c.b.units.ally.profile,saved);
 assert.equal(c.b.units.hero.cards.kitty,null);
 assert.deepEqual(c.b.units.hero.cards.discard,[32]);assert.throws(()=>c.act('card-release-hero'));
});

test('Poker pays all five cards once and applies only the accepted rider',()=>{
 for(const [seed,card,op,name,aim,n,pile] of hands()){
   const c=board('tarocchi',5,'poker',seed,'fighter',m,false,['heroism','thunderwave'].includes(name)?name:null);
   for(const id of ['draw','ready-'+card,op])c.act('card-'+id);
   const hp=c.b.units.guardian.hp;
   if(op==='four-of-a-kind')assert.throws(()=>c.act(name,{targets:['guardian','guardian']}));
   c.act(name,aim);const u=c.b.units.hero;
   assert(!u.action);assert.equal(u.cards.discard.length,n);assert.equal(u.cards.poker.length,pile);
   if(op==='straight-flush')assert.equal(hp-c.b.units.guardian.hp,15);
   if(op==='full-house')assert.equal(u.pokerFocus,u.focus);
   if(op.startsWith('two-pair'))assert.equal(c.b.log.filter(x=>String(x).includes('casts Ray of Frost')).length,2);
   assert(!c.b.pokerSave&&!c.b.pokerMax);
 }
});

test('Blackjack registers a confirmed hit and keeps the face-up pile through replay',()=>{
 const c=board('tarocchi',3,'blackjack',1833,'fighter',m,true);
 c.act('end');if(c.b.active==='guardian')c.step({kind:'auto'});
 assert.deepEqual(c.b.units.hero.cards.pile,[6]);assert(c.ids().includes('card-ready-6'));
});

function room(cls,path){
 const partyBuild=K.party(K.defaults(cls),{...K.defaults('fighter'),name:'Nova'});
 const s=E.start({inventory:{entry:'sample'}},{play:'a'.repeat(32),seed:14,partyBuild});
 s.sheets.hero=mk(cls,3,path);return s;
}
function click(s,id){
 const out=[];powers.options(s,(op,key,label,verb)=>out.push({op,key,label,verb,mode:null}));
 const c=out.find(x=>x.key.id===id);assert.ok(c,id);
 powers.perform(s,c,[]);
}
test('Investigation and Persona apply only to an authorized active check',()=>{
 for(const [club,resource,skill] of [['bloodhound-bruisers','moxie','Investigation'],['arena-royale','persona','Persuasion']]){
   const s=room('pugilist',club),a=s.sheets.hero,before=a.resources[resource];
   if(resource==='persona')click(s,'ring-persona');
   click(s,'class-boost');click(s,'class-boost');assert(!s.members.hero.classBoost);
   click(s,'class-boost');
   E.test(s,'hero',skill,10,{passive:true});E.test(s,'hero','Athletics',10);
   assert.equal(a.resources[resource],before);
   const r=E.test(s,'hero',skill,10);
   assert.equal(r.classBoost.resource,resource);assert.equal(a.resources[resource],before-1);
   assert(!s.members.hero.classBoost);
   if(resource==='moxie')assert.equal(r.mode,'advantage');
   else assert.equal(r.classBoost.bonus,C.profile(a).mods.str);
   assert(!E.test(s,'hero',skill,10).classBoost);
 }
});

function replies(c){
 const out=[];
 require('../campaign/dm-house-board43.cjs').project({board:c.b,party:c.s.members},c.s.actors,{},c.T,
   (_,intent,label)=>out.push({intent,label}));
 return out;
}
test('Off-turn decisions require a measured retreat, honor Dread Hand and stop a pinned target',()=>{
 const retreat=(path,seed)=>board('pugilist',5,path,seed,'fighter',{...doc,start:{hero:[2,1],ally:[2,2]}},true,null,true);
 const c=retreat('hand-of-dread',1360);
 c.act('pug-dread');c.act('end');c.step({kind:'auto'});
 assert.equal(c.b.pending.kind,'opportunity');
 assert.throws(()=>c.step({kind:'react',accept:true,pin:true}));
 c.step({kind:'react',accept:true});
 assert.equal(c.b.pending.kind,'pug-retry');
 const opts=replies(c);
 assert.equal(opts.length,2);
 const hit=opts.find(x=>x.intent.follow).intent;
 assert.throws(()=>c.step({...hit,follow:{attackId:'mace',target:'guardian'}}));
 c.step(hit);assert.equal(c.b.pending,null);assert.throws(()=>c.step(hit));
 const f=retreat('squared-circle',1357);
 f.act('end');f.step({kind:'auto'});
 const before=f.b.units.hero.resources.moxie;
 const pin=replies(f).find(x=>x.intent.pin).intent;
 f.step(pin);
 assert.equal(f.b.units.hero.resources.moxie,before-1);
 assert.equal(f.b.units.guardian.grabbedBy,'hero');assert.equal(f.b.units.guardian.r,2);
});
test('A fully countered attack allows only the equipped club weapon and unarmed return',()=>{
 const {fixture,act}=require('./pugilist44-board.cjs');
 const f=fixture('sweet-science',5,{solo:true,seed:1357,kit:{'gear-primary':['quarterstaff'],'gear-ready':['quarterstaff']}});
 let b=f.b;for(const d of [act('end'),{kind:'auto'},{kind:'react',accept:true}])b=f.step(b,d);
 const choices=replies({...f,b}).filter(x=>x.intent.follow);
 assert.deepEqual(choices.map(x=>x.intent.follow.attackId),['unarmed','quarterstaff']);
 assert.throws(()=>f.step(b,{kind:'react',accept:true,follow:{target:'guardian',attackId:'mace'}}));
 for(const {intent} of choices)assert.equal(f.step(b,intent).pending,null);
});
test('Twenty-one is optional, expires independently, skips passive checks and replaces one active die',()=>{
 const s=room('tarocchi','blackjack'),a=s.sheets.hero;
 C.creator2.seedPack(a,6);
 for(let turn=1;turn<=3;turn++)
   a.cards=D.step(a.cards,X.profile(C.profile(a)),{kind:'hit',turn,source:'a'}).state;
 assert.equal(a.cards.blackjack,60);
 click(s,'next-blackjack');
 const cold=structuredClone(s);
 E.tick(cold,60,[]);assert(!cold.members.hero.nextBlackjack);assert(!cold.sheets.hero.cards.blackjack);
 const dice=s.dice;
 E.test(s,'hero','Perception',10,{passive:true});assert(s.members.hero.nextBlackjack);
 const roll=E.test(s,'hero','Investigation',10);
 assert(roll.blackjack);assert.equal(s.dice,dice);
 assert.equal(roll.total,21+C.profile(a).skills.Investigation);
 assert(!a.cards.blackjack&&!s.members.hero.nextBlackjack);
 assert(!E.test(s,'hero','Investigation',10).blackjack);assert(s.dice>dice);
});

test('Spades uses the original spell data on a noncaster, including concentration and residual marks',()=>{
 for(const id of ['heroism','witch-bolt','shocking-grasp','ray-of-sickness','chill-touch']){
   const small=['shocking-grasp','chill-touch'].includes(id);
   const c=board('tarocchi',5,'spades',1832,'fighter',m,false,small?null:id);
   for(const op of ['draw','ready-38','store-'+id,'pass-hero'])c.act('card-'+op);
   c.act('end');c.act('card-release-hero');
   c.act(id,{slot:small?0:2,target:id==='heroism'?'ally':'guardian'});
   const u=c.b.units.ally;
   assert(!u.profile.prepared.includes(id));
   assert.deepEqual(c.b.units.hero.cards.discard,[38]);
   if(['heroism','witch-bolt'].includes(id)){
     assert.equal(u.focus,id);assert.equal(u.focusCard.attack,c.b.units.hero.profile.spellAttack);
     const bad=structuredClone(c.b);bad.units.ally.focusCard.holder='hero';
     assert.throws(()=>c.T.validate(bad,c.s));
     c.act('end-focus');assert(!c.b.units.ally.focusCard);
   }else assert.equal(u.cardReceipts[id].holder,'ally');
 }
});
