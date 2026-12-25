'use strict';
// XGE p. 151. The host certifies consent, age, service, custody and the
// uninterrupted distance interval. A quote never confers any of them.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,valid,subject,ceremony}=require('../../dm-spell-ceremony.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {measured}=require('../../spell-world/relocation.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const id='ceremony',day=86400;
const alignments=['LG','NG','CG','LN','N','CN','LE','NE','CE'];
const modes=['atonement','bless-water','coming-of-age','dedication','funeral-rite','wedding'];
function history(s){
  const h=s.rites;
  check(h?.complete===true&&Array.isArray(h.records));
  return h.records;
}
function subjectKey(s,k){
  const x=subject(s,k).riteIdentity;
  check(valid(x)&&Object.values(s.units).filter(u=>u.riteIdentity===x).length===1);
  return x;
}
function last(s,rite,identity){
  return history(s).findLast(r=>r.rite===rite&&r.people.includes(identity));
}
function active(s,rite,k){
  const r=last(s,rite,subjectKey(s,k));
  return r&&r.start<=s.clock&&s.clock<r.until?r:null;
}
function near(s,q,a,seconds){
  if(!s.pending)return;
  const start=s.pending.local?.startedAt,t=s.riteInterval;
  // The host supplies this verified interval on the final leg. The review
  // also runs against the preceding state before accepting the paid result.
  check(Number.isSafeInteger(start)&&t?.verified===true&&t.actor===q.actor&&t.token===a.token&&
    t.stamp===s.sceneStamp&&t.revision===s.revision&&t.place===a.place&&t.from===start&&
    t.through===start+seconds&&s.clock+s.pending.remaining===t.through&&
    equal(t.people,a.people)&&Number.isSafeInteger(t.maxFeet)&&t.maxFeet>=0&&t.maxFeet<=10);
}
function inspect(s,q,a,scene,frame){
  const {rite,place}=a,caster=subject(s,q.actor),targets=q.targets;
  check(modes.includes(rite)&&targets.length===(rite==='wedding'?2:1)&&a.touch===true&&
    a.approved===true&&equal(targets,a.subjects)&&key(frame.positions[0])===key(caster.position)&&
    Number.isSafeInteger(s.clock+7*day+4200));
  const people=targets.map(k=>subjectKey(s,k));
  check(equal(a.people,people));
  history(s);
  near(s,q,a,q.mode==='ritual'?4200:3600);
  const data={rite,people,targets:targets.slice()};
  for(const [i,k] of targets.entries()){
    const u=subject(s,k),object=u.kind==='object';
    check(u.place===place&&scene.entities.find(t=>t.id===k)?.kind===(u.kind??'creature')&&
      key(frame.positions[i+1])===key(u.position)&&distance(caster.position,u.position)<=5);
    const prior=last(s,rite,people[i]);
    if(rite==='bless-water'){
      check(object&&u.container==='vial'&&u.contents==='water'&&u.quantity===1&&
        u.custodyVerified===true&&!u.destroyed);
      continue;
    }
    if(rite==='funeral-rite'){
      check(u.dead===true&&u.corpse===true&&u.intactIdentity===true);
      continue;
    }
    check(!object&&!u.dead);
    if(rite==='atonement'){
      check(u.willing===true&&alignments.includes(u.alignment)&&alignments.includes(u.originalAlignment)&&
        u.originalAlignment!==u.alignment&&a.alignmentConfirmed===true&&
        Number.isSafeInteger(caster.insight)&&a.insightReviewed===true);
      Object.assign(data,{mod:caster.insight,restore:u.originalAlignment,was:u.alignment,
        modifiers:a.insightModifiers??{}});
      continue;
    }
    check(u.type==='humanoid');
    if(rite==='coming-of-age')check(u.youngAdult===true&&!prior);
    else if(rite==='dedication'){
      check(valid(caster.deity)&&u.serviceRequested===caster.deity&&!prior);
      data.deity=caster.deity;
    }else{
      check(rite==='wedding'&&u.adult===true&&u.willing===true&&u.consentsTo===people[1-i]);
      const receipt=u.widowhood;
      if(prior)check(receipt?.verified===true&&receipt.afterInstance===prior.instance&&
        receipt.partner===prior.people.find(p=>p!==people[i]));
    }
  }
  return data;
}
function apply(s,c,d,draw){
  const {rite,people,targets}=d,u=s.units[targets[0]];
  const days=rite==='coming-of-age'||rite==='dedication'?1:
    rite==='wedding'||rite==='funeral-rite'?7:0;
  const row={rite,people,instance:c.instance,start:s.clock,until:s.clock+day*days};
  if(rite==='atonement'){
    const {advantage,disadvantage,fearInSight,guidance}=d.modifiers;
    const roll=abilityCheck(s,c.actor,{ability:'wis',dc:20,mod:d.mod,advantage,
      disadvantage,fearInSight,guidance},draw);
    if(roll.passes)u.alignment=d.restore;
    s.last.events=[{rite,roll}];
  }else if(rite==='bless-water')u.contents='holy-water';
  history(s).push(row);
  delete s.riteInterval;
}
// Supply the optional d4 to the host's existing roll, once for that roll.
// Daily duration is independent of the permanent once-per-person history.
function bonus(s,k,kind,chosen){
  check(['check','save'].includes(kind)&&typeof chosen==='boolean');
  if(!chosen)return [];
  check(active(s,kind==='check'?'coming-of-age':'dedication',k));
  return [4];
}
function ac(s,k){
  const row=active(s,'wedding',k);
  if(!row)return 0;
  const u=subject(s,k),peer=row.people.find(t=>t!==u.riteIdentity);
  const entry=Object.entries(s.units).find(([,t])=>t.riteIdentity===peer);
  if(!entry)return 0;
  const [p,v]=entry;
  if(u.dead||v.dead||u.place!==v.place||active(s,'wedding',p)!==row)return 0;
  return distance(measured(s,u.place,u.position),measured(s,v.place,v.position))<=30?2:0;
}
// Ordinary creation of undead only. Wish is outside this reader's ceiling.
function blocksUndead(s,k){
  const u=subject(s,k);
  return u.dead===true&&u.corpse===true&&!!active(s,'funeral-rite',k);
}
module.exports=Object.freeze({...ceremony({id,level:1,casting:[1,'hour'],range:['point','touch',null],
  target:{kind:'either',range:5,sight:false,max:2},material:'powdered-silver',copper:2500,
  consume:true,inspect,apply}),bonus,ac,blocksUndead});
