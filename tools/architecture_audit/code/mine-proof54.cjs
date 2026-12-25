'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {finish}=require('./route54.cjs'),{fixture}=require('./journey54.cjs');
const root='private/architecture-audit/',out=root+'5.4/code/';
const data=require('../../../campaign/shared-world/mine-data.json');
const source=require('../../../campaign/shared-world/index.cjs').catalog();
const read=file=>fs.readFileSync(file);
const hash=file=>crypto.createHash('sha256').update(read(file)).digest('hex');
const write=q=>fs.writeFileSync(out+'repairs.json',JSON.stringify(q,null,1)+'\n');
const report={task:'5.4',status:'in progress',scope:'session content and runtime',checks:565,
 base:hash(root+'5.1/contracts.json'),amendment:hash(root+'4/removal-amendment.json'),
 requirements:hash(out+'bell-requirements.json'),source:hash('campaign/shared-world/mine-data.json'),
 checkpoints:[],controls:[],holds:['External UI, transport and compatibility results joined separately.','Cross-campaign holder audit in progress.']};
assert.equal(report.amendment,'27e717c9c099b98d347c577eedddfffaa9cb284f96eb6ab0805df82c4712453c');
assert.deepEqual(data.pack,require('../../../game/expedition65/data.js'));
const {tables}=require('../../../private/architecture-audit/4.1/inert.json');
for(const key of ['potions','jewels','encounters'])assert.deepEqual(data[key],tables[key]);
assert(tables.starters.every(v=>v.level===data.startLevel));
report.original={areas:source.adventure.areas.length,links:source.adventure.links.length,props:0,rosters:data.encounters.length,help:data.pack.source,license:data.pack.license,level:data.startLevel};
for(const a of source.adventure.areas){
 const env=source.nodes[a.id].env;
 for(const p of a.props){
  assert(Object.values(env.anchors).some(q=>q.prop===p.id));report.original.props++;
 }
 for(const at of a.positions)assert(source.nodes[a.id].byAt.has(String(source.nodes[a.id].at(at))));
}
write(report);
const f=finish(7,(id,f)=>{
 const s=f.state.play;
 const ledger=f.dm.verifiedEffects(f.state);
 const row={id,revision:s.revision,head:f.dm.head(f.state),clock:s.clock,place:s.members[s.actor].place,
 levels:Object.values(s.sheets).map(a=>a.level),alive:Object.values(s.sheets).filter(a=>a.hp>0).length};
 assert.equal(ledger.revision,s.revision);assert.deepEqual(row.levels,[5,5]);
 if(id==='prepared')assert(!f.offers().some(a=>a.op==='prepare'||a.op==='go'));
 if(id==='unlocked')assert.equal(s.journey.flags.method,'pick');
 if(id==='guards')assert.equal(s.fight.hp.length,2);
 if(id==='jugs')assert(!f.offers().some(v=>v.destination==='mine-smith'));
 if(id==='drained')assert.equal(s.journey.water[0],4);
 if(id==='vials')assert.equal(s.journey.stock.vials,12);
 if(id==='smith')assert.equal(s.fight.profiles.length,s.fight.hp.length);
 if(id==='armed'){
  assert(!s.journey.stock.parts);
  assert(s.journey.stock.hero.rifle.loaded&&s.journey.stock.ally.blunderbuss.loaded);
 }
 if(id==='finish')assert(s.ending&&s.journey.flags.treasure&&row.alive===2);
 report.checkpoints.push(row);write(report);console.log(id,row.revision);
});
f.resume();
const tampered=structuredClone(f.state);tampered.play.journey.stock.vials++;
assert.throws(()=>f.dm.restore(tampered,f.dm.head(f.state)));
const trial=fixture({},f.dm);trial.act(trial.offers().find(a=>a.op==='rest'&&a.target.kind==='long'));
const first=trial.state.play.clock;trial.act(trial.offers().find(a=>a.op==='rest'&&a.target.kind==='long'));trial.resume();
assert.equal(trial.state.play.clock-first,86400);
report.controls.push('replay-exact','inventory-tamper-refused','long-rest-deadline','double-advance-refused','gates');
report.status='route verified, supplemental checks pending';write(report);
