'use strict';
// Read authoring fixtures only. No player state or catalog writes.
const assert=require('node:assert/strict');
const {house}=require('../campaign/mapmaking/v2/unified/index.cjs');
const C=require('../campaign/mapmaking/v2/release/catalog.cjs');
const {geo,report:r}=house(),head=C.current(),lookup=C.lookup();
assert.deepEqual([r.walkable,r.vertical,r.unmeasured,r.named],[448,12,8,4]);
const records=Object.keys(head.rooms).map(id=>lookup(id));
C.verify(records);
const stale=structuredClone(records);
const peer=stale.find(x=>x.registered.contacts.some(c=>c.at&&geo.endpoints[c.token].reverse));
const contact=peer.registered.contacts.find(c=>c.at&&geo.endpoints[c.token].reverse);
contact.at=[contact.at[0],-1,-1];
assert.throws(()=>C.verify(stale),/registration mismatch/);
assert.equal(C.current().head,head.head);
console.log(JSON.stringify({...r,records:records.length,unchanged:true}));
