'use strict';
// Reader-backed review of the owner's reversible approach policies. No host
// writer or production grant. One acknowledgement per step, including either
// change in party grouping. The host stores the latest cursor independently.
const {review}=require('./intro-next.cjs');
const {Area:A,AreaPlay:P}=require('../game-runtime.cjs');
const {compile}=require('../room-survey.cjs');
const {propose,verify}=require('../map-audit28.cjs');
const {fields,plain,check,digest}=require('../rules-expansion/record.cjs');
const tag=x=>digest(A.canonical(x));
const same=(a,b)=>tag(a)===tag(b);
const choices=(a,s)=>new Set(P.options(a,s).filter(o=>o.verb==='go').map(o=>o.id));

function reviewReturn(raw,geometry){
  const opening=review(raw,geometry);
  const a=A.read(raw),scene=compile(JSON.parse(geometry).plan,a);
  const step=(s,x)=>P.step(a,s,P.request(a,s,x));
  function build(origin,head,order){
    plain(order);
    fields(order,['route','mode','policy']);
    const {route,mode,policy}=order;
    check(typeof route==='string'&&['pair','threshold','wait'].includes(mode));
    check(policy==='default'||mode==='pair'&&policy==='restore-seat');
    const start=opening.validate(origin,head);
    check(start.grouped&&!origin.play.pending);
    const together=mode==='pair',split={verb:'group'},cross={verb:'go',id:route};
    // Derive the permission on each side from that visit and that leader.
    // Another reader's return journey grants no permission here.
    const outbound=together?origin.play:step(origin.play,split);
    const forward=choices(a,outbound);
    check(forward.has(route));
    const predicted=step(outbound,cross);
    const reverse=choices(a,predicted);
    check(reverse.has(route));
    const plan=propose(scene,start,route,forward,reverse,mode,policy);
    check(!plan.hold);
    verify(scene,start,plan,forward,reverse,policy);
    const steps=[],snapshots=[{state:origin,head}];
    function add(verb,result,details={}){
      const before=snapshots.at(-1);
      steps.push({verb,leader:start.actor,route,mode,policy,before:before.head,after:result.head,...details});
      snapshots.push(result);
    }
    function group(verb){
      const {state,head}=snapshots.at(-1);
      check(state.play.grouped===(verb==='split'));
      add(verb,opening.update(state,head,split));
    }
    function walk(verb,path){
      const {state}=snapshots.at(-1);
      check(same(state.positions,path[0]));
      if(path.length===1)return;
      const feet={hero:0,ally:0};
      for(let i=1;i<path.length;i++){
        const movers=['hero','ally'].filter(k=>!same(path[i-1][k],path[i][k]));
        check(movers.length===1&&(state.play.grouped||movers[0]===start.actor));
        feet[movers[0]]+=scene.input.feet;
      }
      add(verb,opening.begin(state.play,path.at(-1)),{path,feet});
    }
    function move(verb,positions){
      const {state,head}=snapshots.at(-1);
      const draft=opening.prepare(state,head,route);
      check(draft.steps.length===0);
      let result=opening.settle(state,head,draft);
      if(verb==='return'&&policy==='restore-seat'){
        // The optional alternate landing is only the proven inverse seat.
        // It expires on any intervening move or party/leadership change.
        check(steps.at(-1).verb==='visit'&&same(state.positions,plan.across.positions));
        check(same(plan.out.at(-1),positions)&&same(result.state.positions[start.actor],positions[start.actor]));
        result=opening.begin(result.state.play,positions);
      }
      check(same(result.state.positions,positions));
      add(verb,result,{from:state.positions,to:positions});
    }
    if(mode==='wait')group('split');
    walk('approach',plan.out);
    if(mode==='threshold')group('split');
    move('visit',plan.across.positions);
    check(same(snapshots.at(-1).state.play,predicted));
    move('return',plan.back.positions);
    if(mode==='threshold')group('regroup');
    walk('home',plan.home);
    if(mode==='wait')group('regroup');
    const last=snapshots.at(-1).state;
    check(last.play.grouped&&same(last.positions,start.positions)&&same(last.play.at,origin.play.at));
    check(same(last.play.rolls,origin.play.rolls)&&same(last.play.owners,origin.play.owners));
    check(steps.reduce((sum,x)=>sum+(x.feet?x.feet.hero+x.feet.ally:0),0)===plan.stepFeet);
    return {steps,snapshots};
  }
  function load(origin,head,order,i){
    const {steps,snapshots}=build(origin,head,order);
    check(Number.isSafeInteger(i)&&i>=0&&i<=steps.length);
    const cursor={basis:opening.basis,origin,head,order,i,current:snapshots[i].head};
    return structuredClone({cursor,receipt:tag(cursor),view:snapshots[i],next:steps[i]??null});
  }
  const begin=(origin,head,order)=>load(origin,head,order,0);
  function reopen(cursor,receipt){
    fields(cursor,['basis','origin','head','order','i','current']);
    check(tag(cursor)===receipt);
    const restored=load(cursor.origin,cursor.head,cursor.order,cursor.i);
    check(restored.receipt===receipt);
    return restored;
  }
  function advance(cursor,receipt,choice){
    plain(choice);
    const current=reopen(cursor,receipt);
    check(current.next&&same(current.next,choice));
    return load(cursor.origin,cursor.head,cursor.order,cursor.i+1);
  }
  return Object.freeze({begin,reopen,advance});
}
module.exports={reviewReturn};
