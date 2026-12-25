// Disposable, deterministic room. Real initiative, spell casts and journal.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {library}=require('./spell-engine/pilot.cjs');
const {open}=require('../campaign/spell-house.cjs');
const Turns=require('../campaign/spell-house-turns.cjs');
const {open:journal}=require('../campaign/session-journal40.cjs');
const House=require('../campaign/dm-house-events43.cjs'),Battle=require('../campaign/dm-house-battle43.cjs');
const K=require('../campaign/game-runtime.cjs').Characters.creator2;
const play='f'.repeat(32),rules='7'.repeat(64),stamp='practice';
const opponent={label:'Private stat block',dex:2,ac:14,attack:8,multi:1,
  damage:[1,4,1],type:'bludgeoning',immune:[],resist:[]};
const foes=[{id:'guardian',ac:14,maxHp:20,reviewed:true,type:'humanoid'}];
const anchor=(place,[floor,q,r])=>place==='room'&&floor==='upper'?{q,r,z:0}:null;
function geometryFor(s,k){
  const cells=Object.values(s.units).map(u=>u.position);
  return {id:'room',mode:'room',feet:5,actor:k,stamp,cells,
    observers:{[k]:{ids:Object.keys(s.units),cells,names:{guardian:'Practice sentinel'}}},
    permitted:{[k]:['bless','guidance','shield-of-faith','fire-bolt']},
    rays:cells.flatMap(from=>cells.map(to=>({from,to,clear:true,visible:true,cover:0})))};
}
const options={library,geometryFor,foes,anchor,opponent};
const componentsFor=(h,k)=>({armorProficient:true,canSpeak:true,freeHands:1,
  focusTypes:k==='hero'?['amulet']:[],items:h.sheets[k].inventory.filter(i=>['book','amulet'].includes(i.type))
    .map(({owner,id,type,quantity})=>({owner,id,type,quantity,held:type==='amulet'}))});
function run(seed,spell,verify){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-turn-'));
  const partyBuild=K.party(K.defaults('cleric'),{...K.defaults('wizard'),name:'Echo'});
  const h=House.start({inventory:{entry:'room'}},{partyBuild,play,seed});
  h.members.hero.position=['upper',1,1];h.members.ally.position=['upper',2,1];
  const f=h.fight={party:['hero','ally'],place:'room',hp:[20],origins:[['upper',3,1]]};
  Battle.create(h,f,opponent);h.actor=f.order[0];
  const original=structuredClone(h);
  let store,reader,v,i=0;
  function reopen(){
    store?.close();store=journal(dir);
    reader=open({...options,play,rules,store,house:h,place:'Practice room',stamp,componentsFor,roomRounds:true,
      draw:()=>assert.fail('Room rolls must use the House cursor.')});
  }
  const snapshot=()=>reader.snapshot().state;
  function pick(label){
    const row=v.actions.find(a=>a.label.startsWith(label));assert(row,JSON.stringify(v.actions));
    const q={op:'choose',width:320,play,stamp:v.stamp,choice:row.id,operation:String(++i).padStart(32,'0')};
    v=reader.request(q);return q;
  }
  try{
    reopen();v=reader.start();
    if(v.actor==='ally')pick('End turn');
    assert.equal(v.actor,'hero');
    pick(spell);pick('Confirm');
    const before=snapshot(),copy=structuredClone(before);
    assert.equal(before.roomHost.dice,3);
    assert.equal(Turns.preview(before,options),'ally');
    assert.deepEqual(before,copy);
    assert(!JSON.stringify(v).includes('Private stat block'));
    const end=pick('End turn'),after=snapshot();
    assert.equal(v.actor,'ally');assert.equal(after.turn.actions,1);assert.equal(after.turn.bonus,true);
    assert.equal(after.revision,before.revision+1);
    assert.equal(after.clock,after.roomHost.clock);assert.equal(after.encounter.round,after.roomHost.fight.round);
    assert.equal(after.units.hero.hp,after.roomHost.sheets.hero.hp);
    assert.equal(after.encounter.units.hero.hp,after.units.hero.hp);
    assert.equal(after.roomHost.concentrations,undefined);
    assert(!JSON.stringify(v).includes('Private stat block'));
    assert.deepEqual(after.casters,before.casters);
    assert.deepEqual(Turns.change(before,options),after);
    assert.deepEqual(before,copy);
    reopen();assert.deepEqual(reader.request(end),v);
    assert.deepEqual(snapshot(),after);
    assert.throws(()=>reader.request({...end,operation:'a'.repeat(32)}));
    assert.deepEqual(snapshot(),after);
    verify(before,after);
  }finally{
    store?.close();fs.rmSync(dir,{recursive:true,force:true});
    assert.deepEqual(h,original);
  }
}
run(12,'Bless · Both',(before,after)=>{
  // The unmodified save is 7 + 2. Bless changes the failed save to 12.
  assert.deepEqual(after.lastFocus.rolls,[{sides:20,value:7},{sides:4,value:3}]);
  assert.equal(after.lastFocus.ended,false);assert.equal(after.lastFocus.total,12);
  assert.equal(after.effects.length,2);assert.equal(after.clock,6);
  assert.equal(after.roomHost.dice,7);assert.equal(after.units.hero.hp,5);
  assert.equal(after.roomHost.sheets.hero.slots[0],1);
  assert(after.roomHost.members.hero.lines.includes('You maintain concentration.'));
  function refuse(edit){
    const bad=structuredClone(before),args={...options,opponent:structuredClone(opponent)};
    edit(bad,args);
    const copy=structuredClone(bad);
    assert.throws(()=>Turns.preview(bad,args));assert.throws(()=>Turns.change(bad,args));
    assert.deepEqual(bad,copy);
  }
  for(const edit of [
    s=>s.roomHost.fight.reaction={k:'hero'},
    s=>s.roomHost.fight.effects.hero.frozen=1,
    s=>s.units.hero.conditions.push({kind:'stunned'}),
    s=>s.roomHost.delays.push({at:5}),
    (s,a)=>{s.roomHost.fight.party.reverse();a.opponent.damage=[1,2,0]}, // Wizard could use Shield.
    s=>s.roomHost.fight.effects.hero.stunned=true,
    s=>s.roomHost.fight.origins[0][1]++,
    s=>s.effects[0].spell='resistance',
    s=>s.effects[0].spell='unknown',
    (s,a)=>a.foes=[{...foes[0],conditions:[{kind:'stunned'}]}],
    (s,a)=>a.opponent.multi=2,
    (s,a)=>a.opponent.special='stench',
    (s,a)=>a.opponent.damage=[1,4,2], // A critical could reduce hero to zero.
    (s,a)=>a.opponent.damage=[1,0,1],
    (s,a)=>a.opponent.attack=null,
    (s,a)=>a.opponent.ac=13,
    (s,a)=>a.geometryFor=()=>null
  ])refuse(edit);
});
run(32,'Bless · Both',(before,after)=>{
  assert.equal(after.lastFocus.total,4);assert.equal(after.lastFocus.ended,true);
  assert.equal(after.effects.length,0);assert.equal(after.units.hero.hp,7);
  assert.equal(after.roomHost.dice,7);
});
run(12,'Shield of Faith · Self',(before,after)=>{
  assert.equal(after.units.hero.hp,10);assert.equal(after.roomHost.dice,4);
  assert.equal(after.lastFocus,undefined);assert.equal(after.effects.length,1);
  assert.match(after.houseResult,/took no damage/);
  // Same incoming attack on either side of the expiry boundary.
  const late=structuredClone(before);
  late.roomHost.clock=late.clock=late.effects[0].until-6;
  const first=Turns.change(late,options);
  assert.equal(first.effects.length,0);assert.equal(first.units.hero.hp,10);
  late.roomHost.fight.order=['enemies','ally','hero'];late.roomHost.fight.index=2;
  const second=Turns.change(late,options);
  assert.equal(second.effects.length,0);assert.equal(second.units.hero.hp,5);
  assert.equal(second.lastFocus,undefined);assert.equal(second.roomHost.dice,5);
});
run(9,'Guidance',(before,after)=>{
  assert.equal(after.clock,0);assert.equal(after.roomHost.dice,6);
  assert.equal(after.lastFocus.total,16);assert.equal(after.lastFocus.ended,false);
  const optional=structuredClone(before);optional.effects[0].spell='resistance';
  assert.throws(()=>Turns.preview(optional,options));assert.throws(()=>Turns.change(optional,options));
  const n=Turns.change(after,options);
  assert.equal(n.clock,6);assert.equal(n.turn.active,'hero');
  assert.equal(n.roomHost.dice,6);assert.equal(n.effects.length,1);
});
console.log('PASS House room turns, attack and focus rolls, ward expiry order, guarded preview and cold retry');
