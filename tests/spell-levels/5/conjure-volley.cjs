'use strict';
const h=require('../../../campaign/spell-levels/5/conjure-volley.cjs');
const {sha,assert,site,point,commit}=require('../../dm-spell-ceremony.cjs');
const f=site(h,'hero',7,'board'),{s,q,a,actor,other}=f;
Object.assign(a,{supply:'one',kind:'ammunition',overhead:true,surveyed:true,ready:true});
q.point=point(10);
s.supplies={[actor]:{id:'one',owner:actor,kind:a.kind,magical:false,type:'piercing',
  approved:true,quantity:1,compatible:true}};
s.units[other].saves.dex=20;s.units.guardian.saves.dex=0;s.units.guardian.hidden=true;
const quote=f.engine.quote(s,q);
assert(!JSON.stringify(quote).includes('guardian'));
const before=s.casters[actor].pools['slot-7'].remaining;
const out=commit(f,()=>3);
assert.equal(out.supplies[actor].quantity,0);assert.equal(out.units.guardian.hp,96);
assert.equal(out.units[other].hp,108);assert.equal(out.units[actor].hp,120);
assert.equal(out.casters[actor].pools['slot-7'].remaining,before-1);
a.overhead=false;assert.throws(()=>f.engine.quote(s,q));a.overhead=true;
s.supplies[actor].magical=true;assert.throws(()=>f.engine.quote(s,q));
console.log(JSON.stringify({id:h.id,outputs:[{actor,rank:7,context:'board',digest:sha(out)}]}));
