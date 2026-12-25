'use strict';
// Verify provenance only on a protected local trial. Do not disclose the
// ledger, roll, campaign text, another actor or an authoring-only secret.
const {Area:A,AreaPlay:P,AreaStore:V}=require('./game-runtime.cjs');
const {digest,check,fields,plain}=require('./rules-expansion/record.cjs');
const {pins}=require('./production-source/intro-next-handoff.cjs');
const tag=v=>digest(A.canonical(v));
const pin='66b3ece742b0e844a637c5000f163b91a85b875c7d79f23fa28b1b5935695fef';
function bind(role,staged,raw,latest){
  check(role==='editor'&&typeof latest==='function'&&typeof staged==='string'&&digest(staged)===pins.area);
  check(typeof raw==='string'&&digest(raw)===pin);
  const basis=JSON.parse(raw),area=A.read(staged),events=new Map();
  check(basis.inputs[3]===pins.area&&!basis.permissions.length&&basis.chart===null&&basis.reveal===null);
  for(const [key,r] of Object.entries(basis.reader)){
    const e=area.events.find(x=>x.id===key),p=basis.procedures[key];
    check(p.optical&&p.method==='reader'&&p.place===e.at&&!p.permissions.length&&!r.permissions.length);
    check(digest(A.canonical(e)+'\n')===r.event&&digest(A.canonical(p)+'\n')===r.procedure);
    check((e.on==='check'&&basis.checks[key])||e.on==='inspect');
    events.set(key,e);
  }
  function capture(){
    const h=latest();fields(h,['slot','actor','head']);
    const {slot,actor,head}=h;
    check(head===tag(slot)&&tag(slot.area)===tag(area)&&actor===slot.play.actor);
    V.inspect(slot,true);
    const s=slot.play;
    const scope=tag([pin,head,s.play,s.epoch,s.writer,actor]);
    const receipts=[];
    const paused=!!(s.pending||slot.reserved||s.trip||s.ending||slot.tacticalDraft?.pending||s.writer!=='app'||V.readerLocked(slot));
    const out={scope,paused,receipts,chart:null,permissions:[]};
    if(paused)return out;
    let prior=P.create(area,{play:s.play,seed:s.seed,rng:s.rng,partyBuild:s.partyBuild});
    for(const row of s.history){
      const after=P.replay(area,prior,row,slot.board);
      const x=row.action.verb==='confirm'?prior.pending?.action:row.action;
      const e=x&&events.get(x.id);
      if(row.actor===actor&&e&&x.verb===e.on&&row.audience.includes(actor)&&
        prior.at[actor]===e.at&&!prior.known[actor].includes(e.fact)&&after.known[actor].includes(e.fact)){
        if(e.on==='check'){
          const roll=after.rolls.at(-1);
          check(row.action.verb==='confirm'&&roll.id===row.id&&roll.event===e.id&&roll.actor===actor&&roll.success);
        }
        const address=tag([pin,s.play,s.epoch,actor,basis.reader[x.id]]);
        receipts.push({address,turn:row.turn,receipt:tag([scope,address,tag(row)])});
      }
      prior=after;
    }
    check(tag(prior)===tag(s)&&new Set(receipts.map(r=>r.address)).size===receipts.length);
    return out;
  }
  function recheck(ticket){
    plain(ticket);fields(ticket,['address','turn','receipt']);
    const view=capture();check(!view.paused&&view.receipts.some(q=>tag(ticket)===tag(q)));
    return {source:'direct',receipt:ticket.receipt,permissions:[],chart:null};
  }
  return Object.freeze({capture,recheck});
}
module.exports={bind};
