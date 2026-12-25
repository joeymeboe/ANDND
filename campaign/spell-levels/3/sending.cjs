// PHB 2014 p. 274. Local NPC and party correspondence only.
'use strict';
const {check,subject,choice,phrase,begin,follow}=require('../../spell-rulings/host.cjs');
const {remember}=require('../../spell-rulings/knowledge.cjs');
const id='sending',level=3;
function apply(s,e,book,draw){
  const out=begin(s,e,id,level),actor=e.actor,target=e.targets[0];
  const sender=subject(s,actor),recipient=subject(s,target);
  const contact=choice(choice(book.contacts,actor),target);
  check(sender.familiar?.includes(target)&&contact.authorized===true&&typeof contact.crossPlane==='boolean');
  const message=phrase(choice(contact.messages,e.option));
  check(Number.isSafeInteger(recipient.intelligence)&&recipient.intelligence>=0);
  remember(out,actor,message);
  if(contact.crossPlane){
    const n=draw(100);check(Number.isSafeInteger(n)&&n>=1&&n<=100);
    if(n<=5)return out;
  }
  if(recipient.intelligence<1)return out;
  remember(out,target,message);
  if(recipient.familiar?.includes(actor))remember(out,target,contact.recognition);
  (out.conversations??={})[e.instance]={spell:id,actor,target,started:s.clock,until:s.clock+6,option:e.option};
  return out;
}
function reply(s,e,book){
  const {out,row}=follow(s,e,id);
  check(row.target===e.actor&&require('../../spell-engine/conditions.cjs').traits(s,e.actor).canReply!==false);
  const contact=choice(choice(book.contacts,row.actor),row.target);
  check(contact.authorized===true);
  const answer=phrase(choice(choice(contact.replies,row.option),e.option));
  remember(out,e.actor,answer);
  if(subject(s,row.actor).intelligence>=1)remember(out,row.actor,answer);
  delete out.conversations[e.instance];
  return out;
}
module.exports={id,level,apply,reply};
