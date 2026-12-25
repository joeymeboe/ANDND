'use strict';
// Disposable encounter at an existing measured threshold. Journal, chooser,
// current desktop protocol and sight are real. Start and initiative are fixed.
const {strict:a}=require('node:assert'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const eq=require('node:util').isDeepStrictEqual;
const base=process.argv[2]?require('../campaign/mapmaking/v2/release/manage.cjs').release(process.argv[2]):path.resolve(__dirname,'..');
const load=n=>require(path.join(base,'campaign',n+'.cjs'));
const G=load('room-geometry43'),geo=G.load(G.full),x=load('dm-house-sources43').sources();
const E=load('dm-house-events43'),world=load('dm-house-crossings43').bind(x,geo);
const C=load('game-runtime').Characters,K=C.house43.creator,origin=E.start;
function threshold(){
  for(const rec of Object.values(G.proximity().records)){
    const marks=rec.marks.filter(m=>m.role==='printed-X');
    if(rec.hold||marks.length<2||!rec.trigger)continue;
    for(const [key,edge] of Object.entries(geo.endpoints)){
      if(!rec.places.includes(edge.destination)||x.rules.gates[edge.route]?.mode!=='free')continue;
      const seats=G.arrival(edge,{grouped:true}),back=geo.endpoints[edge.reverse];
      if(!seats||!eq(seats[0],rec.trigger)||seats.some(q=>marks.some(m=>eq(m.at,q))))continue;
      const pair=G.arrival(back,{grouped:true});
      if(pair&&eq(pair[0],edge.at))return {key,pair,place:edge.origin};
    }
  }
  throw Error('Need a measured multi-target fixture');
}
const entry=threshold();
E.start=(rules,input)=>{
 const s=origin(rules,input);s.grouped=true;
 for(const [i,k] of ['hero','ally'].entries()){
   const m=s.members[k];m.place=entry.place;m.position=entry.pair[i];world.notice(s,k,E.canSee(s,k));
 }
 return s;
};
const draft=K.party(K.adjust({...K.defaults('wizard'),origin:'Dwarf'}),K.adjust({...K.defaults('fighter'),name:'Echo',origin:'Elf'}));
const play='e'.repeat(32),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'volley-'));
const house=load('dm-house43'),desktop=load('session-desktop40'),journal=load('session-journal40'),wire=load('session-zero44').playReply;
let db,dm,store,v,op=0;
function open(){
 db?.close();store?.close();dm=house.open();
 db=desktop.openCampaigns(tmp,{...dm,start:input=>dm.start({...input,seed:8})},C.house43);
 store=journal.open(tmp);
}
const read=()=>store.read(play).snapshot.state;
function send(q){
 const result=JSON.parse(wire(db,'f'.repeat(32),{play,width:320,orbit:1,floor:1,...q}));
 a(result.view,'No view at '+op);
 return v=result.view;
}
function pick(fn){
 const snap=store.read(play).snapshot;const row=dm.scene(dm.restore(snap.state,snap.head)).actions.find(fn);
 a(row&&v.actions.some(r=>r.id===row.id),'No matching offer at '+op);
 return {op:'choose',choice:row.id,stamp:v.stamp,operation:(++op).toString(16).padStart(32,'0')};
}
const act=(id,key)=>pick(r=>r.op==='battle'&&r.target.action===id&&(key===undefined||r.target.key===key));
const confirm=()=>pick(r=>r.op==='confirm');
const cold=()=>{const prior=v;open();send({op:'resume'});a.equal(v.stamp,prior.stamp);a.deepEqual(v.actions,prior.actions);a.deepEqual(v.aiming,prior.aiming)};
try{
 open();send({op:'new',draft});
 send(pick(r=>r.op==='go'&&r.target===entry.key));send(confirm());
 a.equal(v.actor,'hero');a(read().play.fight);
 const before=read().play,remaining=before.sheets.hero.slots[0];
 send(act('aim-start'));a.equal(v.aiming.total,3);
 send(act('aim-add',1));cold();a.deepEqual(v.aiming.selected,[2]);
 send(act('aim-undo'));send(act('aim-cancel'));a.deepEqual(read().play.fight,before.fight);
 send(act('aim-start'));for(const i of [0,1,0])send(act('aim-add',i));
 a.deepEqual(v.aiming.selected,[1,2,1]);send(act('aim-release'));a(v.pending);
 cold();const stale=confirm();send(pick(r=>r.op==='cancel'));a.deepEqual(v.aiming.selected,[1,2,1]);
 const head=store.read(play).snapshot.head;
 a.throws(()=>wire(db,'f'.repeat(32),{play,width:320,orbit:1,floor:1,...stale}),/Invalid area/);a.equal(store.read(play).snapshot.head,head);
 a.deepEqual(read().play.dice,before.dice);a.equal(read().play.sheets.hero.slots[0],remaining);
 send(act('aim-release'));const pay=confirm();send(pay);
 const end=read().play;
 a(end.fight.used&&!end.fight.volley&&end.fight.hp[0]<before.fight.hp[0]&&end.fight.hp[1]<before.fight.hp[1]);
 a.equal(end.sheets.hero.slots[0],remaining-1);cold();a.throws(()=>send(pay),/Invalid area/);
 a.deepEqual(read().play,end);
 console.log('PASS ordered split, duplicate, undo, cancellation, stale refusal, single slot, two effects, three cold restores, duplicate confirmation refused');
}finally{db?.close();store?.close();fs.rmSync(tmp,{recursive:true,force:true})}
