'use strict';
const {isDeepStrictEqual:eq}=require('node:util');
const {Characters:C,DMRules:R}=require('./game-runtime.cjs');
const T=require('./dm-house-crossings43.cjs');
const {tag,canSee}=require('./dm-house-events43.cjs');

// Only physical operations with shared success. Search, self-only clues,
// conversation, forced saves and unclassified actions keep their actor.
function scope(x,c){
 if(c.verb!=='check')return;
 if(c.op==='interact'&&/^(cabinet-check|unlock[0-4])$/.test(c.key)){
   const a=x.rules.actions[c.key];
   if(a?.op==='check'&&a.skill==='Thieves'&&a.who==='present'&&a.once==='actor'&&
       !a.person&&!a.on&&!a.minutes&&a.grant)return 'tool';
 }
 if(c.op==='gate'){
   const g=x.rules.gates[x.inventory.endpoints[c.key].route];
   if(g.mode==='lock'&&g.skill==='Thieves'&&c.mode==='pick')return 'tool';
   if(g.mode==='slab'&&g.skill==='Athletics'&&c.mode==='force')return 'slab';
 }
}
function score(s,k,type){
 const m=s.members[k],a=s.sheets[k];
 // Never move a reserved resource to another performer, or speculate about
 // optional dice. These checks stay in the ordinary single-actor flow.
 if(!a.hp||m.status!=='alive'||m.fallen||m.emerged||!canSee(s,k)||m.bound||
    m.barbsUntil>s.clock||m.useInspiration||m.classBoost||m.nextBlackjack||m.tidesReady||m.bardUse||
    s.checkAids?.some(row=>row.target===k))return;
 const actor=R.fromCharacter(C,a);
 const effective=m.strain?{...actor,scores:{...actor.scores,str:Math.max(1,a.scores.str-m.strain)}}:actor;
 // Preview requires a DC. The constant has no bearing on modifier or mode.
 const q=type==='tool'?{kind:'ability',ability:'dex',tool:'thieves'}:
   {kind:'skill',ability:'str',skill:'Athletics',advantage:Number(m.equipment.crowbar>0)};
 const p=R.preview(effective,{...q,dc:10,effects:m.exhaustion?{exhaustion:m.exhaustion}:{}});
 if(!p.autoFail&&p.dice&&!p.costs.length)return {bonus:p.modifier,mode:p.mode};
}
function rank(first,second){
 const order={normal:0,advantage:1,disadvantage:-1};
 return Math.sign(second.bonus-first.bonus||order[second.mode]-order[first.mode]);
}
function pairs(s,x,list,options,settling=false){
 const k=s.actor,w=T.other(k);
 if(s.pending||s.fight||s.ending||s.withdrawn||s.world.returning||s.world.rider||
    s.members[k].place!==s.members[w].place||Object.values(s.doors).some(d=>d.lever)||
    !list.some(c=>c.op==='switch'&&c.key===w))return [];
 const checks=list.filter(c=>scope(x,c));
 if(!checks.length)return [];
 const other=options({...s,actor:w},settling),out=[];
 for(const entry of checks){
   const {id,...c}=entry;
   if(!other.some(v=>eq(v,c)))continue;
   const type=scope(x,c),first=score(s,k,type),second=score(s,w,type);
   if(!first||!second)continue;
   const label=c.label+' · '+s.sheets[w].name+' (companion)';
   out.push({id,action:{...c,label,roller:w},display:{first,second,rank:rank(first,second),
      choice:tag(['roller',id??null,w])}});
 }
 return out;
}
module.exports={pairs,rank,score};
