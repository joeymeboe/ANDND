'use strict';
// Disposable reader, one earned caster per spell. No saved campaign.
const {assert,setup,cold,view,point}=require('../dm-spell-instant.cjs');
const library=require('../spell-source-join.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {bind}=require('../../campaign/spell-build/bind.cjs');
const {definitions,build}=require('../../campaign/spell-build/integration/durations.cjs');
const T=require('../../game/spell-timing.js');
const Links=require('../../campaign/spell-engine/links.cjs');
const Focus=require('../../campaign/spell-focus.cjs');
const A=require('../../campaign/spell-engine/attacks.cjs');
const Roll=require('../../campaign/spell-engine/rolls.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const Stride=require('../../campaign/spell-world/stride.cjs');
const scene=s=>({...view(s),id:'room'}),lookup=(s,k)=>s.offers[k];
const ids=definitions.map(d=>d.id);
const handlers=bind(library,ids,new Map(ids.map(id=>[id,{lookup}])));
const engine=create(library,scene,handlers);
const none=()=>assert.fail('Unexpected roll');
const event=(s,fields)=>({actor:'hero',caster:'hero',instance:2,revision:s.revision,verified:true,
  stamp:s.sceneStamp,...fields});
function next(s,actor){
  const n={...cold(s),turn:T.next(s.turn,actor),turnNo:s.turnNo+1,revision:s.revision+1};
  return Links.reconcile(s,n);
}
function cast(id,rank,targets=[],extras={},prepare=()=>{}){
  const h=handlers.find(h=>h.id===id),{s,q}=setup(h,'hero',rank);
  s.turnNo=1;s.areas={};s.units.ally.position=point(1);
  Object.assign(q,{targets,decision:'pick',mode:rank?'slot':'cantrip'});
  const a={actor:q.actor,revision:s.revision,spell:id,rank,reviewed:true,subjects:targets,
    place:'room',stamp:s.sceneStamp,...extras};
  s.offers={hero:{pick:a}};
  prepare(s,q,a);
  const copy=cold(s),quote=engine.quote(s,q);
  const draw=sides=>{assert.equal(sides,4);return 3};
  const n=engine.commit(s,q,cold(quote),null,draw);
  assert.deepEqual(copy,s);
  assert.equal(n.last.local.id,id);
  if(rank)assert.equal(n.casters.hero.pools['slot-'+rank].remaining,s.casters.hero.pools['slot-'+rank].remaining-1);
  assert.throws(()=>engine.commit(n,q,quote,null,none));
  return {s:cold(n),h};
}
function verify(){
  assert.equal(handlers.length,9);
  assert.throws(()=>build({...definitions[0],seconds:60},lookup));
  {
    const {s,h}=cast('blade-ward',0,[],{nextCasterTurn:3});
    const n=next(next(s,'ally'),'hero');
    assert.equal(h.resist(n,'hero',true).length,3);
    assert.deepEqual(h.resist(n,'hero',false),[]);
    A.damage(n,{id:'hero'},{type:'piercing',sum:7},{hit:{actor:'guardian',weapon:true}},none);
    assert.equal(n.units.hero.hp,117);
    assert.deepEqual(h.resist(next(n,'ally'),'hero',true),[]);
  }
  {
    const {s,h}=cast('true-strike',0,['ally'],{nextCasterTurn:3});
    const n=next(next(s,'ally'),'hero');
    assert.equal(h.modifiers(s,'hero','ally').advantage,0);
    h.spend(n,'hero','guardian');
    assert.equal(h.modifiers(n,'hero','ally').advantage,1);
    const roll=Roll.attackRoll(n,'hero','ally',false,{kind:'attack',dc:13,mod:2},()=>1);
    assert.equal(roll.die.length,2);
    assert.equal(Focus.current(n,'hero'),null);
  }
  {
    const {s,h}=cast('shillelagh',0,[],{touch:true,item:'oak',instance:'oak1'},(s,q)=>{
      const item={id:'oak',instance:'oak1',type:'melee-weapon',weapon:'club',owner:'hero',
        held:true,quantity:1,wooden:false};
      s.casters.hero.components.items.push(item);s.units.hero.scores.str=12;
      assert.throws(()=>engine.quote(s,q));item.wooden=true;
    });
    const m={id:'oak',instance:'oak1',reviewed:true,ordinary:true,ability:'str',
      count:1,sides:4,type:'bludgeoning',attack:6,flat:1,magical:false};
    const p=h.profile(s,event(s,{reviewed:true,useCasting:true}),m);
    assert.deepEqual([p.ability,p.attack,p.flat,p.sides,p.magical],['wis',9,4,8,true]);
    s.casters.hero.components.items[1].held=false;
    assert(!h.active(s,'hero'));
  }
  {
    const {s,h}=cast('expeditious-retreat',1,[],{dash:true},s=>
      Object.assign(s.units.hero,{speedFeet:30,remaining:15}));
    assert.equal(s.units.hero.remaining,45);
    const n=next(next(s,'ally'),'hero');n.units.hero.remaining=30;
    const dash=k=>h.act(k,event(k,{kind:'dash'}),none,scene(k));
    const out=dash(n);
    assert.equal(out.units.hero.remaining,60);
    assert(!out.turn.bonus&&!out.turn.bonusCast);
    assert.throws(()=>dash(out));
  }
  {
    const {s}=cast('false-life',2);
    assert.equal(s.units.hero.temp,12);
    const masked=Links.event(s,{kind:'suppress',source:s.effects[0],by:'zone',until:10,
      reviewed:true,revision:s.revision},none);
    assert.equal(masked.units.hero.temp,0);
    assert.equal(Links.advance(masked,10).units.hero.temp,12);
    assert.equal(Links.advance(s,3600).units.hero.temp,0);
    s.units.hero.tempSource={spell:'other',caster:'ally',instance:7};
    assert.equal(Links.advance(s,3600).units.hero.temp,12);
    const keep=cast('false-life',1,[],{temp:{hero:'keep'}},s=>s.units.hero.temp=10);
    assert.equal(keep.s.units.hero.temp,10);assert.equal(keep.s.effects.length,0);
  }
  {
    const {s,h}=cast('heroism',2,['hero','ally'],{touch:true,willing:true});
    assert(C.immunities(s,'ally').has('frightened'));assert(!s.units.ally.temp);
    const start=n=>h.start(n,event(n,{actor:'ally',phase:'start',turnNo:n.turnNo}),none,scene(n));
    const n=start(next(s,'ally'));
    assert.equal(n.units.ally.temp,4);assert.throws(()=>start(n));
    const lost=Focus.resolve(n,{actor:'hero',revision:n.revision,instance:2,reason:'release'},none);
    assert.equal(lost.units.ally.temp,0);
    assert(!h.fearless(lost,'ally'));
  }
  {
    const {s,h}=cast('longstrider',2,['hero','ally'],{touch:true},(s,q)=>{
      s.units.ally.position=point(2);
      assert.throws(()=>engine.quote(s,q));s.units.ally.position=point(1);
    });
    assert.equal(Stride.begin(s,'hero',30).units.hero.remaining,40);assert.equal(h.speed(s,'ally',25),35);
    assert.equal(h.speed(Links.advance(s,3600),'ally',25),25);
  }
  {
    const {s,h}=cast('mage-armor',1,['ally'],{touch:true,willing:true},(s,q)=>{
      const u=s.units.ally;u.scores.dex=14;u.shield=true;u.armored=true;
      assert.throws(()=>engine.quote(s,q));u.armored=false;
    });
    assert.equal(h.armor(s,'ally',14),17);
    const worn=cold(s);worn.revision++;worn.units.ally.armored=true;
    assert(!h.active(Links.reconcile(s,worn),'ally'));
    const n=next(next(s,'ally'),'hero');
    const out=h.act(n,event(n,{target:'ally',kind:'dismiss'}),none,scene(n));
    assert.equal(out.turn.actions,0);assert.equal(h.armor(out,'ally',14),14);
  }
  {
    const {s,h}=cast('protection-from-evil-and-good',1,['ally'],{touch:true,willing:true},(s,q)=>{
      s.units.guardian.type='fiend';
      s.units.ally.conditions=[{id:'old',kind:'frightened',caster:'guardian'}];
      assert.throws(()=>engine.quote(s,q));
      s.casters.hero.components.items.push({id:'vial',type:'holy-water',owner:'hero',quantity:1,copper:2500});
    });
    assert.equal(s.casters.hero.components.items[1].quantity,0);
    assert.equal(h.modifiers(s,'guardian','ally').disadvantage,1);
    assert.equal(h.saveAdvantage(s,'ally','old'),1);
    assert(h.prevents(s,'ally','possessed','guardian'));
    assert(!h.prevents(s,'ally','charmed','hero'));
    const bad=cold(s);bad.revision++;
    bad.units.ally.conditions.push({id:'new',kind:'charmed',caster:'guardian'});
    assert.throws(()=>Links.reconcile(s,bad));
  }
  console.log('PASS 9 reviewed duration casts, payments, host follow-ups, expiration and refusals');
}
if(require.main===module)verify();
module.exports={verify};
