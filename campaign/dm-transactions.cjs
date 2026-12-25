'use strict';
// Read-only Bell Lane adapter. The trusted host chooses the observer and everyone
// who can hear the reply. A renderer may present only their common observations.
// The host retains the committed BellSave head independently of a pending reply.
const {createHash}=require('node:crypto');
const hash=v=>createHash('sha256').update(v).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const denied=()=>Error('Witness summary unavailable.');
function check(ok){if(!ok)throw denied();}
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const role=k=>k==='hero'||k==='ally';
const events=['loot','give','store','retrieve','potion','buy','sell','merchant','mara','tell','report'];

function evidence(state){
  const seen=new Map(),w=state.world;
  let previous=-1,revision=0;
  const unique=new Set();
  for(const row of w.events){
    if(!events.includes(row.what))continue;
    const {id,actorId:actor,what,witnesses,recipients}=row;
    const [run,turn,index,...extra]=id.split('/');
    const valid=n=>natural(+n)&&String(+n)===n;
    check(run===state.run&&valid(turn)&&valid(index)&&!extra.length&&+turn>0&&+turn<=state.revision&&
          +turn>=revision&&+index>previous&&+index<w.serial);
    previous=+index;
    revision=+turn;
    check(role(actor)&&Object.hasOwn(state.actors,actor));
    check((same(witnesses,['hero'])||same(witnesses,['hero','ally']))&&witnesses.includes(actor)&&
          witnesses.every(k=>Object.hasOwn(state.actors,k)));
    let expected=[];
    if(what==='give'||what==='potion'){
      check(role(row.to)&&witnesses.includes(row.to)&&row.from===actor);
      if(what==='give')check(row.to!==actor);
      expected=[row.to];
    }
    if(what==='buy'||what==='sell'){
      check(row.place==='tower'&&row.price>0);
      const direction=what==='buy'?['merchant',actor]:[actor,'merchant'];
      check(same([row.from,row.to],direction));
      expected=['merchant'];
    }
    if(what==='loot'||what==='retrieve'||what==='store'){
      const direction=what==='store'?[actor,'box']:['box',actor];
      check(same([row.from,row.to],direction));
    }
    if(['merchant','mara','tell','report'].includes(what)){
      check(!unique.has(what));
      unique.add(what);
      expected=[what==='merchant'?'merchant':'mara'];
      check(row.place===(what==='merchant'?'tower':'lane'));
      if(what==='merchant'||what==='mara')check(w.tally===what);
      if(what==='tell')check(unique.has('merchant')&&w.tally==='merchant');
      if(what==='tell'||what==='mara')check(w.told&&w.trust===1);
      if(what==='report')check(state.maraKnows&&actor==='hero'&&same(state.milestone?.eligible,witnesses));
    }
    check(same(recipients,expected)&&!seen.has(id));
    seen.set(id,row);
  }
  return seen;
}
function consumer({Explore,BellSave},current){
  function snapshot(){
    const {slot,writer,epoch,observer,audience,head}=current();
    check(typeof slot==='string'&&slot.length&&typeof writer==='string'&&writer.length&&natural(epoch));
    check(head.recovered===false&&typeof head.token==='string');
    const {body,sum}=JSON.parse(head.token);
    check(typeof body==='string'&&body===JSON.stringify(head.state)&&BellSave.digest(body)===sum);
    const state=BellSave.validate(JSON.parse(body));
    check(state.version===4&&!state.battle&&!state.walk&&!state.world.walk);
    const permitted=who=>who==='merchant'||who==='mara'||
      role(who)&&state.members.includes(who)&&!state.actors[who].dead;
    check(Array.isArray(audience)&&audience.length<=3);
    const listeners=[observer,...audience];
    check(new Set(listeners).size===listeners.length&&listeners.every(permitted));
    const scope=hash(JSON.stringify(['bell-witness.1',slot,writer,epoch,hash(head.token),listeners]));
    return {scope,state,listeners};
  }
  function prepare(){
    try{return snapshot().scope;}catch{throw denied();}
  }
  function summary(expected){
    try{
      const {state,listeners,scope}=snapshot();
      check(expected===scope);
      const retained=evidence(state);
      const lists=listeners.map(person=>Explore.transactions(state,person));
      const shared=row=>listeners.every(who=>row.witnesses.includes(who)||row.recipients.includes(who));
      const transfers=[];
      for(const entry of lists[0]){
        const original=retained.get(entry.id);
        check(original&&original.what!=='tell'&&original.what!=='report');
        if(!shared(original))continue;
        check(lists.every(list=>list.some(t=>same(t,entry))));
        const {kind,item,actorId,from,to,count,price}=entry;
        check(natural(count)&&count>0&&natural(price));
        transfers.push(Object.freeze({kind,item,actorId,from,to,count,price}));
      }
      const reports=[];
      for(const row of retained.values()){
        if((row.what==='tell'||row.what==='report')&&shared(row)){
          reports.push(Object.freeze({topic:row.what==='tell'?'delivery':'quest',by:row.actorId}));
        }
      }
      check(prepare()===scope);
      // No wallet, stock, death, trust, journal, position or event sequence
      // leaves the adapter. A report does not disclose the underlying trade.
      return Object.freeze({transfers:Object.freeze(transfers),reports:Object.freeze(reports)});
    }catch{throw denied();}
  }
  return Object.freeze({prepare,summary});
}
module.exports={consumer};
