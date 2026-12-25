// Restricted in-memory fixture. Existing area backup format stays unchanged.
// The comparison digest must arrive independently from a trusted checkpoint.
// An approach is uncommitted. Restoring it never dispatches movement.
'use strict';
const a=require('node:assert/strict'),crypto=require('node:crypto');
const {Area:A,AreaStore:V}=require('./game-runtime.cjs');
const {same}=require('./room-survey.cjs');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function checkpoints(access,models,boundaries){
 const area=A.read(JSON.stringify(access.area));
 for(const pin of [models,boundaries,access.revision])a(/^[a-f0-9]{64}$/.test(pin));
 const revision=hash(JSON.stringify([area.digest,access.revision,models,boundaries]));
 function verify(current,camera){
   const {position:p,play}=current;
   a.equal(play.actor,p.actor);
   a(Number.isSafeInteger(p.revision)&&p.revision>=0&&p.revision<Number.MAX_SAFE_INTEGER);
   for(const actor of ['hero','ally']){
     const {place,at}=p.party[actor];
     a.equal(play.at[actor],place);
     if(place===area.entry)a.equal(at,null);
     else{
       const cell=access.scene.get(at);a(cell?.place===place&&!cell.solid);
     }
   }
   const {hero:h,ally:b}=p.party;
   a(!h.at||!b.at||!same(h.at,b.at));
   const place=p.party[p.actor].place;
   a.equal(camera.place,place);
   a.equal(camera.layer,access.scene.places.get(place).layer);
   a([0,1].includes(camera.angle));
   if(place===area.entry)a.equal(camera.pivot,null);
   else a(access.scene.get(camera.pivot)?.place===place&&!access.scene.get(camera.pivot).solid);
   V.inspect({area,play,board:null,draft:''},true);
 }
 async function snapshot(current,camera){
   const data=structuredClone({current,camera});
   verify(data.current,data.camera);
   const reader=await V.backup({area,play:data.current.play,board:null,draft:''});
   a(!V.needsPassword(reader));
   const bytes=JSON.stringify({revision,reader,position:data.current.position,camera:data.camera});
   return {bytes,pin:hash(bytes)};
 }
 async function restore(bytes,pin){
   a.equal(hash(bytes),pin,'Wrong checkpoint');
   const data=JSON.parse(bytes);
   a.equal(revision,data.revision,'Changed map or reader version');
   const slot=await V.restore(data.reader,undefined,[area]);
   a.deepEqual(slot.area,area);a.equal(slot.board,null);
   const current={play:slot.play,position:data.position};
   verify(current,data.camera);
   return {current,camera:data.camera,pending:null};
 }
 return {snapshot,restore,revision};
}
module.exports={checkpoints};
