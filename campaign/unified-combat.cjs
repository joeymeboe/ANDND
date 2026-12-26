'use strict';
// Everything returned by context belongs to one decision only. Keep functions,
// remote geometry and unresolved encounters out of the saved initiative log.
const Route=require('./unified-route.cjs');
const same=(a,b)=>String(a)===String(b);
const group=(f,i)=>f.groups?.find(g=>i>=g.start&&i<g.start+g.count);
const field=(f,i)=>group(f,i)?.field??f.field;
const profile=(f,p,i)=>group(f,i)?.profile??f.profiles?.[i]??p;
function roster(f,p,start=0){
  const {footprint=1,behavior='pursue',speed=p.speed,reach=5,fixed,share}=f.field??{};
  return {id:f.id,slot:f.slot,place:f.place,start,count:f.hp.length,profile:p,
    field:{footprint,behavior,speed,reach,...(fixed?{fixed}:{}),...(share?{share}:{})}};
}
function event(s,f,records,at,place){
  if(same(at,records.pit.trigger)&&!s.world.collapse)return 'pit';
  for(const id of ['armor','ambush','pack']){
    if(f.slot===id||f.groups?.some(g=>g.slot===id)||s.cleared[id])continue;
    const active=s.npc['active.'+id];
    if(active){
      if(active.place===place||active.places?.includes(place))return id;
      continue;
    }
    const r=records[id],[layer,i,j]=r.trigger;
    if(r.places.includes(place)&&at[0]===layer&&
        Math.max(Math.abs(i-at[1]),Math.abs(j-at[2]))<=(id==='pack'?0:1))return id;
  }
}
function context(s,f,k,{geo,x,records}){
  const atlas=require('./continuous-space.cjs').index(geo);
  const enemy=!f.party.includes(k),m=s.members[k],admit=Route.access(s,x,k,{enemy});
  const lower=p=>['upper-dungeon','lower-dungeon'].includes(x.rules.rooms[p].level);
  const allow=enemy?admit:edge=>{
    if(m.fallen||m.emerged)return false;
    if(lower(edge.origin)&&!lower(edge.destination)&&(m.bound||s.resolution==='refusal'&&!s.world.returning))return false;
    return admit(edge);
  };
  const physical=Route.access(s,x,k,{enemy:true});
  const pit=records.pit.trigger,blocked=new Set();
  for(const [id,member] of Object.entries(s.members))
    if(!f.party.includes(id)&&member.status==='alive')blocked.add(String(member.position));
  if(enemy||s.world.collapse||m?.facts.includes('gap'))blocked.add(String(pit));
  const known=enemy?()=>true:(at,e)=>{
    const place=atlas.cell(at).place;
    if(e&&s.world.returning&&!lower(e.origin)&&['door','panel'].includes(e.mode))return 'threshold';
    if(place!==m.place&&!m.seen.includes(place))return e?'threshold':false;
    if(event(s,f,records,at,place))return 'threshold';
    return true;
  };
  return {atlas,allow,physical,blocked,known,enemy};
}
function paths(ctx,encode,decode,b,id,stepCost){
  const {atlas,allow,blocked,known}=ctx,from=decode(b.units[id]);
  const tree=Route.query(atlas,{from,allow,known,diagonal:true,occupied:blocked,
    terrain:(at,edge,origin)=>stepCost(b,id,encode(at),encode(origin))-(edge?.costFeet??5)+5});
  const result=new Map();
  for(const [key,cost] of tree.reachable){
    const dest=key.split(',').map(Number),at=encode(dest);
    result.set(at.q+','+at.r,{at,cost,path:tree.route(dest).map(q=>encode(q.at))});
  }
  return result;
}
// An independently measured firing line must name this exact ordered pair.
// A stair's length or a visible destination is insufficient evidence.
function shot(edge){
  if(!edge?.vertical||!Number.isFinite(edge.shotFeet)||edge.shotFeet<=0||
     ![0,2,5].includes(edge.shotCover??0))return null;
  return {feet:edge.shotFeet,cover:edge.shotCover??0};
}

// Turn rights are derived only from the current host-approved owner,
// effect and turn. No phone command can issue a grant. Existing source
// resolvers remain responsible for their own costs and expiry.
const ActionEconomy=(()=>{
  function check(ok){if(!ok)throw Error('Invalid action budget.')}
  const uses=['attack','dash','disengage','hide','object'];
  const isGrant=c=>c?.action==='mystic'&&c.mode==='exp-borrowed-time';
  function issue(kind,actor,turn,allowed){
    check(['ability','spell','item'].includes(kind)&&['hero','ally'].includes(actor)&&
      Number.isSafeInteger(turn)&&turn>=0&&Array.isArray(allowed)&&allowed.length&&
      new Set(allowed).size===allowed.length&&allowed.every(k=>uses.includes(k)));
    return {kind,actor,turn,allowed:allowed.slice()};
  }
  function active(grant,actor,turn){
    return !!grant&&grant.actor===actor&&grant.turn===turn&&!grant.spent;
  }
  function permits(grant,actor,turn,use){
    return active(grant,actor,turn)&&grant.allowed.includes(use);
  }
  function spend(grant,actor,turn,use){
    check(permits(grant,actor,turn,use));
    grant.spent=true;
  }
  function counts(actor,turn,main,bonus,extra,grants){
    check(typeof main==='boolean'&&typeof bonus==='boolean'&&Number.isSafeInteger(extra)&&extra>=0);
    return {v:1,action:+main,bonus:+bonus,attacks:extra,granted:grants.filter(g=>active(g,actor,turn)).length};
  }
  // Pricing is an additional filter on the source's validated Haste options.
  // A board has no independent item grant unless the item writer issues one.
  function haste(kind,actor,turn){
    return issue(kind,actor,turn,uses);
  }
  // Supply the existing spell-world Haste reader from its own host. There
  // is no new world-state import or authority to cast it from a room screen.
  // The source still checks the paid instance, focus, timing and target.
  function spellGrant(source,s,actor){
    if(source?.id!=='haste'||s.turn.active!==actor||s.interrupt||s.pending||
      s.pendingContacts||s.pendingFall||s.review||s.turn.prompt||
      !source.constraints(s,actor)?.extra)return null;
    return haste('spell',actor,s.turnNo);
  }
  function useSpell(source,s,event){
    const grant=spellGrant(source,s,event.actor);
    spend(grant,event.actor,event.turn,event.use);
    const after=source.spend(s,event);
    check(!spellGrant(source,after,event.actor));
    return after;
  }
  function boardGrant(b,u){
    if(b.active!==u.id||u.pokerTime?.mode!=='haste'||u.pokerTime.extra!==true||u.pokerRest)return null;
    return issue('ability',u.id,b.round,['attack','dash','disengage']);
  }
  function ready(s){
    const f=s.fight,k=s.actor,b=f?.board,e=f?.effects?.[k];
    if(!f||s.pending||!f.party.includes(k)||!s.sheets[k]?.hp||s.members[k].status!=='alive')return false;
    if(b)return b.active===k&&!b.pending&&!b.result&&!b.units[k].dead&&b.units[k].hp>0;
    return f.order[f.index]===k&&!f.reaction&&!f.strikeChoice&&!f.volley&&
      !!e&&!e.frozen&&!e.lethargic&&!e.surprised&&!e.cardMenu&&!e.poker;
  }
  function fieldGrant(s){
    if(!ready(s)||s.fight.board)return null;
    const f=s.fight,e=f.effects[s.actor],g=e.extraTime;
    // Historical boolean entries retain their previous payment semantics.
    if(!e.borrowed||g?.kind!=='ability'||!active(g,s.actor,f.round))return null;
    return g;
  }
  function budget(s){
    if(!ready(s))return null;
    const f=s.fight,k=s.actor,b=f.board;
    if(b){
      const u=b.units[k];
      return counts(k,b.round,u.action,u.bonus,u.extra??0,[boardGrant(b,u)]);
    }
    const e=f.effects[k];
    return counts(k,f.round,!f.used,!f.bonus,+!!e.extra,[fieldGrant(s)]);
  }
  function project(combat,s,view){
    if(combat.active!==s.actor||view.actor!==s.actor||view.pending||view.aiming||
       view.rollPrompt||combat.reaction||!combat.end)return combat;
    const tally=budget(s);
    if(tally)combat.economy=tally;
    return combat;
  }
  // Preserve the unmodified old offer set. To price one restricted action ask
  // the real rules what is legal now, including sight, range and ammunition.
  // Do not use unrestricted casts, defensive actions or attack riders.
  function useOf(cmd){
    if(!cmd||Object.keys(cmd).length!==2||!Object.hasOwn(cmd,'key'))return null;
    if(['strike','unarmed'].includes(cmd.action)&&Number.isInteger(cmd.key))return 'attack';
    return ['dash','disengage'].includes(cmd.action)?cmd.action:null;
  }
  function restricted(s,p,B,push){
    const g=fieldGrant(s);
    if(!g)return;
    const shadow={...s,fight:{...s.fight,used:false}};
    B.options(shadow,p,(op,cmd,label,verb)=>{
      const use=useOf(cmd);
      if(op!=='battle'||verb!=='tactic'||!use||!permits(g,s.actor,s.fight.round,use))return;
      // Attack prices become variants in the shared picker. Qualify instant
      // commands explicitly so the player knows which right is spent.
      const billed=label.replace(' · Action',' · Haste action');
      push(op,{...cmd,granted:1},billed,verb);
    });
  }
  function options(s,p,B,push){
    B.options(s,p,push);
    restricted(s,p,B,push);
  }
  function advance(s,p,B,cmd,rows,start,modern,equal){
    const f=s.fight,k=s.actor,used=f.used;
    if(cmd&&Object.hasOwn(cmd,'granted')){
      const g=fieldGrant(s),e=f.effects[k],prior=e.extra;
      let found=false;
      restricted(s,p,B,(_,candidate)=>{if(equal(cmd,candidate))found=true});
      check(found);
      const {granted,...plain}=cmd;
      // Exactly one ordinary resolver call. It also owns hit pauses, damage,
      // movement, spell restrictions and any follow-up bonus eligibility.
      spend(g,k,f.round,useOf(plain));
      f.used=false;
      const outcome=B.advance(s,f,p,plain,rows,start);
      check(f.order[f.index]===k&&f.round===g.turn);
      // The native hit prompt protects a committed strike with f.used.
      // Hold that reservation across chained modifiers. A grant paid the
      // strike, so the ordinary action reopens only on final settlement.
      if(!used&&f.strikeChoice)f.strikeChoice.restoreOrdinary=true;
      else f.used=used;
      if(prior===undefined)delete e.extra;else e.extra=prior;
      delete e.extraTime;
      return outcome;
    }
    const reserved=f.strikeChoice?.restoreOrdinary===true;
    const outcome=B.advance(s,f,p,cmd,rows,start);
    if(reserved&&!f.strikeChoice)f.used=false;
    if(modern&&isGrant(cmd)){
      const who=cmd.key,e=f.effects[who],index=f.order.indexOf(who);
      check(e?.borrowed&&index>=0&&f.party.includes(who));
      // An ally earlier in initiative receives this on their next turn.
      // The existing end-of-turn hook clears it, spent or not.
      e.extraTime=haste('ability',who,f.round+Number(index<f.index));
      if(who===k)f.used=used;
    }
    return outcome;
  }
  // The original board and room readers bypass the field projection.
  // Bind the extra display to their existing public end-turn offer.
  function otherTurn(s,view,choices){
    const f=s.fight;
    if(!f||f.field||view.paused||view.outcome||view.pending||view.actor!==s.actor)return null;
    const active=f.board?f.board.active:f.order[f.index];
    const ends=choices.filter(c=>c.verb==='tactic'&&(f.board?
      c.op==='board'&&c.key?.kind==='act'&&c.key.aim?.action==='end':
      c.op==='battle'&&c.key?.action==='end'));
    if(ends.length!==1)return null;
    const end=ends[0].id;
    const {economy}=project({active,end},s,view);
    return economy?{actor:active,end,economy}:null;
  }
  return Object.freeze({otherTurn,issue,active,permits,spend,counts,haste,spellGrant,useSpell,boardGrant,budget,project,isGrant,options,advance});
})();
module.exports={ActionEconomy,context,event,paths,group,profile,field,roster,shot};
