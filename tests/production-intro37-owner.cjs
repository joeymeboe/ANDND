// Disposable in-memory copies of reviewed app histories. No live chat,
// journal folder, connection, or credentials. No scene text leaves Node.
'use strict';
const a=require('node:assert/strict');
const {fixture,branch}=require('./intro-loop36.cjs');
const {memory}=require('../campaign/autoplay-linked.cjs');
const {AreaPlay:P,AreaStore:V}=require('../campaign/game-runtime.cjs');
const {offer,acknowledge,transfer}=require('../campaign/dm-host.cjs');
const {prepare,record}=require('../campaign/dm-bridge.cjs');
const {load}=require('../campaign/dm-scene.cjs');
const {tag}=require('./production-source/route-matrix.cjs');

function pendingTurn(slot,expected){
  const area=slot.area,disk=memory(),initial=V.open(disk);
  initial.commit(V.add(initial.data,slot));
  const app=V.open(disk),stale=V.open(disk);
  const handoff=proposal=>P.request(area,proposal.snapshot.play,
    {verb:'handoff',writer:proposal.writer},'ownership-'+proposal.prior);
  const original=P.request(area,slot.play,{verb:'confirm'});
  const q=offer(app,'chat');
  a(slot.play.pending.action.verb==='finish');
  if(slot.play.actor==='ally'){
    // The current journal accepts the hero only. No ownership change.
    a.throws(()=>prepare(q,area.digest));
    a.deepEqual(V.open(disk).current,slot);
  }else{
    const {checkpoint,ack}=prepare(q,area.digest);
    a.throws(()=>transfer(app,q,'wrong'));
    a.deepEqual(app.current,slot);
    transfer(app,q,ack);
    a.throws(()=>transfer(stale,q,ack));
    const journal=record(checkpoint,handoff(q),true);
    const chat=V.open(disk),saved=load(journal.checkpoint);
    a.equal(saved.state.play.writer,'chat');
    a.deepEqual(saved.state,chat.current);
    a.deepEqual(saved.scene.pending,slot.play.pending);
    a.equal(saved.scene.actor,slot.play.actor);
    a.throws(()=>chat.send(original));
    a.throws(()=>record(journal.checkpoint,original));
    const back=offer(chat,'app'),confirmed=record(journal.checkpoint,handoff(back));
    transfer(chat,back,acknowledge(back,area.digest));
    const appAgain=V.open(disk);
    a.deepEqual(load(confirmed.checkpoint).state,appAgain.current);
    a.deepEqual(appAgain.current.play.pending,slot.play.pending);
    a.equal(appAgain.current.play.epoch,slot.play.epoch+2);
    a.throws(()=>appAgain.send(original));
    a.throws(()=>transfer(appAgain,back,acknowledge(back,area.digest)));
  }
  const ready=V.open(disk);
  a.equal(ready.current.play.writer,'app');
  const fresh=P.request(area,ready.current.play,{verb:'confirm'});
  ready.send(fresh);
  const latest=V.open(disk);
  latest.send(fresh);
  a.equal(latest.revision,ready.revision);
  const {play,board}=latest.current;
  a.deepEqual(board,expected.board);
  // Handoff epochs, command IDs and two ownership journal entries differ.
  // The same pending action must have the same game consequences.
  const result=({epoch,revision,history,...rest})=>rest;
  a.deepEqual(result(play),result(expected.play));
  a.equal(play.history.filter(h=>h.action.verb==='victory').length,Number(play.cleared));
  a.deepEqual(play.history.at(-1).audience,expected.play.history.at(-1).audience);
  a.equal(play.history.at(-1).line,expected.play.history.at(-1).line);
  a.equal(play.history.filter(h=>h.action.verb==='handoff').length,slot.play.actor==='hero'?2:0);
  if(slot.play.actor==='ally')a.equal(tag(latest.current),tag(expected));
}

try{
  const f=fixture(),totals={hero:0,ally:0};
  for(const start of f.starts){
    for(const fight of [true,false]){
      let review,done;
      const result=branch(f,start,fight,slot=>{
        if(slot.play.pending)review=slot;
        if(slot.play.ending)done=slot;
      });
      a.equal(tag(done),result.result);
      pendingTurn(review,done);
      totals[review.play.actor]++;
    }
  }
  a.deepEqual(totals,{hero:2,ally:2});
  console.log('PASS two hero endings across app to local journal and back. Pending choice preserved. Stale transfers and stale confirmations refused.');
  console.log('PASS two companion endings retained app ownership when the hero-only journal refused transfer. All four retries produced the original outcomes and costs once.');
}catch(e){
  const locations=e.stack.split('\n').flatMap(s=>s.match(/production-intro37-owner\.cjs:\d+/g)||[]);
  console.error('HOLD',e.name,locations.slice(0,3));process.exitCode=1;
}
