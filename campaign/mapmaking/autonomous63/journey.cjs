'use strict';
const {create,replay}=require('../v2/unified/reader.cjs');
const {index}=require('../../continuous-space.cjs');
const {same,hash}=require('./world.cjs');
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
function availability(g,s,a,viewer='player'){
  const r=a.rule,done=id=>s.used.includes(id)||s.fired.includes(id);
  const consumed=done(a.id);
  const removed=g.actions.some(x=>x.prop&&x.prop===a.prop&&x.verb==='take'&&done(x.id));
  const revealed=!r.revealAfter||done(r.revealAfter);
  const visible=revealed&&!removed&&!a.encounter&&(!r.viewer||r.viewer===viewer)&&!consumed&&
    (!r.resolve||s.active.includes(r.resolve));
  const person=a.person&&s.occupants.find(o=>o.id===a.person);
  const reach=a.named||same(s.at,a.approach??a.at);
  const enabled=visible&&reach&&(!r.requires||done(r.requires))&&(!a.person||
    !!person&&index(g).cell(person.at).neighbors.some(n=>same(s.at,n)));
  return {consumed,revealed,visible,enabled:!!enabled};
}
function hooks(g){
  return {
    gate:({id,open},s)=>{
      const key=g.locks[id];
      check(!open||!key||s.used.includes(key)||s.fired.includes(key),'locked '+id);
    },
    trigger:a=>({foes:a.rule.foes,result:a.encounter}),
    action:(a,s)=>{
      check(availability(g,s,a).enabled,'action unavailable '+a.id);
      return {verb:a.verb,target:a.prop??a.person??a.control??a.at,cost:a.cost};
    },
    resolve:a=>a.rule.resolve
  };
}
function choose(g,reader,id,via='menu'){
  const a=g.actions.find(q=>q.id===id);
  check(a&&availability(g,reader.state,a).enabled,'ineligible '+id);
  check(via==='menu'||a.prop&&['marker','object'].includes(via),'invalid action surface');
  return reader.dispatch({type:'act',id});
}
function snapshot(g,s,name){
  const on=g.placements.filter(p=>p.at[0]===s.at[0]);
  const spent=g.actions.filter(a=>s.used.includes(a.id));
  const removed=new Set(spent.filter(a=>a.verb==='take').map(a=>a.prop));
  const opened=new Map(spent.filter(a=>a.openModel).map(a=>[a.prop,a.openModel]));
  const placements=g.placements.filter(p=>!removed.has(p.id)).map(p=>opened.has(p.id)?
    {...p,model:opened.get(p.id),state:'open'}:p);
  const actions=g.actions.filter(a=>availability(g,s,a).enabled);
  const units=s.occupants.filter(o=>s.foes.includes(o.id)&&o.at[0]===s.at[0])
    .map(o=>({id:o.id,side:'enemy',point:index(g).point(o.at,[s.at[0],0,0])}));
  const local=g.actions.filter(a=>a.prop&&a.at[0]===s.at[0]);
  return {name,pan:true,at:s.at,geo:{...g,actions,placements},
    ...(units.length&&{combat:{positioned:true,units,moves:[],targets:[]}}),
    visible:on.filter(p=>!removed.has(p.id)).map(p=>p.id),hidden:[...removed],
    markers:local.filter(a=>actions.includes(a)).map(({id,prop})=>({id,prop})),
    hiddenMarkers:local.filter(a=>!actions.includes(a)).map(a=>a.id)};
}
// Select only currently legal prerequisites. An interrupted walk resumes
// from its committed prefix. No arbitrary teleports or injection of flags.
function journey(g){
  const h=hooks(g),trace=[],proof=[],recovery=[],views=[],holds=[],steps=[];
  let r=create(g,{closed:Object.keys(g.locks)},h);
  const snap=name=>views.push(snapshot(g,r.state,name));
  function record(x){
    trace.push(x);
    if(x.events.some(e=>e.type==='trigger'))snap('encounter-'+trace.length);
  }
  const restore=()=>{
    const save=JSON.parse(JSON.stringify(r.save()));
    const next=replay(g,save,h);
    check(next.head===r.head&&hash(next.state)===hash(r.state),'restore mismatch');
    recovery.push({index:trace.length,head:next.head,state:hash(next.state)});
    r=next;
  };
  const accomplished=id=>r.state.used.includes(id)||r.state.fired.includes(id);
  function visit(to){
    if(!to||same(r.state.at,to))return true;
    for(let i=0;i<g.edges.length+2;i++){
      const plan=r.query(to);
      if(!plan.path.length)return false;
      if(!plan.prefix.length){
        if(r.state.remaining===30)return false;
        record(r.dispatch({type:'end'}));continue;
      }
      const from=r.state.at;
      const x=r.dispatch({type:'move',to});record(x);
      let before=from,cost=0;
      for(const at of x.path){
        const edge=g.edges.find(e=>same(e.at,before)&&same(e.landing,at));
        check(edge,'missing edge '+before+'/'+at);
        cost+=edge.costFeet;steps.push([before,at,edge.costFeet]);before=at;
      }
      check(cost===x.cost&&same(before,r.state.at),'prefix charge mismatch');
      if(same(r.state.at,to))return true;
      if(x.events.length)return false;
    }
    throw Error('travel bound '+to);
  }
  try{
    snap('entry');
    const pending=new Set(g.actions.map(a=>a.id));
    const gates=new Set(Object.keys(g.locks));
    let limit=4*(pending.size+gates.size+1);
    while((pending.size||gates.size)&&limit-->0){
      const start=r.head;
      for(const route of [...gates]){
        if(!accomplished(g.locks[route]))continue;
        const e=Object.values(g.endpoints).find(e=>e.route===route);
        if(!visit(e.at)&&!visit(e.landing))continue;
        record(r.dispatch({type:'gate',id:route,open:true}));gates.delete(route);
      }
      for(const a of g.actions){
        if(!pending.has(a.id))continue;
        if(accomplished(a.id)){pending.delete(a.id);continue}
        if(a.encounter){
          visit(a.at);
          if(accomplished(a.id))pending.delete(a.id);
          continue;
        }
        const rule=a.rule;
        if(!availability(g,r.state,a).visible||rule.requires&&!accomplished(rule.requires))continue;
        if(!visit(a.approach??a.at)||!availability(g,r.state,a).enabled)continue;
        snap('approach-'+a.id);
        const before=r.save(),surfaces=a.prop?['object','marker','menu']:['menu'];
        const variants=surfaces.map(v=>choose(g,replay(g,before,h),a.id,v));
        check(new Set(variants.map(v=>v.head)).size===1,'entry mismatch '+a.id);
        const x=choose(g,r,a.id);record(x);
        check(x.head===variants[0].head,'action drift '+a.id);
        proof.push({id:a.id,surfaces,head:x.head,cost:x.cost,at:x.at});
        snap('after-'+a.id);
        restore();snap('reload-'+a.id);
        check(!availability(g,r.state,a).enabled,'double grant '+a.id);
        pending.delete(a.id);
      }
      if(start===r.head)break;
    }
    for(const id of pending)if(!accomplished(id))holds.push('unreachable action '+id);
    for(const id of gates)holds.push('locked route '+id);
    for(const [id,e] of Object.entries(g.endpoints)){
      if(steps.some(([a,b])=>same(a,e.at)&&same(b,e.landing)))continue;
      if(!visit(e.at)||!visit(e.landing)||!steps.some(([a,b])=>same(a,e.at)&&same(b,e.landing)))
        holds.push('unverified crossing '+id);
    }
    if(!visit(g.entry))holds.push('no legal return to entry');
    if(r.state.active.length)holds.push('unfinished encounter');
    snap('return');restore();
  }catch(e){holds.push(e.message)}
  return {holds,trace,proof,steps,recovery,views,save:r.save(),head:r.head,final:r.state};
}
module.exports={journey,snapshot,choose,hooks,availability};
