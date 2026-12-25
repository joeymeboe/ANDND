// Narrow answer for the placement owner. A named transition uses the
// authoritative reader. There is no measured physical crossing privilege.
'use strict';
const a=require('node:assert/strict');
const {movement}=require('./room-decision31.cjs');
function exceptions(api,register,revision){
 const transaction=movement(api);
 a.equal(register.scene,revision);
 a.equal(register.authority,'offline-review-only');a.deepEqual(register.permissions,[]);
 a.equal(Object.keys(register.routes).length,api.register.thresholds.length);
 for(const side of api.register.thresholds){
   const r=register.routes[side.route];
   a.equal(r.kind,side.kind);a.deepEqual(r.endpoints.map(x=>x.id),side.endpoints);
   a.equal(r.authority,'reader-required');a.deepEqual(r.permits,[]);
   a(r.physicalClearance===false&&r.tactical===false&&r.feet===null);
 }
 function preview(head,action,mode){
   a.equal(mode,'review-named','No physical grant');
   a(Object.hasOwn(register.routes,action.route),'Unregistered exception');
   const p=transaction.preview(head,action);
   a.equal(p.receipt.segment.registration,api.revision);
   a.equal(p.receipt.segment.mode,'named');a.equal(p.receipt.segment.crossingFeet,null);
   a.equal(p.receipt.segment.tactical,false);
   return p;
 }
 function commit(head,request,mode){
   a.deepEqual(preview(head,request.action,mode),request);
   return transaction.commit(head,request);
 }
 return {preview,commit};
}
module.exports={exceptions};
