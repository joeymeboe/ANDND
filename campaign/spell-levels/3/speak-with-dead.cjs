// PHB 2014 p. 277. Trusted answers are fixed life memories. No player text
// can act as a question, fact, witness, new inference or remote request.
'use strict';
const {check,subject,choice,begin,follow}=require('../../spell-rulings/host.cjs');
const {remember,understands}=require('../../spell-rulings/knowledge.cjs');
const id='speak-with-dead',level=3;
function apply(s,e,room){
  const out=begin(s,e,id,level),target=e.targets[0],body=subject(s,target);
  check(body.dead===true&&body.hasMouth===true&&body.type&&body.type!=='undead'&&
    room.actor===e.actor&&room.target===target&&room.clear===true&&room.feet>=0&&room.feet<=10&&room.stamp===e.stamp);
  const last=s.corpseAttempts?.[target];
  (out.corpseAttempts??={})[target]=s.clock;
  if(last!==undefined){
    check(Number.isSafeInteger(last)&&last>=0&&last<=s.clock);
    if(s.clock-last<864000)return out;
  }
  (out.conversations??={})[e.instance]={spell:id,actor:e.actor,target,started:s.clock,until:s.clock+600,remaining:5};
  return out;
}
function ask(s,e,book,room){
  const {out,row}=follow(s,e,id),body=subject(s,row.target);
  check(row.actor===e.actor&&row.remaining>0&&body.dead&&body.hasMouth&&body.type!=='undead'&&
    room.stamp===e.stamp&&room.actor===row.actor&&room.target===row.target&&room.canAsk===true);
  const record=choice(book.life,row.target),question=choice(record.questions,e.option);
  const gate=require('../../spell-engine/conditions.cjs').traits(s,e.actor);
  check(gate.canSpeak&&gate.canReply!==false&&subject(s,e.actor).languages.includes(question.language));
  const wary=record.hostile===true||record.enemies.includes(e.actor);
  const key=wary?question.evasive:question.answer;
  if(key&&body.languages.includes(question.language)){
    const fact=choice(record.memories,key);
    check(fact.inLife===true&&fact.observedAt<=body.diedAt&&body.languages.includes(fact.language));
    for(const witness of room.hearers){
      subject(s,witness);
      if(understands(s,witness,fact.language,row.target))remember(out,witness,fact.words);
    }
  }
  if(--row.remaining===0)delete out.conversations[e.instance];
  return out;
}
module.exports={id,level,apply,ask};
