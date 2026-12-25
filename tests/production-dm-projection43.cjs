// Public square fixture only. Use the same projection as the approved
// desktop encounter, without granting this fixture as a campaign board.
'use strict';
const assert=require('node:assert/strict');
const board=require('./class-board54.cjs');
const {Square:S,createTactics,Characters:{creator2:K}}=require('../campaign/game-runtime.cjs');
const {project}=require('../campaign/dm-house-board43.cjs');
const doc={...require('../campaign/square.json'),startLevel:1,rest:true};
const near={...doc,encounter:{...doc.encounter,at:[2,4]}};
const immune={...near,encounter:{...near.encounter,template:'animated-armor'}};
const counts={offers:0,replay:0,denied:0};
function battle(hero,map=doc,other=K.defaults('wizard'),seed=1832){
  const start=board.actors(map,seed,hero.cls,K.party(hero,{...other,name:'Nova'}));
  const s=board.engage(map,start),m=S.map(map),g=m.get(s.floor),t=createTactics(m.adapter(s));
  function options(z=s){
    const list=[];
    project({party:['hero','ally'],board:z.battle},z.actors,g,t,(op,key,label)=>list.push({op,key,label}));
    return list;
  }
  const list=options(),filter=id=>list.filter(q=>q.key.aim?.action===id);
  const distance=z=>g.distance(z.battle.units.hero,z.battle.units.guardian);
  function step(intent,z=s){
    return board.roll(map,z,{actorId:'hero',intent,revision:z.revision});
  }
  function run(q){
    assert.ok(q&&list.includes(q));assert.equal(q.op,'board');
    assert.ok(!t.preview(s.battle,q.key.aim).reason);counts.offers++;
    const result=step(q.key);
    assert.deepEqual(board.verify(structuredClone(map),structuredClone(result)),result);
    counts.replay++;
    return result;
  }
  function deny(aim){
    assert.ok(!list.some(q=>JSON.stringify(q.key.aim)===JSON.stringify(aim)));
    assert.ok(t.preview(s.battle,aim).reason);
    assert.throws(()=>step({kind:'act',aim}));
    counts.denied++;
  }
  return {s,options,filter,run,deny,distance,step};
}
function caster(cls,id,field){
  const d=K.defaults(cls);
  for(const key of field){
    const row=d.picks['class-'+key];
    if(!row.includes(id))row[0]=id;
  }
  return K.adjust(d);
}
function wizard(owns){
  const d=caster('wizard','chromatic-orb',['book','prepared']);
  if(owns)Object.assign(d.picks,{'gear-mode':['funds'],...K.rollFunds('wizard',()=>4),
    'gear-buy-1':['diamond-50'],'gear-count-1':['1']});
  return K.adjust(d);
}
function pulls(){
  const action='thorn-whip',d=caster('druid',action,['cantrips']),target='guardian';
  for(const [map,expected] of [[doc,[undefined,5,10]],[near,[undefined]]]){
    const x=battle(d,map),options=x.filter(action);
    assert.deepEqual(options.map(q=>q.key.aim.pull),expected);
    for(const q of options){
      const {pull}=q.key.aim;
      assert.equal(q.key.aim.target,target);
      assert.equal('pull' in q.key.aim,!!pull);
      assert.ok(q.label.endsWith(pull?'Pull '+pull+' ft · Action':' · Action'));
      const z=x.run(q);
      assert.equal(x.distance(z),x.distance(x.s)-(pull||0));
      assert.equal(z.battle.units.hero.action,false);
      assert.deepEqual(z.actors.hero.slots,x.s.actors.hero.slots);
    }
    x.deny({action,target,pull:15});
    if(map===near)for(const pull of [5,10])x.deny({action,target,pull});
  }
}
function whispers(){
  const action='dissonant-whispers',hero=caster('bard',action,['known']);
  const x=battle(hero),[q]=x.filter(action);
  assert.deepEqual(q.key.aim,{action,slot:1,target:'guardian'});
  assert.ok(q.label.endsWith(' · Action · Slot 1'));
  const z=x.run(q);
  assert.ok(x.distance(z)>x.distance(x.s));
  assert.equal(z.actors.hero.slots[0],x.s.actors.hero.slots[0]-1);
  assert.ok(!z.battle.units.guardian.reaction);
  for(const map of [near,immune]){
    const blocked=battle(hero,map);
    assert.equal(blocked.filter(action).length,0);
    blocked.deny(q.key.aim);
  }
}
function orb(){
  const action='chromatic-orb',aim={action,slot:1,target:'guardian'};
  const elements=['acid','cold','fire','lightning','poison','thunder'];
  for(const map of [doc,immune]){
    const x=battle(wizard(true),map),opts=x.filter(action);
    assert.deepEqual(opts.map(q=>q.key.aim.element),elements.filter(v=>v!=='poison'||map!==immune));
    assert.equal(new Set(opts.map(v=>v.label)).size,opts.length);
    for(const q of opts){
      const {element}=q.key.aim;
      assert.deepEqual(q.key.aim,{...aim,element});
      assert.ok(q.label.toLowerCase().endsWith(' · '+element+' · action · slot 1'));
      const z=x.run(q);
      assert.equal(z.actors.hero.slots[0],x.s.actors.hero.slots[0]-1);
      assert.deepEqual(z.actors.hero.inventory,x.s.actors.hero.inventory);
      assert.deepEqual(z.actors.ally,x.s.actors.ally);
    }
    x.deny(aim);
    x.deny({...aim,element:'force'});
    if(map===immune)x.deny({...aim,element:'poison'});
  }
  const other=battle(wizard(false),doc,wizard(true));
  assert.ok(other.s.battle.units.ally.profile.orbDiamond);
  assert.equal(other.filter(action).length,0);
  other.deny({...aim,element:'fire'});
}
function sanctuary(){
  const action='sanctuary',x=battle(caster('cleric',action,['prepared']),near);
  const offers=x.filter(action);
  assert.deepEqual(offers.map(q=>q.key.aim.target),['hero','ally']);
  for(const q of offers){
    const {target}=q.key.aim;
    assert.deepEqual(q.key.aim,{action,slot:1,target});
    assert.ok(q.label.endsWith(' · Bonus action · Slot 1'));
    const z=x.run(q),u=z.battle.units[target];
    assert.deepEqual(u.buffs,[{spell:action,caster:'hero',target,left:10}]);
    assert.equal(u.sanctuaryDC,z.battle.units.hero.profile.dc);
    assert.equal(z.actors.hero.slots[0],x.s.actors.hero.slots[0]-1);
    assert.ok(z.battle.units.hero.action&&!z.battle.units.hero.bonus);
    assert.ok(!x.options(z).some(c=>c.key.aim?.action===action));
    const strike=x.options(z).find(c=>c.key.aim?.action==='strike');
    assert.equal(strike.label.endsWith(' · Ends Sanctuary'),target==='hero');
    const after=x.step(strike.key,z);
    assert.equal(!!after.battle.units[target].sanctuaryDC,target!=='hero');
  }
  x.deny({action,slot:1,target:'guardian'});
  x.deny({action,slot:1,targets:['hero','ally']});
}
pulls();whispers();orb();sanctuary();
console.log('PASS desktop tactical projection · public fixtures');
console.log(JSON.stringify(counts));
