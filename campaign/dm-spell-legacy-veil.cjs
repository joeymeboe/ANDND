'use strict';
// A scoped projection into the shared reader. Never persist or return the
// temporary grant, even while a Counterspell decision is outstanding.
const {isDeepStrictEqual:equal}=require('node:util');
const D=require('./dm-spell-legacy.cjs'),R=require('./dm-spell-rights.cjs');
const X=require('./dm-spell-access.cjs'),A=require('./spell-access.cjs');
const H=require('./spell-levels/2/invisibility.cjs'),counter=require('./spell-levels/3/counterspell.cjs');
const {stamp}=require('./spell-rulings/host.cjs');
const Enlarge=require('./spell-levels/2/enlarge-reduce.cjs');
const provider='race-mtf-dwarf-duergar';
const modes=new Map([[H.id,'invisible'],[Enlarge.id,'enlarge']]);
const need=ok=>{if(!ok)throw Error('Unavailable private self-cast.')};
function components(p,g,spec){
  const {id,pool}=g;
  need(modes.has(id)&&g.provider===provider&&g.stat==='int'&&g.mode==='use'&&g.rank===2&&pool===provider+'-'+id&&
    g.self===p.actor&&stamp(g.authority)&&p.pools[pool]?.remaining===1&&p.pools[pool].spell===id&&
    A.funding(p,id).some(t=>equal(t,g))&&spec.verbal&&spec.somatic&&
    spec.material?.id===(id===H.id?'eyelash-in-gum-arabic':'powdered-iron'));
  return {verbal:true,somatic:true};
}
function active(lib,s,k){
  const {components,...bound}=s.casters[k];
  need(equal(X.restore(lib,s,k),bound));
}
function paid(lib,before,out,k){
  const h=before.balances[k];
  out.balances[k]=R.record(h,out.casters[k],h.serial);
  active(lib,out,k);
  return out;
}
function reader(lib,sceneFor){
  // This lookup can bind a self-touch only. Nothing in the request can
  // select a second subject or authorize a different room.
  const h=H.handler((s,k)=>({self:{actor:k,spell:H.id,rank:2,place:s.units[k].place,subjects:[k],
    stamp:s.sceneStamp,revision:s.revision,touch:true,reviewed:true}}));
  const engine=require('./spell-decision.cjs').create(lib,sceneFor,[h,Enlarge,counter]);
  function stage(s,e){
    const offer=D.quote(lib,s,e),{actor:k,stat,attack,dc,rank,id,pool}=offer;
    need(offer.mode===modes.get(id)&&pool===provider+'-'+id);
    if(id===Enlarge.id)need(s.localChoice?.mode==='enlarge'&&s.localChoice.target===k&&
      s.localChoice.token===offer.binding&&s.units[k].willing===true);
    active(lib,s,k);
    const next=structuredClone(s);
    next.casters[k].grants.push({provider,id,rank,stat,attack,dc,pool,mode:'use',self:k,authority:offer.binding});
    const q={schema:1,id,actor:k,revision:s.revision,rank,provider,mode:'use',targets:[k],
      decision:id===H.id?'self':offer.binding,trigger:null};
    const approval=engine.quote(next,q);
    need(approval.pool===pool&&approval.replace===offer.replace);
    return {q,next,preview:{offer,approval}};
  }
  function quote(s,e){return stage(s,e).preview}
  function commit(s,e,confirmed,draw){
    const {q,next,preview}=stage(s,e),k=q.actor;
    need(equal(preview,confirmed)&&e.replace===preview.offer.replace);
    const out=engine.commit(next,q,preview.approval,e.replace,draw);
    const p=out.casters[k];
    need(p.pools[preview.offer.pool].remaining===0&&p.grants.at(-1)?.provider===provider);
    p.grants.pop();
    return paid(lib,s,out,k);
  }
  function offers(s){
    const q=s.interrupt?.choice,k=q?.actor;
    need(q?.provider===provider&&modes.has(q.id)&&q.rank===2&&q.mode==='use'&&
      (q.id===H.id?q.decision==='self':s.localChoice?.mode==='enlarge'&&
        s.localChoice.token===q.decision&&s.localChoice.target===k&&s.units[k].willing===true)&&
      equal(q.targets,[k])&&!s.legacyPending&&!s.triggerPending&&
      s.casters[k].pools[provider+'-'+q.id]?.remaining===0);
    for(const seat of ['hero','ally'])active(lib,s,seat);
    return engine.offers(s);
  }
  function respond(s,cmd,draw){
    need(offers(s).some(t=>equal(t,cmd)));
    const {actor:k,id,decision}=s.interrupt.choice;
    // Enlarge rechecks its original save DC and equipment at finish.
    // Reconstruct only the already spent origin for that recheck.
    let before=s;
    if(id===Enlarge.id){
      before=structuredClone(s);
      const p=before.casters[k],attack=p.proficiency+s.records[k].mods.int;
      p.grants.push({provider,id,rank:2,stat:'int',attack,dc:8+attack,pool:provider+'-'+id,
        mode:'use',self:k,authority:decision});
    }
    const out=engine.respond(before,cmd,draw);
    if(id===Enlarge.id)out.casters[k].grants.pop();
    return cmd.kind==='counter'?paid(lib,s,out,cmd.actor):out;
  }
  return Object.freeze({quote,commit,offers,respond});
}
module.exports=Object.freeze({reader,components});
