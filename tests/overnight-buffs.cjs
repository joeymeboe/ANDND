'use strict';
// Synthetic public field, legal class drafts and real spell payments.
// Only the encounter references and the test rest permission are substitutes.
const {mock}=require('node:test'),assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const E=require('../campaign/dm-house-events43.cjs');
const X=require('../campaign/session-extended-buffs.cjs');
const powers=require('../campaign/session-powers43.cjs');
const sense=require('../campaign/session-senses43.cjs');
const aid=require('../campaign/session-aid43.cjs');
const rest=require('../campaign/session-rest43.cjs');
const spells=powers.create(E,{adjacent:()=>true,targets:()=>[{key:'coin',label:'Test token'}],apply:()=>true});
const inc=require('../campaign/dm-house-incidents43.cjs');
const room=(()=>{
  mock.method(require('../campaign/dm-house-sources43.cjs'),'wisdom',()=>({test:{save:0},armor:{save:0}}));
  const traits={size:'medium',strSave:0,vision:'darkvision',visionFeet:60,proneImmune:false,blindImmune:false,canStand:true};
  mock.method(require('../campaign/dm-house-sources43.cjs'),'perception',()=>({test:traits,armor:traits}));
  mock.method(require('../campaign/house-board-data.cjs'),'map',()=>require('../campaign/square.json'));
  const m={trigger:[1,0,0],marks:[]};
  mock.method(require('../campaign/room-geometry43.cjs'),'proximity',()=>({
    edition:'yard',inputs:{},full:'test',records:{test:m,armor:m,pit:m}
  }));
  const foe={label:'Test',hp:37,count:1,dex:-25,multi:0,immune:[],resist:[]};
  const key=require.resolve("../campaign/spell-build/integration/overnight-exchange-live.cjs"),prior=require.cache[key];
  require.cache[key]={exports:{bind:()=>null}};
  try{
    return inc.bind({rules:{edition:'yard',locations:{},fights:{}},profiles:{profiles:{test:foe,armor:foe}}},{},{});
  }finally{mock.restoreAll();if(prior)require.cache[key]=prior;else delete require.cache[key]}
})();
const clone=o=>JSON.parse(JSON.stringify(o));
function start(){
 const d=K.defaults('druid');
 d.picks['class-cantrips']=['guidance','resistance'];
 d.picks['class-prepared']=['detect-magic','longstrider','jump','goodberry'];
 const partyBuild=K.party(K.adjust(d),K.defaults('cleric'));
 const s=E.start({inventory:{entry:'yard'}},{play:'d'.repeat(32),seed:11,partyBuild});
 for(const [i,k] of ['hero','ally'].entries()){
   s.members[k].position=[1,i,0];s.members[k].last='exit';
 }
 return s;
}
function perform(reader,s,pick){
 const menu=[];
 reader.options(s,(op,key,label,verb)=>{if(pick(key))menu.push({op,key,label,verb})});
 assert(menu.length,JSON.stringify(pick.toString()));
 const rows=[];reader.perform(s,menu[0],rows);return rows;
}
function cast(s,id,mode,active=true){
 if(active)s.extendedBuffs=1;
 try{return perform(spells,s,key=>key.id===id&&(mode?key.method===mode:key.target===s.actor))}
 finally{delete s.extendedBuffs}
}
const act=(s,action)=>perform(room,s,k=>k.action===action);
const enter=(s,id='test')=>room.trigger(s,id,[]);
const buff=(s,id='longstrider')=>powers.buff(s,'hero',id);
const tick=(s,n)=>E.tick(s,n,[]);
const pause=(s,kind,allow=()=>true)=>perform(rest.forTests(E,allow),s,k=>k.kind===kind&&k.id==='begin');
const travel=()=>{
 const s=start();cast(s,'longstrider');
 assert.equal(s.sheets.hero.slots[0],1);assert.equal(buff(s).waiting,1);
 tick(s,3660);assert.equal(buff(s).left,600);
 assert(powers.describe(s,'hero').some(x=>x.includes('until combat or rest')));
 return s;
};
const ledger=[];
const mark=(s,step)=>ledger.push({step,clock:s.clock,left:buff(s)?.left??0,waiting:!!buff(s)?.waiting});
{
 const s=start();cast(s,'longstrider',null,false);
 assert.equal(buff(s).left,599);
 cast(s,'jump');assert.equal(buff(s).left,598);
 tick(s,3660);assert(!buff(s));assert.equal(buff(s,'jump').left,10);
}
{
 const s=travel();mark(s,'61 min exploration');
 const copy=clone(s);enter(s);enter(copy);assert.deepEqual(s,copy);
 assert.equal(buff(s).left,600);assert(!buff(s).waiting);
 const first=s.clock;mark(s,'combat 1');
 for(const k of ['hero','ally'])act(s,'end');
 assert.equal(s.clock,first+6);assert.equal(buff(s).left,599);
 const fresh=clone(s);act(s,'withdraw');act(fresh,'withdraw');assert.deepEqual(s,fresh);
 assert(!s.fight);mark(s,'withdrawal');
 tick(s,first+600-s.clock);assert.equal(buff(s).left,500);
 assert(powers.describe(s,'hero').includes('Longstrider · 50m left'));
 const again=clone(s);enter(s);enter(again);assert.deepEqual(s,again);
 assert.equal(buff(s).left,500);mark(s,'combat 2');
 act(s,'withdraw');tick(s,2999);assert(buff(s));tick(s,1);assert(!buff(s));
 mark(s,'expiry');
}
{
 const s=travel(),before=s.clock;
 enter(s,'armor');
 const t=s.fight.board.units.hero.buffs.find(x=>x.spell==='longstrider');
 assert(!t.waiting);assert.equal(t.left,600-(s.clock-before)/6);
 assert(require('../campaign/game-runtime.cjs').Tactics.status(s.fight.board.units.hero).some(x=>x.includes('Longstrider')));
}
for(const kind of ['short','long']){
 const s=travel();cast(s,'resistance');tick(s,600);
 assert(sense.focused(s,'hero'));
 assert(pause(s,kind).some(r=>r.cause==='rest.'+kind));
 assert(!s.buffs&&!s.checkAids);
}
{
 const s=travel(),at=s.clock;
 const rows=pause(s,'short',q=>q.clock===at);
 assert(rows.some(r=>r.cause==='rest.interrupted'));assert.equal(buff(s).waiting,1);
}
for(const quick of [false,true]){
 const s=start();if(quick)s.quickRitual=1;
 cast(s,'detect-magic','ritual');delete s.quickRitual;
 assert.equal(s.clock,quick?6:606);assert.equal(s.sheets.hero.slots[0],2);
 tick(s,601);assert.equal(sense.current(s,'hero').until,s.clock+600);
 cast(s,'resistance');assert(!s.senses);tick(s,100);assert(s.checkAids[0].waiting);
 cast(s,'end-concentration');assert(!s.checkAids);
 cast(s,'detect-magic','slot');enter(s);assert.equal(s.senses[0].until,s.clock+600);
 tick(s,600);assert(!s.senses);
}
{
 const s=start();cast(s,'goodberry');tick(s,86400);
 assert.equal(powers.berries(s).length,0);
 assert(!X.arm({extendedBuffs:1,fight:{}},'buffs',{spell:'longstrider',left:600}).waiting);
}
{
 const s=start();s.actor='ally';
 for(const level of [2,3]){
   const a=s.sheets.ally,{picks}=C.growth.options(a,level);
   if(level===3)picks['growth-spell-prepared'].splice(0,1,'aid');
   s.sheets.ally=C.growth.apply(a,{level,picks});
 }
 s.sheets.ally=C.longRest(s.sheets.ally);
 const initial=aid.read(s,'ally');cast(s,'aid');tick(s,30000);
 assert.equal(aid.read(s,'ally').bonus,5);
 assert(X.aidLabel(s,aid.read(s,'ally')).includes('until combat or rest'));
 const damaged=clone(s);
 for(const kind of ['short','long']){
   const copy=clone(s);pause(copy,kind);assert(!copy.aid);
   assert.deepEqual(aid.read(copy,'ally'),initial);
 }
 aid.write(damaged,'ally',4);
 assert(pause(damaged,'short').some(r=>r.cause==='rest.interrupted'));
 assert(damaged.aidRecovery.ally&&!damaged.aid&&!damaged.sheets.ally.hp);
 enter(s);assert.equal(s.aid.sources[0].until,s.clock+28800);
 tick(s,28800);assert(!s.aid);
}
console.log(JSON.stringify(ledger));
