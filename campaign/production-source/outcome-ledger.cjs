'use strict';
// Desktop rehearsal. Reconstruct stop eligibility and provenance from the
// game writer, without distributing the private history or creating play.
const {Area:A,AreaPlay:P,AreaStore:V}=require('../game-runtime.cjs');
const {check,digest,fields,integer}=require('../rules-expansion/record.cjs');
const INPUT='71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a';
const REVIEW='cc970d6a390f63f42f2b57f3b9b2d88df22a30f65011c7c126931c80877a2d5b';
const actors=['hero','ally'];
const same=(a,b)=>check(A.canonical(a)===A.canonical(b));
const stamp=value=>digest(A.canonical(value));
function load({staged,review}){
  check(typeof staged==='string'&&typeof review==='string'&&digest(staged)===INPUT&&digest(review)===REVIEW);
  const area=A.read(staged),ref=A.parse(review),external=area.encounter.victoryFact;
  check(ref.authority==='offline-review-only'&&!area.clock&&!area.journey);
  const events=new Map(ref.events.map(e=>[e.id,e]));
  check(events.size===area.events.length&&events.size===ref.events.length);
  for(const e of area.events)same(events.get(e.id),e);
  const byFact=new Map(ref.events.filter(e=>e.fact).map(e=>[e.fact,e]));
  const stops=ref.events.filter(e=>e.on==='finish');
  check(stops.length===3&&!byFact.has(external)&&byFact.size+stops.length===events.size);
  // Derive independent nested prerequisites from each local definition.
  // Never broaden a victory-dependent branch to "has visited the room".
  function chain(e,stack=[]){
    check(!stack.includes(e.id));
    return (e.needs||[]).map(fact=>{
      const owner=byFact.get(fact);
      if(!owner){check(fact===external);return {fact,kind:'victory',parents:[]}}
      return {fact,kind:owner.on,parents:chain(owner,[...stack,e.id])};
    });
  }
  const index=stops.map(e=>({id:e.id,place:e.at,needs:chain(e)}));
  const authority='local-rehearsal-only';
  const basis=stamp([INPUT,REVIEW,authority,index]);
  const localId=id=>stamp([basis,id]);
  function open(slot,head){
    // Verify the checkpoint against a head retained by the caller, then
    // reconstruct every command. A digest alone cannot prove eligibility.
    check(typeof head==='string'&&stamp(slot)===head);
    const b=structuredClone(slot);
    same(b.area,area);
    const end=b.play;
    check(end.rng===2&&end.writer==='app'&&!b.reserved&&!b.tacticalDraft);
    V.inspect(b,true);
    const records={hero:new Map(),ally:new Map()},routes=[],effects=[];
    let s=P.create(area,{seed:end.seed,rng:2,play:end.play}),closed=null;
    const learn=(who,fact,kind,cause,turn,parents)=>{
      const recipient=records[who];
      check(recipient&&!recipient.has(fact)&&parents.every(x=>x&&x.turn<turn));
      const prior=parents.map(x=>x.key);
      const key=stamp([basis,end.play,who,turn,fact,kind,cause,prior]);
      recipient.set(fact,{key,turn,kind,prior});
    };
    const candidates=state=>index.filter(r=>!state.pending&&!state.ending&&
      r.place===state.at[state.actor]&&r.needs.every(t=>records[state.actor].has(t.fact)));
    let victory=0;
    for(const h of end.history){
      check(!closed);
      const actor=s.actor,other=actor==='hero'?'ally':'hero';
      const advance=P.replay(area,s,h,b.board);
      same(h,advance.history.at(-1));
      const proof=stamp(h);
      const action=h.action.verb==='confirm'?s.pending?.action:h.action;
      check(action);
      if(!advance.pending){
        if(action.verb==='finish'){
          check(h.action.verb==='confirm'&&s.pending.action.id===advance.ending);
          const q=index.find(r=>r.id===action.id);
          check(q&&q.place===s.at[actor]);
          const causes=q.needs.map(t=>records[actor].get(t.fact));
          check(causes.every(k=>k&&k.turn<h.turn));
          const witnesses=h.audience.filter(who=>s.at[who]===s.at[actor]);
          check(witnesses.includes(actor));
          closed={id:localId(q.id),turn:h.turn,witnesses,
            receipt:stamp([basis,h.body,actor,h.turn,causes.map(c=>c.key),witnesses,s.owners])};
        }
        if(action.verb==='go')routes.push(stamp([s.at[actor],action.id,advance.at[actor],actor,s.grouped]));
        if(action.verb==='victory'){
          check(!victory&&advance.cleared&&advance.encounter.revision===action.revision);
          victory=action.revision;
        }
        for(const owner of actors)for(const f of advance.known[owner]){
          if(s.known[owner].includes(f))continue;
          if(action.verb==='report'){
            check(f===action.fact&&owner===other&&s.at[actor]===s.at[other]);
            learn(owner,f,'report',proof,h.turn,[records[actor].get(f)]);
          }else if(action.verb==='victory'){
            check(f===external&&h.audience.includes(owner));
            learn(owner,f,'victory',proof,h.turn,[]);
          }else{
            const e=byFact.get(f);
            check(owner===actor&&e&&e.on===action.verb&&(e.person||e.id)===action.id);
            learn(owner,f,e.on,proof,h.turn,(e.needs||[]).map(parent=>records[owner].get(parent)));
          }
        }
      }
      for(const id of actors)same([...records[id].keys()],advance.known[id]);
      for(const id of Object.keys(s.owners))if(s.owners[id]!==advance.owners[id])
        effects.push(stamp([h.body,id,s.owners[id],advance.owners[id]]));
      s=advance;
    }
    same(s,end);
    check(!!victory===end.cleared&&!!closed===!!end.ending);
    const locked=V.readerLocked(b);
    check(!locked||!end.pending&&!closed);
    const phase=closed?'closed':b.board?.outcome==='defeat'?'defeat':locked?'board':
      end.pending?'decision':b.board?.outcome==='withdrawal'?'withdrawal':'open';
    const available=locked?[]:candidates(end);
    if(!locked)same(available.map(r=>r.id).sort(),
      P.options(area,end).filter(o=>o.verb==='finish').map(o=>o.id).sort());
    // Distinct eligible choices have no implicit precedence. No command is
    // executable through this object. It returns one ordinary writer request.
    const options=available.map((r,i)=>({index:i,label:events.get(r.id).label}));
    const receipt=stamp([basis,head,phase,closed,routes,effects,victory]);
    const view=who=>{
      check(actors.includes(who));
      const witness=closed?.witnesses.includes(who);
      return A.freeze({observed:witness?closed.id:null,
        known:[...records[who].values()].map(e=>({via:e.kind,turn:e.turn})),
        choices:who===end.actor?options:[]});
    };
    const command=(action,current)=>{
      fields(action,['verb','actor','receipt'],['index']);
      check(current===head&&action.actor===end.actor&&action.receipt===receipt&&!locked&&!closed);
      if(action.verb==='propose'){
        check(integer(action.index,0,available.length-1));
        return A.freeze(P.request(area,end,{verb:'finish',id:available[action.index].id}));
      }
      check(!Object.hasOwn(action,'index')&&['confirm','cancel'].includes(action.verb)&&
        end.pending?.action.verb==='finish');
      return A.freeze(P.request(area,end,{verb:action.verb}));
    };
    // The caller retains this host-only receipt. A filtered view never
    // exposes the other traveler's causes, route, decision or transcript.
    return Object.freeze({view,command,receipt,phase,local:closed?.receipt??null,
      witnesses:closed?.witnesses.length||0,transfers:effects.length,crossings:routes.length});
  }
  return Object.freeze({open,basis,size:index.length,authority});
}
module.exports=Object.freeze({load});
