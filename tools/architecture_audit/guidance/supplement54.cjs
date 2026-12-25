'use strict';
const fs=require('node:fs'),A=require('node:assert/strict'),{hash}=require('./policy.cjs');
const u='private/architecture-audit/5.4/ui/',b=fs.readFileSync(u+'outside-baseline.json');
const cases=JSON.parse(b),checks={},helpers={};
const reason={
 'advancement44':'Level order and earned class upgrades, reject skips',
 'classes-board44':'Actual class powers including pugilist44-board fixture, cost and turn legality',
 'combat-projection':'Projected targets, concealment and stale offers',
 'dm-desktop':'Desktop confirmation authority',
 hound44:'Hound activation and rejection',
 'house-map-personal':'Seat-specific observations must not expose hidden facts',
 'house-map-private43':'Private observer filtering and accessibility',
 'magic-projection':'Effects cannot disclose hidden spell facts',
 'minimap-observations':'Visible labels, focus and camera memory',
 'minimap-raster38':'Map visibility at phone resolution',
 'npc-agency':'NPC disclosure bounded by witness context',
 'overnight-darkvision':'Darkvision legality and expiry for both seats',
 'overnight-diagonals':'Diagonal price, corners and stale paths',
 'overnight-preview-more':'Modifier and preview agreement',
 'overnight-preview':'Damage forecast and hidden mitigation',
 poker44:'Tactical hand consumption and illegal choices',
 'production-casting25':'Cast cost, blast and slot checks. Old Square packaging excluded',
 'production-creator43':'Creation integrity across parties and advancement',
 'production-desktop43':'Session restore and command dispatch',
 'production-dm-budget':'DM request size and consent',
 'production-dm-projection43':'DM visible projection only',
 'production-dm-skills41':'Skill adjudication authority',
 'production-hazards31':'Hazard effects and actor integrity. No private build or story-policy requirement',
 'production-powers43':'Shared field effects and timing',
 placement:'Placement rejects invalid coordinates',
 'regions-crossings':'Crossing permissions and arrival identity',
 'regions-reach':'Reachability matched to actually offered moves',
 returns31:'Legal return preserves route state',
 seams31:'Vertical seam and floor geometry',
 'seamless-feedback':'Resolution and damage feedback',
 'spell-cases':'Grant, target, cost and refusal'
};
for(const [id,row] of Object.entries(cases)){
 const name=id.split('/').pop().slice(0,-4);
 A(row.missing.some(x=>x.invoke));
 const caller={'lockhouse-geometry-state':'tests/lockhouse-geometry.cjs','pugilist44-board':'tests/classes-board44.cjs'}[name];
 if(caller){A(fs.readFileSync(caller,'utf8').includes(name));helpers[id]={caller,reason:'Fixture only, assess through parent'};continue}
 A(reason[name],id);
 checks[id]={findings:[17],intent:reason[name],original:row.pin,calls:row.missing.filter(x=>x.invoke)};
}
A.equal(Object.keys(checks).length,31);
fs.writeFileSync(u+'supplement.json',JSON.stringify({origin:hash(b),scope:'Only equivalent active behavior requires disposition. No mandate to run retired titles, restricted fixtures or legacy packaging.',checks,helpers,union:596},null,1));
