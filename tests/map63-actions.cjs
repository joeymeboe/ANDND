'use strict';
// Input and layout checks for the same-surface journey. Include a separate
// multi-level campaign to exercise true landings and a pre-existing gate.
const A=require('node:assert/strict');
const {plan,compile,verifyFronts,validate}=require('../campaign/interiors74/index.cjs');
const {environment}=require('../campaign/world72/index.cjs');
const {description,id}=require('./map63-actions-play.cjs');
const {pilot}=require('./map63-interiors-play.cjs');
const base=require('../campaign/adventures/pool-road-preview/pack.json');
const world=require('../campaign/adventures/pool-road-preview/world.json');
const data=require('../campaign/adventures/pool-road-preview/interiors.json');
const site={...description,role:'mercantile',anchor:'e1',actions:['e1']};
const layout=plan(site,[11,8]),single=plan({...site,...pilot},[11,8]);
A.equal(single.report.digest,'953427b1e2ae2447f96fc9e976854a0bc26914a23695050bb1703080fc3c456c');
A.equal(layout.inspections.length,4);
A.equal(layout.report.requested,13);
const planned=layout.report.targets;
A.deepEqual(planned.map(r=>r.id),['marks','lid','lining','crest'].map(id));
A.deepEqual(planned.map(r=>r.group),[2,2,2,3]);
A.deepEqual(planned.map(r=>r.requires),[[],[id('marks')],[id('marks')],['lid','lining'].map(id)]);
const positions=layout.inspections.map(r=>r.at);
A.equal(new Set(positions.map(String)).size,2);
A.equal(validate(layout.room,[...layout.inspections,...layout.room.interior.actions]).size,79);
for(const r of description.inspect)A(!JSON.stringify(layout.report).includes(r.text));
const changed=structuredClone(site);
changed.inspect[1].cost=8;
const repriced=plan(changed,[11,8]);
A.notEqual(repriced.report.digest,layout.report.digest);
A.deepEqual(repriced.room,layout.room);
const reverse=plan({...site,inspect:site.inspect.toReversed()},[11,8]);
A.deepEqual(reverse.inspections.toReversed(),layout.inspections);
A.deepEqual(reverse.room.interior.objects,layout.room.interior.objects);

const checks=[
 [s=>s.inspect.splice(3),/unbound inspection/],
 [s=>s.inspect=[],/unbound inspection/],
 [s=>s.inspect[3].target='desk',/unwitnessed/],
 [s=>s.inspect[0].key='marks!',/invalid or duplicate/],
 [s=>s.inspect[0].key='z'.repeat(63),/assembled inspection/],
 [s=>s.inspect[1].key='marks',/invalid or duplicate/],
 [s=>s.inspect[1].name='INSPECT   the chest',/duplicate inspection label/],
 [s=>s.inspect[0].name='',/label or result/],
 [s=>s.inspect[2].text='missing\nline',/label or result/],
 [s=>s.inspect[2].cost=-1,/invalid inspection cost/],
 [s=>s.inspect[2].cost=2.4,/invalid inspection cost/],
 [s=>s.inspect[2].cost=86401,/invalid inspection cost/],
 [s=>s.inspect[0].after='lining',/invalid inspection prerequisites/],
 [s=>s.inspect[0].after=['marks'],/circular/],
 [s=>s.inspect[0].after=['crest'],/circular/],
 [s=>s.inspect[1].after=['marks','marks'],/invalid inspection prerequisites/],
 [s=>s.inspect[3].after=['other-room'],/unknown local/],
 [s=>s.inspect[0].effects=[],/invalid inspection field/],
 [s=>s.inspect[1].at=[1,2],/invalid inspection field/],
 [s=>s.inspect[1].repeat='repeat',/invalid inspection field/],
 [s=>s.inventory.host='wardrobe',/separate host/],
 [s=>s.inventory.notes+=' Open the chest.',/only named inspections/],
 [s=>s.inventory.notes+=' Inspect the chest.',/duplicate action/],
 [s=>s.inventory.notes+=' A chest.',/unresolved action target/],
 [s=>s.inventory.notes+=' Inspect the lamp.',/unbound inspection/],
 [s=>s.inspect=pilot.inspect,/one named inspection/]
];
for(const [edit,reason] of checks){
  const sample=structuredClone(site);edit(sample);
  A.throws(()=>plan(sample,[11,8]),reason);
}

const pair=structuredClone(data),house=pair.sites.find(s=>s.upper),top=house.upper;
delete top.recipe;
top.inventory={host:'armchair',notes:'An armchair. A desk. A chest. Inspect the desk. Inspect the chest.'};
top.inspect=[
 {key:'ink',target:'desk',name:'Check the ink',text:'The ink is still wet.',after:['note']},
 {key:'note',target:'chest',name:'Read the note',text:'A torn note rests by the latch.'},
 {key:'seal',target:'chest',name:'Study the wax',text:'The wax is green.',after:['note']}
];
const pack=compile(base,pair,world),env=environment(pack,world);verifyFronts(pack,env);
const room='upper-'+house.anchor,pre='inspect-upper-'+house.anchor+'-';
const events=pack.events.filter(e=>e.area===room),a=env.areas[room].anchors;
A.deepEqual(events.map(e=>e.id),['ink','note','seal'].map(k=>pre+k));
A.deepEqual(a[pre+'note'],a[pre+'seal']);
A.notDeepEqual(a[pre+'note'].at,a[pre+'ink'].at);
A(a[top.conversation.id].seat);
A.deepEqual(pack.links.find(l=>l.id==='enter-'+house.anchor).requires,['force-'+house.anchor]);
const bad=structuredClone(pack);
bad.areas.find(r=>r.id===room).interior.targets[1].group=999;
A.throws(()=>environment(bad,world),/Invalid inspection binding/);
const dup=structuredClone(pack);
dup.areas.find(r=>r.id===room).interior.targets[2].id=pre+'note';
A.throws(()=>environment(dup,world),/Invalid inspection binding/);
const moved=structuredClone(pack);
moved.events.find(e=>e.id===pre+'note').at=moved.areas.find(r=>r.id===room).spawn;
A.throws(()=>environment(moved,world),/Unreachable furniture|Conflicting inspection/);
console.log(JSON.stringify({digest:layout.report.digest,targets:2,inspections:4,legacyFit:true,
  originalModels:layout.report.delivered,refusals:checks.length+3,upper:events.length,pairedStairs:true},null,2));
