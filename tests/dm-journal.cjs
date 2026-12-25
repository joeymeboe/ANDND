'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const {Area:A,AreaStore:S,AreaPlay:P,Square,AreaDM:D,DMTactics:T,area:a,disk}=require('./area-lib.cjs');
const {save,load,legacy}=require('../campaign/dm-scene.cjs');
const map=require('../campaign/square.json');
const patched=fn=>{const {digest,...body}=A.copy(a);fn(body);return A.read(A.pack(body))};
const check=patched(x=>x.events.push({id:'study',at:x.entry,label:'Study the water',on:'check',skill:'Insight',dc:29,fact:'fact.signal'}));
function make(area=a){
 const d=disk(),v=S.open(d),b=S.fresh(area);b.play.seed=b.play.random=1;
 v.commit(S.add(v.data,b));return {v,d};
}
const send=(v,action)=>v.send(P.request(v.current.area,v.current.play,action));
const ask=(v,text)=>send(v,{verb:'consult',text});
const choose=(v,verb,id)=>send(v,{verb,...(id?{id}:{})});
const share=(v,text)=>{ask(v,text);choose(v,'confirm')};
const moved=(area,b)=>P.options(area,b).map(x=>x.label);
test('request identity includes speaker, owner, exact wording, epoch, revision, content and play. Duplicate returns the stored result',()=>{
 const {d,v}=make(),cmd=P.request(a,v.current.play,{verb:'consult',text:'I climb.'});
 const answer=v.send(cmd);assert.equal(answer.words,cmd.action.text);
 const after=d.rows.slice();
 for(const change of [{actor:'ally'},{epoch:1},{head:3},{digest:'changed'},{writer:'chat'},{play:'changed'},
   {action:{verb:'consult',text:'I climb!'}}])assert.throws(()=>S.open(d).send({...cmd,...change}));
 assert.deepEqual(S.open(d).send(cmd),answer);
 assert.deepEqual(d.rows,after);
 console.log('One request, seven conflicts, one duplicate. Head',v.current.play.revision,'body',answer.body);
});
test('before roll, after roll, after commit before display, failed readback and damaged generation. Exact reply once per draw ID',()=>{
 const {d,v}=make(check);choose(v,'check','study');
 const base=d.rows.slice(),cmd=P.request(check,v.current.play,{verb:'confirm'},'check-fixture-1');
 const reference=v.send(cmd);
 assert.match(reference.line,/learn nothing new/);assert.equal(v.current.play.known.hero.length,0);
 const truth=v.current;
 for(const cut of [0,1,2,3]){
   const local=disk();local.rows.splice(0,2,...base);
   let writes=0;
   const process=S.open({...local,write(i,old,text){
     if(writes===cut)throw Error('Interrupted');
     const ok=local.write(i,old,text);writes++;
     if(cut===3&&writes===3)throw Error('Lost acknowledgment');return ok;
   }});
   assert.throws(()=>process.send(cmd),/Interrupted|Lost acknowledgment/);
   const restart=S.open(local);
   if(cut===1||cut===2){
     assert.throws(()=>choose(restart,'cancel'));
     assert.equal(!!restart.current.reserved.result,cut===2);restart.resumeDraw();
   }
   assert.deepEqual(restart.send(cmd),reference);assert.deepEqual(restart.current,truth);
   assert.equal(restart.current.play.rolls.length,1);
   assert.equal(restart.current.play.rolls[0].id,'check-fixture-1');
   console.log('Writes before stop',cut,'head',truth.play.revision,'draw',truth.play.rolls[0].id,'reply',A.hash(reference.line));
 }
 const latest=d.rows.findIndex(r=>JSON.parse(r).generation===v.revision);
 d.rows[latest]='broken';const repaired=S.open(d);assert(repaired.recovered);
 repaired.resumeDraw();assert.deepEqual(repaired.current,truth);
});
test('engine envelopes preserve open promises, typed coordinates, pending choice, actors, initiative, resources and clock units',()=>{
 const {v}=make();
 share(v,'I promise to bring a green thread.');ask(v,'I climb');
 const {BellQuest:Q,Characters:C,Party}=legacy;
 let s=Party.upgrade(Party.attach(Q.create({story:1},null,100),C.create(C.defaults('fighter'))));
 for(const kind of ['recruit','choice','engage'])s=Q.step(s,{kind,run:s.run,revision:s.revision,encounter:s.encounter,
     id:s.run+':'+s.revision,...(kind==='engage'?{map:'gate'}:{})});
 const area=patched(x=>{x.encounter={at:x.entry,label:'Enter',map}});
 const b=S.fresh(area);b.board=Square.step(map,Square.create(map,b.play.seed,'wizard'),{kind:'engage'});
 for(const [engine,state,grid] of [['area',b,'square'],['bell',s,'hex'],['area',v.current,'named']]){
    const first=save(engine,state),x=load(first);
    assert.equal(x.scene.grid,grid);assert.deepEqual(x.state,JSON.parse(JSON.stringify(state)));
    if(grid==='named'){assert.equal(x.scene.clock.unit,a.clock.unit);assert(x.scene.pending);assert.equal(x.scene.memories.length,1)}
    else assert(x.scene.order.length>=2);
    assert.throws(()=>load(first.replace(grid,'unsupported')));
    assert.throws(()=>save('unknown',state));
    console.log('Verified',grid,'grid, initiative entries',x.scene.order.length);
 }
});
test('fresh runtime with no model history, two witnesses, correction, old wording, gesture, private promise, pending action and separated party',()=>{
 const area=patched(x=>x.people.push({id:'npc.ivo',at:x.entry,name:'Ivo',text:'Wait here.'}));
 const {v,d}=make(area);
 const promise='I promise Tess to return at dawn.',gesture='I wave to Tess with my left hand.';
 for(const line of [promise,gesture,'I tell Tess the skiff is red.','I tell Ivo the skiff is red.','I correct Tess. The skiff is green.'])share(v,line);
 for(let i=0;i<36;i++)ask(v,'What can I see?');
 const recall=ask(v,'What did I promise Tess?');assert(recall.line.includes(promise));
 assert(ask(v,'What gesture did I show Tess?').line.includes(gesture));
 assert(ask(v,'What did I tell Ivo?').line.includes('red.'));
 assert(ask(v,'What did I tell Tess?').line.includes('green.'));
 choose(v,'switch');assert(!/skiff|green thread|dawn|left hand/.test(JSON.stringify(P.view(area,v.current.play))));
 choose(v,'switch');ask(v,'I climb');
 const cold=process.env.DM_FRESH==='1'?JSON.parse(execFileSync(process.execPath,['-e',
   "const {load}=require('./campaign/dm-scene.cjs');process.stdout.write(JSON.stringify(load(require('fs').readFileSync(0,'utf8')).state))"],
   {input:save('area',v.current),encoding:'utf8',timeout:10000})):load(save('area',v.current)).state;
 console.log('Recovery reader',process.env.DM_FRESH==='1'?'isolated process':'new local snapshot');
 assert.deepEqual(cold,S.open(d).current);
 assert.deepEqual(moved(area,cold.play),['Climb the ladder','Cancel']);
 assert.equal(P.speaker(area,cold.play,'npc.tess').memories[0].words,promise);
 assert(P.speaker(area,cold.play,'npc.ivo').memories.at(-1).words.includes('red.'));
 assert(!JSON.stringify(P.speaker(area,cold.play,'npc.ivo')).includes('green.'));
});
test('free text and tap agree on transfer, questions and ambiguous targets cannot produce unexpected actions',()=>{
 const {v}=make();
 for(const phrase of ['Can I climb?','“I climb”','I take it','Take the crown','Take the brass token and climb','Climb down']){
    ask(v,phrase);assert(!v.current.play.pending);assert.equal(v.current.play.tick,0);assert.equal(v.current.play.rolls.length,0);
 }
 choose(v,'take','item.token');
 const start=v.current.play;
 const tap=P.step(a,start,P.request(a,start,{verb:'give',id:'item.token'}));
 ask(v,'I give the brass token to Rowan');
 assert.deepEqual(v.current.play.pending,tap.pending);
 const byTap=P.step(a,tap,P.request(a,tap,{verb:'confirm'}));
 const byText=choose(v,'confirm');
 assert.deepEqual(v.current.play.owners,byTap.owners);assert.equal(byTap.history.at(-1).line,byText.line);
});
test('tactical DM receipt, interrupted confirmation and encrypted branched copy revalidate the original command tape',async()=>{
 const area=patched(x=>{x.encounter={at:x.entry,label:'Enter',map}});
 let b=S.fresh(area);b.board=Square.create(map,b.play.seed,'wizard');
 const ctx={play:b.play.play,actor:'hero',revision:0},view=T.view(map,b.board,ctx);
 const p=T.propose(map,b.board,ctx,{text:view.choices[0].label});
 assert.equal(p.kind,'proposal');
 const out=T.resolve(map,b.board,ctx,p,true);
 b.tacticalDraft={actor:'hero',revision:0,text:p.input.text,pending:true};
 const pass='a disposable fixture';
 assert.deepEqual(await S.restore(await S.backup(b,pass),pass,[area]),b);
 const newer=S.advanceBoard(b,out.board,out.evidence);
 assert.equal(newer.tacticalDraft,null);
 const copy=S.fork(await S.restore(await S.backup(newer,pass),pass,[area]));
 assert.notEqual(copy.play.play,b.play.play);assert.deepEqual(copy.board,out.board);
 assert.notEqual(copy.tacticalLog[0].request,newer.tacticalLog[0].request);
 const invalid=A.copy(newer);invalid.tacticalLog[0].receipt.cost='nothing';
 assert.throws(()=>S.inspect(invalid,true));
 assert.throws(()=>S.advanceBoard(newer,out.board,out.evidence));
});
