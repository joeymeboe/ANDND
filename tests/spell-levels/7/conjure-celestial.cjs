'use strict';
const h=require('../../../campaign/spell-levels/7/conjure-celestial.cjs');
const {site,commit,assert,cold,sha,view,point}=require('../../dm-spell-ceremony.cjs');
const {roster}=require('../../dm-spell-ceremony.cjs');
const f=site(h,'ally',7),{s,a,q,actor}=f;
q.point=point(1);
Object.assign(a,{roster:roster(1,'celestial',4),placement:true,contactFree:true,selectionApproved:true,templatesApproved:true});
a.roster[0].swarm=false;
const out=commit(f),g=out.conjurations[0];
assert.equal(out.clock,60);assert.equal(g.initiative,13);
assert.equal(out.casters[actor].pools['slot-7'].remaining,s.casters[actor].pools['slot-7'].remaining-1);
const e={instance:g.instance,actor,stamp:s.sceneStamp,revision:out.revision,authorized:true,spell:h.id,targets:g.members,
  verbal:true,heard:true,alignmentReviewed:true,consistent:true,orderApproved:true,order:'guard'};
assert.throws(()=>h.command(out,{...e,consistent:false}));
assert.equal(h.command(out,e).units[g.members[0]].order,'guard');
const lost=cold(out);lost.effects=[];
assert(!h.finishGroup(lost,{...e,detachApproved:true,cause:'focus',breakVerified:true}).units[g.members[0]]);
a.roster[0].cr=5;assert.throws(()=>f.engine.quote(s,q));
console.log(JSON.stringify({id:h.id,outputs:[{actor,rank:q.rank,context:s.context,digest:sha(out)}]}));
