'use strict';
// Restricted desktop adapter. The host supplies an independently retained head.
// Reader permissions can justify a local option. They cannot reveal a map.
const {Area:A,AreaPlay:P,AreaStore:Store}=require('./game-runtime.cjs');
const {digest,fields,check,plain}=require('./rules-expansion/record.cjs');
const {pins}=require('./production-source/intro-next-handoff.cjs');
const graphPin='b9d98367d2e7ec1044da4c15d3e2586ba7b37497ed5c9e78134962489ece51ac';
const refPin='832ee94ff2a0ac0dc656930dadfb3b727f844838aaca69293390468b9bd8978e';
const tag=x=>digest(A.canonical(x));
function review(role,staged,graphBytes,refBytes,latest){
  check(role==='editor'&&typeof latest==='function'&&typeof staged==='string'&&digest(staged)===pins.area);
  check(typeof graphBytes==='string'&&digest(graphBytes)===graphPin&&typeof refBytes==='string'&&digest(refBytes)===refPin);
  const map=A.read(staged),graph=JSON.parse(graphBytes),refs=JSON.parse(refBytes);
  check(refs.revision===graph.revision&&refs.scene===graph.scene&&graph.inputs[0]===refPin);
  check(!graph.shared.length&&!graph.permissions.length&&!refs.permissions.length&&!refs.limits.visibility);
  const controls=Object.values(refs.controls);
  function capture(){
    const {slot,head,actor}=latest();
    check(tag(slot)===head&&slot.play.actor===actor&&slot.area.digest===map.digest&&tag(slot.area)===tag(map));
    Store.inspect(slot,true);
    const s=slot.play,here=s.at[actor];
    // Never take observations, option lists or recalled facts from a client.
    // Replay the authenticated reader only. Do not borrow a partner's visit.
    let prior=P.create(map,{play:s.play,seed:s.seed,rng:s.rng,partyBuild:s.partyBuild});
    const visited=new Set([map.entry]),departures=new Set();
    for(const receipt of s.history){
      const after=P.replay(map,prior,receipt,slot.board);
      if(after.at[actor]!==prior.at[actor]){
        check(receipt.action.verb==='go'&&(receipt.actor===actor||prior.grouped));
        const control=controls.find(c=>c.origin===prior.at[actor]&&c.destination===after.at[actor]&&c.control===receipt.action.id);
        check(control&&!control.permissions.length);
        visited.add(after.at[actor]);departures.add(control.control);
      }
      prior=after;
    }
    check(visited.has(here)&&tag(prior)===tag(s));
    const scope=tag([graphPin,refPin,s.play,s.epoch,s.writer,s.revision,head,actor]);
    const access={scope,paused:!!(s.pending||slot.tacticalDraft?.pending||slot.reserved||s.ending||s.trip||s.writer!=='app'||Store.readerLocked(slot)),
        movements:[],contacts:[],knownVisits:visited.size,chart:null,permissions:[]};
    if(access.paused)return access;
    const choices=P.options(map,s);
    for(const [index,x] of choices.entries()){
      if(x.verb==='talk'){
        check(map.people.some(p=>p.id===x.id&&p.at===here));
        const matched=s.history.some(h=>h.actor===actor&&h.action.verb==='talk'&&h.action.id===x.id&&h.audience.includes(actor));
        access.contacts.push({index,heard:matched,receipt:tag([scope,index,matched,'contact'])});
      }
      if(x.verb!=='go')continue;
      const r=map.routes.find(r=>r.id===x.id);
      const control=controls.find(c=>c.origin===here&&c.control===x.id);
      check(r&&control&&!control.permissions.length);
      const direct=(r.needs??[]).every(f=>s.known[actor].includes(f));
      // The writer may permit a return through a previously shared opening.
      // Do not infer personal discovery just because the partner knows it.
      if(!direct&&!(departures.has(x.id)&&s.sharedRoutes.includes(x.id)))continue;
      check((control.status==='discovery-required')===!!r.needs?.length);
      const paired=visited.has(control.destination)&&departures.has(x.id);
      const mode=control.status==='reader-only'?'review-named':'review-approach';
      access.movements.push({index,mode,paired,receipt:tag([scope,index,mode,paired,control])});
    }
    return access;
  }
  function recheck(packet,choice){
    plain(packet);plain(choice);
    const fresh=capture();
    check(!fresh.paused&&tag(packet)===tag(fresh));
    fields(choice,['index','mode','paired','receipt']);
    const found=fresh.movements.find(x=>x.receipt===choice.receipt);
    check(found&&tag(choice)===tag(found));
    // The independent movement owner still has to preview and authorize.
    return {index:found.index,mode:found.mode,scope:fresh.scope,permissions:[]};
  }
  return Object.freeze({capture,recheck});
}
module.exports={review};
