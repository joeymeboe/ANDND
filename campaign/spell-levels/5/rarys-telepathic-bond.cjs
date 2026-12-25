'use strict';
// PHB 270. Treat each willing participant as a separate live link.
// No caster membership or common spoken language is implicit.
const {mental,link,stage,approved,H,C,K,check,integer,living,plane}=require('../../dm-spell-minds.cjs');
const id='rarys-telepathic-bond',seconds=3600;
function inspect(s,q,a){
  const source=plane(s,q.actor),ids=[];
  for(const k of q.targets){
    const u=living(s,k),n=u.scores?.int;
    check(u.willing===true&&integer(n)&&n>0&&plane(s,k)===source);
    if(n>2)ids.push(k);
  }
  return {ids};
}
function apply(s,c,d){
  for(const k of d.ids)link(s,c,k,seconds);
}
function send(s,e,lookup){
  const out=stage(s,e),r=H.live(s,id,e.actor),peer=H.live(s,id,e.target);
  check(e.kind==='send'&&e.actor!==e.target&&r&&peer&&r.instance===e.instance&&r.instance===peer.instance&&
    r.caster===e.caster&&r.caster===peer.caster&&plane(s,e.actor)===plane(s,e.target)&&
    C.traits(s,e.actor).canReply!==false&&e.aware===true);
  const msg=approved(s,e,lookup,id);
  check(!r.used?.includes(e.key));
  (out.effects[s.effects.indexOf(r)].used??=[]).push(e.key);
  K.remember(out,e.target,msg.words);
  return out;
}
module.exports=Object.freeze({...mental({id,target:{kind:'creature',range:30,sight:false,max:8},
  components:'VSM',material:'paired-eggshells',duration:['timed','hour',1],seconds,inspect,apply}),send});
