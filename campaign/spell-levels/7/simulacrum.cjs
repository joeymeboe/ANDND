'use strict';
// PHB 276. Duplicate a reviewed unequipped statistics template. Never
// duplicate the player's sheet, possessions, identity, campaign access
// or discovery history. The replica's slot counts only decrease.
const R=require('../../dm-spell-replicas.cjs');
const {check,valid,n,equal,subject,identity,history,key,distance,choice,copy:id}=R;
function previous(s,actor,origin){
  return history(s).filter(t=>t.spell===id&&t.until===null&&t.caster===actor&&t.casterOrigin===origin);
}
function snapshot(s,k){
  const p=s.casters[k];
  if(!p)return {};
  check(p.actor===k&&!p.grants.some(g=>g.itemInstance||g.staffInstance||g.award));
  const slots={};
  for(const [pool,t] of Object.entries(p.pools)){
    if(t.spell)continue;
    check((pool==='pact'||pool==='slot-'+t.rank)&&n(t.rank)&&t.rank>=1&&t.rank<=7&&
      n(t.remaining)&&t.remaining>=0&&t.remaining<=t.max);
    slots[pool]={rank:t.rank,remaining:t.remaining};
  }
  return slots;
}
function inspect(s,q,a,scene,frame){
  const {r,...d}=R.inspect(s,q,a,scene),[k]=q.targets,u=subject(s,k);
  check(k===a.subject&&a.sourceOrigin===identity(s,k)&&!u.dead&&u.hp>0&&u.hp===u.maxHp&&
    u.place===a.place&&key(frame.positions[1])===key(u.position)&&u.kind!=='object'&&
    ['beast','humanoid'].includes(u.type)&&!u.replica&&(u.width??1)===1&&a.appearanceVerified===true);
  check(r.source==='reviewed-sheet'&&r.from===a.sourceOrigin&&r.type===u.type&&r.hp===u.maxHp&&
    r.species===u.species&&r.speed===u.speed&&r.ac===u.unarmoredAC&&r.hp>=2&&
    r.unequipped===true&&r.level===(s.casters[k]?.level??null)&&r.initiative===u.initiativeMod);
  const shape=choice(s.replicaBook.blanks,a.blank);
  check(shape.ready===true&&shape.place===a.place&&key(shape.position)===key(a.position)&&
    shape.lifeSized===true&&['snow','ice'].includes(shape.material)&&shape.sampleFrom===a.sourceOrigin&&
    shape.sampleInside===true&&shape.owner===q.actor&&shape.verified===true);
  check(Array.isArray(a.friends)&&new Set(a.friends).size===a.friends.length);
  const friends=a.friends.map(x=>{
    check(scene.known(q.actor,x)&&x!==q.actor);
    return identity(s,x);
  });
  const old=previous(s,q.actor,a.casterOrigin);
  check(equal(a.replacing,old.map(t=>t.instance))&&(!old.length||a.cleanupApproved===true));
  for(const t of old){
    const member=R.physical(s,t);
    check(!member.items?.length&&!s.effects.some(v=>v.target===t.member||v.caster===t.member));
  }
  if(s.pending){
    const receipt=s.replicaInterval,start=s.pending.local?.startedAt;
    check(n(start)&&s.clock+s.pending.remaining===start+43200&&receipt?.verified===true&&
      receipt.stamp===s.sceneStamp&&receipt.revision===s.revision&&receipt.token===a.token&&
      receipt.sourceOrigin===a.sourceOrigin&&receipt.casterOrigin===a.casterOrigin&&
      receipt.from===start&&receipt.through===start+43200&&receipt.place===a.place&&
      n(receipt.maxFeet)&&receipt.maxFeet>=0&&receipt.maxFeet<=5);
  }
  snapshot(s,k);
  const hp=Math.floor(r.hp/2);
  Object.assign(d.unit,{hp,maxHp:hp,turnWith:q.actor,appearanceOf:a.sourceOrigin});
  return {...d,k,source:a.sourceOrigin,level:r.level,blank:a.blank,friends:[a.casterOrigin,...friends]};
}
function apply(s,c,d){
  for(const t of previous(s,c.actor,d.casterOrigin))R.retire(s,t,'replaced');
  // Self-copies use the slot balance after this casting has been paid.
  const slots=snapshot(s,d.k);
  R.create(s,c,d,{source:d.source,level:d.level,friends:d.friends,slots,
    canLearn:false,canAdvance:false,canRecoverSlots:false});
  const shape=s.replicaBook.blanks[d.blank];
  shape.ready=false;shape.instance=c.instance;
  delete s.replicaInterval;
}
function repair(s,e){
  const {out,row,unit}=R.stage(s,e,id),actor=subject(s,e.actor);
  const lab=choice(out.replicaBook.laboratories,e.lab),t=choice(lab.supplies,e.batch);
  check(e.kind==='repair'&&e.authorized===true&&lab.verified===true&&lab.alchemical===true&&
    lab.place===unit.place&&actor.place===unit.place&&e.present===true&&
    distance(actor.position,unit.position)<=5&&R.Conditions.traits(s,e.actor).canAct&&
    unit.hp>0&&!unit.dead&&!row.suppressed&&n(e.hp)&&e.hp>0&&unit.hp+e.hp<=unit.maxHp&&
    t.owner===e.actor&&t.verified===true&&t.type==='rare-herbs-minerals'&&n(t.copper)&&
    n(e.hp*10000)&&t.copper>=e.hp*10000);
  t.copper-=e.hp*10000;
  unit.hp+=e.hp;
  out.lastRepair={instance:row.instance,hp:e.hp,copper:e.hp*10000};
  return out;
}
// A completed, independently authorized use of this exact replica's slot.
// Never project a selectable cast, a new class grant, or a fresh rest pool.
function debit(s,e){
  const {out,row,unit}=R.stage(s,e,id);
  const t=choice(row.slots,e.pool);
  check(e.kind==='spent-slot'&&e.useVerified===true&&e.paidBy===row.origin&&
    valid(e.receipt)&&t.rank===e.rank&&t.remaining>0&&unit.hp>0&&!unit.dead&&!row.suppressed);
  const seen=row.spent??=[];
  check(!seen.includes(e.receipt));
  seen.push(e.receipt);t.remaining--;
  return out;
}
module.exports=Object.freeze({...R.ceremony({id,level:7,casting:[12,'hour'],range:['point','touch',null],
  target:{kind:'creature',range:5,sight:false},duration:['permanent',null,null],
  material:'ruby-powder',copper:150000,consume:true,inspect,apply}),repair,debit,
  command:(s,e)=>R.command(s,e,id),end:(s,e)=>R.end(s,e,id)});
