'use strict';
// Desktop only. Store the returned ledger inside the same checkpoint as the
// accepted DM state. The host's existing SQLite operation is the only write.
// A revision counts host decisions, including those with no effects. It is
// neither a story history offset nor the number of combat commands.
const {isDeepStrictEqual}=require('node:util');
const {check,fields,integer,list,plain,fingerprint}=require('./rules-expansion/record.cjs');
const actor=id=>id==='hero'||id==='ally';
const hash=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const key=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9._:-]{0,127}$/.test(id);
const freeze=value=>{
  if(value!==null&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const item of Object.values(value))freeze(item);
    Object.freeze(value);
  }
  return value;
};

// resolve is the trusted reader's lookup of effects caused by an accepted
// decision. During recovery it must use the independently replayed history,
// never the stored effects or the phone request. The hashes bind identities
// to that history. They are not a substitute for the reader's authorization.
function bind(scope,resolve){
  fields(scope,['play','edition','rules']);
  const {play,edition,rules}=scope;
  check(typeof play==='string'&&/^[a-f0-9]{32}$/.test(play)&&hash(edition)&&hash(rules));
  check(typeof resolve==='function');
  const basis={format:1,play,edition,rules},seed=fingerprint(['andnd.effects',basis]);
  // Only this binding's immutable results may be appended or projected.
  // On disk the record is plain JSON. The index is derived on cold replay.
  const trusted=new WeakMap();
  function empty(){
    return {ledger:{...basis,revision:0,chain:seed,events:[],actors:{
      hero:{level:1,pending:null},ally:{level:1,pending:null}
    }},index:new Map()};
  }
  function publish({ledger,index}){
    freeze(ledger);
    trusted.set(ledger,index);
    return ledger;
  }
  function record(work,step){
    const {ledger,index}=work;
    fields(step,['revision','head']);
    const {revision,head}=step;
    check(revision===ledger.revision+1&&hash(head)&&!index.has(head));
    index.set(head,true);
    const decision=Object.freeze({play,edition,rules,revision,head});
    const rows=resolve(decision);
    list(rows,0,Number.MAX_SAFE_INTEGER);
    const start=ledger.events.length;
    for(const row of rows){
      fields(row,['kind','cause','target','audience','line'],['level','data']);
      plain(row);
      const {kind,cause,target,audience,line,level}=row;
      check(key(cause)&&key(target));
      list(audience,0,2);
      check(audience.every(actor)&&new Set(audience).size===audience.length);
      check(audience.length?typeof line==='string'&&line.trim().length>0&&
        !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(line):line===null);
      const slot=cause+'/'+target,previous=index.get(slot);
      const award=kind==='earn'||kind==='claim'||kind==='decline';
      check(award===Object.hasOwn(row,'level'));
      if(award){
        check(actor(target)&&audience.includes(target)&&integer(level,2,20));
        const member=ledger.actors[target];
        check(level===member.level+1);
        if(kind==='earn'){
          check(!previous&&!member.pending);
          member.pending={cause,level};
        }else{
          // A declined award is an explicit DM disposition. Back/cancel is
          // an empty decision and leaves the pending award available.
          check(previous?.kind==='earn'&&previous.revision<revision&&
            member.pending?.cause===cause&&member.pending.level===level);
          if(kind==='claim')member.level=level;
          member.pending=null;
        }
      }else{
        check(kind==='once'||kind==='repeat');
        check(!previous||kind==='repeat'&&previous.kind==='repeat'&&previous.revision<revision);
      }
      index.set(slot,{kind,revision});
      const id=fingerprint([seed,revision,head,kind,cause,target]);
      const event={id,revision,kind,cause,target,audience:[...audience].sort(),line};
      if(award)event.level=level;
      // Private effect details and level selections stay on the desktop.
      if(Object.hasOwn(row,'data'))event.data=structuredClone(row.data);
      ledger.events.push(event);
    }
    ledger.chain=fingerprint([ledger.chain,revision,head,ledger.events.slice(start)]);
    ledger.revision=revision;
  }
  function append(ledger,step){
    check(trusted.has(ledger));
    const work={ledger:{...ledger,events:ledger.events.slice(),actors:structuredClone(ledger.actors)},
      index:new Map(trusted.get(ledger))};
    record(work,step);
    return publish(work);
  }
  function rebuild(steps){
    list(steps,0,Number.MAX_SAFE_INTEGER);
    const work=empty();
    for(const step of steps)record(work,step);
    return publish(work);
  }
  function restore(saved,steps){
    const verified=rebuild(steps);
    check(isDeepStrictEqual(saved,verified));
    return verified;
  }
  function project(ledger,who){
    check(trusted.has(ledger)&&actor(who));
    const {level,pending}=ledger.actors[who];
    return {level,pending:pending?[pending.level]:[],
      journal:ledger.events.filter(e=>e.audience.includes(who)).map(e=>e.line)};
  }
  return Object.freeze({create:()=>publish(empty()),append,rebuild,restore,project});
}
module.exports={bind};
