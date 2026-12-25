// Real permission, campaign route and class. The city assignments and
// interruption schedule are test inputs, never edits to the adventure.
'use strict';
const fs=require('node:fs'),a=require('node:assert/strict');
const {Area:A,Characters:C}=require('../campaign/game-runtime.cjs');
const {session}=require('../campaign/autoplay-linked.cjs');
const {open}=require('../campaign/player-settlement.cjs');
function test(){
  const pack=JSON.parse(fs.readFileSync('private/player-content/Pugilist-3.5.json','utf8'));
  const area=A.read(fs.readFileSync('examples/High-Water.andnd','utf8'));
  const build=C.defaults(pack.id,pack),r=session(area,7,{partyBuild:build});
  const quay={id:'lower',places:['quay'],public:['quay']};
  const loft={id:'upper',places:['hayloft'],public:[]};
  const guide={areaDigest:area.digest,settlements:[quay,loft],stops:[]};
  const go={kind:'go',route:'refuge'};
  const from=(c,revision)=>({...c,revision,request:'x'+revision});
  const rest=(activity,seconds=3600,long=false)=>({kind:'rest',long,activity,seconds});
  const carouse=seconds=>({kind:'activity',activity:'carouse',seconds});
  const navigate=(magical=false)=>({kind:'navigate',magical});
  const resume={kind:'resume'},cancel={kind:'cancel-rest'};
  let refusals=0,commands=0,reloads=0;
  const no=f=>{a.throws(f);refusals++};
  function branch(slot,meta=guide){
    const api=open(slot,meta);
    let current=api.start();
    return {
      send(c){
        const cmd=from(c,current.revision),n=api.send(current,cmd);
        a.deepEqual(api.send(n,cmd),n);
        commands++;
        const cp=api.checkpoint(n);
        current=open(slot,meta).restore(cp.text,cp.head);reloads++;
        a.deepEqual(current,n);return n.entries.at(-1).result;
      },
      reject:c=>no(()=>api.send(current,from(c,current.revision))),
      checkpoint:()=>api.checkpoint(current),
      get resources(){return current.resources},
    };
  }
  const locked=branch(r.slot);
  a.deepEqual(locked.send(carouse(28800)).publicPlaces,['quay']);
  locked.reject(go);
  r.story('talk','ivo');r.begin();
  r.send({kind:'engage'});
  if(r.board.walk){
    no(()=>open(r.slot,guide));r.send({kind:'finish'});
  }
  no(()=>open(r.slot,guide));
  // Spend one point, take ordinary damage and withdraw in play.
  for(let n=0;n<12&&r.board.battle;n++){
    const b=r.board.battle,id=b.pending?.actorId??b.active,h=b.units.hero;
    const intent=b.pending?.kind==='tie'?{kind:'tie',target:'hero'}:b.pending?{kind:'react',accept:false}:
      id==='guardian'?{kind:'auto'}:{kind:'act',aim:{action:id==='hero'?(h.moxie===3?'brace':'withdraw'):'end'}};
    r.send({kind:'tactic',actorId:id,intent});
  }
  a.equal(r.board.outcome,'withdrawal');r.leave();r.reload();
  const slot=r.slot,before=A.canonical(slot);
  a.equal(slot.board.actors.hero.moxie,2);
  const trips=branch(slot);
  a.deepEqual(trips.send(carouse(28799)).publicPlaces,[]);
  a(!trips.send(navigate()).preventsGettingLost);
  a.equal(trips.send(go).carousingSeconds,0);
  a.deepEqual(trips.send(carouse(28800)).publicPlaces,[]);
  a(trips.send(navigate()).preventsGettingLost);
  a(!trips.send(navigate(true)).preventsGettingLost);
  const again=trips.send(go);
  a.equal(again.visits,2);a.equal(again.carousingSeconds,28799);
  a.deepEqual(trips.send(carouse(1)).publicPlaces,['quay']);
  a(trips.send(navigate()).preventsGettingLost);
  a(!trips.send(navigate(true)).preventsGettingLost);
  const alone=branch(slot,{...guide,settlements:[quay]});
  alone.send(carouse(28800));alone.send(go);
  a(!alone.send(navigate()).preventsGettingLost);alone.reject(carouse(1));
  const together=branch(slot,{...guide,settlements:[{...quay,places:['quay','hayloft']}]});
  together.send(carouse(28799));a.equal(together.send(go).visits,1);
  a.deepEqual(together.send(carouse(1)).publicPlaces,['quay']);
  const interrupted={...guide,stops:[1800,2700,5000]};
  const t=branch(slot,interrupted);
  const first=t.send(rest('carouse'));a.equal(first.remaining,1800);
  a.equal(t.resources.moxie,2);
  t.reject(go);t.reject(rest('spar'));t.reject(navigate());t.reject(carouse(60));
  a.equal(t.send(resume).carousingSeconds,2700);
  const waiting=t.checkpoint();
  no(()=>open(slot,guide).restore(waiting.text,waiting.head));
  no(()=>open(slot,interrupted).restore(waiting.text+' ',waiting.head));
  no(()=>open(slot,interrupted).restore(waiting.text,'bad'));
  a.equal(t.send(cancel).carousingSeconds,2700);a.equal(t.resources.moxie,2);
  t.reject(resume);
  a.equal(t.send(rest('spar')).remaining,1300);
  a.equal(t.resources.moxie,2);
  a.equal(t.send(resume).carousingSeconds,2700);a.equal(t.resources.moxie,3);
  a.equal(t.resources.hp,slot.board.actors.hero.hp);
  a.equal(t.send(rest('shadowbox')).carousingSeconds,2700);
  t.reject(rest('carouse',7201,true));t.reject(rest('spar',3601));
  const long=t.send(rest('carouse',7200,true));
  a.equal(long.carousingSeconds,9900);
  a.equal(t.resources.hp,C.profile(slot.board.actors.hero).maxHp);
  a.equal(t.resources.tempHp,0);
  t.reject(rest(null,0,true));
  a.equal(t.send({kind:'activity',activity:'shadowbox',seconds:57600}).carousingSeconds,9900);
  a.equal(t.send(rest(null,0,true)).carousingSeconds,9900);
  const boundary=branch(slot,{...guide,stops:[28799]});
  a.equal(boundary.send(carouse(28800)).carousingSeconds,28799);
  boundary.reject(cancel);
  a.deepEqual(boundary.send(resume).publicPlaces,['quay']);
  for(const c of [rest('other'),carouse(-1),carouse(1.5),{...go,awards:['hidden']},
    {kind:'go',route:'unknown'},navigate('yes'),{...carouse(1),city:'upper'}])trips.reject(c);
  for(const delta of [{areaDigest:'changed'},{stops:[200,100]},{settlements:[quay,quay]},
    {settlements:[{...quay,public:['hayloft']}]},{settlements:[{...quay,places:['unknown']}]},
    {settlements:[{...quay,hidden:['hayloft']}]}])no(()=>open(slot,{...guide,...delta}));
  const other=session(area,8,{partyBuild:build}).slot;
  no(()=>open(other,interrupted).restore(waiting.text,waiting.head));
  no(()=>open(session(area,7,{partyBuild:C.defaults('fighter')}).slot,guide));
  a.equal(A.canonical(slot),before);
  console.log('PASS',commands,'committed commands and duplicate retries,',reloads,'cold journal restores,',refusals,'refusals. Prior play unchanged.');
  console.log('PASS 28,799 then 28,800 seconds across visits. Separate, shared and outside settlements, public-only locations, magical exception and a previously locked route.');
  console.log('PASS short and long rest, partial activity before cancellation, resumed recovery, six-hour sleep floor, daily limit and no passive credit for sleep.');
}
try{test()}catch(e){
  console.error('Settlement check failed',e.name,e.stack?.split('\n').filter(s=>s.includes('production-settlement32.cjs')).slice(0,4));
  process.exitCode=1;
}
