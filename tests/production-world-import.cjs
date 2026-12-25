// Grant expectations are written separately from the sample compiler.
'use strict';
const assert=require('node:assert/strict');
const A=require('../game/area.js');
const {connect}=require('../campaign/production-world-import.cjs');
const {sample}=require('../campaign/production-world.cjs');
const {inspectReview}=require('../campaign/production-world-audit.cjs');
const doc=sample(),digest=x=>A.hash(A.canonical(x));
const group=text=>text.split(' ').map(id=>({id}));
const route=(id,from,to,pair)=>({id,from,to,pair,entry:to+'.landing',exit:from+'.landing'});
const grant={
  format:1,authority:'approved-for-play',sourceRevision:A.hash('original-public-control-v1'),
  id:'lantern',revision:1,basis:digest(doc),
  regions:group('beacon pier works').map(({id})=>({id,entry:id+'.landing',revision:1})),
  routes:[route('back','works','pier','out'),route('out','pier','works','back'),route('up','works','beacon','down'),
    route('down','beacon','works','up'),route('shortcut','beacon','pier',null)],
  quests:group('ferry watch').map(q=>({...q,revision:1})),
  people:group('mira orl ison vale'),factions:group('guard porters'),events:group('shelter tide deadline dispatch patrol'),
  outcomes:group('late ashore aboard both dawn soaked'),unresolved:[]
};
const open=(g,scenario=doc,head=digest(grant))=>connect(JSON.stringify(scenario),JSON.stringify(g),head);
const world=open(grant);
let s=world.create();
for(const id of ['ask','promise','confirm','out','up','salvage','confirm','down','back','install','confirm','ring','confirm'])
  s=world.step(s,world.request(s,id));
assert.equal(s.ending,'dawn');
const alterations=[
  g=>g.authority='review-only',g=>g.regions[0].revision++,g=>g.routes.pop(),
  g=>g.routes[0].pair=null,g=>g.quests[0].revision++,g=>g.events.pop(),g=>g.outcomes.pop(),
  g=>g.factions.push(g.factions[0]),g=>g.people[0].id='other',g=>g.unresolved.push('missing')
];
for(const change of alterations){
  const g=A.copy(grant);change(g);
  // Even a matching pin cannot fix an internally contradictory handoff.
  assert.throws(()=>open(g,doc,digest(g)),/approval/);
}
const revision=A.copy(grant);revision.sourceRevision=A.hash('new-public-revision');
assert.throws(()=>open(revision),/approval/);
const changed=sample();changed.regions[1].name='Another shore';
assert.throws(()=>open(grant,changed),/approval/);
const review={format:1,revision:grant.sourceRevision,regions:[{id:'review',units:['sheet'],
  blocked:[],references:[],authority:'review-only'}]};
assert.equal(inspectReview(review).runtimeLinks,0);
assert.throws(()=>open(review,doc,digest(review)),/approval/);
console.log('22 PASS · independently listed public inventory, cross-region quest to earned ending, 13 mismatched or unapproved handoffs refused');
