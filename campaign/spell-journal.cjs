// A host-only adapter for saving an isolated cast through the existing
// journal. The caller supplies a trusted starting state, rules pin and writer.
// Never open this against a campaign's ordinary session bookmark.
'use strict';
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {segment}=require('./spell-replay.cjs');
const check=ok=>{if(!ok)throw Error('Spell history does not match this decision.')};
const token=id=>typeof id==='string'&&/^[0-9a-f]{32}$/.test(id);
function bind({store,play,library,sceneFor,initial,rules,handlers=[],session}){
  check(token(play)&&typeof rules==='string'&&/^[0-9a-f]{64}$/.test(rules));
  const replay=segment(library,sceneFor,initial,handlers,session);
  const origin=createHash('sha256').update(JSON.stringify(
    [session?'spell-session/1':'spell-journal/1',play,rules,library.edition,initial])).digest('hex');
  function read(){
    const {revision,snapshot}=store.read(play);
    const {operations,record}=snapshot;
    check(snapshot.origin===origin&&record.events.length===revision&&
      operations.length===revision&&operations.every(token)&&new Set(operations).size===revision);
    return {revision,record,operations,state:replay.restore(record)};
  }
  const state=({revision,state})=>({revision,state});
  function start(){
    store.create(play,{origin,operations:[],record:replay.begin()});
    return resume();
  }
  function resume(){return state(read())}
  function submit(expected,operation,command,draw){
    check(Number.isSafeInteger(expected)&&expected>=0&&token(operation));
    const current=read();
    // This check must precede every fresh roll and debit, including after a
    // process restart. Never return a historical decision as the newest one.
    const prior=current.operations.indexOf(operation);
    if(prior>=0){
      check(prior===expected&&prior+1===current.revision&&
        equal(current.record.events[prior].command,command));
      return state(current);
    }
    check(expected===current.revision);
    const record=replay.append(current.record,command,draw);
    const saved=store.commit(play,expected,operation,
      {origin,operations:[...current.operations,operation],record});
    return {revision:saved.revision,state:saved.snapshot.record.state};
  }
  return {start,resume,submit};
}
module.exports={bind};
