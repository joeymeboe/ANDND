'use strict';
// The desktop reader has already authenticated scene, head, play and
// preferences. Translate this decision's witnessed positions and opaque
// choices only. One turn in the rules may occupy several initiative cards.
const {Area:{valid},DMLink:{digest}}=require('./game-runtime.cjs');
const {combatPoints}=require('./connected-floors.cjs');
const P=require('./encounter-placement.cjs');
const T=require('./encounter-turns.cjs');
const sight=require('./creature-sight.cjs');
let profiles;
function project(s,scene,view){
  const f=s.fight,actor=s.actor,live=sight.enabled();
  valid(f.field&&!f.board&&f.party.includes(actor)&&f.order.includes(actor)&&
    f.order.includes('enemies')&&new Set(f.order).size===f.order.length&&
    f.order.every(k=>k==='enemies'||f.party.includes(k))&&f.order[f.index]);
  profiles??=require('./dm-house-sources43.cjs').sources().profiles.profiles;
  const content=P.survey().x.content,profile=profiles[f.id]??content?.profiles[f.id];
  valid(profile&&f.hp.length===(f.groups?.reduce((n,g)=>n+g.count,0)??profile.count));
  const floor=view.frame?.floor,node=content?.nodes[s.members[actor].place];
  const locate=node?at=>at&&node.byAt.has(String(at))?[...node.xy(at).map(n=>n+.5),0]:undefined:
    floor?combatPoints(s,floor):()=>undefined;
  const units=[],order=[],moves=[],targets=[],known=new Map();
  let active=f.order[f.index];
  function include(unit){
    order.push(unit.id);
    units.push(unit);
  }
  for(const key of f.order){
    if(key!=='enemies'){
      if(live&&key!==actor&&!sight.partyVisible(s,actor,key)){
        if(key===active){
          active='unseen';
          include({id:active,side:'party',name:'Unseen participant',anonymous:true});
        }
        continue;
      }
      const {name,cls}=s.sheets[key];
      const unit={id:key,name,role:cls,side:'party'};
      const health=key===actor?view.sheet:view.companion;
      if(health)Object.assign(unit,{hp:health.hp,max:health.max});
      const point=locate(s.members[key].position);
      if(point)unit.point=point;
      else if(live)unit.offMap=true;
      if(key===active&&key===actor&&!f.reaction&&!view.pending)unit.move=T.remaining(s,key);
      include(unit);
      continue;
    }
    // Never substitute a hidden origin for the witnessed edge of a large
    // creature. A footprint can expose several taps for one target.
    for(let i=0;i<f.hp.length;i++){
      if(!f.hp[i]||(live?!T.visible(s,actor,i):!f.origins[i]))continue;
      const points=T.visibleCells(s,actor,i).map(p=>locate(P.world(p))).filter(Boolean);
      if(!live&&!points.length)continue;
      const id=T.foeId(i);
      known.set(i,id);
      include({id,side:'enemy',number:i+1,name:T.foeName(f,profile,i),
        hp:f.hp[i],max:require('./unified-combat.cjs').profile(f,profile,i).hp,...(points.length?{point:points[0]}:{offMap:true}),...(points.length>1?{footprint:points}:{})});
    }
    if(active==='enemies'){
      // A reaction can interrupt an unseen attacker. Keep the decision
      // reachable without disclosing its identity, health or position.
      active=known.get(f.reaction?.i)??'enemies';
      if(active==='enemies')include({id:active,side:'enemy',name:'Unseen opponent'});
    }
  }
  const combat={v:1,round:f.round,active,order,units,moves,targets,positioned:true};
  if(f.reaction)combat.reaction=true;
  const m=s.members[actor];
  if(view.together&&floor&&f.party.length===2)
    combat.scenery=digest([s.play,m.place,m.facts||[],m.discoveries||[]]);
  valid(scene.actions.length===view.actions.length);
  scene.actions.forEach(({op,target:cmd,id,verb},i)=>{
    valid(view.actions[i].id===id&&view.actions[i].verb===verb);
    if(view.pending||view.aiming||f.reaction||f.strikeChoice||verb!=='tactic'||op!=='battle')return;
    if(cmd.action==='end')combat.end=id;
    else if(cmd.action==='move'){
      const point=locate(cmd.key);
      if(point)moves.push({point,id});
    }else{
      const unit=known.get(cmd.key)??(f.party.includes(cmd.key)&&(cmd.key!==actor||cmd.action==='mystic'&&cmd.mode!=='psychic-focus')?cmd.key:null);
      if(unit&&(!live||order.includes(unit)))targets.push({unit,id});
    }
  });
  if(live&&!view.pending&&!f.reaction&&active===actor&&combat.end){
    for(const u of units)if(u.number&&!targets.some(t=>t.unit===u.id))
      u.unavailable=f.used?'Action spent':!T.feet(s,actor,u.number-1)?'No clear line':'No legal attack in reach';
  }
  return combat;
}
module.exports={project};
