// Tear a real dual-generation write on either side of key public decisions,
// re-open the saved choice and compare every field after retry.
'use strict';
const a=require('node:assert/strict'),crypto=require('node:crypto');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,DMTactics:D}=require('../campaign/game-runtime.cjs');
const {journey,memory,floodgate}=require('../campaign/autoplay-linked.cjs');
const area=floodgate(),doc=area.encounter.map;
const hash=o=>crypto.createHash('sha256').update(A.canonical(o)).digest('hex');
const initial={area,board:null,play:P.create(area,{seed:3,play:'0'.repeat(24),rng:2}),draft:''};
const sibling={...initial,play:P.create(area,{seed:33,play:'b'.repeat(24),rng:2})};
const cases=new Map();
function scene(slot,action){
 const p=P.request(area,slot.play,action);
 return {...slot,play:P.step(area,slot.play,p,slot.board)};
}
const speech={verb:'ask',text:'Tell Ivo I will return.'},confirm={verb:'confirm'};
const pending=scene(initial,speech);a.equal(pending.play.pending.action.verb,'say');
cases.set('speech proposal',[initial,speech,pending]);
cases.set('speech accepted',[pending,confirm,scene(pending,confirm)]);
let previous=initial;
const run=journey(3,{retreat:true,companion:true,detour:true,observe(slot,action){
 const b=slot.board,old=previous.board;
 function keep(id){if(!cases.has(id))cases.set(id,[previous,action,slot])}
 if(!old?.walk&&b?.walk)keep('approach');
 if(old?.walk&&b?.arrivals>old.arrivals)keep('arrival');
 if(action.kind==='engage')keep('initiative');
 if(b?.battle?.pending?.kind==='shield')keep('reaction offered');
 if(old?.battle?.pending?.kind==='shield'&&!b?.battle?.pending)keep('reaction used');
 if(!previous.play.cleared&&slot.play.cleared)keep('quest credited');
 if(slot.play.pending?.action.verb==='finish')keep('ending offered');
 if(!previous.play.ending&&slot.play.ending)keep('ending accepted');
 previous=slot;
}});
a.equal(cases.size,10);a.equal(run.board.encounters,3);
const rows=disk=>[disk.read(0),disk.read(1)];
function open(slot,mode){
 const disk=memory(),v=V.open(disk);
 v.commit(V.add(v.data,sibling));v.commit(V.add(v.data,slot,mode));
 return disk;
}
function apply(v,action){
 const s=v.current;
 if(action.verb)return v.send(P.request(area,s.play,action));
 const board=S.step(doc,s.board,{...action,revision:s.board.revision});
 v.commit(V.update(v.data,V.advanceBoard(s,board),'board'));
}
(async()=>{
for(const [name,[old,order,next]] of cases){
 const mode=order.verb?'read':'board',disk=open(old,mode);
 const before=V.open(disk),stale=V.open(disk);
 a.deepEqual(before.current,old);
 const base=rows(disk);
 a.throws(()=>apply(V.open({read:disk.read,write:()=>false}),order));
 a.deepEqual(rows(disk),base);
 apply(before,order);
 const good=rows(disk);
 const ready=V.open(disk);a.deepEqual(ready.current,next);a.deepEqual(ready.data.slots[0],sibling);
 a.throws(()=>apply(stale,order));a.deepEqual(rows(disk),good);
 const idx=good.findIndex((s,i)=>s!==base[i]);a(idx>=0);
 a(disk.write(idx,good,good[idx].slice(0,-1)));
 const recovered=V.open(disk);a(recovered.recovered);a.deepEqual(recovered.current,old);
 apply(recovered,order);
 const done=V.open(disk);
 a.deepEqual(done.current,next);a.deepEqual(done.data.slots[0],sibling);a.deepEqual(rows(disk),good);
 a.deepEqual(await V.restore(await V.backup(next),undefined,[area]),next);
 if(order.verb){
   done.send(P.request(area,old.play,order));a.deepEqual(rows(disk),good);
 }else a.throws(()=>S.step(doc,next.board,{...order,revision:old.board.revision}));
 console.log('PASS',name,hash(old),'→',hash(next));
}
const slot=cases.get('reaction offered')[2],board=slot.board;
const ctx={play:slot.play.play,revision:board.revision,actor:D.owner(board)};
const held=D.propose(doc,board,ctx,{choice:0});a.equal(held.kind,'proposal');
const result=D.resolve(doc,board,ctx,held,true);
a.deepEqual(result.board,cases.get('reaction used')[2].board);
const alt=V.fork(slot),disk=open(slot,'board'),writer=V.open(disk),stale=V.open(disk);
writer.commit(V.add(writer.data,alt,'board'));
const positive=V.advanceBoard(slot,result.board,result.evidence);
let denials=0;
function denied(label,f){
 const before=rows(disk);let error;
 try{f()}catch(e){error=e}
 a(error,label);a.deepEqual(rows(disk),before);denials++;
 console.log('DENIED',label,'·',error.message);
}
denied('other play',()=>D.resolve(doc,alt.board,{...ctx,play:alt.play.play},held,true));
denied('other actor',()=>D.resolve(doc,board,{...ctx,actor:'ally'},held,true));
denied('changed head',()=>D.resolve(doc,board,{...ctx,head:'next'},held,true));
const changed=A.copy(doc);changed.title='Other revision';
denied('changed content',()=>D.resolve(changed,board,ctx,held,true));
denied('other writer',()=>V.advanceBoard({...slot,play:{...slot.play,writer:'other'}},result.board,result.evidence));
denied('late write',()=>stale.commit(V.update(stale.data,positive)));
writer.commit({...writer.data,active:slot.play.play});
writer.commit(V.update(writer.data,positive));
denied('turn advanced',()=>D.resolve(doc,result.board,{...ctx,revision:result.board.revision},held,true));
const final=V.open(disk);
a.deepEqual(final.current,positive);a.deepEqual(final.data.slots[0],sibling);a.deepEqual(final.data.slots[2],alt);
a.equal(final.current.tacticalLog.length,1);
console.log('PASS',cases.size,'commit boundaries and',denials,'late refusals. Confirmed shield exactly once, two unrelated plays unchanged.');
})().catch(e=>{console.error(e.message?.slice(0,300),e.stack?.split('\n').filter(x=>x.includes('production-boundaries')).join('\n'));process.exitCode=1});
