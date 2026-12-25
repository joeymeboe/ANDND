'use strict';
// Independent authoring comparisons. No action effect, spawn, encounter,
// faction authority, or real player state can be issued by this module.
const {journal,plain,check,fields,list,key,digest,wire}=require('../rules-expansion/record.cjs');
const {load}=require('./actor-cast.cjs');
const PIN='ea6fe8693c9f114defeefbd08e014b6e111f31786aca2ff33c2f07cf4d1e1c4a';
function review(role,raw){
  check(role==='editor'&&typeof raw==='string'&&digest(raw)===PIN);
  const data=JSON.parse(raw),b=data.budget;
  check(!data.permissions.length&&!b.permissions.length&&data.authority==='comparison-only');
  const core=['request','verb','revision','turn'];
  function turns(input,head){
    plain(input);
    fields(input,['play','source','members','order']);
    check(key(input.play)&&input.source===b.owner&&digest(wire(input))===head);
    const cfg=structuredClone(input);
    list(cfg.members,1,15);list(cfg.order,1,90);
    const members=new Set([...cfg.members,b.owner]),turns=new Set();
    check(cfg.members.length+1===members.size&&cfg.members.every(key));
    for(const t of cfg.order){
      fields(t,['id','actor','mayAct','qualified']);
      check(key(t.id)&&!turns.has(t.id)&&members.has(t.actor));
      turns.add(t.id);
      for(const k of ['mayAct','qualified'])check(t[k]===null||typeof t[k]==='boolean');
    }
    const close=s=>{s.phase='ready';s.pending=null;s.next++;};
    return journal([PIN,head],()=>({phase:'ready',next:0,pending:null,balance:null,charges:[],refreshes:[]}), (s,c)=>{
      const turn=cfg.order[s.next];check(turn&&turn.id===c.turn);
      if(c.verb==='start'){
        fields(c,core);check(s.phase==='ready');s.phase='active';
        if(turn.actor===b.owner){
          s.refreshes.push({turn:c.turn,previous:s.balance});
          s.balance=b.maximum;
        }
      }else if(c.verb==='end'){
        fields(c,core);check(s.phase==='active');
        if(turn.actor===b.owner)close(s);else s.phase='choice';
      }else if(c.verb==='skip'){
        fields(c,core);check(s.phase==='choice');close(s);
      }else if(c.verb==='offer'){
        fields(c,[...core,'option','owner']);
        check(s.phase==='choice'&&c.owner===b.owner&&c.option===b.option&&
          turn.mayAct===true&&turn.qualified===true&&turn.actor!==b.owner&&
          s.balance!==null&&s.balance>=b.price);
        s.phase='pending';s.pending=c.request;
      }else{
        fields(c,[...core,'proposal','owner']);
        check(c.owner===b.owner&&s.phase==='pending'&&s.pending===c.proposal);
        if(c.verb==='cancel'){
          s.phase='choice';s.pending=null;
        }else{
          check(c.verb==='confirm'&&s.balance>=b.price);
          check(!s.charges.some(row=>row.turn===turn.id));
          s.balance-=b.price;s.charges.push({turn:c.turn,option:b.option,amount:b.price});
          close(s);
        }
      }
      return {balance:s.balance,permissions:[]};
    });
  }
  function observation(files){
    const host=load(files),group=data.group;
    check(!group.permissions.length&&group.channels===null&&group.resources===null&&group.responses===null);
    return (scope,checkpoint,head)=>{
      const api=host.create(scope);
      fields(checkpoint,['text','head']);check(checkpoint.head===head);
      const s=api.restore(checkpoint.text,head);
      check(!s.pending&&s.current);
      const candidates=scope.signals.filter(q=>q.visit===s.current&&q.verb==='encounter'&&q.source===group.together&&s.committed.includes(q.id));
      check(candidates.length===1);
      const [q]=candidates,record=s.roles.find(row=>row.encounter===q.source);
      check(record&&!record.combat&&record.resolution===null&&wire([...record.cohort].sort())===wire(group.membership));
      const members=group.membership.map(id=>{
        const person=s.members.find(m=>m.id===id);
        check(!group.service.includes(id)&&person.location===record.place&&!person.retired);
        const receipts=person.observations.filter(o=>o.signal===q.id&&o.visit===q.visit&&o.actor===q.actor);
        check(receipts.length===1);
        return digest(wire([PIN,scope.id,head,id,receipts[0]]));
      });
      // Simultaneous personal observations cannot be interpreted as a
      // broadcast, shared memory, authority to act or a resource claim.
      return Object.freeze({members:Object.freeze(members),collective:null,authority:null,permissions:Object.freeze([])});
    };
  }
  return Object.freeze({turns,observation});
}
module.exports=Object.freeze({review});
