'use strict';
const h=require('../../../campaign/spell-levels/7/resurrection.cjs');
const {site,commit,assert,cold,sha,view,point}=require('../../dm-spell-ceremony.cjs');
const f=site(h,'hero',7),{s,q,a,actor}=f;
const year=365*86400,target='guardian',u=s.units[target];
q.targets=[target];s.clock=year-3600;
Object.assign(u,{hp:0,dead:true,diedAt:0,deathId:'sample',position:point(1),deathSaves:{failures:3},
  vitalParts:false,remains:'body',missingParts:['limb'],wounds:['old'],
  conditions:[{id:'down',kind:'unconscious',cause:'zero-hp'},{id:'venom',kind:'poison',atDeath:true,magical:false},
    {id:'ill',kind:'disease',atDeath:true,magical:true}]});
Object.assign(a,{target,at:0,end:year,position:point(1),body:u.remains,death:u.deathId,type:u.type,viable:false,
  touch:true,oldAge:false,siteApproved:true,contactFree:true,repose:[],available:true,willing:true,
  afflictions:cold(u.conditions),restorationReviewed:true,anniversaries:{first:year,hundredth:100*year,reviewed:true,death:'sample'}});
require('../../dm-spell-ceremony.cjs').add(f,'diamond',100000);
const out=commit(f),v=out.units[target];
assert.equal(v.hp,v.maxHp);assert(v.vitalParts&&!v.dead&&!v.missingParts.length&&!v.wounds.length);
assert.deepEqual(v.conditions.map(t=>t.id),['ill']);
assert.equal(out.casters[actor].pools['slot-7'].remaining,s.casters[actor].pools['slot-7'].remaining-1);
assert(!out.casters[actor].components.items.some(t=>t.type==='diamond'&&t.quantity>0));
assert.equal(h.penalty(out,target,'attack'),4);
assert(h.disadvantage(out,actor,'save')&&out.units[actor].mayCast===false);
const rest={actor,stamp:s.sceneStamp,revision:out.revision,authorized:true,completed:true,instance:out.revision,
  kind:'long-rest',otherCastingBlock:false,start:year};
const later={...out,clock:year+28800},ok=h.clearStrain(later,rest);
assert(!h.disadvantage(ok,actor,'save')&&ok.units[actor].mayCast!==false);
assert.throws(()=>h.clearStrain(ok,{...rest,revision:ok.revision}));
s.clock=100*year-3599;a.end=s.clock+3600;assert.throws(()=>f.engine.quote(s,q));
console.log(JSON.stringify({id:h.id,outputs:[{actor,rank:q.rank,context:s.context,digest:sha(out)}]}));
