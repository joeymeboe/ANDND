'use strict';
// Independent public yard menus only. No choose on the native reader and
// no confirmation, random draw, transfer or award on either side.
const assert=require('node:assert/strict');
const {yard,memory}=require('./spell-house-return.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.creator2;
const {open}=require('../campaign/spell-house.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const Battle=require('../campaign/dm-house-battle43.cjs');
const G=require('../campaign/room-geometry43.cjs');
const {match,ids}=require('../campaign/spell-house-intent.cjs');
const play='d'.repeat(32),stamp='intent.test';
const opponent={label:'Test target',dex:2,ac:12,attack:1,multi:1,damage:[1,2,0],type:'cold',immune:[],resist:[]};
const foe={id:'dummy',maxHp:36,type:'humanoid',ac:12,reviewed:true,saves:{dex:2}};
const pos=x=>['floor',x,0];
const cells=Array.from({length:6},(_,x)=>({at:pos(x),neighbors:[pos(x-1),pos(x+1)]}));
const native=G.load;
const cases=[
  ['fire-bolt','wizard','hero',0,1,'fire'],
  ['eldritch-blast','warlock','ally',0,1,'force'],
  ['magic-missile','wizard','ally',1,3,'force'],
  ['magic-missile','wizard','hero',2,4,'force'],
  ['sacred-flame','cleric','hero',0,1,'radiant'],
  ['acid-splash','wizard','ally',0,1,'acid'],
  ['inflict-wounds','cleric','ally',2,1,'necrotic'],
  ['scorching-ray','cleric','hero',2,3,'fire']
];
function fixture(id,cls,actor,rank){
  const other=actor==='hero'?'ally':'hero',a=K.defaults(cls),b=K.defaults('fighter');
  if(id==='acid-splash')a.picks['class-cantrips']=['acid-splash','fire-bolt','light'];
  if(id==='scorching-ray')a.picks['class-subclass']=['light'];
  const caster=K.adjust(a);
  const partyBuild=K.party(actor==='hero'?caster:b,{...(actor==='ally'?caster:b),name:'Echo'});
  const dm=yard(h=>{
    if(rank===2){
      for(const level of [2,3]){
        const sheet=h.sheets[actor];
        h.sheets[actor]=C.growth.apply(sheet,{level,picks:C.house43.level(sheet,level,{}).picks});
      }
      h.sheets[actor]=C.longRest(h.sheets[actor]);
    }
    h.members[actor].position=pos(0);h.members[other].position=['floor',0,1];
    h.members[actor].light={kind:'torch',until:600};
    const f=h.fight={party:['hero','ally'],place:'yard',slot:'test',hp:[36],
      origins:[pos(id==='inflict-wounds'?1:5)]};
    Battle.create(h,f,opponent);
    f.order=[actor,other,'enemies'];h.actor=actor;
  },{options:(s,push)=>Battle.options(s,opponent,push),status:()=> 'Practice',
    perform:()=>assert.fail('Native application forbidden')});
  const ordinary=dm.start({play,seed:1,partyBuild}),head=dm.head(ordinary),store=memory();
  const geometryFor=(s,k)=>{
    const points=Object.values(s.units).map(u=>u.position);
    return {mode:'room',id:'yard',actor:k,feet:5,cells:points,stamp,
      observers:{[k]:{ids:Object.keys(s.units),cells:points,names:{dummy:'Witnessed target'}}},
      permitted:{[k]:[id]},rays:points.flatMap(from=>points.map(to=>({from,to,clear:true,visible:true,cover:0})))};
  };
  const opts={library,geometryFor,foes:[foe],opponent,play,rules:dm.rules,store,
    house:ordinary.play,place:'Practice',stamp,roomRounds:true,roomCombat:true,
    componentsFor:()=>({armorProficient:true,canSpeak:true,freeHands:1,focusTypes:[],items:[]}),
    anchor:(_,p)=>({q:p[1],r:p[2],z:0}),draw:()=>assert.fail('No isolated rolls')};
  const r=open(opts),v=r.start();
  const button=v.actions.find(x=>x.label.startsWith(library.lookup(id).name+' ·')&&
    x.label.includes(rank?'Slot '+rank:'Cantrip'));
  assert(button,JSON.stringify(v.actions));
  r.request({op:'choose',play,width:320,stamp:v.stamp,choice:button.id,operation:'2'.repeat(32)});
  return {dm,ordinary,head,library,reader:open(opts),store};
}
function exercise([id,cls,actor,rank,count,type]){
  const input=fixture(id,cls,actor,rank),{dm,head,ordinary,reader,store}=input;
  const prior=store.read(play),source=structuredClone(ordinary);
  const m=match(input);
  assert.equal(m.actor,actor);assert.equal(m.spell,id);assert.equal(m.target,'dummy');
  assert.equal(m.rank,rank);assert.equal(m.count,count);assert.equal(m.effect.type,type);
  assert.equal(m.pool,rank?'slot-'+rank:null);assert.equal(m.units,rank?1:0);
  const action=dm.scene(ordinary).actions.find(a=>a.id===m.choice);
  assert.deepEqual(action.target,{action:id==='magic-missile'?'missile':id,key:0,
    ...(['inflict-wounds','scorching-ray','acid-splash'].includes(id)||rank===2?{slot:rank}:{})});
  if(['fire-bolt','eldritch-blast','inflict-wounds','scorching-ray'].includes(id)){
    const original=reader.snapshot();
    const refuse=edit=>{
      const copy=structuredClone(original);
      edit(copy.state,copy.state.review.choice,copy.state.review.ticket.approval);
      assert.throws(()=>match({...input,reader:{snapshot:()=>copy}}));
    };
    refuse((s,q,a)=>{q.targets[0]='hero';a.targets[0]='hero'});
    refuse((s,q,a)=>a.pool='slot-3');
    refuse((s,q,a)=>{q.rank++;a.rank++});
    refuse(s=>s.roomHost.dice++);
    if(id==='fire-bolt')refuse((s,q,a)=>q.decision=a.decision='a-'+'a'.repeat(40));
    if(id==='eldritch-blast')refuse((s,q,a)=>{delete q.decision;delete a.decision});
    if(id==='scorching-ray')refuse((s,q,a)=>{q.targets.pop();a.targets=[...q.targets]});
    if(id==='inflict-wounds'){
      assert.equal(m.effect.dice,4);
      const wrong={...dm,scene:b=>{
        const v=dm.scene(b);
        v.actions=v.actions.filter(a=>a.target?.slot!==rank);
        return v;
      }};
      assert.throws(()=>match({...input,dm:wrong}));
    }
  }
  assert.deepEqual(ordinary,source);assert.equal(dm.head(ordinary),head);
  assert.deepEqual(store.read(play),prior);
  console.log('PASS N4.7',actor,id,rank,count);
}
try{
  G.load=pin=>{assert.equal(pin,G.full);return {places:{yard:{status:'measured',cells}}}};
  assert.deepEqual(new Set(ids),new Set(cases.map(c=>c[0])));
  for(const c of cases)if(process.argv.length===2||process.argv.slice(2).includes(c[0]))exercise(c);
}finally{G.load=native}
