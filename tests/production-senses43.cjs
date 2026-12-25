'use strict';
// Public, synthetic targets. A valid spell never creates a subject.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.creator2;
const E=require('../campaign/dm-house-events43.cjs');
const {create,describe,absorb}=require('../campaign/session-powers43.cjs');
const senses=require('../campaign/session-senses43.cjs');
const subject={
  targets(s,k,id){return s.ready?[{key:'fixture',label:'Check a public target'}]:[]},
  apply(s,k,id,key,rows){
    assert.equal(key,'fixture');assert(s.ready);
    E.effect(rows,'observe.'+id,k,[k],'Public test.',{id});return true;
  }
};
const powers=create(E,subject);
function identifyKit(cls,extra={}){
  const focus={cleric:'amulet',wizard:'wand',bard:'flute'};
  const spells=cls==='bard'?{'class-known':['identify','longstrider','healing-word','sleep']}:
    cls==='cleric'?{'class-subclass':['knowledge']}:
      {'class-prepared':['mage-armor','identify','shield','detect-magic'],
        'class-book':['mage-armor','identify','shield','detect-magic','magic-missile','feather-fall']};
  return start(cls,{...spells,'gear-mode':['funds'],'gear-die-1':['4'],'gear-die-2':['4'],
    'gear-die-3':['4'],'gear-die-4':['4'],'gear-buy-1':['pearl-100'],'gear-buy-2':[focus[cls]],
    'gear-buy-3':['book'],...extra});
}
test('Identify on oneself requires actual materials, elapsed time and a surviving spell',()=>{
  for(const cls of ['wizard','bard','cleric']){
    const s=identifyKit(cls),a=s.sheets.hero;
    assert(!get(s,'identify','slot'));
    s.buffs=[{spell:'longstrider',caster:'ally',target:'hero',left:600},
      {spell:'mage-armor',caster:'ally',target:'ally',left:400}];
    const cmd=get(s,'identify','slot'),book=get(s,'identify','ritual');
    assert(cmd&&book,cls);
    const short=structuredClone(s);short.buffs[0].left=11;
    assert(get(short,'identify','slot'));reject(short,book);
    const danger=structuredClone(s);danger.delays.push({at:60});
    reject(danger,cmd);reject(danger,book);
    reject(s,{...cmd,key:{...cmd.key,subject:'ally'}});
    const original=structuredClone(a.inventory);
    s.checkAids=[{caster:'hero',target:'hero',id:'guidance',until:60}];
    const rows=[];
    powers.perform(s,get(s,'identify','slot'),rows);
    assert.equal(s.clock,60);assert.equal(a.slots[0],1);assert(!s.checkAids);
    assert.deepEqual(rows.at(-1).audience,['hero']);
    assert.deepEqual(rows.at(-1).data.spells,['longstrider']);
    const copy=structuredClone(s);
    use(s,'identify','ritual');use(copy,'identify','ritual');assert.deepEqual(copy,s);
    assert.equal(s.clock,720);assert.equal(a.slots[0],1);assert.deepEqual(a.inventory,original);
  }
});
test('Identify never substitutes a spellbook, spellcasting focus or plain gem for the pearl',()=>{
  for(const changes of [{'gear-buy-1':['diamond-50']},{'gear-buy-2':['none']},{'gear-mode':['kit']}]){
    const s=identifyKit('wizard',changes);
    s.buffs=[{spell:'longstrider',caster:'ally',target:'hero',left:500}];
    assert(!get(s,'identify','slot'));assert(!get(s,'identify','ritual'));
  }
  const noBook=identifyKit('wizard',{'gear-buy-3':['none']});
  noBook.buffs=[{spell:'longstrider',caster:'ally',target:'hero',left:500}];
  assert(get(noBook,'identify','slot'));assert(!get(noBook,'identify','ritual'));
});
function start(cls,edit={},invocations){
  let hero=K.defaults(cls);
  Object.assign(hero.picks,edit);
  const partyBuild=K.party(K.adjust(hero),{...K.defaults('bard'),name:'Companion'});
  const s=E.start({inventory:{entry:'dock'}},{play:'4'.repeat(32),seed:1832,partyBuild});
  s.ready=true;
  if(invocations){
    const a=s.sheets.hero,picks=C.growth.options(a,2,{'growth-invocations':invocations}).picks;
    s.sheets.hero=C.growth.apply(a,{level:2,picks});
  }
  return s;
}
function get(s,id,method){
  let cmd;
  powers.options(s,(op,key,label,verb)=>{
    if(key.id===id&&key.method===method)cmd={op,key,label,verb};
  });
  return cmd;
}
function use(s,id,method){
  const cmd=get(s,id,method),rows=[];
  assert(cmd,id+' '+method);
  powers.perform(s,cmd,rows);
  assert.deepEqual(rows.filter(x=>x.audience.length).map(x=>x.audience),[['hero']]);
  return cmd;
}
function reject(s,c){
  const before=structuredClone(s);assert.throws(()=>powers.perform(s,c,[]));assert.deepEqual(s,before);
}
test('book ritual is independent of preparation, pays time and replaces concentration',()=>{
  const s=start('wizard',{'class-prepared':['magic-missile','shield','feather-fall','identify']});
  const a=s.sheets.hero;assert(!a.prepared.includes('detect-magic'));
  assert(!get(s,'detect-magic','slot'));
  s.checkAids=[{id:'guidance',caster:'ally',target:'ally',until:990},
    {id:'guidance',caster:'hero',target:'hero',until:990}];
  const cmd=get(s,'detect-magic','ritual');assert.match(cmd.label,/Ends current concentration/);
  const interrupted=structuredClone(s);interrupted.delays.push({at:300});reject(interrupted,cmd);
  const stale=structuredClone(s);stale.ready=false;reject(stale,cmd);
  reject(s,{...cmd,key:{...cmd.key,subject:'other'}});
  use(s,'detect-magic','ritual');
  assert.equal(s.clock,606);assert.equal(a.slots[0],2);assert.equal(s.checkAids.length,1);
  assert.equal(s.checkAids[0].caster,'ally');assert.equal(senses.current(s,'hero').until,1200);
  assert.equal(senses.current(s,'ally'),undefined);
  reject(s,cmd);use(s,'detect-magic','inspect');assert.equal(a.slots[0],2);
  E.tick(s,588,[]);assert(!senses.current(s,'hero'));assert(!get(s,'detect-magic','inspect'));
});
test('slot, at-will, class use, no target and no resource all differ',()=>{
  const s=start('wizard'),a=s.sheets.hero;
  const cmd=get(s,'detect-magic','slot');
  reject(s,{...cmd,key:{...cmd.key,slot:2}});
  use(s,'detect-magic','slot');assert.equal(a.slots[0],1);assert.equal(s.clock,6);
  const w=start('warlock',{'gear-wear':['none']},['eldritch-sight','armor-of-shadows']);
  use(w,'detect-magic','invocation');use(w,'mage-armor');
  assert.deepEqual(w.sheets.hero.slots,[2,0,0]);assert(senses.current(w,'hero'));
  const p=start('paladin'),r=p.sheets.hero.resources;
  const before=r['divine-sense'];p.ready=false;assert(!get(p,'divine-sense','feature'));p.ready=true;
  for(let i=0;i<before;i++)use(p,'divine-sense','feature');
  assert.equal(r['divine-sense'],0);assert(!get(p,'divine-sense','feature'));
  const v=start('warlock',{},['eldritch-sight','fiendish-vigor']);
  use(v,'false-life');assert(v.buffs[0].hp>=5);assert(!get(v,'false-life'));
  assert.deepEqual(v.sheets.hero.slots,[2,0,0]);absorb(v,'hero',99);assert(get(v,'false-life'));
});
test('control an already cast hand only in the same position and before expiry',()=>{
  const s=start('wizard',{'class-cantrips':['mage-hand','light','fire-bolt']});
  const m=s.members.hero;m.position=[0,1,2];
  use(s,'mage-hand','cast');assert.equal(s.clock,12);
  assert(describe(s,'hero').some(x=>x.includes('48s left')));
  assert(!describe(s,'ally').length);
  const c=use(s,'mage-hand','move');assert.equal(s.clock,18);
  m.position[2]++;reject(s,c);assert(!describe(s,'hero').length);m.position[2]--;
  E.tick(s,42,[]);reject(s,c);assert(get(s,'mage-hand','cast'));
});
