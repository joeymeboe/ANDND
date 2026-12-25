'use strict';
// GGR p. 47. Persist only a private approved memory reference. No player
// speech, unrestricted mind access, location reveal or archive query.
const {ceremony,check,valid,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const id='encode-thoughts',seconds=28800;
function active(s,t){return t?.spell===id&&Conditions.inTime(s,t)&&!t.suppressed}
function held(s,actor,instance){
  const rows=Object.values(s.strands??{}).filter(t=>t.instance===instance&&active(s,t)&&t.holder===actor);
  check(rows.length===1&&valid(rows[0].packet));
  return rows[0];
}
// GGR 47. A paid Detect Thoughts cast can read a held strand. The
// physical writer owns transfer. Approval binds exactly one private packet.
function readStrand(s,q,o){
  const t=held(s,q.actor,o.strand?.instance);
  check(valid(t.caster)&&s.strands[t.caster]===t&&q.id==='detect-thoughts'&&
    !q.targets.length&&o.subject===undefined&&o.observation===undefined&&
    t.at===undefined&&t.place===undefined&&Number.isSafeInteger(t.instance)&&
    require('node:util').isDeepStrictEqual(o.strand,{v:1,reader:q.actor,owner:t.caster,
      instance:t.instance,packet:t.packet,reviewed:true,touch:true,permitted:true}));
  return {mode:'strand',source:t.instance,packet:t.packet};
}
function inspect(s,q,o,scene){
  check(q.mode==='cantrip'&&q.rank===0&&o.approved===true);
  if(o.kind==='read'){
    const t=held(s,q.actor,o.instance);
    return {kind:o.kind,packet:t.packet,source:t.instance};
  }
  const m=s.thoughtAccess?.[q.actor],p=o.point,u=subject(s,q.actor);
  check(o.kind==='write'&&m?.actor===q.actor&&m.verified===true&&m.token===o.token&&m.stamp===o.stamp&&
    m.revision===o.revision&&valid(m.packet)&&['memory','message','idea'].includes(m.kind));
  if(m.from!==q.actor){
    subject(s,m.from);
    check(m.read===true&&s.effects.some(e=>e.instance===m.instance&&e.caster===q.actor&&e.target===m.from&&
      e.concentration&&!e.suppressed&&Conditions.inTime(s,e)&&['modify-memory','detect-thoughts'].includes(e.spell)));
  }
  check(o.vacant===true&&p&&[p.q,p.r,p.z].every(Number.isSafeInteger)&&distance(u.position,p)<=5&&
    scene.cells.some(c=>distance(c,p)===0)&&scene.knownPoint(q.actor,p)&&scene.ray(u.position,p).clear&&
    !scene.entities.some(v=>distance(v.position,p)===0)&&!Object.values(s.strands??{}).some(t=>
      active(s,t)&&!t.holder&&t.place===o.place&&distance(t.at,p)===0));
  return {kind:o.kind,packet:m.packet,place:o.place,at:{q:p.q,r:p.r,z:p.z}};
}
function apply(s,c,d){
  const k=c.actor;
  if(s.strands)delete s.strands[k];
  if(d.kind==='write'){
    (s.strands??={})[k]={spell:id,caster:k,instance:c.instance,place:d.place,at:d.at,packet:d.packet,
      size:'tiny',weight:0,start:s.clock,until:s.clock+seconds};
    delete s.thoughtAccess[k];
  }else{
    (s.thoughtReceipts??={})[k]={instance:c.instance,source:d.source,packet:d.packet};
  }
}
// The physical object writer supplies a reviewed pickup or set-down and
// owns accessibility, free hands and floor clearance. Never move a strand
// with its caster by default.
function transfer(s,e){
  sync(s,e);
  const t=s.strands?.[e.caster],u=subject(s,e.actor);
  check(active(s,t)&&t.caster===e.caster&&e.reviewed===true&&e.instance===t.instance&&e.touch===true);
  const out=structuredClone(s),r=out.strands[e.caster];out.revision++;
  if(e.kind==='hold'){
    check(!t.holder&&t.place===u.place&&distance(u.position,t.at)<=5&&e.freeHand===true);
    r.holder=e.actor;delete r.place;delete r.at;
  }else{
    check(e.kind==='put'&&t.holder===e.actor&&e.vacant===true&&e.at&&
      s.places[u.place]?.authorized===true&&s.places[u.place].cells.some(c=>distance(c,e.at)===0)&&
      distance(u.position,e.at)<=5);
    r.at=structuredClone(e.at);r.place=u.place;delete r.holder;
  }
  return out;
}
module.exports=Object.freeze({...ceremony({id,level:0,casting:[1,'action'],components:'S',
  range:['point','self',null],target:{kind:'self',range:0},duration:['timed','hour',8],
  seconds,inspect,apply}),transfer,readStrand});
