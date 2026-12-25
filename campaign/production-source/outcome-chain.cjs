'use strict';
// Desktop review only. The host separately attests a predicate's truth,
// witnesses and custody. A citation, page overlap or match is never a grant.
const {check,fields,plain,list,integer,digest,fingerprint,journal,key}=require('../rules-expansion/record.cjs');
const {Area:A}=require('../game-runtime.cjs');
const PROGRAM='da32bcdc43c4e85b7aa7c9a9184b7135a66c02ecec271cdf55e13cfe74b5648c';
const CAST='c4e7cb427f9c5db8f6d27919f7bcf5057672f85a9373a77f1dac75e9f4838487';
const same=(a,b)=>check(A.canonical(a)===A.canonical(b));
const who=['hero','ally'];
const phases=['entry','access','decision','selected','complete'];
function dice(spec,faces){
  list(faces,spec.number,spec.number);
  check(faces.every(n=>integer(n,1,spec.sides)));
  return faces.reduce((a,b)=>a+b,0);
}
function review(raw,actors){
  check(typeof raw==='string'&&digest(raw)===PROGRAM&&typeof actors==='string'&&digest(actors)===CAST);
  const p=JSON.parse(raw),cast=JSON.parse(actors);
  check(p.authority==='explicit-review-only'&&!p.permissions.length&&
    cast.authority==='isolated-rehearsal'&&!cast.permissions.length&&cast.revision===p.revision);
  const {records,quest,access,decision,complete,matches,presence,attempt,alert,delayed,stages}=p;
  const actorIds=new Set(cast.actors.map(a=>a.id));
  check(actorIds.size===cast.actors.length);
  for(const actor of cast.actors)check(records[actor.id].kind==='npc'&&records[actor.id].source===actor.source);
  for(const [event,proof] of [[presence,cast.chain.begin],[attempt,cast.chain.attempt],
      [matches,cast.chain.release],[alert,cast.watch]]){
    check(proof.id===event.id&&proof.source===records[event.id].source);
  }
  same(cast.chain.release.matches,matches.matches);
  same(cast.chain.begin.subjects,presence.subjects);
  same(cast.chain.attempt.attemptBy,attempt.attemptBy);
  same(cast.watch.triggers,alert.triggers);
  check(cast.watch.actor===alert.subject&&cast.watch.guard===alert.guard&&cast.watch.result===alert.investigate);
  const membership=new Map();
  for(const row of p.memberships){
    check(!membership.has(row.subject)&&actorIds.has(row.subject)&&records[row.membership].kind==='faction');
    membership.set(row.subject,row.membership);
  }
  // Requests reference pre-authorized observations by id. Text, check
  // verdicts and effect claims never arrive through the command channel.
  function open(input){
    plain(input);
    const config=structuredClone(input);
    fields(config,['play','permits']);
    check(key(config.play));list(config.permits,1,128);
    const grants=new Map();
    for(const row of config.permits){
      fields(row,['id','actor','audience','event','source','at','testimony','data']);
      check(key(row.id)&&!grants.has(row.id)&&who.includes(row.actor));
      list(row.audience,1,2);
      check(row.audience.every(a=>who.includes(a))&&row.audience.includes(row.actor)&&
        new Set(row.audience).size===row.audience.length);
      check(typeof row.event==='string');
      const record=records[row.event];
      check(record?.kind==='event'&&record.source===row.source);
      const event=row.event,data=row.data;
      const requireClaims=(at,claims)=>{
        check(row.at===at);
        same(row.testimony,claims.map(claim=>({claim,value:true})));
      };
      if(event===delayed.id){
        fields(data,['delay','duration']);
        requireClaims(null,[delayed.trigger,delayed.scope]);
        dice(delayed.delayDays,data.delay);dice(delayed.durationHours,data.duration);
      }else if(event===presence.id){
        fields(data,['clause']);check(presence.anyOf.includes(data.clause));
        requireClaims(presence.at,[data.clause,presence.binding]);
      }else if(event===attempt.id){
        fields(data,['subject']);check(attempt.attemptBy.includes(data.subject));
        requireClaims(attempt.at,[attempt.trigger]);
      }else if(event===matches.id){
        fields(data,['subject','carry','custodian']);
        const pair=matches.matches.find(r=>r.subject===data.subject);
        check(pair&&data.carry===pair.carry&&data.custodian===row.actor);
        requireClaims(pair.destination,[fingerprint(pair)]);
      }else if(event===alert.id){
        fields(data,['cue']);
        const pair=alert.triggers.find(r=>r.at===row.at);
        check(pair&&pair.action===data.cue);
        requireClaims(pair.at,[alert.guard,data.cue]);
      }else if(event===access.id){
        fields(data,['item','custodian']);
        check(access.anyOf.includes(data.item)&&data.custodian===row.actor);
        requireClaims(access.search,[...access.conditions,access.onceEnabled]);
      }else if(event===decision.id){
        fields(data,[]);requireClaims(decision.at,[decision.trigger]);
      }else if(quest.choices.includes(event)){
        fields(data,[]);requireClaims(decision.at,[record.terms.trigger]);
      }else if(event===complete.id){
        fields(data,[]);requireClaims(complete.destination,[...complete.requires,complete.scope,quest.policy]);
      }else{
        fields(data,[]);check(event===stages.id&&stages.stages.some(q=>q.at===row.at));
        requireClaims(row.at,[]);
      }
      grants.set(row.id,row);
    }
    function blank(){
      return {clock:0,timer:null,history:[],used:[],pending:null,released:[],attempted:[],noticed:[],
        began:false,progress:0,choice:null,owner:null,effects:[],awareness:[],witnesses:{hero:[],ally:[]}};
    }
    const stamp=(s,key,claims)=>{
      const token=fingerprint([config.play,s.clock,key,claims]);
      s.history.push({token,at:s.clock});
      return token;
    };
    function advance(s,ticks){
      check(integer(ticks,1,1e10));
      const end=s.clock+ticks;
      check(Number.isSafeInteger(end));
      const t=s.timer;
      if(t){
        if(s.clock<t.due&&end>=t.due){
          s.clock=t.due;t.stage='interval';stamp(s,t.request,[delayed.durationHours.source]);
        }
        if(s.clock<t.end&&end>=t.end){
          s.clock=t.end;t.stage='elapsed';
          // Exclusions are negative scope. Only the listed restoration
          // claims enter the review ledger after the full interval.
          for(const claim of delayed.restores){
            check(!delayed.excludes.includes(claim));
            s.effects.push({event:delayed.id,at:s.clock,claim});
          }
          stamp(s,t.request,delayed.restores);
        }
      }
      s.clock=end;
    }
    function apply(s,g){
      const {event,actor,data,at}=g,terms=records[event].terms;
      check(!s.used.includes(g.id)&&s.progress!==4);
      const claims=[];
      const add=(...items)=>{
        for(const claim of items){
          check(typeof claim==='string'&&claim.length===64);
          claims.push(claim);s.effects.push({event,at:s.clock,claim});
        }
      };
      if(event===delayed.id){
        check(!s.timer);
        const days=dice(delayed.delayDays,data.delay),hours=dice(delayed.durationHours,data.duration);
        const due=s.clock+days*86400;
        s.timer={stage:'waiting',request:g.id,due,end:due+hours*3600};
      }else if(event===presence.id){
        check(!s.began&&!s.released.length);s.began=true;add(presence.reveal);
      }else if(event===attempt.id){
        // A declared attempt is not proof of a successful outcome.
        check(s.began&&!s.released.includes(data.subject)&&!s.attempted.includes(data.subject));
        s.attempted.push(data.subject);
      }else if(event===matches.id){
        check(!s.released.includes(data.subject));
        s.released.push(data.subject);add(matches.effect);
        if(s.released.length===matches.matches.length)add(matches.whenBoth);
      }else if(event===alert.id){
        check(!s.noticed.includes(at));s.noticed.push(at);add(alert.investigate);
        s.awareness.push({actor:alert.subject,claim:alert.investigate});
      }else if(event===stages.id){
        // An author must confirm how a changed cue sounds before reuse.
        check(s.progress<2);
        add(stages.stages.find(r=>r.at===at).sound);
      }else{
        if(event===access.id){
          check(s.progress===0);s.owner=actor;
        }else{
          check(s.owner===actor);
          if(event===decision.id)check(s.progress===1);
          else if(quest.choices.includes(event)){
            check(s.progress===2&&!s.choice);s.choice=event;
            add(...terms.effects);
            if(terms.awareness){
              check(actorIds.has(terms.awareness));
              s.awareness.push({actor:terms.awareness,claim:records[event].source});
            }
            if(terms.subject)check(terms.subject===cast.wake.actor&&cast.wake.at===at);
          }else check(event===complete.id&&s.progress===3&&records[s.choice].terms.next===event);
        }
        s.progress++;
      }
      const token=stamp(s,g.id,[event,actor,g.source,claims]);
      for(const witness of g.audience)s.witnesses[witness].push(token);
      s.used.push(g.id);
      return token;
    }
    const base=['verb','request','revision'];
    const audit=journal(['explicit-events.1',PROGRAM,CAST,config],blank,(s,c)=>{
      if(c.verb==='advance'){
        fields(c,[...base,'ticks']);
        // A completed local branch cannot erase an existing clock.
        check(!s.pending&&s.timer&&s.timer.stage!=='elapsed');
        advance(s,c.ticks);return s.timer.stage;
      }
      fields(c,[...base,'permit']);
      const g=grants.get(c.permit);
      check(g);
      if(c.verb==='propose'){
        check(!s.pending&&s.revision<511);
        apply(structuredClone(s),g);
        s.pending=c.permit;return null;
      }
      check(c.permit===s.pending&&(c.verb==='cancel'||c.verb==='confirm'));
      s.pending=null;
      return c.verb==='confirm'?apply(s,g):null;
    });
    function verified(s){return JSON.parse(audit.checkpoint(s).text)}
    function witness(s,actor){
      check(who.includes(actor));
      const state=verified(s);
      return Object.freeze(state.witnesses[actor]);
    }
    function person(s,id){
      check(actorIds.has(id));
      const state=verified(s);
      return A.freeze({member:membership.get(id)??null,awareness:state.awareness.filter(a=>a.actor===id).map(a=>a.claim)});
    }
    function summary(s){
      const state=verified(s);
      const milestone=state.progress===0?quest.initialLevel:state.progress===4?quest.onEscapeLevel:quest.onAccessLevel;
      return A.freeze({stage:phases[state.progress],milestone,clock:state.clock,window:state.timer?.stage??null,
        reviewed:state.used.length,claims:state.effects.length,history:fingerprint(state.history),
        completed:state.progress===4,campaignEnded:false,permissions:[]});
    }
    return Object.freeze({...audit,summary,witness,person});
  }
  return Object.freeze({open});
}
module.exports={review};
