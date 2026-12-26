'use strict';
// Reconcile protocol receipts rather than drive the game twice. Raw event
// references are private. Consumers only need the build, totals and digests.
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const sha=b=>createHash('sha256').update(b).digest('hex');
function extract(r,state){
 const {play:s}=state.snapshot.state,fx=state.snapshot.effects.events;
 const id=key=>Object.keys(key).sort().join(' ');
 const movement=r.events.filter(e=>e.verb==='go'||e.verb==='step');
 const witnessed=r.events.filter(e=>e.verb==='talk').map(e=>({
  revision:e.revision,shared:fx.some(row=>row.revision===e.revision&&
   ['ally','hero'].every(k=>row.audience.includes(k))&&row.data?.actor===e.by)}));
 const turns=r.events.filter(e=>e.move||e.verb==='cancel');
 const effects=turns.filter(e=>['Magic Missile','Second Wind'].includes(e.quoted)).map(e=>({
  checkpoint:e.checkpoint,actor:e.by,revision:e.revision,
  resource:e.quoted,preview:e.pending,cancelled:e.verb==='cancel',after:[e.slots,e.wind,e.health[0]],
  applied:fx.filter(t=>t.revision===e.revision&&t.cause==='turn').length}));
 const slots=['hero','ally'];
 const claims=r.events.filter(e=>e.verb==='advance').map(e=>[e.by,e.revision,e.level]);
 return {movement:movement.map(e=>[e.checkpoint,e.by,e.prior,e.revision,e.room,e.floor]),
   fog:r.events.filter(e=>e.checkpoint.includes('v')).map(e=>[e.checkpoint,e.actor,e.room,e.floor,e.offers]),
   arrivalViews:new Set(movement.map(e=>e.floor).filter(k=>k&&k!==sha('null'))).size,
   actors:id(s.members),issued:turns.length,effects,witnessed,
   restored:r.reopens.map(e=>[e.revision,e.pending,e.stamp]),claims,
   gains:slots.map(k=>s.sheets[k].level),turns:turns.map(e=>[e.revision,e.by,e.actor,e.move,e.verb,e.input,e.ms]),
   talk:witnessed.length>=2&&witnessed.every(t=>t.shared),inventory:r.events.some(e=>e.verb==='take'&&
     fx.some(t=>t.revision===e.revision&&t.audience.includes(e.by))),
   changed:turns.filter(e=>e.actor!==e.by).length,
   appliedOnce:effects.length>0&&effects.every(e=>e.applied===Number(!e.preview&&!e.cancelled)),
   visits:[...new Set(slots.flatMap(k=>s.members[k].visited))]};
}
function catalog(raw,artifacts,traces){
 const report=JSON.parse(raw.toString('utf8').trim().split('\n').at(-1));
 const {runtime,generation,counts,samples}=report;
 const match=runtime===artifacts.runtime&&generation===artifacts.generation;
 const ids=Object.keys(require('../../campaign/mapmaking/v2/release/catalog.cjs').current().rooms);
 const geometry=require('../../campaign/room-geometry43.cjs');
 const {places}=require('../../campaign/dm-house-crossings43.cjs').floorPlan(geometry.load(geometry.full));
 const floors=keys=>new Set(keys.filter(k=>ids.includes(k)).map(k=>places[k].floor)).size;
 const seen=new Set(Object.values(traces).flatMap(t=>t.visits));
 for(const t of Object.values(traces))t.floors=floors(t.visits);
 const entries=ids.map((id,i)=>{
   const rows=samples.filter(s=>s.ordinal===i+1&&!s.combat);
   return {ordinal:i+1,visited:seen.has(id),measured:match&&rows.length===1,frame:rows[0]?.digest};
 });
 return {entries,allFloors:floors(ids),commands:report.commands,counts,hash:sha(raw),matched:match&&
    entries.length===65&&entries.every(t=>t.measured)&&counts.room===65&&counts.combat>=5,
    visited:entries.filter(t=>t.visited).length};
}
function exportCases({pins,index,views,read,check,save,dir,cp,metrics,joins}){
 const traces={};
 for(const [k,state]of Object.entries(cp)){
   const r=views[k],data=traces[k]=extract(r,state);
   check(k+'.witness',data.talk&&data.inventory);
   check(k+'.single-use',data.appliedOnce&&data.changed>1);
   check(k+'.sync-receipts',r.stats.maxRepeat===0);
 }
 if(!pins)return;
 const artifacts=pins.pins.artifacts;
 const current=require('./house-catalog.cjs').lookup(artifacts);
 const rooms=current?catalog(current,artifacts,traces):{matched:false};
 check('matching-rooms',rooms.matched);
 if(current)for(const [k,v] of Object.entries(traces))check(k+'.all-floors',v.floors,rooms.allFloors);
 const per=key=>Object.fromEntries(Object.entries(traces).map(([k,v])=>[k,v[key]]));
 const journey=air=>Object.fromEntries(Object.entries(traces)
   .filter(([k])=>k.startsWith(air?'air-':'linked-')).map(([k,t])=>[k,{
     directory:index[k],steps:views[k].checked,claims:t.claims,reopens:t.restored,
     effects:cp[k].snapshot.effects.chain,stamp:views[k].desktop,viewCount:views[k].events.length}]));
 save('journeys.json',{v:1,artifacts,apk:pins.apk,journeys:journey(false)});
 save('offline-journeys.json',{v:1,artifacts,apk:pins.apk,journeys:journey(true)});
 save('turns.json',per('turns'));save('effects.json',per('effects'));save('travel.json',per('movement'));
 save('decisions.json',{outcomes:joins,progress:per('claims'),restore:per('restored'),actors:per('actors')});
 const controls=Object.fromEntries(Object.entries(views).map(([k,r])=>[k,{
    directory:index[k],width:r.width,layout:r.layout,shots:r.shots,pan:r.pans,mapRoutes:r.mapRoutes}]));
 save('views.json',controls);
 save('actions.json',{witnessed:per('witnessed'),inventory:per('inventory'),
   extras:Object.fromEntries(Object.entries(views).filter(([k])=>k.startsWith('extras-'))
      .map(([k,r])=>[k,{camera:r.camera,stop:r.stop,prop:r.prop,cancelled:r.cancelled,inventory:r.inventory,denied:r.denied,revisited:r.revisited}]))});
 save('exploration.json',{...rooms,floors:per('floors'),observations:per('fog')});
 save('runtime.json',{artifacts,metrics});
 const readiness=Object.fromEntries(Object.entries(views).map(([k,r])=>[k,{
    width:r.width,changes:r.starts.map(s=>[s.online,s.absent??false,s.readyMs]),
    snapshots:r.stats.confirmed??0,acknowledgements:r.stats.acks,
    rejected:r.stats.unreachable??0,quota:r.failedWrites??0,backupHeld:!!r.snapshotConflict,
    copies:!!r.conflict?.choiceRequired,sounds:metrics[k].runningAudioStarts??null,
    through:r.disconnectedThrough??null,receiptMs:r.receiptMs??null
 }]));
 save('readiness.json',readiness);
 const f=views['flight-A'],g=views['flight-B'];
 save('lifecycle.json',{handoff:views['linked-B']?.outage,reboot:f?.reboot,service:f?.stats,
   restarted:f?.cold,afterBoot:f?.coldAfterBoot,lost:f?.lost&&{revision:f.lost.revision,stamp:f.lost.stamp},
   foreground:f?.foreground,restored:f?.restored,receipt:f?.receiptMs,context:f?.context,onlineNext:f?.onlineNext,
   quota:g?.failedWrites,conflict:g?.conflict,snapshot:g?.snapshotConflict});
 const events=[];
 for(const [k,state] of Object.entries(cp)){
  const r=views[k];
  for(const e of r.events){
   const shot=r.shots.find(s=>s.key===e.checkpoint);
   events.push(JSON.stringify({v:1,route:k,screen:r.width,actor:e.by,checkpoint:e.checkpoint,input:e.input,
     before:e.prior,after:e.revision,replyMs:e.replyMs??null,settledMs:e.ms,shot:shot?.file??null,digest:e.stamp}));
  }
 }
 fs.writeFileSync(dir+'/events.jsonl',events.join('\n')+'\n',{mode:0o600,flag:'wx'});
}
module.exports={extract,exportCases,catalog};
