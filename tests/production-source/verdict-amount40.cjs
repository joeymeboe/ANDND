'use strict';
const {check,wire}=require('../../campaign/rules-expansion/record.cjs');
const {sample}=require('../../campaign/production-source/atlas_verdict.cjs');
const {bind}=require('../../campaign/production-source/verdict-amount40.cjs');
function run(){
  const {amount,index,verdict}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  const d=JSON.parse(amount),row=Object.values(JSON.parse(verdict).rows).find(q=>q.entry===d.entry);
  const {number,sides,mean}=d.quantity;
  const {revision,group,entry}=d;
  const access={revision,group,entry,role:'rule'},info={play:'temp',visit:'sample',actor:'hero'};
  const sheet={id:'hero',level:1,skills:[],saves:[row.option.ability],scores:{str:10,con:10,dex:10,int:10,wis:10,cha:10}};
  const owner={access,verdict,sample:{...info,sheet}};
  const writer=sample(verdict,access,owner.sample);
  let total=0,refused=0;
  function deny(f){try{f()}catch{refused++;return}throw Error('accepted')}
  function state(verb,face){
    const send=(s,verb,body={})=>writer.send(s,{request:'step'+s.revision,revision:s.revision,
      actor:info.actor,visit:info.visit,verb,...body});
    const prepared=send(writer.start(),'prepare');
    const cp=writer.checkpoint(!verb?prepared:send(prepared,verb,face?{face}:{}));
    return [cp,{...info,head:cp.head}];
  }
  const failure=state('confirm',row.option.dc-3),fixed={mode:'fixed'};
  const references=new Set();
  for(const [role,ticket] of Object.entries(d.views)){
    const args=[amount,index,{role,revision,group},ticket,owner];
    const reader=bind(...args);
    for(const other of [state(),state('cancel'),state('confirm',row.option.dc-2)])
      deny(()=>reader.compare(...other,fixed));
    const answer=reader.compare(...failure,fixed);
    check(answer.value===mean&&!answer.terminal&&!answer.permissions.length&&answer.effect===null&&answer.recipient===null);
    references.add(answer.receipt);
    for(let n=number;n<=number*sides;n++){
      let rest=n-number;
      const faces=Array.from({length:number},()=>{const bonus=Math.min(sides-1,rest);rest-=bonus;return 1+bonus});
      const input={mode:'faces',faces};
      const result=reader.compare(...failure,input);
      check(result.value===n&&result.activation===null&&wire(result)===wire(bind(...args).compare(...failure,input)));
      total++;
    }
    for(const record of [{mode:'fixed',faces:[]},{mode:'faces',faces:[]},{mode:'faces',faces:Array(number).fill(0)},
      {mode:'faces',faces:Array(number).fill(sides+1)},{mode:'faces',faces:Array(number).fill(true)},
      {mode:'fixed',recipient:'hero'},{mode:'other',faces:[1]}])deny(()=>reader.compare(...failure,record));
    for(const change of [{actor:'other'},{visit:'other'},{head:'other'}])
      deny(()=>reader.compare(failure[0],{...failure[1],...change},fixed));
    for(let i=0;i<4;i++){
      const bad=args.slice();bad[i]=i<2?args[i]+' ':{...args[i],extra:true};
      deny(()=>bind(...bad));
    }
  }
  check(references.size===2&&total===2*(number*(sides-1)+1));
  console.log('PASS two roles, both directions checked, all reachable totals across both roles,',refused,'refusals. No recipient, effect, or terminal authority.');
}
try{run()}catch(e){console.error('FAIL',String(e.stack).match(/amount40.cjs:\d+/g));process.exitCode=1}
