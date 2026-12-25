'use strict';
// Public, empty rooms. Exercise the DM check/clock interfaces without any
// campaign source files, saves, provider or account settings.
const assert=require('node:assert/strict'),{test}=require('node:test');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const kit=require('../campaign/session-kit43.cjs');
const {create,berries,aids,armor,absorb,buff,describe,darkBlessing}=require('../campaign/session-powers43.cjs');
const K=C.creator2,P=create(E);
function actor(cls,edit={}){
  const d=K.defaults(cls);
  return K.adjust({...d,picks:{...d.picks,...edit}});
}
function scene(lead,partner='fighter'){
  const get=d=>typeof d==='string'?actor(d):d;
  const s=E.start({inventory:{entry:'road'}},{play:'a'.repeat(32),seed:248,
    partyBuild:K.party(get(lead),{...get(partner),name:'Pip'})});
  s.members.hero.position=[1,0,0];s.members.ally.position=[1,1,0];
  s.members.hero.light={kind:'test',until:99999};
  return s;
}
test('consumables combine loose and bundled supplies once, independently of found items',()=>{
  const s=scene(actor('fighter',{'gear-mode':['funds'],'gear-buy-1':['explorer'],'gear-count-1':['2'],
    'gear-buy-2':['torch'],'gear-count-2':['2']}),'rogue');
  const rows=s.sheets.hero.inventory,before=structuredClone(rows);
  const stock=s.members.hero.equipment;
  const ledger=(k='hero')=>kit.account(s.sheets[k].inventory,s.members[k].equipment);
  const other=ledger('ally');
  assert.deepEqual(ledger().supplies,['Torch × 22 / 22','Full waterskin × 2 / 2']);
  assert.deepEqual([...ledger().loose],['hero-torch']);
  assert.equal(ledger().spent,0);
  s.members.hero.light=null;
  s.owners.torches='hero';s.counts.torches=1;
  for(let left=21;left>=0;left--){
    E.ignite(s,'hero','torch');
    assert.throws(()=>E.ignite(s,'hero','torch'));
    assert.equal(ledger().spent,(22-left)*100);
    assert.deepEqual(ledger().supplies,['Torch × '+left+' / 22','Full waterskin × 2 / 2']);
    s.clock+=3600;
  }
  const prior=ledger();
  E.ignite(s,'hero','torch');
  assert.equal(s.counts.torches,0);
  assert.deepEqual(ledger(),prior);
  s.clock+=3600;
  assert.throws(()=>E.ignite(s,'hero','torch'));
  assert.deepEqual(rows,before);assert.deepEqual(ledger('ally'),other);
  assert.throws(()=>kit.account(rows,{...stock,torch:23}));
  assert.throws(()=>kit.account(rows,{...stock,torch:-1}));
  E.ignite(s,'ally','candle');s.clock+=3600;E.ignite(s,'ally','oil');
  assert.deepEqual(ledger('ally').supplies,['Candle × 4 / 5','Oil × 1 / 2','Full waterskin × 1 / 1']);
  assert.equal(ledger('ally').spent,100);
});
test('Jump costs a slot, crosses the board boundary, and never adds movement or supplies a landing',()=>{
  const {Square:S,createTactics}=require('../campaign/game-runtime.cjs');
  const doc={...require('../campaign/square.json'),startLevel:1};
  const L=require('../campaign/dm-house-lifecycle43.cjs');
  for(const cls of ['wizard','sorcerer','druid']){
    const d=K.defaults(cls);
    for(const key of ['class-known','class-book','class-prepared'])
      if(d.picks[key])d.picks[key][0]='jump';
    const caster=K.adjust(d),s=scene(caster);
    const cmd=find(s,'jump','ally'),prior=structuredClone(s.members.ally);
    const out=structuredClone(s);out.members.ally.position=[1,3,0];refuse(out,cmd);
    const poor=K.adjust({...caster,picks:{...caster.picks,'gear-mode':['funds']}});
    assert(!find(scene(poor),'jump'));
    use(s,'jump','ally');refuse(s,cmd);
    assert.equal(s.sheets.hero.slots[0],1);assert.deepEqual(s.members.ally,prior);
    const map=require('./class-board54.cjs').actors(doc,1832,cls,s.partyBuild);
    map.actors=structuredClone(s.sheets);
    const T=createTactics(S.map(doc).adapter(map)),before=T.create(map,map.floor);
    Object.assign(map,L.enter(structuredClone(s),{party:['hero','ally']}));
    const b=T.create(map,map.floor);
    assert.equal(b.units.ally.move,before.units.ally.move);
    assert.deepEqual(b.units.ally.buffs,[{spell:'jump',target:'ally',caster:'hero',left:9}]);
    assert(!b.units.hero.buffs);
    const forged=structuredClone(map);forged.buffs[0].caster='ally';
    assert.throws(()=>T.create(forged,forged.floor));
    assert.equal(T.buffs({...b,result:'withdrawal'})[0].left,8);
    E.tick(s,54,[]);assert(!buff(s,'ally','jump'));
  }
});
test('Sanctuary passes the caster, target and remaining time to the house without taking focus',()=>{
  const d=K.defaults('cleric');d.picks['class-prepared'][0]='sanctuary';
  const s=scene(K.adjust(d));
  use(s,'guidance');const cast=find(s,'sanctuary','ally');
  assert.match(cast.label,/Bonus action.*WIS DC.*slot 1/);
  use(s,'sanctuary','ally');refuse(s,cast);
  assert.equal(s.sheets.hero.slots[0],1);
  assert.equal(aids(s).length,1);
  assert.deepEqual(s.buffs,[{spell:'sanctuary',target:'ally',caster:'hero',left:9}]);
  assert(describe(s,'ally').includes('Sanctuary · 54s left'));
  const L=require('../campaign/dm-house-lifecycle43.cjs');
  const entry=L.enter(structuredClone(s),{party:['ally']});
  assert.deepEqual(entry.buffs,s.buffs);
  E.tick(s,54,[]);assert(!s.buffs);
  assert(find(s,'sanctuary','ally'));
});
test('Create or Destroy Water uses an owned skin only, preserves its container and restores the exact load',()=>{
  for(const cls of ['cleric','druid']){
    const d=K.defaults(cls),id='create-or-destroy-water';
    d.picks['class-prepared'][0]=id;
    if(cls==='cleric')d.picks['gear-pack']=['explorer'];
    const s=scene(K.adjust(d)),a=s.sheets.hero,stock=s.members.hero.equipment;
    const before=structuredClone(a.inventory),ally=structuredClone(s.members.ally);
    const cmd=find(s,id);assert.equal(cmd.key.mode,'destroy');
    const bad=structuredClone(cmd);bad.key.mode='create';refuse(s,bad);
    assert.equal(use(s,id).mode,'destroy');refuse(s,cmd);
    assert.equal(kit.account(a.inventory,stock).spent,400);
    assert.equal(stock.water,0);assert.equal(a.slots[0],1);
    const after=structuredClone(s);
    assert.equal(use(s,id).mode,'create');use(after,id);assert.deepEqual(after,s);
    assert.equal(stock.water,1);assert.equal(kit.account(a.inventory,stock).spent,0);
    assert(!find(s,id));assert.equal(a.slots[0],0);
    assert.deepEqual(s.members.ally,ally);assert.deepEqual(a.inventory,before);
  }
});
const rows=s=>{
  const result=[],prior=structuredClone(s);
  P.options(s,(op,key,label,verb)=>result.push({op,key,label,verb}));
  assert.deepEqual(s,prior);
  return result;
};
const find=(s,id,t=s.actor,n)=>rows(s).find(c=>c.key.id===id&&c.key.target===t&&(n===undefined||c.key.amount===n));
function use(s,id,t=s.actor,n){
  const cmd=find(s,id,t,n);assert(cmd,id);
  const out=[];P.perform(s,cmd,out);
  assert.equal(out.at(-1).data.actor,s.actor);
  assert.deepEqual(out.at(-1).audience,t==='both'?['hero','ally']:s.actor===t?[t]:[s.actor,t]);
  return out.at(-1).data;
}
function refuse(s,c){
  const before=structuredClone(s);assert.throws(()=>P.perform(s,c,[]));assert.deepEqual(s,before);
}
function mage(){
  const prepared=['mage-armor','false-life','longstrider','magic-missile'];
  return actor('wizard',{'class-book':[...prepared,'shield','detect-magic'],'class-prepared':prepared});
}
test('a local defeat cannot stack temporary HP or replace another character’s pool',()=>{
  const s=scene('warlock','warlock');
  use(s,'armor-of-agathys');
  assert.equal(darkBlessing(s,'hero'),0);
  assert.equal(darkBlessing(s,'ally'),4);
  assert.equal(absorb(s,'hero',3),0);assert.equal(darkBlessing(s,'hero'),4);
  assert.equal(darkBlessing(s,'hero'),0);assert.equal(s.buffs.length,2);
  E.tick(s,86400,[]);
  assert(describe(s,'hero').some(x=>x.includes('4 temp HP')));
  assert.equal(absorb(s,'hero',6),2);
  assert.equal(s.buffs.length,1);assert.equal(s.buffs[0].target,'ally');
  s.members.hero.status='lost';assert.equal(darkBlessing(s,'hero'),0);
});
test('protective spells follow the target and consume only the approved slot and temporary HP',()=>{
  const s=scene(mage(),'warlock'),p=C.profile(s.sheets.hero),other=C.profile(s.sheets.ally);
  assert(!find(s,'mage-armor','ally'));
  const cmd=find(s,'mage-armor');use(s,'mage-armor');refuse(s,cmd);
  assert.equal(armor(s,'hero',p),13+p.mods.dex);
  assert.equal(armor(s,'ally',other),other.ac);
  const row=use(s,'false-life');
  assert.equal(absorb(s,'hero',1),0);
  assert.equal(buff(s,'hero','false-life').hp,row.roll+3);
  s.actor='ally';use(s,'armor-of-agathys');
  assert.equal(absorb(s,'ally',7),2);assert(!buff(s,'ally','armor-of-agathys'));
  assert.equal(absorb(s,'hero',99),99-row.roll-3);
  assert.equal(s.sheets.hero.slots[0],0);assert.equal(s.sheets.ally.slots[0],0);
  E.tick(s,4800*6-19,[]);
  assert.equal(armor(s,'hero',p),13+p.mods.dex);E.tick(s,1,[]);
  assert.equal(armor(s,'hero',p),p.ac);assert(!s.buffs);
});
test('Longstrider costs one higher slot for two eligible recipients, then ages independently of location',()=>{
  const s=scene(mage());
  assert(!find(s,'longstrider','both'));
  for(const level of [2,3]){
    const a=s.sheets.hero;
    s.sheets.hero=C.growth.apply(a,{level,picks:C.growth.options(a,level).picks});
  }
  const before=s.sheets.hero.slots.slice();
  const cmd=find(s,'longstrider','both',2);
  assert(cmd);refuse(s,{...cmd,key:{...cmd.key,amount:1}});
  use(s,'longstrider','both',2);
  assert.equal(s.sheets.hero.slots[1],before[1]-1);
  assert.equal(s.sheets.hero.slots[0],before[0]);
  s.members.ally.place='away';
  E.tick(s,3593,[]);
  for(const k of ['hero','ally'])assert(describe(s,k).includes('Longstrider · 1s left'));
  E.tick(s,1,[]);assert(!s.buffs);
});
test('only current, adjacent living targets can receive healing with owner-specific dice and slots',()=>{
  const s=scene('cleric'),ally=s.sheets.ally;
  assert(!find(s,'cure-wounds','ally'));
  ally.hp=1;
  const cmd=find(s,'cure-wounds','ally');assert(cmd);
  refuse(s,{...cmd,key:{...cmd.key,amount:2}});
  for(const patch of [{position:null},{position:[1,2,0]},{place:'away'},{fallen:true},{status:'lost'}]){
    const invalid=structuredClone(s);
    Object.assign(invalid.members.ally,patch);refuse(invalid,cmd);
  }
  for(const patch of [{fight:{}},{pending:{}},{withdrawn:true},{ending:'stopped'},{world:{returning:true}}])
    refuse({...s,...patch},cmd);
  const cold=structuredClone(s),e=use(s,'cure-wounds','ally');
  assert.equal(e.healed,Math.min(C.profile(ally).maxHp-1,e.rolls[0]+C.profile(s.sheets.hero).mods.wis+3));
  use(cold,'cure-wounds','ally');assert.deepEqual(cold,s);
  assert.equal(s.clock,6);assert.equal(s.sheets.hero.slots[0],1);
  ally.hp=1;delete s.members.hero.light;assert(!find(s,'healing-word','ally'));
  s.members.hero.light={kind:'test',until:90};use(s,'healing-word','ally');
  refuse(s,cmd);assert.equal(s.sheets.hero.slots[0],0);
});
test('healing pools, Second Wind and Channel Divinity spend exactly the approved amount',()=>{
  const s=scene('paladin','fighter');
  s.sheets.ally.hp=1;
  const cmd=find(s,'lay-on-hands','ally',4);assert(cmd);
  use(s,'lay-on-hands','ally',4);refuse(s,cmd);
  assert.equal(s.sheets.hero.resources['lay-on-hands'],1);assert.equal(s.sheets.ally.hp,5);
  s.actor='ally';use(s,'second-wind');
  assert(!find(s,'second-wind'));assert.equal(s.sheets.ally.wind,0);assert.equal(s.sheets.hero.wind,0);
  const c=scene('cleric');
  c.sheets.hero=C.growth.apply(c.sheets.hero,{level:2,picks:C.growth.options(c.sheets.hero,2,{}).picks});
  c.sheets.ally.hp=1;
  use(c,'preserve-life','ally');
  assert.equal(c.sheets.ally.hp,Math.floor(C.profile(c.sheets.ally).maxHp/2));
  assert.equal(c.sheets.hero.resources['channel-divinity'],0);
});
test('Bard decision, Guidance and Resistance use the right die exactly once and respect passive checks',()=>{
  const s=scene('bard','cleric');
  use(s,'bardic-inspiration','ally');assert(!find(s,'bardic-inspiration','ally'));
  assert.equal(s.inspirations[0].left,99);s.actor='ally';
  use(s,'use-inspiration');use(s,'hold-inspiration');use(s,'use-inspiration');
  use(s,'guidance');
  assert(!E.test(s,'ally','Perception',10,{passive:true}).bonus);
  const b=E.test(s,'ally','Perception',10).bonus;
  assert(b.guidance>=1&&b.guidance<=4&&b.inspiration>=1&&b.inspiration<=6);
  assert(!E.test(s,'ally','Perception',10).bonus);assert(!s.inspirations);
  const c=scene(actor('cleric',{'class-cantrips':['resistance','guidance','light']}));
  use(c,'guidance');use(c,'resistance');assert.equal(aids(c).length,1);
  assert(!E.test(c,'hero','Insight',10).bonus);
  assert(E.test(c,'hero','wis',10,{save:true}).bonus.resistance);
  assert(!E.test(c,'hero','wis',10,{save:true}).bonus);
  use(c,'guidance');E.tick(c,54,[]);assert(!E.test(c,'hero','Insight',10).bonus);
  const trick=scene(actor('cleric',{'class-subclass':['trickery']}));
  assert(!find(trick,'blessing-of-the-trickster'));
  use(trick,'blessing-of-the-trickster','ally');assert.equal(E.test(trick,'ally','Stealth',10).mode,'normal');
  E.tick(trick,3600,[]);assert.equal(E.test(trick,'ally','Stealth',10).mode,'disadvantage');
});
test('adjacent coordinates do not allow companion abilities through a blocked edge',()=>{
  const s=scene('cleric');
  const subject={targets:()=>[],adjacent:()=>true},bound=create(E,subject);
  const get=()=>{
    const list=[];bound.options(s,(op,key,label,verb)=>list.push({op,key,label,verb}));
    return list;
  };
  const other=get().find(c=>c.key.id==='guidance'&&c.key.target==='ally');
  assert(other);
  for(const closed of [()=>false,undefined]){
    subject.adjacent=closed;
    assert(!get().some(c=>c.key.target==='ally'));
    assert(get().some(c=>c.key.id==='guidance'&&c.key.target==='hero'));
    const before=structuredClone(s);
    assert.throws(()=>bound.perform(s,other,[]));assert.deepEqual(s,before);
  }
});
test('Blessing of the Trickster survives voluntary and involuntary concentration loss',()=>{
  const s=scene(actor('cleric',{'class-subclass':['trickery']}));
  use(s,'guidance');use(s,'blessing-of-the-trickster','ally');
  assert.equal(aids(s).length,2);
  assert.equal(describe(s,'hero').filter(t=>t.includes('concentrating')).length,1);
  const cancel=find(s,'end-concentration');
  use(s,'end-concentration');assert.equal(s.clock,12);
  refuse(s,cancel);
  assert.equal(E.test(s,'ally','Stealth',10).mode,'normal');
  use(s,'guidance');require('../campaign/session-senses43.cjs').endFocus(s,'hero');
  assert(!E.test(s,'hero','Perception',10).bonus);
  assert.equal(E.test(s,'ally','Stealth',10).mode,'normal');
  assert(!find(s,'end-concentration'));
});
test('Tides of Chaos can be held, then applies once to an eligible active check or save',()=>{
  for(const save of [false,true]){
    const d=actor('sorcerer',{'class-subclass':['wild-magic']});
    const s=scene(d,d),r=s.sheets.hero.resources;
    const ready=find(s,'tides-of-chaos');
    use(s,'tides-of-chaos');refuse(s,ready);
    use(s,'hold-tides');
    assert.equal(E.test(s,'hero','Insight',10).mode,'normal');
    use(s,'tides-of-chaos');
    E.test(s,'hero','Perception',10,{passive:true});
    E.test(s,'hero','Insight',10,{advantage:true});
    E.test(s,'ally','Insight',10);
    assert.equal(r['tides-of-chaos'],1);assert.equal(s.clock,0);
    const clone=structuredClone(s),check=t=>E.test(t,'hero',save?'wis':'Insight',10,{save});
    const roll=check(s);assert.deepEqual(check(clone),roll);assert.deepEqual(clone,s);
    assert.equal(roll.mode,'advantage');assert.equal(r['tides-of-chaos'],0);
    assert.equal(check(s).mode,'normal');assert(!find(s,'hold-tides'));refuse(s,ready);
    assert.equal(s.sheets.ally.resources['tides-of-chaos'],1);
  }
});
test('magic can light owned candles or torches without a tinderbox, never oil or another pack',()=>{
  for(const [cls,id,supply] of [['wizard','prestidigitation','candle'],['druid','druidcraft','torch']]){
    const spells=K.defaults(cls).picks['class-cantrips'];spells[0]=id;
    const s=scene(actor(cls,{'class-cantrips':spells,'gear-mode':['funds'],'gear-buy-1':[supply]}));
    const m=s.members.hero;
    m.light=null;assert(!m.equipment.tinderbox);
    const cmd=find(s,id);assert.equal(cmd.key.supply,supply);
    const bad=structuredClone(cmd);bad.key.supply='oil';refuse(s,bad);
    const slots=s.sheets.hero.slots.slice();
    assert.equal(use(s,id).supply,supply);refuse(s,cmd);
    assert.equal(m.equipment[supply],0);assert(E.canSee(s,'ally'));
    assert.deepEqual(s.sheets.hero.slots,slots);
    E.tick(s,3594,[]);assert(!E.canSee(s,'ally'));refuse(s,cmd);
  }
});
test('a colored flame needs a real light, does not extend the burn or reveal anything',()=>{
  for(const d of [actor('cleric',{'class-cantrips':['thaumaturgy','guidance','light']}),
    K.adjust({...K.defaults('fighter'),origin:'Tiefling'})]){
    const s=scene(d),m=s.members.hero;
    assert(!find(s,'thaumaturgy'));
    m.light=null;assert(!find(s,'thaumaturgy'));
    E.ignite(s,'hero',m.equipment.torch?'torch':'candle');
    const initial=structuredClone(m);
    const color=find(s,'thaumaturgy');
    assert.equal(use(s,'thaumaturgy').tint,'blue');
    assert(describe(s,'hero').some(x=>x.includes('blue flame')));
    assert.equal(m.light.until,initial.light.until);
    assert.deepEqual(m.known,initial.known);
    refuse(s,color);
    use(s,'thaumaturgy');assert(!m.light.tint);
    use(s,'thaumaturgy');E.tick(s,54,[]);
    assert(!describe(s,'hero').some(x=>x.includes('flame')));
    assert.deepEqual(m.equipment,initial.equipment);
    E.tick(s,initial.light.until-s.clock,[]);assert(!m.light);
  }
});
test('Goodberry ownership, expiry and Produce Flame light all use the game clock',()=>{
  const d=actor('druid',{'class-prepared':['goodberry','healing-word','faerie-fire','cure-wounds']});
  const s=scene(d);
  s.members.hero.light=null;use(s,'produce-flame');
  assert(E.canSee(s,'ally'));E.tick(s,594,[]);assert(!E.canSee(s,'ally'));
  use(s,'goodberry');assert.equal(berries(s,'hero')[0].count,10);
  const expiry=berries(s,'hero')[0].until;
  use(s,'send-berry','ally');assert.equal(berries(s,'hero')[0].count,9);
  s.actor='ally';assert(!find(s,'eat-berry'));s.sheets.ally.hp=2;
  const eat=find(s,'eat-berry');use(s,'eat-berry');assert.equal(s.sheets.ally.hp,3);
  refuse(s,eat);s.actor='hero';s.sheets.hero.hp=2;
  E.tick(s,expiry-s.clock,[]);assert(!find(s,'eat-berry'));
});
