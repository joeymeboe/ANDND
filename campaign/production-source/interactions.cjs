'use strict';
// Offline private rehearsals. Only a trusted host chooses frames, actors,
// location evidence, and dice. Player commands never carry their own gates.
const {fields,key,list,check,plain,integer,journal}=require('../rules-expansion/record.cjs');
const R=require('../../game/dm-rules.js');

function authorize(rule, facts){
  plain(facts);
  const shape=rule.all.map(p=>typeof p==='string'?['actor',p,true]:[p.subject,p.key,p.is]);
  fields(facts,['actor','scene']);
  for(const scope of ['actor','scene']){
    const needed=shape.filter(([who])=>who===scope);
    fields(facts[scope],needed.map(p=>p[1]));
    for(const [,name,value] of needed) check(typeof value==='boolean'&&facts[scope][name]===value);
  }
  check(shape.length>0&&shape.every(([subject])=>['actor','scene'].includes(subject)));
}

// Inputs are immutable, host-verified profiles from guide.py. Standalone
// circumstances expire when their corresponding visit is consumed.
function rehearsal(raw){
  plain(raw);
  const scope=structuredClone(raw);
  fields(scope,['play','revision','persons','visits','units']);
  check(key(scope.play)&&typeof scope.revision==='string'&&/^[a-f0-9]{64}$/.test(scope.revision));
  list(scope.persons,1,8);list(scope.units,0,32);list(scope.visits,1,96);
  const actors=new Map(), units=new Map(), seen=new Set();
  for(const a of scope.persons){
    check(key(a.id)&&!actors.has(a.id));
    R.preview(a,{kind:'ability',ability:'str',dc:10});
    actors.set(a.id,a);
  }
  for(const u of scope.units){
    fields(u,['id','template','at']);
    check(key(u.id)&&key(u.at)&&key(u.template.id)&&!actors.has(u.id)&&!units.has(u.id));
    check(integer(u.template.hp,1,2000)&&integer(u.template.ac,1,60)&&integer(u.template.speed,0,300));
    check(u.template.scope==='isolated-trait-only');
    units.set(u.id,u);
  }
  for(const v of scope.visits){
    fields(v,['id','actor','at','source','case','evidence','witnesses','transition']);
    check(key(v.id)&&!seen.has(v.id)&&actors.has(v.actor)&&key(v.at));
    seen.add(v.id);
    list(v.witnesses,0,32);
    check(new Set(v.witnesses).size===v.witnesses.length&&v.witnesses.every(x=>units.has(x)));
    if(v.source!==null)check(units.has(v.source));
    if(v.case!==null)check(v.source===null&&v.case.place===v.at);
    if(v.transition!==null){
      fields(v.transition,['unit','from','to','remaining']);
      const t=v.transition;
      check(v.source===null&&v.case===null&&units.has(t.unit)&&key(t.from)&&key(t.to)&&v.at===t.from);
      check(integer(t.remaining,0,units.get(t.unit).template.hp));
    }
  }

  function initial(){
    return {next:0,pending:null,knowledge:[],outcomes:[],
      roster:[...units.values()].map(u=>({id:u.id,at:u.at,hp:u.template.hp,memories:[],uses:[]}))};
  }
  const member=(s,id)=>s.roster.find(u=>u.id===id);
  function intent(s,v){
    const source=v.source===null?null:member(s,v.source);
    if(source)check(source.at===v.at&&source.hp>0);
    for(const id of v.witnesses){
      const w=member(s,id);
      check(w.at===v.at&&w.hp>0);
    }
    if(v.transition){
      const u=member(s,v.transition.unit);
      check(u.at===v.transition.from&&u.hp>0&&v.transition.remaining<=u.hp);
      fields(v.evidence,[]);
      return null;
    }
    const rule=source?units.get(v.source).template.effect:v.case;
    check(rule);
    authorize(rule,v.evidence);
    if(!rule.check)return null;
    const test={...rule.check};
    if(rule.kind==='tool')test.tool='trained-tools';
    R.preview(actors.get(v.actor),test);
    return test;
  }
  function execute(s,c){
    const base=['request','revision','actor','visit','verb'];
    fields(c,c.verb==='resolve'?[...base,'faces']:base);
    const v=scope.visits[s.next];
    check(v&&v.actor===c.actor&&v.id===c.visit);
    if(c.verb==='prepare'){
      check(!s.pending&&s.revision<511);
      const test=intent(s,v);
      s.pending={visit:v.id,actor:v.actor,test};
      return null;
    }
    check(s.pending&&s.pending.visit===v.id&&s.pending.actor===v.actor);
    if(c.verb==='cancel'){s.pending=null;return null;}
    check(c.verb==='resolve');
    const test=intent(s,v);
    const result=test?R.resolve(actors.get(c.actor),test,c.faces):null;
    if(!test)list(c.faces,0,0);
    const success=result?result.success:true;
    if(v.transition){
      const u=member(s,v.transition.unit);
      u.at=v.transition.to;u.hp=v.transition.remaining;
    }else if(v.source!==null){
      const rule=units.get(v.source).template.effect;
      const branch=success?rule.onPass:rule.onFail;
      // Outcomes such as fractions and conditions remain internal, never
      // player-facing observations. A later engine commits detailed effects.
      if(branch)s.outcomes.push({actor:c.actor,visit:v.id,fact:branch.fact});
      member(s,v.source).uses.push(v.id);
    }else if(success){
      const claim={actor:c.actor,visit:v.id,fact:v.case.fact};
      if(['inspect','check'].includes(v.case.kind))s.knowledge.push(claim);
      else s.outcomes.push(claim);
    }
    // Witnesses know an event occurred. They never inherit a private clue.
    for(const id of v.witnesses)member(s,id).memories.push({visit:v.id,actor:c.actor});
    s.pending=null;s.next++;
    return {success,total:result?.total??null};
  }
  const store=journal([R.version,scope],initial,execute);
  function observations(state,actor){
    check(actors.has(actor));
    store.checkpoint(state);
    return state.knowledge.filter(x=>x.actor===actor).map(x=>x.fact);
  }
  return Object.freeze({...store,observations});
}
module.exports={rehearsal};
