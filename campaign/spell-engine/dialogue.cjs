'use strict';
// Only explicitly registered rulings may consume a decision reference.
// The reader supplies an immutable offer table for the current host state.
const {createHash}=require('node:crypto');
const {adapter}=require('../spell-rulings/completion.cjs');
const {choice,phrase,check,subject}=require('../spell-rulings/host.cjs');
const {text}=require('../spell-rulings/knowledge.cjs');
const World=require('../spell-world/targets.cjs');
function dialogue(rule,lookup){
  const {id,level}=rule;
  const sending=id==='sending';
  const specTarget=sending?{kind:'contact'}:{kind:'either',range:10,sight:false};
  check((sending||id==='speak-with-dead')&&level===3&&typeof rule.apply==='function'&&typeof lookup==='function');
  function spec(row){
    check(row.level===level&&row.id===id&&row.components.join('')==='VSM'&&
      !row.costCp&&!row.consumes&&!row.tags.includes('concentration')&&
      row.casting.length===1&&row.casting[0][0]===1&&row.casting[0][1]==='action'&&
      (sending?row.range[1]==='unlimited':row.range[1]==='feet'&&row.range[2]===10));
    return {dialogue:true,target:specTarget,
      component:{verbal:true,somatic:true,material:{id:sending?'copper-wire':'incense'}},
      focus:false,seconds:0};
  }
  function inspect(s,q,scene,target){
    check(q.targets.length===1&&q.condition===undefined);
    const table=lookup(s,q.actor);
    const reader=adapter(rule,()=>table);
    const approved=reader.validate(s,q);
    const {authority,option}=choice(table,q.decision);
    const key=q.targets[0],recipient=subject(s,key);
    let facts;
    if(sending){
      const sender=subject(s,q.actor);
      const contact=choice(choice(authority.contacts,q.actor),key);
      check(sender.familiar?.includes(key)&&!recipient.dead&&contact.authorized===true&&
        typeof contact.crossPlane==='boolean'&&Number.isSafeInteger(recipient.intelligence)&&recipient.intelligence>=0);
      phrase(choice(contact.messages,option));
      const recognized=recipient.intelligence>=1&&recipient.familiar?.includes(q.actor)===true;
      if(recognized)text(contact.recognition);
      facts=[recipient.intelligence,recognized];
    }else{
      check(recipient.dead===true&&recipient.hasMouth===true&&recipient.type&&recipient.type!=='undead'&&
        authority.stamp===s.sceneStamp&&authority.actor===q.actor&&authority.target===key&&
        authority.clear===true&&Number.isFinite(authority.feet)&&authority.feet>=0&&authority.feet<=10);
      const b=World.bind(scene,q.actor,target,q.targets);
      facts=[recipient.type,b.positions,b.result.cover];
    }
    // The revision advances during a counter. Bind the original wording,
    // target and authority independently of the current prompt revision.
    const seal=createHash('sha256').update(JSON.stringify([approved,option,authority,facts])).digest('hex');
    return {reader,approved,seal};
  }
  function bind(s,q,scene,target){
    const {seal}=inspect(s,q,scene,target);
    return {result:{ids:q.targets.slice(),seal}};
  }
  function finish(before,after,scene,result,draw){
    const q={...after.last.choice,revision:before.revision};
    const {reader,approved,seal}=inspect(before,q,scene,specTarget);
    check(seal===result.seal);
    const rolls=[...after.last.rolls];
    const resolved=reader.finish(before,after,approved,sides=>{
      const value=draw(sides,rolls.length);
      check(Number.isSafeInteger(value)&&value>=1&&value<=sides);
      rolls.push({sides,value});
      return value;
    });
    check(resolved);
    const {state,continuation}=resolved;
    state.last.rolls=rolls;
    state.last.continuation=continuation;
    return state;
  }
  return {kind:'dialogue',id,level,spec,bind,finish};
}
module.exports={dialogue};
