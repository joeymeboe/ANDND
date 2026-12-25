'use strict';
// UA Mystic p.17, Mantle of Joy. One named effect per recipient even if
// two casters maintain it. The House owns the absolute deadline.
const {check}=require('../rules-expansion/record.cjs');
const id='comforting-aura',discipline='mantle-of-joy',cost=2;
const source=(s,k)=>s.members[k]?.status==='alive'&&s.sheets[k]?.hp>0&&!s.sheets[k].dead&&
  !s.fight?.effects?.[k]?.frozen;
function active(s,r){return r.id===id&&r.until>s.clock&&source(s,r.caster)}
function expire(s,E,rows){
  if(!s.psiAuras)return;
  const live=[];
  for(const r of s.psiAuras){
    if(active(s,r))live.push(r);
    else if(r.until<=s.clock)E.effect(rows,'mystic.aura-expired',r.caster,[r.caster],
      'Comforting Aura ends.',{at:r.until});
  }
  if(live.length)s.psiAuras=live;else delete s.psiAuras;
}
function bonus(s,k,die){
  return !s.fight?.board&&s.psiAuras?.some(r=>active(s,r)&&r.targets.includes(k))?die(s,4):0;
}
function death(s,k,n,E,rows,raw=n){
  const extra=bonus(s,k,E.die);
  if(extra)E.effect(rows,'mystic.aura-save',k,[k],'Comforting Aura · +'+extra+' to death save.',{raw,extra});
  return n!==1&&n+extra>=10;
}
function list(C,s,k,ids,visible,prior,emit){
  const a=s.sheets[k];
  if(a?.cls!=='mystic'||!source(s,k)||(a.resources.psi<cost&&!require('./n134-omens.cjs').turns(s,k))||!C.profile(a).mystic.learning.disciplines.includes(discipline))return;
  const allowed=ids.filter(t=>source(s,t)&&!s.members[t].fallen&&!s.members[t].emerged&&visible(t));
  const groups=allowed.map(t=>[t]);
  if(allowed.length===2)groups.push(allowed);
  for(const targets of groups){
    const target=targets.length===2?'both':targets[0];
    const label='Comforting Aura · '+(target==='both'?'Both':s.sheets[target].name)+
      ' · +1d4 saves · 1 min concentration · Bonus action · 2 psi'+(prior?' · Ends '+prior.replaceAll('-',' '):'');
    emit({target,targets,label,replacing:prior});
  }
}
// A field holder can activate a companion's stored spell without
// learning it. Bind the old effect as well as the new action. A same-name
// recast on a different target or clock must get its own confirmation.
function current(s,k){
  return s.psiAuras?.find(r=>r.caster===k&&active(s,r))||
    s.checkAids?.find(r=>r.caster===k&&r.until>s.clock)||
    s.senses?.find(r=>r.caster===k&&r.until>s.clock)||
    s.concentrations?.find(r=>r.caster===k&&r.left>0);
}
const name=r=>r?.spell??r?.id??null;
function notice(E,rows,k,old,next){
  if(!old)return;
  const from=name(old);
  E.effect(rows,'mystic.concentration-replaced',k,[k],
    'Concentration · '+from.replaceAll('-',' ')+' ends. '+next.replaceAll('-',' ')+' begins.',
    {actor:k,from,to:next});
}
function fieldOffers(E,s,send){
  const k=s.actor,old=current(s,k);
  if(!old)return send;
  const prior=name(old),stamp=E.tag([k,s.clock,old]);
  return (op,key,label,verb,handler)=>{
    const stored=prior===id&&handler?.payment?.holder===k&&
      (key.id==='resistance'||key.id==='detect-magic'&&key.method==='card');
    if(key.id!==id&&!stored)return send(op,key,label,verb,handler);
    if(stored)label=label.replace('Ends current concentration','Ends Comforting Aura');
    // Only the ordinary choice and an opaque stamp leave the writer.
    // Keep the original spell key, reagent checks and payment closure.
    send(op,{...key,concentrationKey:stamp},label,verb,{...handler,after(rows){
      const next=current(s,k);
      check(next!==old&&name(next)===key.id);
      notice(E,rows,k,old,key.id);
    }});
  };
}
function start(s,k,targets,rows,E){
  const old=s.fight&&current(s,k);
  require('../session-senses43.cjs').endFocus(s,k);
  const until=s.clock+60;
  (s.psiAuras??=[]).push({id,caster:k,targets:[...targets],until});
  if(old)notice(E,rows,k,old,id);
  E.effect(rows,'mystic.aura',k,[...new Set([k,...targets])],'Comforting Aura · +1d4 on saves.',{caster:k,targets,until});
}
function collect(C,E,s,adjacent,emit){
  const k=s.actor,f=s.fight;
  if(f?.bonus||f?.board||s.pending||s.restChoices)return;
  const sight=require('../creature-sight.cjs'),live=sight.enabled();
  if(!(live?sight.canObserve(s,k):E.canSee(s,k)))return;
  const prior=name(current(s,k));
  const visible=t=>t===k||s.members[t].place===s.members[k].place&&adjacent(s,k,t)&&
    (live?sight.partyVisible(s,k,t):!s.concentrations?.some(r=>r.spell==='invisibility'&&r.targets.includes(t)));
  list(C,s,k,f?.party??['hero','ally'],visible,prior,({target,targets,label,replacing})=>{
    emit(target,label,replacing,rows=>{
      check(s.actor===k);
      start(s,k,targets,rows,E);
    });
  });
}
module.exports={id,cost,discipline,fieldOffers,active,expire,bonus,death,list,start,collect};
