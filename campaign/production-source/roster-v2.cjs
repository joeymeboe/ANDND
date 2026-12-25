'use strict';
// Roster rehearsal. Instance labels and staged visits are assigned by the
// disposable host. A lexical mention is a citation, never placement authority.
const {check,key,list,fields,plain,integer,journal}=require('../rules-expansion/record.cjs');
const R=require('../../game/dm-rules.js');

function cast(input,{profiles,mentions,regions,cases,pins}){
  plain(input);
  fields(input,['id','actors','visits','failures']);
  const scope=structuredClone(input);
  check(key(scope.id));
  list(scope.actors,1,8);
  list(scope.visits,1,64);
  list(scope.failures,0,32);
  const roster=new Map(),solo=new Set(),visits=new Map(),failures=new Map();
  for(const a of scope.actors){
    fields(a,['id','definition']);
    const p=profiles.get(a.definition);
    check(p&&key(a.id)&&!roster.has(a.id));
    if(p.category==='individual'){
      check(!solo.has(p.id));
      solo.add(p.id);
    }else check(p.category==='template');
    roster.set(a.id,p);
  }
  for(const v of scope.visits){
    fields(v,['id','region','participants','witnesses']);
    check(key(v.id)&&!visits.has(v.id)&&regions.has(v.region));
    list(v.participants,1,roster.size);
    list(v.witnesses,0,v.participants.length);
    const present=new Set();
    for(const member of v.participants){
      fields(member,['actor','mention']);
      const p=roster.get(member.actor);
      check(p&&!present.has(member.actor));
      present.add(member.actor);
      const citation=mentions.get(member.mention);
      check(citation?.state==='lexical'&&citation.identity===p.id&&citation.region===v.region);
    }
    check(new Set(v.witnesses).size===v.witnesses.length&&v.witnesses.every(k=>present.has(k)));
    visits.set(v.id,v);
  }
  for(const f of scope.failures){
    fields(f,['id','actor','visit','day','kind','total','dc']);
    check(key(f.id)&&!failures.has(f.id)&&roster.get(f.actor)?.resistance);
    check(visits.get(f.visit)?.participants.some(p=>p.actor===f.actor));
    check(integer(f.day,1,365)&&f.kind==='save'&&integer(f.total,-10,60)&&integer(f.dc,1,30)&&f.total<f.dc);
    failures.set(f.id,f);
  }
  function initial(){
    return {position:0,current:null,day:1,round:0,pending:null,settled:[],memory:[],
      actors:[...roster].map(([id,p])=>({id,region:null,action:false,feet:0,remaining:p.resistance?.value??0}))};
  }
  const api=journal(['cast.2',R.version,pins,scope],initial,(s,c)=>{
    const core=['request','revision','verb','visit'];
    const v=visits.get(c.visit);
    check(v);
    if(c.verb==='stage'){
      fields(c,core);
      check(!s.pending&&scope.visits[s.position]?.id===v.id);
      s.current=v.id;
      s.position++;
      s.round=0;
      for(const q of s.actors){
        q.region=v.participants.some(p=>p.actor===q.id)?v.region:null;
        q.feet=0;
        q.action=false;
      }
      return null;
    }
    check(s.current===v.id);
    if(c.verb==='round'||c.verb==='new-day'){
      fields(c,core);
      check(!s.pending);
      if(c.verb==='round')s.round++;
      else{
        check(s.day<365);
        s.day++;s.round=0;
        for(const q of s.actors)q.remaining=roster.get(q.id).resistance?.value??0;
      }
      for(const q of s.actors){
        q.action=!!q.region&&s.round>0;
        q.feet=q.action?roster.get(q.id).speed:0;
      }
      return null;
    }
    core.push('actor');
    const actor=s.actors.find(a=>a.id===c.actor),p=roster.get(c.actor);
    check(actor?.region===v.region);
    if(s.pending){
      fields(c,[...core,'failure']);
      check(c.failure===s.pending&&failures.get(c.failure).actor===c.actor);
      check(c.verb==='choose'||c.verb==='decline');
      const used=c.verb==='choose';
      if(used){check(actor.remaining>0);actor.remaining--;}
      s.pending=null;
      s.settled.push(c.failure);
      return {success:used};
    }
    if(c.verb==='offer'){
      fields(c,[...core,'failure']);
      const f=failures.get(c.failure);
      check(actor.remaining>0&&f?.actor===actor.id&&f.visit===v.id&&f.day===s.day&&!s.settled.includes(c.failure));
      check(s.revision<511);
      s.pending=c.failure;
      return null;
    }
    if(c.verb==='walk'){
      fields(c,[...core,'feet']);
      check(integer(c.feet,1,actor.feet));
      actor.feet-=c.feet;
      return null;
    }
    if(c.verb==='notice'){
      fields(c,[...core,'dc']);
      check(v.witnesses.includes(actor.id)&&p.passive&&integer(c.dc,1,30));
      check(!s.memory.some(m=>m.owner===actor.id&&m.visit===v.id));
      const success=p.passive.value>=c.dc;
      s.memory.push({owner:actor.id,visit:v.id,success});
      return {success};
    }
    check(c.verb==='ability'&&actor.action);
    fields(c,[...core,'ability','face','dc']);
    const score=p.scores.find(a=>a.ability===c.ability);
    check(score&&score.score!==null&&R.mod(score.score)===score.modifier&&integer(c.face,1,20)&&integer(c.dc,1,30));
    actor.action=false;
    const total=c.face+score.modifier;
    return {total,success:total>=c.dc};
  });
  function view(s,id){
    check(roster.has(id));
    const checked=JSON.parse(api.checkpoint(s).text);
    return {actor:checked.actors.find(a=>a.id===id),memory:checked.memory.filter(m=>m.owner===id)};
  }
  function trait(s,id){
    const checked=view(s,id);
    const p=roster.get(id);
    check(checked.actor.region&&p.trait&&cases.get(p.trait)?.scope==='audience');
    // A separate tour must still establish every prerequisite and witness.
    return p.trait;
  }
  return Object.freeze({...api,view,trait});
}
module.exports={cast};
