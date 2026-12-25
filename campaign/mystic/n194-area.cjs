'use strict';
// Discrete, measured portions of a board. No inferred doorway or occupant.
const {check,fields,integer,key}=require('../rules-expansion/record.cjs');
const A=require('./n188-nomad.cjs'),{X}=A;
const R=require('../spell-engine/rolls.cjs'),G=require('../spell-world/geometry.cjs');
const {same,pos,point}=require('./n147-footprint.cjs');
const lines=['wind-stream','water-whip','lightning-leap'],squares=['rolling-flame','watery-grasp'];
const modes=[...lines,...squares,'detonation','frozen-rain','exp-crushing-force','exp-discordant-burst','ice-sheet'];
function shape(ctx,s,k,p,o){
 const u=s.units[k],spec=p.info.target,m=p.mode;
 const room=ctx.layout.rooms.find(r=>r.id===u.place),view=ctx.P.footprint(s,k,10000);
 check(room&&view&&!u.blinded&&u.canSee!==false&&o.measured===true&&o.complete===true);
 const graph=G.graph({cells:room.cells.map(c=>c.position),links:room.links??[]});
 let cells=[],center=o.center;
 if(lines.includes(m)){
   fields(o.direction,['q','r']);
   const {q,r}=o.direction;check(integer(q,-1,1)&&integer(r,-1,1)&&Math.abs(q)+Math.abs(r)===1);
   let from=u.position;
   for(let i=0;i<spec.length/5;i++){
     const to={...from,q:from.q+q,r:from.r+r};
     check(graph.edge(from,to)?.spread);cells.push(pos(to));from=to;
   }
 }else if(squares.includes(m)){
   fields(o.corner,['q','r'],['z']);check(point(o.corner)&&o.flat===true);
   const n=(spec.width??spec.side)/5;
   for(let i=0;i<n;i++)for(let j=0;j<n;j++){
     const c={...o.corner,q:o.corner.q+i,r:o.corner.r+j};
     if(i)check(graph.edge({...c,q:c.q-1},c)?.spread);
     if(j)check(graph.edge({...c,r:c.r-1},c)?.spread);
     cells.push(pos(c));
   }
   check(Math.min(...cells.map(c=>G.distance(u.position,c)))<=5);
 }else{
   if(m==='exp-discordant-burst'){
     check(key(o.target)&&X.seeing(s,ctx.P,k,o.target,5)&&o.target!==k&&o.rangeApproved===true);
     center=s.units[o.target].position;
   }else{
     fields(center,['q','r'],['z']);check(point(center));
     if(m==='exp-crushing-force')check(o.rangeApproved===true&&G.distance(u.position,center)<=5);
     else check(G.distance(u.position,center)<=spec.range);
   }
   if(m==='ice-sheet')check(o.flat===true&&o.groundApproved===true);
   cells=graph.burst(center,spec.radius??p.info.effect.regardlessOfSave.radius).map(pos);
 }
 check(cells.length&&cells.every(c=>view.cells.some(v=>same(c,v))));
 return cells;
}
function prepare(ctx,s,o,p){
 const m=p.mode,k=o.actor,e=p.info.effect,base=['verified','allowed','actor','kind','revision','id','mode','cost','targets',
   'clear','visible','targetApproved','measured','complete'];
 base.push(...(lines.includes(m)?['direction']:squares.includes(m)?['corner','flat']:m==='exp-discordant-burst'?['target','rangeApproved']:['center']));
 if(m==='ice-sheet')base.push('flat','groundApproved');
 if(m==='exp-crushing-force'){base.push('rangeApproved','through');check(o.through==='target-next-turn-end')}
 fields(o,base,['event','replacing','dice','recovery','recoveryAllowed']);
 check(o.targetApproved===true&&o.clear===true&&o.visible===true);
 const cells=shape(ctx,s,k,p,o),place=s.units[k].place,ids=o.targets;
 check(Array.isArray(ids)&&ids.length<=64&&new Set(ids).size===ids.length);
 check(Object.values(s.units).every(v=>v.place!==place||v.kind==='object'||!v.hp||v.dead||point(v.position)));
 const actual=Object.entries(s.units).filter(([,v])=>v.place===place&&v.kind!=='object'&&v.hp&&!v.dead&&cells.some(c=>same(v.position,c)));
 check(actual.length===ids.length&&actual.every(([t,v])=>key(t)&&ids.includes(t)&&X.seeing(s,ctx.P,k,t)&&
   !v.controller&&!v.native&&!v.concentration&&(!e.save||Number.isSafeInteger(v.saves?.[e.save]))));
 if(m==='exp-discordant-burst')check(ids.includes(o.target));
 check(!s.school.rows.some(r=>['exp-nomads-mark','exp-friend-of-the-forest'].includes(r.mode)&&r.owner===k&&r.targets.some(t=>ids.includes(t))));
 return {choice:{cells,count:ids.length},run(draw){
   const result={cells,outcomes:[]},dice=d=>R.dice(draw,d.sides,d.count,d.type==='fire'&&X.focus(s,k)==='mastery-of-fire'?2:0);
   if(m==='rolling-flame'||m==='ice-sheet'){
    A.record(s,k,p,[],{zone:cells,place,dc:s.seats[k].dc});
    if(m==='ice-sheet')return result;
   }
   const roll=e.damage?dice(e.damage):null;
   if(roll)result.roll=roll;
   if(m==='exp-discordant-burst')result.pulse=dice(e.regardlessOfSave.damage);
   // Resolve saves against the same initial targets before applying the shared damage.
   const saves=ids.map(t=>e.save&&(m!=='exp-discordant-burst'||t===o.target)?A.saving(ctx,s,k,t,e.save,draw):null);
   for(const [i,t] of ids.entries()){
    const v=s.units[t],save=saves[i],entry={save};
    if(m==='exp-discordant-burst'){
     if(t===o.target)entry.primary=X.harm(s,k,t,'thunder',roll.sum,save.passes,draw,ctx.checkFocus);
     if(v.hp)entry.pulse=X.harm(s,k,t,'thunder',result.pulse.sum,false,draw,ctx.checkFocus);
    }else{
     const type=e.damage?.type??'fire',sum=roll?.sum??e.tick.fire;
     Object.assign(entry,X.harm(s,k,t,type,sum,!!save?.passes,draw,ctx.checkFocus));
     if(save&&!save.passes&&v.hp){
      if(e.condition==='prone'&&!X.immune(s,t,'prone')){v.prone=true;entry.prone=true}
      if(m==='frozen-rain'||m==='exp-crushing-force'){
        const r=A.record(s,k,p,[t],{dc:s.seats[k].dc});
        if(m==='exp-crushing-force')r.duration='target-next-turn-end';
      }
     }
    }
    result.outcomes.push(entry);
   }
   return result;
 }};
}
function tick(ctx,s,k,receipt,draw){
 const u=s.units[k];
 if(!u.hp||u.dead||u.kind==='object'||!point(u.position))return;
 const effects=new Set();
 for(const row of s.school.rows){
   const owner=row.owner;
   if(effects.has(row.mode)||!u.hp||row.link!==undefined&&s.seats[owner].concentration?.school!==row.link)continue;
   let type='fire',amount,roll;
   if(row.mode==='rolling-flame'&&row.place===u.place&&row.zone.some(c=>same(c,u.position)))amount=5;
   else if(row.mode==='fire-form'&&owner!==k&&X.near(s,k,owner,5)||row.mode==='combustion'&&row.targets.includes(k)){
     roll=R.dice(draw,6,row.mode==='fire-form'?3:1,X.focus(s,owner)==='mastery-of-fire'?2:0);amount=roll.sum;
   }else if(row.mode==='radiant-beam'&&row.targets.includes(k)){
     const save=A.saving(ctx,s,owner,k,'dex',draw,row.dc);
     (receipt.repeats??=[]).push(save);if(save.passes)ctx.end(s,owner);continue;
   }else continue;
   effects.add(row.mode);
   const damage=X.harm(s,owner,k,type,amount,false,draw,ctx.checkFocus);
   (receipt.hazards??=[]).push({mode:row.mode,...(roll?{roll}:{}),...damage});
 }
}
module.exports={modes,prepare,tick};
