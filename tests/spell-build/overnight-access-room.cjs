'use strict';
// One actual paired reader page, with the integrated roomCombat configuration.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Characters:C}=require('../../campaign/game-runtime.cjs'),K=C.creator2;
const {open}=require('../../campaign/spell-house.cjs');
const House=require('../../campaign/dm-house-events43.cjs'),Battle=require('../../campaign/dm-house-battle43.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const play='e'.repeat(32),stamp='n3.preview';
const partyBuild=K.party(K.defaults('cleric'),{...K.defaults('cleric'),name:'Echo'});
const h=House.start({inventory:{entry:'room'}},{partyBuild,play,seed:7});
h.members.hero.position=['upper',1,1];h.members.ally.position=['upper',2,1];
h.members.hero.light={until:600};
const foe={id:'sentinel',maxHp:60,ac:12,reviewed:true,type:'humanoid',saves:{dex:2}};
const opponent={label:'Private actor',dex:2,ac:12,attack:-25,multi:1,damage:[1,2,0],type:'cold',immune:[],resist:[]};
const f=h.fight={party:['hero','ally'],place:'room',hp:[60],origins:[['upper',5,1]]};
Battle.create(h,f,opponent);
f.order=['ally','hero','enemies'];h.actor='ally';
const opts={library,play,rules:'4'.repeat(64),house:h,place:'Practice',stamp,
  anchor:(place,[floor,q,r])=>place==='room'&&floor==='upper'?{q,r,z:0}:null,
  foes:[foe],opponent,roomRounds:true,roomCombat:true,spellPreviews:true,
  componentsFor:()=>({freeHands:1,canSpeak:true,armorProficient:true,items:[],focusTypes:[]}),
  draw:()=>assert.fail('display cannot roll'),
  geometryFor(s,k){
    const cells=Object.values(s.units).map(u=>u.position);
    return {mode:'room',id:'room',actor:k,feet:5,cells,stamp,
      observers:{[k]:{ids:Object.keys(s.units),cells,names:{sentinel:'Practice target'}}},
      permitted:{[k]:['sacred-flame','healing-word']},
      rays:cells.flatMap(from=>cells.map(to=>({from,to,clear:true,visible:true,cover:0})))};
  }};
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'n3-room-'));
let store;
try{
  store=require('../../campaign/session-journal40.cjs').open(dir);
  const reader=open({...opts,store});
  const v=reader.start();
  const row=v.previews?.find(r=>r.id==='sacred-flame');
  assert(row);
  assert.match(row.estimate,/1d8 radiant .*DEX save DC .*Save chance unknown/);
  assert.equal(row.cost,'Cantrip');
  assert.equal(v.actions.find(a=>a.id===row.button).label,row.label);
  assert(!/sentinel|Private actor|provider|binding|decision|approval/.test(JSON.stringify(v.previews)));
  const before=reader.snapshot().state;
  const review=reader.request({play,width:320,stamp:v.stamp,choice:row.button,op:'choose',operation:'2'.repeat(32)});
  assert(review.pending&&!review.previews);
  assert.deepEqual(reader.snapshot().state.casters,before.casters);
  console.log('N3 joined room preview passed, visible ability rows = '+v.previews.length);
}finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
