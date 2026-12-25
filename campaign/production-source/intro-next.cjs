'use strict';
// Offline review only. Reconcile a host-supplied measured pose with one
// authenticated story checkpoint. The two grids have different origins.
// Never convert the reader's scenic coordinates to survey coordinates.
const {Area:A,AreaPlay:P,AreaStore:S}=require('../game-runtime.cjs');
const {compile,same}=require('../room-survey.cjs');
const {staging}=require('../room-seating.cjs');
const {fields,check,plain,digest}=require('../rules-expansion/record.cjs');
const copy=structuredClone;
const pins=Object.freeze({
  area:'71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a',
  geometry:'1a986afb5ab10e79fa2d6bb683212cee2be2ef3eddf02cb49536c01ddc521801'
});
const tag=x=>digest(A.canonical(x));
const actors=['hero','ally'];
const partner=a=>actors[1-actors.indexOf(a)];
const pairKey=(a,b)=>a.join(',')+'|'+b.join(',');

// Fewest cardinal steps across both actors. Each transition moves exactly
// one actor into a vacant center. Crossing is a separate operation.
function planner(scene) {
  const seats=staging(scene);
  function owner(p){
    const c=scene.get(p);
    check(c&&!c.solid&&c.place);
    return c.place;
  }
  function valid(pose){
    plain(pose);
    fields(pose,['revision','actor','grouped','positions']);
    fields(pose.positions,actors);
    const {revision,actor,grouped,positions}=pose;
    check(Number.isSafeInteger(revision)&&revision>=0&&actors.includes(actor)&&typeof grouped==='boolean');
    const a=positions[actor],b=positions[partner(actor)],first=owner(a),second=owner(b);
    check(!same(a,b)&&(!grouped||first===second));
    return first;
  }
  function approach(pose,route,allowed){
    const first=valid(pose),who=pose.actor,other=partner(who);
    check(typeof route==='string'&&allowed instanceof Set&&allowed.has(route));
    const side=scene.available(first,allowed).find(l=>l.route===route);
    check(side&&!['exterior','landing'].includes(side.kind));
    check(owner(side.at)===first&&owner(side.landing)===side.to);
    const a=pose.positions[who],b=pose.positions[other];
    // Fail before offering the walk when the far side cannot seat the party.
    check(pose.grouped?seats.adjacent(side.landing).length>0:!same(b,side.landing));
    const q=[{a,b,parent:null,step:null}],seen=new Set([pairKey(a,b)]);
    for(const row of q){
      if(same(row.a,side.at)&&(!pose.grouped||seats.adjacent(row.a).some(p=>same(p,row.b)))){
        const steps=[];
        for(let x=row;x.parent;x=x.parent)steps.push(x.step);
        const at={...pose,positions:{[who]:row.a,[other]:row.b}};
        const crossing=seats.prepare(at,route,allowed);
        const feet={hero:0,ally:0};
        for(const m of steps)feet[m.actor]+=scene.input.feet;
        return copy({steps:steps.reverse(),feet,crossing});
      }
      for(const id of pose.grouped?[who,other]:[who]){
        const lead=id===who,old=lead?row.a:row.b;
        for(const to of seats.adjacent(old)){
          const next=lead?[to,row.b]:[row.a,to];
          if(same(...next))continue;
          const key=pairKey(...next);
          if(seen.has(key))continue;
          seen.add(key);
          q.push({a:next[0],b:next[1],parent:row,step:{actor:id,from:old,to}});
        }
      }
    }
    check(false);
  }
  return Object.freeze({valid,approach});
}

function review(areaText,surveyText){
  check(typeof areaText==='string'&&typeof surveyText==='string');
  check(digest(areaText)===pins.area&&digest(surveyText)===pins.geometry);
  const area=A.read(areaText);
  const scene=compile(JSON.parse(surveyText).plan,area);
  const plan=planner(scene),seat=staging(scene);
  const basis=tag(['intro-next.1',pins]);
  function validate(state,head){
    fields(state,['basis','play','positions']);
    check(state.basis===basis&&head===tag(state));
    const p=state.play;
    check(p.writer==='app'&&!p.trip&&!p.ending&&!p.lostAlly);
    S.inspect({area,play:p,board:null,draft:''},true);
    const pose={revision:p.revision,actor:p.actor,grouped:p.grouped,positions:state.positions};
    plan.valid(pose);
    for(const k of actors)check(scene.get(pose.positions[k]).place===p.at[k]);
    return pose;
  }
  // The independently verified host supplies this initial pose once. The
  // digest must stay with it, outside any untrusted checkpoint or command.
  function begin(play,positions){
    const state={basis,play:copy(play),positions:copy(positions)},head=tag(state);
    validate(state,head);
    return {state,head};
  }
  const permissions=p=>new Set(P.options(area,p).filter(o=>o.verb==='go').map(o=>o.id));
  function prepare(state,head,route){
    const pose=validate(state,head);
    const result=plan.approach(pose,route,permissions(state.play));
    return {basis,head,route,...result};
  }
  return Object.freeze({begin,validate,prepare,basis});
}
module.exports={planner,review,pins};
