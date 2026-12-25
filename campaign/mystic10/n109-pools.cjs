'use strict';
const {check,integer}=require('../rules-expansion/record.cjs');
// UA Mystic 2017 p.3. The caller validates the learned tier FIRST. A
// discipline's printed cost is separate from a specifically authorized
// grant. Never infer a discount or waiver from a zero balance.
const limits=[[4,2],[6,2],[14,3],[17,3],[27,5]];
const levelCap=a=>a.subclass==='clairvoyant'?3:limits.length;
function checkTier(level,cost){
  check(integer(level,1,limits.length));
  const [max,limit]=limits[level-1];
  check(integer(cost,0,limit));
  return max;
}
function price(level,before,cost,actor){
  const max=checkTier(level,cost)*(actor?.triplePsi===true?3:1);
  check(integer(before,0,max)&&before>=cost);
  return {level,before,after:before-cost,amount:cost};
}
function report(E,rows,k,payment){
  if(payment.amount)E.effect(rows,'mystic.spend',k,[k],payment.amount+' psi spent · '+payment.after+' remaining.',
    {actor:k,...payment});
}
function rest(prior,next,long){
  check(prior.cls==='mystic'&&next.cls==='mystic'&&prior.id===next.id&&prior.level===next.level);
  const {level,before}=price(prior.level,prior.resources.psi,0,prior);
  check(next.resources.psi===(long?limits[level-1][0]*(prior.triplePsi?3:1):before));
  return next.resources.psi-before;
}
function advance(C,E,s,k,prior,rows){
  const next=s.sheets[k],old=C.profile(prior).mystic,now=C.profile(next).mystic;
  check(next.subclass===prior.subclass&&next.level===prior.level+1&&next.level<=levelCap(next)&&
    next.resources.psi-(next.psiDebt||0)-prior.resources.psi+(prior.psiDebt||0)===now.maxPsi-old.maxPsi);
  const gone=old.learning.disciplines.filter(id=>!now.learning.disciplines.includes(id));
  check(gone.length<=1);
  if(!gone.length)return;
  const id=gone[0],m=s.members[k],lostFocus=m.psychicFocus===id;
  if(lostFocus)delete m.psychicFocus;
  // The native validator requires an active ward's source to be learned.
  // End only this caster's unsupported pool. Other seats retain their grants.
  if(id==='mantle-of-joy'&&s.psiAuras?.some(r=>r.caster===k))require('../session-senses43.cjs').endFocus(s,k);
  const wards={'exp-mantle-of-pride':'exp-exaltation','mantle-of-joy':'soothing-presence','mastery-of-ice':'frozen-sanctuary'};
  if(s.buffs&&wards[id]){
    s.buffs=s.buffs.filter(v=>v.caster!==k||v.spell!==wards[id]);
    if(!s.buffs.length)delete s.buffs;
  }
  E.effect(rows,'mystic.replaced',k,[k],'Discipline replaced.'+(lostFocus?' Psychic Focus ends.':''),
    {actor:k,removed:id,lostFocus});
}
module.exports={levelCap,checkTier,price,report,rest,advance};
