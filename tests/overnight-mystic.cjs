'use strict';
// Disposable host decisions. Only the logged offer is selectable.
const assert=require('node:assert/strict');
const M=require('../campaign/character-build/mystic/index.cjs');
const R=require('../campaign/mystic/index.cjs');
const C=require('../campaign/game-runtime.cjs').Characters;
const point=q=>({q,r:0,z:0});
const creature=(q,maxHp=40)=>({maxHp,hp:maxHp,saves:{cha:0,int:0,dex:0,con:0},place:'room',position:point(q),bodyPlan:'humanoid'});
function context(ids,level,actor='hero'){
  let history=[],context;
  for(let n=1;n<=level;n++){
    const f=M.sample('avatar',actor,history);
    if(n===1)f.picks.talents=['mind-thrust'];
    if(n%2&&ids[(n-1)/2])f.picks.disciplines=[ids[(n-1)/2]];
    const r=M.bindings['mystic.preview']({row:{},...f});
    assert(r.eligible,r.reasons?.join(', '));
    history=r.grants[0].history;
    context={...f.context,history};
  }
  return context;
}
const event=(kind,data={},actor='hero')=>({event:true,actor,kind,...data});
const start=(serial,actor='hero',clock=serial*6)=>event('start',{serial,clock},actor);
const end=actor=>event('end',{},actor);
const next=(n,actor='hero')=>[end(actor),start(n,actor)];
const rest=(actor,complete=true)=>event('rest',{authorized:true,rest:'long',complete},actor);
const power=(id,mode,cost,target,extra={})=>({actor:'hero',kind:'power',allowed:true,id,mode,cost,
  ...(target?{target,targetApproved:true,clear:true,visible:true}:{}),...extra});
const pick=(mode,cost,target='foe',extra={})=>{
  const t=M.powers.tiers.find(t=>t.mode===mode);
  return power(t.power,mode,cost,target,extra);
};
const cases=[];
function run(ids,level,steps,prepare=()=>{}){
  const hero=context(ids,level);
  const config={roster:{hero},units:{hero:creature(0,M.rebuild(hero).profile.maxHp),foe:creature(1)},offers:{}};
  prepare(config);
  let revision=0;
  const commands=steps.map(({deny=false,verify, ...o},i)=>{
    const offer='pick-'+i;
    config.offers[offer]={...o,revision,verified:true};
    const cmd={offer,request:'r-'+i,revision,actor:o.actor};
    if(!deny)revision++;
    return {deny,verify,cmd,event:o.event};
  });
  const b=R.open(config);
  let s=b.start();
  for(const {deny,verify,cmd,event} of commands){
    const send=event?b.observe:b.send;
    if(deny){assert.throws(()=>send(s,cmd));continue}
    if(verify==='probe'){
      const before=structuredClone(s);
      const quote=b.quote(s,cmd);
      assert.equal(quote.before,14);assert.equal(quote.after,11);
      assert.deepEqual(s,before);
      for(const change of [{actor:'ally'},{cost:1},{target:'hero'},{result:1},{revision:0}])
        assert.throws(()=>b.send(s,{...cmd,...change}));
    }
    if(event&&s.revision===0)assert.throws(()=>b.send(s,cmd));
    s=send(s,cmd);
    if(verify==='probe'){
      const {head,text}=b.checkpoint(s);
      assert.deepEqual(b.send(b.restore(text,head),cmd),s);
      assert.throws(()=>b.restore(text+' ',head));
      assert.throws(()=>b.send({...s,clock:9000},cmd));
    }else verify?.(s,s.entries.at(-1).result);
  }
  cases.push(s.revision);
  return s;
}
const rows=R.review();
assert.equal(rows.length,48);
assert.equal(new Set(rows.map(t=>t.id)).size,48);
assert.equal(rows.filter(t=>t.status==='bounded').length,13);
const deny=o=>({...o,deny:true});
const see=(o,verify)=>({...o,verify});
if(process.argv[2]!=='interrupts'){
const guile='exp-nomadic-guile',blast='psionic-blast';
const disguise={actor:'hero',allowed:true,kind:'disguise',canSpeak:true,freeHand:true,castingAllowed:true,
  place:'room',appearanceReviewed:true,bodyPlan:'humanoid',heightDeltaInches:5,appearance:'traveler'};
run([guile,'psychic-assault'],3,[
  start(1),deny(pick(blast,4)),deny(pick('exp-hibernate',5)),
  see(pick(blast,3,'foe',{dice:[3,4,5],recovery:true,recoveryAllowed:true}),'probe'),
  deny(pick(blast,1,'foe',{dice:[1]})),
  see(end(),s=>{assert.equal(s.units.foe.hp,28);assert.equal(s.units.hero.hp,s.units.hero.maxHp)}),
  rest('hero',false),see(start(2),s=>assert.equal(s.seats.hero.psi,11)),
  power('psychic-assault','focus',0),see(power('mind-thrust',null,0,'foe',{dice:[1,6]}),s=>assert.equal(s.units.foe.hp,20)),
  ...next(3),power(guile,'exp-a-new-face',1),deny(disguise),...next(4),
  deny({...disguise,heightDeltaInches:13}),see(disguise,s=>{
    assert.equal(s.effects[0].ref,'traveler');assert.equal(s.effects[0].until-s.clock,3600);
    assert.equal(s.seats.hero.psi,10);
  }),end(),rest('hero'),start(5,'hero',3800),deny(disguise),
  see(event('incapacity',{value:true}),s=>{assert.equal(s.seats.hero.focus,null);assert.equal(s.seats.hero.psi,14)})
],({units})=>units.hero.hp-=3);
const native=C.create(C.defaults('fighter'),'ally');
native.wind=0;native.hp-=8;
const hibernate=pick('exp-hibernate',5,'ally',{restApproved:true,allied:true,options:{dice:1},dice:[2]});
run(['exp-mantle-of-serenity'],5,[
  start(1),deny({...hibernate,restApproved:false}),see(hibernate,s=>{
    assert.equal(s.units.ally.native.wind,1);assert.equal(s.units.ally.native.hitDice,native.hitDice-1);
    assert(s.units.ally.hp>native.hp);
  }),end(),rest('hero'),start(2),deny(hibernate),end(),rest('ally'),start(3),
  see({...hibernate,options:{},dice:[]},s=>assert.equal(s.seats.hero.psi,22))
],({units})=>units.ally={...creature(2,C.profile(native).maxHp),hp:native.hp,native});
const swap=pick('exp-vitality-transfer',3,'foe',{willing:true});
run(['exp-mastery-of-life-and-death'],3,[start(1),deny({...swap,willing:false}),
  deny({...swap,target:'odd'}),see(swap,s=>{assert.equal(s.units.hero.hp,s.units.hero.maxHp/2);assert.equal(s.units.foe.hp,40)})],
  ({units})=>{units.foe.hp=20;units.odd={...creature(3,47),hp:1}});
const hit=require('../campaign/spell-engine/rolls.cjs').resolve({kind:'attack',dc:13,mod:2},()=>17);
const reaction=power(guile,'exp-turn-the-tables',3,null,{trigger:{source:'foe',target:'hero',pending:true,
  kind:'attack',revision:1,prior:hit},dice:[1]});
run([guile],3,[start(1,'foe'),deny({...reaction,trigger:{...reaction.trigger,source:null}}),
  see(reaction,(s,r)=>{assert.equal(r.result.roll.passes,false);assert.equal(R.modifiers(s,'save','foe').disadvantage,1)}),
  end('foe'),see(start(2,'foe'),s=>assert.equal(R.modifiers(s,'attack','hero','foe').advantage,1)),
  see(end('foe'),s=>assert.equal(s.tables.length,0))]);
const penitence=pick('exp-penitence',5,'foe',{dice:[2]});
const damage=(amount,type='force')=>event('damage',{target:'hero',amount,type,singleSource:true,dice:[18]},'foe');
run(['exp-crown-of-regret','exp-titanic-presence'],5,[
  start(1),event('concentration',{replacing:null,spell:'bless'}),deny(penitence),
  {...penitence,replacing:'spell/bless'},see(damage(8),s=>assert.equal(s.units.foe.hp,36)),...next(2),
  deny(pick('exp-provoke',2)),see(pick('exp-provoke',1,'foe',{dice:[1,5]}),s=>assert(!R.allowedAttack(s,'foe','ally'))),
  end(),start(3,'foe'),see(end('foe'),s=>assert(R.allowedAttack(s,'foe','ally'))),
  see({...damage(1),dice:[1]},s=>assert.equal(s.seats.hero.concentration,null))
],({units})=>units.foe.resist=['psychic']);
const grant=pick('exp-elegy',3,'fallen');
const use={kind:'elegy',actor:'hero',allowed:true,target:'foe',clear:true,inReach:true,targetApproved:true,dice:[1,2,3,4,5]};
const corpse=({units})=>{units.fallen={...creature(2),hp:0,dead:true,type:'celestial'};units.foe.hp=1};
run(['exp-nomadic-legend'],3,[start(1),deny(grant)],corpse);
run(['exp-nomadic-legend'],5,[start(1),grant,see(use,s=>{
  assert.equal(s.units.foe.hp,16);assert.equal(s.seats.hero.psi,24);
}),...next(2),deny(use)],corpse);
const cell=q=>({position:point(q),visible:true,clear:true,open:true});
const summon=power('mastery-of-light-and-darkness','shadow-beasts',3,null,{cells:[cell(2),cell(3)],combat:true,dice:[13]});
run([summon.id],3,[start(1),deny({...summon,cells:[cell(1),cell(2)]}),deny({...summon,cells:[cell(2),cell(13)]}),
  see(summon,s=>assert.equal(s.units['shadow-1-1'].initiative,15)),end(),
  see(start(2,'hero',66),s=>assert.deepEqual(Object.keys(s.units),['hero','foe']))]);
run(['exp-mastery-of-nature'],5,[start(1),pick('exp-regrowth',5,'foe',{noAcidOrFire:true}),end(),
  see(start(2,'foe'),s=>assert.equal(s.units.foe.hp,16)),end('foe'),
  event('damage',{target:'foe',type:'acid',amount:1,singleSource:true}),deny(start(3,'foe'))],({units})=>units.foe.hp=1);
}
if(process.argv[2]!=='base'){
const life='exp-mastery-of-life-and-death';
const drain={kind:'drain',actor:'hero',allowed:true,target:'foe',targetApproved:true,clear:true,dice:[1,2,3]};
run([life],3,[start(1),pick('exp-energy-drain',2,'foe',{dice:[20]}),...next(2),
  deny({...drain,target:'hero'}),see(drain,s=>{
    assert.equal(s.seats.hero.psi,12);assert.equal(s.seats.hero.concentration.until,66);
    assert.equal(s.units.foe.hp,35);
  }),end(),start(3,'hero',66),deny(drain)]);
const guile='exp-nomadic-guile';
const luck=pick('exp-bestow-luck',5,'hero',{lucky2014:true,noExistingLucky:true});
const prior=require('../campaign/spell-engine/rolls.cjs').resolve({kind:'save',dc:13,mod:2},()=>2);
const trigger={id:'save-1',source:'hero',kind:'save',prior,pending:true,revision:4};
run([guile],5,[start(1),luck,...next(2),deny(luck),{kind:'luck',actor:'hero',allowed:true,trigger,dice:[18]},
  deny(end()),see({kind:'keep',actor:'hero',allowed:true,id:'save-1',keep:'alternate'},(s,r)=>{
    assert.equal(r.result.roll.passes,true);assert.equal(s.units.hero.luck,2);
  }),end(),see(rest('hero'),s=>assert.equal(s.units.hero.luck,undefined))]);
const spikes=pick('exp-toxic-spines',2,'foe',{attackApproved:true,dice:[16,4,7]});
const bolt=pick('exp-breath-of-the-bronze-dragon',3,'foe',{attackApproved:true,dice:[13,3,4,5]});
run([spikes.id,bolt.id],3,[start(1),deny({...bolt}),see({...bolt,noSecondaryTargets:true},s=>assert.equal(s.units.foe.hp,28)),
  ...next(2),see(spikes,s=>assert.equal(s.units.foe.hp,17)),end(),start(3,'foe'),
  see({...end('foe'),dice:[3,4]},s=>{assert.equal(s.spines.length,0);assert.equal(s.units.foe.hp,10)})],
  ({units})=>Object.assign(units.foe,{ac:11,conditionImmunities:['poisoned']}));
}
console.log(JSON.stringify({review:rows.length,bounded:rows.filter(t=>t.status==='bounded').length,journeys:cases.length,
  accepted:cases.reduce((a,b)=>a+b,0)}));
