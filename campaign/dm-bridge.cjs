// Local-only journal boundary. Never use this process as a server or send
// its input or output to a provider. The play's entire checkpoint is private.
'use strict';
const {Area:A,AreaPlay:P,AreaStore:S}=require('./game-runtime.cjs');
const {save,load}=require('./dm-scene.cjs');
const {acknowledge}=require('./dm-host.cjs');
function prepare(q,digest){
 const b=q.snapshot;
 A.valid(q.writer==='chat'&&b.play.writer==='app'&&b.play.actor==='hero'&&!b.reserved&&!b.tacticalDraft&&!b.draft);
 const ack=acknowledge(q,digest);
 return {ack,checkpoint:save('area',b)};
}
function record(checkpoint,cmd,activated=false){
 const doc=load(checkpoint),b=doc.state;
 A.valid(doc.engine==='area'&&!b.reserved&&b.play.actor==='hero');
 A.valid(cmd.head===b.play.revision&&cmd.writer===b.play.writer);
 if(activated)A.valid(b.play.writer==='app'&&cmd.action.verb==='handoff'&&cmd.action.writer==='chat');
 else A.valid(b.play.writer==='chat'&&['confirm','cancel','consult','converse','handoff','report'].includes(cmd.action.verb));
 const play=P.step(b.area,b.play,cmd);
 A.valid(play.revision===b.play.revision+1);
 const next={...b,play,draft:''},h=play.history.at(-1);
 A.valid(h.actor==='hero'&&h.audience.includes('hero'));
 const memories=[];
 const said=play.memory.find(m=>m.turn===h.turn);
 if(said)memories.push({id:'area-'+h.body,...(/\bpromise\b/i.test(said.text)?{kind:'promise'}:{kind:'quote',speaker:'pc'}),
     audience:['pc','area.'+said.to],text:said.text});
 if(cmd.action.verb==='report')memories.push({id:'area-'+h.body,kind:'observation',audience:['pc','area.ally'],text:h.line});
 const draws=[];
 for(const r of play.rolls.filter(x=>x.id===cmd.id)){
   for(const value of [r.value,r.second].filter(Number.isInteger))
     draws.push({sides:r.sides,dice:[value],modifier:r.add,total:value+r.add});
 }
 const choice=play.pending?.label||'Choose the next action.';
 return {checkpoint:save('area',next),entry:{
   request:'area-'+h.body,tick:play.tick,actor:'pc',inputs:h.words||JSON.stringify(h.action),
   narration:h.line,changes:{pending:choice,scene:{location:'area.'+play.at.hero,
      present:b.area.people.filter(p=>p.at===play.at.hero).map(p=>'area.'+p.id),party:['pc']}},
   memories,draws
 }};
}
module.exports={prepare,record};
