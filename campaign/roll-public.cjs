'use strict';
// Weak side tables on this reader's immutable states. Never serialize the
// raw roll, the random cursor, the check DC, a hidden key or an effect line.
const prompts=new WeakSet(),results=new WeakMap(),lucky=new WeakMap(),heals=new WeakMap();
const reroll=(faces,index)=>lucky.set(faces,index);
const healing=(data,total)=>heals.set(data,total);
const die=(sides,face,kept=true,group=0)=>({sides,face,kept,group});
function packet(dice,total){
 if(!dice.length||dice.length>6||!Number.isSafeInteger(total)||dice.some(d=>
    !Number.isSafeInteger(d.face)||d.face<1||d.face>d.sides))return null;
 const modifier=total-dice.reduce((n,d)=>n+(d.kept?d.face:0),0);
 return Number.isSafeInteger(modifier)?{dice,modifier,total}:null;
}
function checkResult(r){
 if(!r||r.blackjack||!['normal','advantage','disadvantage'].includes(r.mode)||
    r.faces?.length!==(r.mode==='normal'?1:2))return null;
 const pick=r.mode==='advantage'?Math.max(...r.faces):Math.min(...r.faces);
 const index=r.faces.indexOf(pick),repeat=lucky.get(r.faces);
 // Lucky replaces the first 1 after both initial d20s have been drawn.
 const dice=r.faces.map((face,i)=>die(20,i===repeat?1:face,i!==repeat&&i===index));
 if(repeat!==undefined)dice.push(die(20,r.faces[repeat],repeat===index));
 for(const [key,face] of Object.entries(r.bonus??{})){
   if(!['guidance','inspiration'].includes(key))return null;
   dice.push(die(key==='guidance'?4:6,face,true,key==='guidance'?1:2));
 }
 return packet(dice,r.total);
}
function eligible(s,x){
 const c=s.pending,k=s.actor;
 if(!c||c.roller||s.fight||s.world.returning||s.ending||s.members[k].status!=='alive')return false;
 if(c.op==='ability')return ['second-wind','false-life','healing-word','cure-wounds'].includes(c.key?.id);
 if(s.members[k].nextBlackjack)return false;
 if(c.op==='gate')return c.verb==='check'&&['pick','force','search'].includes(c.mode);
 if(c.op!=='interact')return false;
 const a=x.rules.actions[c.key];
 const skill=a?.on==='wait'?'Persuasion':a?.skill;
 return !!skill&&c.label.includes(' · '+skill);
}
function result(s,rows){
 const {op,key,mode}=s.pending,k=s.actor;
 for(const row of rows){
   if(!row.audience?.includes(k)||!row.line)continue;
   const data=row.data;
   if(op==='ability'){
     if(row.cause!=='personal.'+key.id||data?.actor!==k||data.id!==key.id)continue;
     if(key.id==='second-wind')return packet([die(10,data.roll)],data.roll+s.sheets[k].level);
     if(key.id==='false-life')return packet([die(4,data.roll)],data.roll+4+5*((data.amount||1)-1));
     return packet(data.rolls.map(n=>die(key.id==='cure-wounds'?8:4,n)),heals.get(data));
   }
   let r;
   if(op==='gate'&&row.cause==='gate.'+mode&&row.target===k)r=data?.roll;
   if(op==='interact'){
     if(row.cause==='attempt.'+key.toLowerCase()&&row.target===k)r=data;
     if(row.cause==='action.'+key.toLowerCase()&&data?.actor===k)r=data.result;
   }
   if(r&&row.line.startsWith(r.skill+' '+r.total+' · '))return checkResult(r);
 }
 return null;
}
// Invoked on the already resolved step, including cold deterministic restore.
// Projection failure must never reject a legal game command.
function observe(state,prior,confirmed,rows,x){
 try{
   if(eligible(state.play,x))prompts.add(state);
   if(!confirmed||!prompts.has(prior)||prior.play.actor!==state.play.actor)return;
   const roll=result(prior.play,rows);
   if(roll)results.set(state,roll);
 }catch{/* Keep the unmodified text result. */}
}
function present(view,state,receipt){
 if(view.actor!==state.play.actor)return;
 if(view.pending&&prompts.has(state)){
   const buttons=view.actions.filter(a=>a.verb==='confirm');
   if(buttons.length===1)view.rollPrompt={choice:buttons[0].id};
 }else if(receipt&&results.has(state))view.rollResult=structuredClone(results.get(state));
}
module.exports={reroll,healing,observe,present,checkResult};
