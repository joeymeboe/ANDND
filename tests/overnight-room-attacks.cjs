// Test-only inventory and synthetic measured corridors. No campaign data.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {Characters:C,SpellPractice,CreatorCasting43:casting}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs'),G=require('../campaign/room-geometry43.cjs');
const B=require('../campaign/dm-house-battle43.cjs');
const R=require('../campaign/session-room-attacks.cjs');
const K=C.creator2,pos=x=>[1,x,0];
const cells=Array.from({length:26},(_,i)=>({at:pos(i),neighbors:[pos(i-1),pos(i+1)]}));
const places={lab:{status:'measured',cells}};
G.load=pin=>{assert.equal(pin,G.full);return {places}};
const foe={dex:0,ac:12,label:'Test opponent',resist:[],immune:[]};
const copy=structuredClone;
function scene(cls='sorcerer',distance=1,seat='hero'){
  const d=K.defaults(cls),other=K.defaults('fighter');
  const picks=cls==='wizard'?{}:cls==='cleric'?{'class-subclass':['light']}:
    {'class-known':['chromatic-orb','shield'],'gear-mode':['funds'],'gear-die-1':['4'],
      'gear-die-2':['4'],'gear-die-3':['4'],'gear-buy-1':['diamond-50']};
  const caster=K.adjust({...d,picks:{...d.picks,...picks}});
  const [hero,ally]=seat==='hero'?[caster,other]:[other,caster];
  const s=E.start({inventory:{entry:'lab'}},{play:'a'.repeat(32),seed:7,partyBuild:K.party(hero,{...ally,name:'Pip'})});
  s.actor=seat;
  if(cls==='cleric')for(const level of [2,3]){
    const a=s.sheets[seat];
    s.sheets[seat]=C.growth.apply(a,{level,picks:C.house43.level(a,level,{}).picks});
  }
  s.members[seat].position=pos(0);
  s.members[seat].light={kind:'test',until:600};
  const f=s.fight={place:'lab',slot:'test',party:[seat],origins:[pos(distance)],hp:[100]};
  B.create(s,f,foe);
  f.index=f.order.indexOf(seat);
  return s;
}
function choices(s,p=foe){
  const result=[];
  B.options(s,p,(op,key,label,verb)=>result.push({op,key,label,verb}));
  return result;
}
const find=(s,id,slot=0)=>choices(s).find(c=>c.key.action===id&&c.key.slot===slot);
function execute(s,cmd,p=foe){
  const rows=[],result=B.advance(s,s.fight,p,cmd,rows);
  return {rows,result};
}
function refused(s,cmd){
  const before=copy(s);
  assert.throws(()=>execute(s,cmd));
  assert.deepEqual(s,before);
}
test('High Elf Acid Splash uses its earned innate save DC in both seats',()=>{
  for(const seat of ['hero','ally']){
    const picker=C.house43.creator,other=picker.defaults('fighter');
    const elf=picker.adjust({...other,origin:'Elf'});
    elf.picks['origin-cantrip']=['acid-splash'];
    const caster=picker.adjust(elf);
    const [a,b]=seat==='hero'?[caster,other]:[other,caster];
    const s=scene('sorcerer',12,seat);
    s.sheets=E.start({inventory:{entry:'lab'}},{play:'a'.repeat(32),seed:7,partyBuild:picker.party(a,{...b,name:'Pip'})}).sheets;
    const pc=C.profile(s.sheets[seat]),dc=8+pc.mods.int+pc.proficiency;
    const option=find(s,'acid-splash');
    assert.notEqual(dc,pc.dc);
    assert(option.label.includes('DEX save DC '+dc+' negates'));
    const slots=copy(s.sheets[seat].slots);
    const stale=copy(s);stale.fight.origins=[pos(13)];
    refused(stale,option.key);
    execute(s,option.key);
    assert(s.fight.used);
    assert.deepEqual(s.sheets[seat].slots,slots);
  }
});
test('native dice match registered sources without loading the builder in the reader',()=>{
  assert(!Object.keys(require.cache).some(path=>path.includes('/campaign/spell-build/')));
  const published=[...require('../campaign/spell-build/pilot/cantrips.cjs').definitions,
    ...require('../campaign/spell-build/pilot/attacks.cjs').definitions,
    ...require('../campaign/spell-build/integration/combat.cjs').definitions];
  const p=C.profile(scene().sheets.hero);
  for(const id of R.ids.filter(id=>id!=='scorching-ray')){
    const d=published.find(d=>d.id===id),native=SpellPractice.get(id,p);
    assert.equal(d.level,native.level);
    assert.equal(d.range==='touch'?'Touch':(d.range[2]??d.range)+' ft',native.range);
    const [base,sides,type,method]=casting.damageRow(id);
    assert.equal(sides,d.sides);
    assert.equal(type,d.type??null);
    assert.equal(method,d.ability??(d.template==='melee-spell'?'melee':'ranged'));
    assert.equal(base,d.base??(d.level?3:1));
  }
});
test('measured range and clear lane, touch, sight, stale turn and reaction boundaries',()=>{
  const s=scene(),cmd=find(s,'acid-splash').key;
  assert(find(scene('sorcerer',12),'acid-splash'));
  assert(!find(scene('sorcerer',13),'acid-splash'));
  assert(find(scene('sorcerer',18),'chromatic-orb',1));
  assert(!find(scene('sorcerer',19),'chromatic-orb',1));
  assert(find(scene('cleric',24),'scorching-ray',2));
  assert(!find(scene('cleric',25),'scorching-ray',2));
  assert(!find(scene('cleric',2),'inflict-wounds',1));
  for(const modify of [
    x=>x.fight.origins=[],x=>x.fight.origins=[[2,1,0]],x=>x.fight.origins=[[1,1,1]],
    x=>x.npc['active.test']={},x=>x.world.smoke=['lab'],x=>x.fight.hp[0]=0,x=>x.fight.used=true,
    x=>x.fight.reaction={k:'hero'},x=>x.fight.board={},x=>x.actor='ally',x=>x.fight.effects.hero.frozen=1,
    x=>x.fight.index=x.fight.order.indexOf('enemies'),x=>x.pending={op:'battle'}
  ]){const x=copy(s);modify(x);refused(x,cmd)}
  const blocked=scene('sorcerer',3);
  const prior=cells[2].neighbors;cells[2].neighbors=[pos(3)];
  try{assert(!find(blocked,'acid-splash'));refused(blocked,cmd)}finally{cells[2].neighbors=prior}
  blocked.fight.party.push('ally');blocked.fight.effects.ally={};blocked.members.ally.position=pos(1);
  assert(!find(blocked,'acid-splash'));
  const legacy=choices(s).filter(c=>!R.handles(c.key.action));
  const old=copy(s);old.fight.origins=[];
  assert.deepEqual(choices(old),legacy);
});
test('one foe Acid Splash, save and resistance, no cost or hidden defense inference',t=>{
  const s=scene(),before=copy(s),defended={...foe,dex:10,resist:['acid']};
  assert.deepEqual(choices(s),choices(s,defended));assert.deepEqual(s,before);
  const offer=find(s,'acid-splash');
  assert.match(offer.label,/Cantrip · Action · 1–6 acid base · DEX save DC 13 negates/);
  t.mock.method(E,'die',(_,sides=20)=>sides===20?3:5);
  const {rows}=execute(s,offer.key,defended);
  assert.equal(rows[0].line,'The target makes its DEX save.');
  assert.deepEqual(s.sheets.hero.slots,before.sheets.hero.slots);
  assert(s.fight.used);refused(s,offer.key);
  const hit=execute(before,offer.key,{...defended,dex:0});
  assert.equal(hit.rows[0].data.amount,2);
});
test('six elements, reusable diamond, miss payment and authentic replays',t=>{
  const s=scene(),a=s.sheets.hero,inventory=copy(a.inventory);
  const orbs=choices(s).filter(c=>c.key.action==='chromatic-orb');
  assert.deepEqual(orbs.map(c=>c.key.element),['acid','cold','fire','lightning','poison','thunder']);
  const noStone=scene();
  const d=K.defaults('sorcerer');d.picks['class-known'][0]='chromatic-orb';
  noStone.sheets.hero=K.actor(K.adjust(d),'hero');
  assert(!find(noStone,'chromatic-orb',1));refused(noStone,orbs[0].key);
  for(const mod of [{slot:2},{slot:0},{key:1},{element:'force'},{damage:90}])refused(s,{...orbs[0].key,...mod});
  for(const {key} of orbs){
    const x=copy(s),y=copy(s);
    assert.deepEqual(execute(x,key),execute(y,key));assert.deepEqual(x,y);
    assert.deepEqual(x.sheets.hero.inventory,inventory);assert.equal(x.sheets.hero.slots[0],1);
    assert(x.dice>s.dice);refused(x,key);
  }
  t.mock.method(E,'die',()=>1);
  const miss=execute(s,orbs[0].key);
  assert.equal(miss.rows[0].line,'The attack misses.');assert.equal(a.slots[0],1);
});
test('companion touch upcast, crit dice, Sanctuary and immunity',t=>{
  const s=scene('cleric',1,'ally');
  s.buffs=[{target:'ally',caster:'ally',spell:'sanctuary',left:10}];
  const action=find(s,'inflict-wounds',2);
  assert.match(action.label,/Slot 2 · Action · 4–40 necrotic.*Ends Sanctuary/);
  const dice=[];
  t.mock.method(E,'die',(_,sides=20)=>{dice.push(sides);return sides});
  const immune=copy(s);
  const {rows}=execute(s,action.key);
  assert.deepEqual(dice,[20,...Array(8).fill(10)]);
  assert.equal(rows[0].cause,'sanctuary.end');assert(!s.buffs);
  assert.equal(rows[1].data.amount,80);assert.equal(s.sheets.ally.slots[1],1);
  assert.equal(execute(immune,action.key,{...foe,immune:['necrotic']}).rows[1].data.amount,0);
});
test('Scorching Ray rolls separately, pays once and stops on defeat',t=>{
  const s=scene('cleric',3),cmd=find(s,'scorching-ray',2).key;
  const last=copy(s);last.fight.hp=[1];
  t.mock.method(E,'die',(_,sides=20)=>sides===20?12:4);
  const {rows}=execute(s,cmd);
  assert.deepEqual(rows.map(r=>r.cause),['attack','attack.2','attack.3']);
  assert.equal(s.fight.hp[0],76);assert.equal(s.sheets.hero.slots[1],1);assert(s.fight.used);
  const victory=execute(last,cmd);
  assert.equal(victory.rows.length,1);assert.equal(victory.result,'victory');
  assert.equal(last.sheets.hero.slots[1],1);
});
test('ordered volley selections preview, undo, restore, commit and refuse stale plans',t=>{
  const A=require('../campaign/session-volley.cjs');
  t.mock.method(E,'die',(_,sides=20)=>sides===20?12:4);
  const menu=s=>A.menu(s,choices(s)).map((r,i)=>({...r,id:'test'+i}));
  const get=(s,code,key)=>menu(s).find(x=>x.key.action===code&&(key===undefined||x.key.key===key));
  for(const seat of ['hero','ally'])for(const cls of ['cleric','wizard']){
    const s=scene(cls,3,seat),rays=cls==='cleric',slot=rays?2:1;
    assert(!get(s,'aim-start'));
    s.members[seat].position=pos(5);
    s.fight.hp=[100,100];s.fight.origins=[pos(3),pos(8)];
    const original=copy(s);
    const tap=(id,key)=>A.navigate(s,get(s,id,key));
    tap('aim-start');tap('aim-add',1);tap('aim-cancel');
    assert.deepEqual(s,original);
    tap('aim-start');tap('aim-add',0);tap('aim-add',0);tap('aim-undo');
    const hint=A.present(s,menu(s),k=>places[k]);
    assert.deepEqual(hint.marks.map(m=>[m.number,m.dx,m.dy]),[[1,-2,0],[2,3,0]]);
    assert.deepEqual(hint.selected,[1]);
    assert.equal(get(s,'aim-release'),undefined);
    tap('aim-add',1);tap('aim-add',0);
    assert.deepEqual(s.sheets,original.sheets);assert(!s.fight.used);
    const cmd=get(s,'aim-release').key;
    assert.deepEqual(cmd.targets,[0,1,0]);
    refused(s,{...cmd,targets:[0,0,1]});
    const stale=copy(s);stale.sheets[seat].slots[slot-1]=0;
    refused(stale,cmd);
    const restored=JSON.parse(JSON.stringify(s));
    assert.deepEqual(menu(restored),menu(s));
    assert.deepEqual(execute(s,cmd),execute(restored,cmd));
    assert.deepEqual(s.fight.hp,rays?[84,92]:[90,95]);
    assert.equal(s.sheets[seat].slots[slot-1],original.sheets[seat].slots[slot-1]-1);
    assert(s.fight.used&&!s.fight.volley);refused(s,cmd);
  }
});
test('current desktop receipt projection shows only witnessed impacts and the selected color',t=>{
  const {project}=require('../campaign/magic-session.cjs');
  t.mock.method(E,'die',(_,sides=20)=>sides===20?16:2);
  for(const [cls,id,slot,material,phase,count] of [
    ['sorcerer','acid-splash',0,'acid','miss',1],
    ['sorcerer','chromatic-orb',1,'ice','hit',1],
    ['cleric','inflict-wounds',1,'shadow','hit',1],
    ['cleric','scorching-ray',2,'fire','hit',3]
  ]){
    const s=scene(cls);
    const pending=choices(s).find(c=>c.key.action===id&&c.key.slot===slot&&
      (!c.key.element||c.key.element==='cold'));
    const before={...copy(s),pending},view={actor:'hero',stamp:'b'.repeat(64)};
    const {rows}=execute(s,pending.key);s.revision++;
    E.effect(rows,'turn','hero',['hero'],pending.label+'.');
    const shown=project(view,s,before,rows);
    assert.equal(shown.events.length,count);
    assert(shown.events.every(e=>e.material===material&&e.phase===phase));
    assert.equal(project(view,s,before,rows.map(row=>({...row,audience:[]})))?.events.length??0,0);
  }
});
