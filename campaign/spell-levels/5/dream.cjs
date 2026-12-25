'use strict';
// PHB 236. Only the messenger is a measured local target. Contact, sleep
// receipts and remembered lines stay private. A nightmare can outlast trance.
const {mental,link,stage,approved,wisdom,pain,H,C,K,living,plane,integer,check,stamp,series}=
  require('../../dm-spell-minds.cjs');
const id='dream',seconds=8*3600;
function sample(s,k,target,key){
  if(key===null)return false;
  const item=s.casters[k].components.items.find(x=>x.id===key);
  check(stamp(key)&&item?.type==='body-sample'&&item.owner===k&&item.subject===target&&
    item.approved===true&&integer(item.quantity)&&item.quantity>0);
  return true;
}
function inspect(s,q,a){
  const [k]=q.targets,m=living(s,k),u=living(s,a.sleeper);
  check(a.sleeper!==k&&a.familiar===true&&a.contactApproved===true&&
    s.units[q.actor].familiar?.includes(a.sleeper)&&plane(s,q.actor)===plane(s,a.sleeper)&&
    u.sleeps===true&&typeof u.asleep==='boolean'&&typeof a.monster==='boolean'&&
    (k===q.actor||m.willing===true&&a.touch===true)&&!s.dreamSleeps?.[a.sleeper]&&
    !s.effects.some(r=>r.spell===id&&r.sleeper===a.sleeper&&C.inTime(s,r)));
  if(a.monster){
    check(integer(u.saves?.wis));
    sample(s,q.actor,a.sleeper,a.sample);
  }else check(a.sample===null);
  if(u.asleep)check(stamp(u.sleepId));
  return {sleeper:a.sleeper,monster:a.monster,sample:a.sample,asleep:u.asleep,
    sleepId:u.asleep?u.sleepId:null};
}
function enter(s,r){
  const k=r.sleeper,u=living(s,k);
  check(r.waiting===true&&u.sleeps===true&&u.asleep===true&&stamp(u.sleepId)&&
    plane(s,r.target)===plane(s,k)&&!s.dreamSleeps?.[k]);
  r.waiting=false;
  (s.dreamSleeps??={})[k]={messenger:r.target,caster:r.caster,instance:r.instance,
    sleep:u.sleepId,lines:[],nightmare:false};
}
function apply(s,c,d){
  const row=link(s,c,c.targets[0],seconds);
  Object.assign(row,{sleeper:d.sleeper,monster:d.monster,dc:d.dc,sample:d.sample,waiting:true,used:[]});
  if(d.asleep)enter(s,row);
}
function restrictions(s,k){
  const r=H.live(s,id,k);
  return r?{actions:false,move:false,aware:true,waiting:r.waiting}:null;
}
function trance(s,e){
  const {out,row}=H.stage(s,id,e);
  check(!s.focusSave&&row.sleeper===e.target);
  if(e.kind==='leave')H.remove(out,row);
  else {
    check(e.kind==='asleep'&&e.sleep===s.units[e.target].sleepId);
    enter(out,row);
  }
  return out;
}
function exchange(s,e,lookup,scene,draw){
  const {out,row}=H.stage(s,id,e,e.messenger);
  const k=row.sleeper,h=out.dreamSleeps?.[k],u=living(s,k);
  const reply=e.actor===k;
  check(!s.focusSave&&!row.waiting&&u.asleep===true&&u.sleepId===h?.sleep&&e.sleep===h.sleep&&
    h.instance===row.instance&&plane(s,k)===plane(s,row.target)&&
    (reply?e.target===row.target:e.actor===row.target&&e.target===k)&&
    !row.used.includes(e.key)&&!row.delivered&&C.traits(s,e.actor).canReply!==false);
  const t=approved(s,e,lookup,id),words=K.text(t.words);
  row.used.push(e.key);
  if(row.monster){
    check(!reply&&e.kind==='nightmare'&&words.split(/\s+/u).length<=10&&scene.revision===s.revision);
    const rolls=[],disadvantage=sample(s,row.caster,k,row.sample);
    const save=wisdom(out,scene,k,row.dc,series(rolls,draw),{disadvantage});
    out.lastMind={id:k,instance:row.instance,save,rolls};
    row.delivered=true;h.nightmare=!save.passes;
  }else{
    if(e.kind==='say')check(living(s,e.actor).languages?.includes(t.language)&&
      K.understands(s,e.target,t.language,e.actor));
    else check(e.kind==='shape'&&!reply&&t.imageApproved===true);
  }
  if(reply)K.remember(out,row.target,words);
  else h.lines.push(words);
  return out;
}
function blocksRest(s,k,sleep){
  const h=s.dreamSleeps?.[k];
  return !!(h&&h.sleep===sleep&&h.nightmare);
}
function wake(s,e,scene,draw){
  const out=stage(s,e),k=e.actor,h=out.dreamSleeps?.[k];
  check(e.kind==='wake'&&h&&e.sleep===h.sleep&&e.instance===h.instance&&
    e.caster===h.caster&&e.messenger===h.messenger&&living(s,k).asleep===false);
  out.effects=out.effects.filter(r=>r.spell!==id||r.instance!==e.instance||r.sleeper!==k);
  for(const line of h.lines)K.remember(out,k,line);
  out.lastDream={target:k,instance:h.instance,sleep:h.sleep,denyBenefits:h.nightmare};
  delete out.dreamSleeps[k];
  if(h.nightmare)pain(out,k,e.instance,scene,draw,6,3);
  return out;
}
module.exports=Object.freeze({...mental({id,target:{kind:'creature',range:5,sight:false},
  range:['special','special',null],components:'VSM',material:'dream-sand-ink-quill',
  minutes:true,duration:['timed','hour',8],seconds,inspect,apply}),restrictions,trance,exchange,wake,blocksRest});
