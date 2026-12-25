'use strict';
// Authoring only. A valid digest cannot authorize a broken walk route.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),A=require('node:assert/strict');
const C=require('../campaign/mapmaking/v2/release/catalog.cjs');
const {fingerprint}=require('../campaign/room-build/visibility/index.cjs');
const load=C.lookup(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-floor-'));
try{
  const ok=Object.keys(C.current().rooms).map(load).find(r=>r.review&&r.registered.samples.some(c=>!c.solid&&c.neighbors.length));
  const {id,digest}=C.describe(ok);
  const pin=C.publish(dir,{[id]:ok},{[id]:digest},null);
  const broken=structuredClone(ok);
  broken.registered.samples.find(c=>!c.solid&&c.neighbors.length).neighbors.pop();
  broken.review.digest=fingerprint(broken.registered,broken.scene);
  const bad=C.describe(broken);
  A.throws(()=>C.publish(dir,{[id]:broken},{[id]:bad.digest},pin.head),/Floor coverage/);
  A.equal(C.current(dir).head,pin.head);
  A.deepEqual(C.lookup(dir)(id),ok);
  A.equal(C.publish(dir,{[id]:ok},{[id]:digest},pin.head).changed,0);
  console.log('PASS approved layout, missing link refused, previous version intact, clean retry');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
