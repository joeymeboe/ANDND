'use strict';
// The former separate expedition writer is retired. Check that an original
// can only be offered from its bound slot and no change is made on recovery.
const assert=require('node:assert/strict');
global.Area=require('../game/area.js');
const {legacy,unchanged,exportSlot}=require('../game/legacy-recovery.js');
const rows=new Map(),pack='pool-road-preview',storage='andnd.adventure.1.'+pack,prefix=storage+'.run.1.';
const local={get length(){return rows.size},key:i=>[...rows.keys()][i],getItem:k=>rows.get(k)??null};
const source={version:1,play:'1'.repeat(32),head:'a'.repeat(64),stamp:'b'.repeat(64),digest:'c'.repeat(64),
 revision:100,ending:'Escaped',log:['Original presentation']};
const id=Area.hash(JSON.stringify(['andnd.world75',pack,source.play])).slice(0,32),key=prefix+id,backup=key+'.previous';
function envelope(house75,commands=[]){
 const world={version:2,pack,revision:'fixture',seed:1,party:[{},{}],house75,commands,expected:'{}'},looks={};
 return JSON.stringify({world,looks,digest:Area.hash(JSON.stringify({world,looks}))});
}
const first=envelope(source),changed=envelope(source,['move']);
rows.set(key,changed);rows.set(backup,first);
const [primary,previous]=legacy(local);
assert(primary.link&&previous.link&&primary.backupEligible&&!previous.backupEligible);
assert(unchanged(primary,local)&&unchanged(previous,local));
assert.equal(exportSlot(key,local),changed);
rows.set(key,envelope({...source,log:['Changed presentation']}));
assert(!unchanged(primary,local));
for(const field of ['version','play','head','stamp','digest','revision','ending']){
 rows.set(key,envelope({...source,[field]:''}));
 assert(!legacy(local)[0].link);
 assert(!unchanged(primary,local));
}
rows.set(key,envelope({...source,play:'2'.repeat(32)}));
assert(!legacy(local)[0].link);
for(const damaged of ['unreadable',null]){
 if(damaged)rows.set(key,damaged);else rows.delete(key);
 const valid=legacy(local).filter(r=>r.link);
 assert.equal(valid.length,1);assert.equal(valid[0].key,backup);
 assert.equal(rows.get(backup),first);assert.equal(rows.get(key)??null,damaged);
}
rows.set(backup,'unreadable');
assert(!legacy(local).some(r=>r.link));assert(!rows.has(key));
rows.delete(backup);
rows.set('andnd.backup.73.'+storage+'.'+id,'p:'+JSON.parse(changed).digest);
const [marker]=legacy(local);assert(marker.missing&&marker.backupEligible&&!marker.link);
assert(!rows.has(key));
console.log('PASS isolated linked identity, exact source, stale write, divergence, damaged copies and marker-only recovery');
