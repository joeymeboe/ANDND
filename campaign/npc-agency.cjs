// Read-only desktop projection. Policies and their published lines are authored
// by the game designer. Neither player text nor this module writes game state.
'use strict';
const {Area:A,AreaPlay:P}=require('./game-runtime.cjs');
const {valid,keys,plain,id,integer}=A;
const compare=(a,b)=>a<b?-1:a>b?1:0;
const travelers=['hero','ally'];

function list(rows,key,max=32){
  valid(Array.isArray(rows)&&rows.length<=max&&new Set(rows.map(key)).size===rows.length,
    'Duplicate or excessive NPC policy entries');
}

function validatePolicy(area,policy){
  keys(policy,'version digest people');
  valid(policy.version===1&&policy.digest===area.digest,'NPC policy mismatch');
  list(policy.people,p=>p.person);
  valid(policy.people.length>0,'Missing NPC profiles');
  for(const p of policy.people){
    keys(p,'person shifts proof claims goals');
    valid(area.people.some(n=>n.id===p.person),'Unknown person');
    list(p.shifts,s=>s.at);
    valid(p.shifts[0]?.at===0,'Initial duty required');
    let last=-1;
    for(const shift of p.shifts){
      keys(shift,'at duty line');
      valid(integer(shift.at,last+1,(area.clock?.limit??1)-1)&&id(shift.duty)&&plain(shift.line),
        'Invalid duty');
      last=shift.at;
    }
    list(p.proof,k=>k);
    for(const event of p.proof){
      valid(area.events.some(e=>e.id===event&&e.on==='show'&&e.person===p.person),
        'Unwitnessed proof');
    }
    list(p.claims,c=>c.text);
    for(const claim of p.claims){
      keys(claim,'text topic value');
      valid(plain(claim.text,360)&&id(claim.topic)&&id(claim.value),'Invalid claim');
    }
    list(p.goals,g=>g.id);
    for(const g of p.goals){
      keys(g,'id duty priority trust line','topic value');
      valid(id(g.id)&&integer(g.priority,0,100)&&integer(g.trust,0,p.proof.length)&&
        p.shifts.some(s=>s.duty===g.duty)&&plain(g.line),'Invalid goal');
      if('topic' in g||'value' in g)valid(p.claims.some(c=>c.topic===g.topic&&c.value===g.value),
        'Unrecognized goal condition');
    }
  }
}

// Reconstruct commands, including pending show actions. An arbitrary 'known'
// fact is insufficient proof that the traveler showed anything to this NPC.
function replay(area,play){
  valid(Array.isArray(play.history)&&play.history.length<=256,'Expected at most 256 story commands');
  let state=P.create(area,play);
  const proof=[],messages=[];
  for(const entry of play.history){
    const {action,id}=entry;
    const resolved=action.verb==='confirm'?state.pending?.action:action;
    valid(action.verb!=='victory','Board replay required');
    const next=P.step(area,state,P.request(area,state,action,id));
    valid(next.revision===state.revision+1,'Repeated command');
    if(!state.ending&&resolved?.verb==='show'){
      proof.push({by:state.actor,event:resolved.id,turn:next.revision});
    }
    if(!state.ending&&next.memory.length>state.memory.length)messages.push(next.memory.at(-1));
    state=next;
  }
  valid(A.canonical(state)===A.canonical(play),'Story replay mismatch');
  return {state,proof,messages};
}

function relationship(profile,actor,events,duty){
  const beliefs=new Map();
  for(const m of events.messages){
    if(m.by!==actor||m.to!==profile.person)continue;
    const claim=profile.claims.find(c=>c.text===m.text);
    if(claim)beliefs.set(claim.topic,{topic:claim.topic,value:claim.value,turn:m.turn});
  }
  const deeds=events.proof.filter(d=>d.by===actor&&profile.proof.includes(d.event));
  const trust=new Set(deeds.map(d=>d.event)).size;
  // A private report can change only the response addressed to its source.
  // All travelers see the same underlying shift.
  const goal=profile.goals.filter(g=>g.duty===duty?.duty&&g.trust<=trust&&
    (!g.topic||beliefs.get(g.topic)?.value===g.value))
    .sort((a,b)=>b.priority-a.priority||compare(a.id,b.id))[0];
  return {beliefs:[...beliefs.values()],trust,deeds,
    goal:goal?.id??null,line:goal?.line??duty?.line??null};
}

function project(area,play,policy){
  const scene=A.read(A.canonical(area));
  validatePolicy(scene,policy);
  const events=replay(scene,play);
  const {state}=events;
  const starts=[],people=[];
  for(const p of policy.people){
    const person=scene.people.find(n=>n.id===p.person);
    let duty=null;
    for(const shift of p.shifts){
      if(shift.at>state.tick||state.ending&&shift.at>state.ended)break;
      starts.push({at:shift.at,person:p.person,duty:shift.duty});
      duty=shift;
    }
    if(state.ending)duty=null;
    people.push({person:person.id,name:person.name,at:person.at,duty:duty?.duty??null,
      visitors:Object.fromEntries(travelers.map(k=>[k,relationship(p,k,events,duty)]))});
  }
  starts.sort((a,b)=>a.at-b.at||compare(a.person,b.person));
  people.sort((a,b)=>compare(a.person,b.person));
  return {state,starts,people};
}

// Trusted diagnostics only. Contains private reports and relationship evidence.
function inspect(area,play,policy){
  const {starts,people}=project(area,play,policy);
  return {starts,people};
}

// The sole player-facing shape. No author rules, turn numbers or journal text.
function view(area,play,policy){
  const {state,people}=project(area,play,policy);
  if(state.ending)return [];
  return people.filter(n=>n.at===state.at[state.actor])
    .map(n=>({name:n.name,line:n.visitors[state.actor].line}));
}

module.exports={view,inspect};
