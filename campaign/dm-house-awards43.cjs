'use strict';
// Internal reducer. Only a replayed transition can produce the event.
// The numeric level and the recipients never come from the client.
const {check}=require('./rules-expansion/record.cjs');
const actors=['hero','ally'];
function initial(){
  return {stage:0,members:Object.fromEntries(actors.map(k=>[k,{level:1,queue:[]}]))};
}
function earn(s,who){
  const {level,queue}=s.members[who];
  if(!queue.length)return [];
  const row=queue[0];
  check(row.level===level+1);
  return [{...row,target:who,kind:'earn',audience:[who],line:'Level '+row.level+' is available.'}];
}
function accept(s,who,selection){
  const member=s.members[who];
  check(member&&member.queue.length);
  const {cause,level}=member.queue.shift();
  check(level===member.level+1);
  member.level=level;
  return [{cause,target:who,kind:'claim',level,audience:[who],line:'You reached level '+level+'.',
    data:structuredClone(selection)},...earn(s,who)];
}
function qualify(spec,s,change){
  const m=spec.milestones[s.stage];
  if(!m||change.phase!=='commit'||change.when!==m.when||change.at!==m.at||
    change.proof!==m.proof||change.previous===true||change.blocked!==false)return [];
  const {roster,actor,facts}=change;
  const living=actors.filter(k=>roster[k]?.status==='alive');
  if(!living.includes(actor)||roster[actor].place!==m.at||
     actors.some(k=>!['alive','lost'].includes(roster[k]?.status)))return [];
  if(!Array.isArray(facts)||!m.prior.some(f=>facts.includes(f)))return [];
  if(m.when==='arrive'){
    if(m.prior.filter(f=>facts.includes(f)).length!==1||change.returnClear!==true||
       change.crossed!==true||living.some(k=>roster[k].place!==m.at||roster[k].bound!==false))return [];
  }else if(change.searched!==true)return [];
  s.stage++;
  const rows=[];
  for(const k of living){
    const member=s.members[k];
    // The story still advances if a victory already paid this level.
    const earned=member.level+member.queue.length;
    if(earned>=m.level)continue;
    check(earned===m.level-1);
    member.queue.push({cause:m.proof,level:m.level});
    if(member.queue.length===1)rows.push(...earn(s,k));
  }
  return rows;
}
function thresholds({rooms,actions}){
  const finale=new Set(Object.values(actions).filter(a=>a.on==='dais').map(a=>a.at));
  return Object.fromEntries(Object.entries(rooms).map(([place,{level}])=>[place,
    finale.has(place)?5:['upper-dungeon','lower-dungeon'].includes(level)?3:
    ['third','attic'].includes(level)?2:1]));
}
function accelerate(before,s,rows,floors){
  const slot=before.fight?.slot;
  // Reappearing opponents retain their victory fact even without a permanent clear.
  const slots=before.fight?.groups?.map(g=>g.slot)??(slot?[slot]:[]);
  const won=slots.filter(id=>rows.some(r=>r.cause==='resolved.'+id.toLowerCase())&&
    !before.cleared[id]&&!actors.some(k=>before.members[k].facts.includes('won:'+id))).length;
  let minimum=1,changed=false;
  for(const k of actors)for(const room of s.members[k].visited)
    minimum=Math.max(minimum,floors[room]??1);
  for(const k of actors){
    if(s.members[k].status!=='alive')continue;
    const a=s.sheets[k],m=s.awards.members[k],earned=m.level+m.queue.length;
    const cap=a.cls==='mystic'&&a.subclass==='clairvoyant'?3:5;
    const target=Math.min(cap,Math.max(minimum,earned+Number(won)));
    for(let level=earned+1;level<=target;level++){
      m.queue.push({level,cause:'house.fast.'+k+'.'+level});
      if(m.queue.length===1)rows.push(...earn(s.awards,k));
      changed=true;
    }
  }
  return changed;
}
module.exports={initial,qualify,accept,thresholds,accelerate};
