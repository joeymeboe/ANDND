'use strict';
// Only the changed join. Both fixtures use the real party builder, room
// initiative, public geometry and a temporary paired journal.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {library}=require('./spell-engine/pilot.cjs');
const {open}=require('../campaign/spell-house.cjs');
const {open:journal}=require('../campaign/session-journal40.cjs');
const House=require('../campaign/dm-house-events43.cjs'),Battle=require('../campaign/dm-house-battle43.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.creator2;
const play='c'.repeat(32),rules='5'.repeat(64),stamp='upper.test';
function fixture(dir,battle){
  const actor=battle?'ally':'hero',other=battle?'hero':'ally';
  const partyBuild=K.party(K.defaults(battle?'wizard':'cleric'),
    {...K.defaults(battle?'cleric':'wizard'),name:'Echo'});
  const h=House.start({inventory:{entry:'room'}},{partyBuild,play,seed:battle?7:9});
  h.actor=actor;
  h.members[actor].position=['upper',1,1];h.members[other].position=['upper',2,1];
  h.sheets[other].hp=1;h.members[other].drain=2;
  const foes=battle?[{id:'guardian',ac:14,maxHp:20,reviewed:true,type:'humanoid'}]:[];
  if(battle){
    const f=h.fight={party:['hero','ally'],place:'room',hp:[20],origins:[['upper',3,1]]};
    Battle.create(h,f,{dex:2});
    assert.equal(f.order[0],actor);
  }
  const anchor=(place,[floor,q,r])=>place==='room'&&floor==='upper'?{q,r,z:0}:null;
  const allowed=['cure-wounds','healing-word','guidance','bless','detect-magic','fire-bolt'];
  const geometryFor=(s,k)=>{
    const cells=Object.values(s.units).map(u=>u.position);
    return {id:'room',mode:s.context,feet:5,actor:k,stamp,cells,
      observers:{[k]:{ids:Object.keys(s.units),cells,names:{guardian:'Practice sentinel'}}},
      permitted:{[k]:allowed},rays:cells.flatMap(from=>cells.map(to=>({from,to,clear:true,visible:true,cover:0})))};
  };
  const componentsFor=(h,k)=>({armorProficient:true,canSpeak:true,freeHands:1,focusTypes:k===actor?['amulet']:[],
    items:h.sheets[k].inventory.filter(i=>['book','amulet'].includes(i.type)).map(({owner,id,type,quantity})=>
      ({id,owner,type,quantity,held:type==='amulet'}))});
  let store,reader,count=0;
  const original=structuredClone(h);
  function reopen(){
    store?.close();store=journal(dir);
    reader=open({library,play,rules,store,house:h,place:'Test room',stamp,anchor,componentsFor,
      geometryFor,foes,opponent:{dex:2},draw:sides=>{
        const entry=(battle?[[4,4],[20,17],[10,6]]:[[8,8]])[count++];
        assert.equal(sides,entry[0]);return entry[1];
      }});
  }
  reopen();
  return {actor,other,initial:()=>reader.start(),request:q=>reader.request(q),reopen,
    snapshot:()=>reader.snapshot().state,close(){store.close();assert.deepEqual(h,original)},count:()=>count};
}
function room(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-room-'));
  let f;
  try{
    f=fixture(dir,true);
    let v=f.initial(),n=0;
    function pick(prefix){
      const a=v.actions.find(a=>a.label.startsWith(prefix));assert(a,JSON.stringify(v.actions));
      const q={op:'choose',play,width:390,stamp:v.stamp,choice:a.id,operation:String(++n).padStart(32,'0')};
      v=f.request(q);return q;
    }
    assert.equal(v.actions.filter(a=>a.label.startsWith('Bless ·')).length,3);
    assert.equal(v.actions.filter(a=>a.label.startsWith('Guidance ·')).length,1);
    pick('Healing Word · '+f.snapshot().roomHost.sheets.hero.name);assert.equal(f.snapshot().roomHost.sheets.hero.hp,1);
    const paid=pick('Confirm');f.reopen();assert.deepEqual(f.request(paid),v);
    const s=f.snapshot(),h=s.roomHost;
    assert.equal(h.sheets.hero.hp,6);assert.equal(s.units.hero.hp,6);
    assert.deepEqual(h.fight.hp,[20]);assert.equal(h.fight.bonus,true);assert.equal(h.fight.used,false);
    assert.deepEqual(h.sheets.hero.slots,[2,0,0]);assert.deepEqual(h.sheets.ally.slots,[1,0,0]);
    assert.deepEqual(v.sheet.slots,[1,0,0]);assert.equal(v.actor,'ally');
    assert(!v.actions.some(a=>a.label.startsWith('Cure Wounds')));
    pick('Guidance');pick('Confirm');
    assert.equal(f.snapshot().roomHost.fight.used,true);assert.equal(f.count(),1);
    const pass=pick('End turn');
    f.reopen();assert.deepEqual(f.request(pass),v);
    assert.equal(v.actor,'hero');assert.equal(v.sheet.hp,6);assert.equal(v.sheet.max,6);
    assert.deepEqual(v.sheet.slots,[2,0,0]);assert(!v.actions.some(a=>a.label.startsWith('End turn')));
    pick('Fire Bolt');pick('Confirm');
    const saved=f.snapshot();
    assert.equal(saved.units.guardian.hp,14);assert.deepEqual(saved.roomHost.fight.hp,[14]);
    assert.equal(saved.roomHost.fight.index,1);assert.equal(f.count(),3);
    console.log('PASS room, ally bonus heal, drain cap, action cantrip, initiative handoff, foe HP and retry');
  }finally{f?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
if(require.main===module)room();
module.exports={fixture,play};
