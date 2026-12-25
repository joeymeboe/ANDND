'use strict';
// Adapter for a spell-only journal segment. The enclosing reader supplies the
// trusted initial snapshot, pinned rules and deterministic scene projection.
// A command is private to this host, never a raw phone packet.
const {isDeepStrictEqual:equal}=require('node:util');
const {create}=require('./spell-decision.cjs');
const Focus=require('./spell-focus.cjs');
function check(ok){if(!ok)throw Error('Invalid spell segment.')}
function segment(library,sceneFor,initial,handlers=[],session){
  // Handlers come only from the pinned reader, never from a saved event.
  const decide=create(library,sceneFor,handlers);
  const base=structuredClone(initial);
  check(Object.values(base.casters).every(p=>p.edition===library.edition));
  function execute(s,command,draw){
    // A joined reader replays its own authorized choices including review,
    // cancellation and the transitions between turns. Never fall through
    // to a raw confirm in that edition.
    if(session)return session.execute(s,command,draw);
    if(command.kind==='focus')return Focus.resolve(s,command,draw);
    if(command.kind==='confirm'){
      const {choice,quote,replace}=command;
      return decide.commit(s,choice,quote,replace,draw);
    }
    check(command.kind==='elapsed');
    return decide.progress(s,command.revision,command.seconds,command.interrupt,draw);
  }
  function begin(){
    return {schema:1,edition:library.edition,events:[],state:structuredClone(base)};
  }
  function restore(record){
    check(record.schema===1&&record.edition===library.edition&&Array.isArray(record.events));
    let s=base;
    for(const [ordinal,{command,rolls,resolved}] of record.events.entries()){
      let offset=0;
      // A paired request contains only a menu choice or a host clock step.
      // Rebuild its private command under the pinned edition on every replay.
      const action=session?.prepare?session.prepare(s,ordinal,command):command;
      if(session?.prepare)check(equal(action,resolved));
      s=execute(s,action,sides=>{
        const r=rolls[offset++];
        check(r&&r.sides===sides);
        return r.value;
      });
      check(offset===rolls.length);
    }
    check(equal(s,record.state));
    return structuredClone(s);
  }
  function append(record,command,draw){
    const s=restore(record),rolls=[];
    const event={command:structuredClone(command),rolls};
    if(session?.prepare)event.resolved=session.prepare(s,record.events.length,command);
    const state=execute(s,event.resolved??command,(sides,i)=>{
      const value=draw(sides,i);
      rolls.push({sides,value});
      return value;
    });
    return {...record,events:[...record.events,event],state};
  }
  return {begin,restore,append};
}
module.exports={segment};
