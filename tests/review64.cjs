// Read-only consistency check of a historical desktop trace. No package or visual approval. Output counts only.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {verify}=require('../campaign/compiler64/verify.cjs');
function review(pack,dir){
  const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
  const p=verify(read(pack)), save=read(path.join(dir,'save.json')), trace=read(path.join(dir,'trace.json'));
  const links=new Set(p.links.map(r=>r.id)), visits=new Set();
  const stats={areas:p.areas.length,visited:0,encounters:p.encounters.length,victories:0,
    commands:save.history.length,floorTaps:0,crossings:0,attacks:0,items:0,restoredInCombat:0,restoredAfterGoal:0};
  assert.equal(save.pack,p.revision);
  assert.equal(trace[0].step,'open');
  assert.equal(trace[0].rev,0);
  let prev;
  for(const t of trace){
    visits.add(t.area);
    if(prev){
      if(t.step==='open' && t.rev===prev.rev){
        assert.deepEqual(t,{...prev,step:'open'});
        if(t.mode==='combat')stats.restoredInCombat++;
        if(t.complete)stats.restoredAfterGoal++;
      }else{
        assert.equal(t.rev,prev.rev+1);
        assert.equal(t.step,save.history[prev.rev]);
        assert(t.clock>=prev.clock);
        if(prev.mode==='combat' && t.mode==='explore')stats.victories++;
        if(t.step.startsWith('walk:'))stats.floorTaps++;
        if(links.has(t.step))stats.crossings++;
        if(prev.mode==='combat' && t.step==='attack')stats.attacks++;
      }
    }
    prev=t;
  }
  stats.visited=visits.size;
  stats.items=prev.inventory.length;
  assert.equal(prev.mode,'explore');
  assert.equal(prev.rev,stats.commands);
  assert(prev.complete && stats.items && stats.attacks && stats.victories && stats.floorTaps);
  assert(stats.restoredInCombat && stats.restoredAfterGoal);
  return stats;
}
module.exports={review};
if(require.main===module)console.log(JSON.stringify(review(...process.argv.slice(2)),null,2));
