'use strict';
// A private packet from the trusted world owner. A packet name, target ID,
// or memory text supplied by a player is never proof of a witnessed event.
const K=require('./spell-rulings/knowledge.cjs');
const {valid,check,subject}=require('./spell-rulings/host.cjs');
const {step,key,distance}=require('./dm-spell-called.cjs');
const F=require('./spell-levels/2/flock-of-familiars.cjs');
const Ward=require('./spell-levels/4/mordenkainens-private-sanctum.cjs');
function present(s,k,place){
  if(!K.present(s,k)||s.units[k].place!==place||F.reserved(s,k))return false;
  const u=s.units[k];
  return [u.carriedBy,u.wornBy,u.heldBy].every(b=>b===undefined||b===null||
    K.present(s,b)&&s.units[b].place===place);
}
function flock(s,e,lookup){
  const {g,out}=step(s,e,F.id);
  const r=s.familiarSight?.[e.actor],k=e.member,u=subject(s,k),a=subject(s,e.actor);
  check(e.kind==='witness'&&r?.instance===g.instance&&r.member===k&&r.packet===e.packet&&
    valid(r.packet)&&g.members.includes(k)&&e.turn===s.turnSerial&&r.turn<=e.turn&&
    (s.turn.active!==e.actor||e.turn===r.turn)&&e.place===u.place&&
    s.places[e.place]?.authorized===true&&present(s,e.actor,e.place)&&present(s,k,e.place)&&
    u.familiar===true&&u.owner===e.actor&&distance(a.position,u.position)<=5280);
  const packet=lookup(s,e.actor,e.packet);
  check(packet?.approved===true&&packet.contactLive===true&&packet.actor===e.actor&&
    packet.packet===r.packet&&packet.member===k&&packet.instance===r.instance&&
    packet.place===u.place&&key(packet.at)===key(u.position)&&packet.stamp===e.stamp&&
    packet.revision===e.revision&&packet.turn===e.turn&&Array.isArray(packet.facts));
  const senses=K.localSenses(s,k);
  for(const f of packet.facts){
    const sight=f.channel==='sight';
    if(f.origin!==k||f.actor!==e.actor||f.place!==u.place||f.packet!==r.packet||
      f.revision!==e.revision||f.stamp!==e.stamp||f.live!==true||f.permitted!==true||
      f.omitFromMemory===true||f.sensed!==true||f.pathReviewed!==true||
      !['sight','sound'].includes(f.channel)||!valid(f.subject)||
      ![f.subject,f.speaker,f.target,f.owner,f.source,f.heldBy,f.wornBy,f.carriedBy]
        .every(t=>t==null||present(s,t,u.place)))continue;
    const v=s.units[f.subject];
    if(v.destroyed||v.hidden||!f.at||!v.position||key(v.position)!==key(f.at)||
      distance(u.position,v.position)!==f.feet||Ward.blocks(s,u.place,f.channel,v.position,u.position))continue;
    if(sight?(r.channel==='hearing'||senses.blinded||f.visible!==true):
      (r.channel==='sight'||senses.deafened||f.audible!==true||f.silence===true))continue;
    if(f.kind==='heard'){
      if(f.medium!=='speech'||f.speaker!==f.subject)continue;
    }else if(f.kind==='written'){
      if(f.medium!=='writing')continue;
    }else if(f.kind!=='observation'||f.medium!==undefined)continue;
    if(K.comprehends(s,e.actor,f,f.channel))K.remember(out,e.actor,f.words);
  }
  return out;
}
module.exports=Object.freeze({flock});
