'use strict';
// A two-seat, host-only Counterspell window. The scene owner must explicitly
// approve perceived casts. No visibility or entitlement facts come from a UI.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const Timing=require('../../game/spell-timing.js');
const Access=require('../spell-access.cjs');
const Components=require('../../game/spell-components.js');
const World=require('../spell-world/targets.cjs');
const {withBarbs}=require('./rolls.cjs');
function check(ok){if(!ok)throw Error('Invalid spell interruption.')}
const key=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function create({counter,library,sceneFor,authorize,pay,resolve,componentsFor=(_,p)=>p}){
  if(counter)check(counter.level===3&&typeof counter.spec==='function'&&typeof counter.resolve==='function');
  function options(s){
    const chain=s.interrupt;
    if(!counter||!chain)return [];
    const caster=chain.frames.at(-1).actor,actor=caster==='hero'?'ally':'hero';
    const p=s.casters[actor],event=s.turn.event+1;
    if(!p||!s.turn.reactions[actor]||!s.counterOffers?.[actor]?.includes(caster))return [];
    if(require('./conditions.cjs').active(s,actor,'power-word-pain'))return [];
    const scene=sceneFor(s,actor);
    const available=[];
    for(const grant of Access.funding(p,counter.id)){
      const {provider,mode,rank}=grant;
      const q={schema:1,actor,revision:s.revision,provider,mode,rank,id:counter.id,targets:[caster],trigger:event};
      try{
        const turn=Timing.trigger(s.turn,actor,event,rank);
        const {row}=authorize({...s,turn,offeredReactions:[counter.id]},q,library);
        const spec=counter.spec({rank});
        check(row.components.length===1&&row.components[0]==='S'&&row.range[2]===spec.target.range&&spec.target.sight);
        const binding=World.bind(scene,actor,spec.target,q.targets);
        const plan=Components.plan(componentsFor(s,p),{somatic:true});
        const approval={...q,pool:grant.pool,binding:key([binding,grant,plan,chain.frames,grant.pool?p.pools[grant.pool]:null])};
        const cmd={actor,event,revision:s.revision,kind:'counter',approval};
        available.push({cmd,q,turn,plan,mod:grant.attack-p.proficiency});
      }catch{
        // Ineligible ranks, unavailable hands, missing sight and timing
        // restrictions all produce no offer. Never publish a hidden reason.
      }
    }
    return available;
  }
  function offers(s){
    const valid=options(s);
    if(!valid.length)return [];
    const {actor,event,revision}=valid[0].cmd;
    return [...valid.map(x=>x.cmd),{actor,event,revision,kind:'pass'}];
  }
  // Payment has already occurred at every level. Resolve from the newest
  // accepted reaction back to the starting cast. Consume no die on a veto.
  function close(s,draw){
    const {frames,choice,effect,result}=s.interrupt;
    const outcomes=[],rolls=[];
    let stopped=false;
    for(let i=frames.length-1;i>0;i--){
      const current=frames[i];
      if(stopped){
        outcomes.push({...current,negated:true});stopped=false;
      }else{
        const incomingRank=frames[i-1].rank;
        const resolveCounter=advantage=>counter.resolve({...current,incomingRank,advantage},sides=>{
          const value=draw(sides,rolls.length);
          rolls.push({sides,value});return value;
        });
        const verdict=incomingRank>current.rank?withBarbs(s,current.actor,resolveCounter):resolveCounter(0);
        check(typeof verdict.stopped==='boolean');
        stopped=verdict.stopped;
        outcomes.push({...current,...verdict});
      }
    }
    delete s.interrupt;
    if(stopped)s.last={choice,rolls:[],countered:true};
    else resolve(s,choice,{effect,result},(sides,i)=>draw(sides,i+rolls.length));
    s.last.reactions={outcomes,rolls};
    s.last.rolls=[...rolls,...s.last.rolls];
  }
  function begin(s,q,plan){
    if(!counter||!s.counterOffers||q.trigger!==null||plan.effect.apply)return false;
    // Old support descriptors may omit optional fields. Never persist an
    // undefined property or a callback in a strict JSON journal.
    const effect=Object.fromEntries(Object.entries(plan.effect).filter(([k,v])=>k!=='bind'&&v!==undefined));
    s.interrupt=structuredClone({choice:q,effect,result:plan.result,frames:[{actor:q.actor,rank:q.rank}]});
    if(options(s).length)return true;
    delete s.interrupt;
    return false;
  }
  function respond(s,command,draw){
    check(s.interrupt&&command.revision===s.revision);
    const valid=options(s);
    check(valid.length);
    const next=structuredClone(s);
    if(command.kind==='pass'||command.kind==='expire'){
      const {actor,event,revision}=valid[0].cmd;
      check(equal(command,{kind:command.kind,actor,event,revision}));
      next.turn=Timing.expire(valid[0].turn,event);
      close(next,draw);
    }else{
      const v=valid.find(x=>equal(x.cmd,command));
      check(v);
      next.turn=Timing.use(v.turn,v.q.actor,'reaction',v.q.rank,v.q.trigger);
      pay(next,v.q,v.plan);
      next.interrupt.frames.push({actor:v.q.actor,rank:v.q.rank,mod:v.mod,pool:v.cmd.approval.pool});
      if(!options(next).length)close(next,draw);
    }
    next.revision++;
    return next;
  }
  return {begin,offers,respond};
}
module.exports={create};
