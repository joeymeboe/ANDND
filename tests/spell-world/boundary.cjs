// Join the real host menu, staged quotes, transitions and journal in a
// disposable directory. No campaign, account or installed client is read.
'use strict';
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {bind}=require('../../campaign/spell-journal.cjs'),{open}=require('../../campaign/session-journal40.cjs');
const {create}=require('../../campaign/spell-session.cjs');
const {transfer}=require('../../campaign/spell-world/transition.cjs');
const {setup}=require('./cast.cjs'),{library}=require('../spell-engine/pilot.cjs');
const bolt=require('../../campaign/spell-levels/0/fire-bolt.cjs');
const timing=require('../../game/spell-timing.js');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const copy=s=>JSON.parse(JSON.stringify(s));
function build(actor='hero',hidden=false){
  const {state:initial,choice,other}=setup('field',actor);
  initial.sceneStamp='start';initial.seen={[actor]:['public clue'],[other]:[]};
  initial.changes={gate:'open'};initial.controllers={[actor]:actor,[other]:other};
  const scenes={},routes={};
  const ids=['start','interior','yard','return'],modes=['field','room','board','field'];
  for(const [i,id] of ids.entries()){
    const {geometry:g}=setup(modes[i],actor);
    g.stamp=id;g.actor=i===2?other:actor;g.permitted[other]=['fire-bolt'];
    if(hidden)g.observers[other].ids.push('unseen');
    scenes[id]=g;
    if(!i)continue;
    const anchors=Object.fromEntries(Object.entries(initial.units).map(([k,u])=>[k,u.position]));
    if(hidden)anchors.unseen={q:3,r:2,z:0};
    routes[ids[i-1]]={allowed:true,from:ids[i-1],to:id,mode:modes[i],next:g.actor,seconds:6,
      newTurn:true,cells:g.observers[actor].cells,anchors};
  }
  if(hidden)initial.units.unseen={...initial.units.guardian,hidden:true,position:{q:3,r:2,z:0}};
  function candidates(s){
    const fresh={...choice,revision:s.revision};
    if(s.sceneStamp==='start')return [{choice:fresh,target:'Both adventurers'}];
    if(s.context!=='board')return [];
    const q={...fresh,actor:other,id:'fire-bolt',rank:0,mode:'cantrip'};
    return [{choice:{...q,targets:['unseen']},target:'Hidden occupant'},
      {choice:{...q,targets:['guardian']},target:'Guardian'}];
  }
  const handlers=[bolt],geometryFor=s=>scenes[s.sceneStamp];
  const session=create({library,handlers,geometryFor,candidates,
    transitions:s=>routes[s.sceneStamp]?[{label:'Continue',key:routes[s.sceneStamp].to}]:[],
    transition:(s,to)=>{const r=routes[s.sceneStamp];assert.equal(to,r.to);return transfer(s,r)}});
  return {initial,session,handlers,scenes,routes};
}
function play(actor,hidden,reopen){
  const f=build(actor,hidden),{initial,handlers,session,routes}=f;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-world-'));
  const play='4'.repeat(32),rules=digest([library.edition,'world-8']);
  let store;
  function restart(){
    store?.close();store=open(dir);return bind({store,play,library,initial,rules,handlers,session});
  }
  try{
    let api=restart(),s=api.start();
    const trace=[],publicViews=[],draws=[];
    const draw=n=>{draws.push(n);return n===20?13:n===10?5:2};
    const nope=()=>assert.fail('rerolled');
    function act(verb){
      const menu=session.menu(s,play);
      publicViews.push([menu.actions,menu.stamp]);
      const a=menu.actions.find(x=>x.verb===verb);assert(a);
      assert(!JSON.stringify(menu.actions).match(/binding|Hidden occupant|unseen|approval/));
      const command=menu.resolve(menu.stamp,a.id),rev=s.revision,id=(rev+1).toString(16).padStart(32,'0');
      const next=api.submit(rev,id,command,draw);
      if(reopen){
        api=restart();s=api.resume();assert.deepEqual(s,next);
        assert.deepEqual(api.submit(rev,id,command,nope),s);
      }else s=next;
      trace.push({revision:s.revision,mode:s.state.context,clock:s.state.clock,effects:s.state.effects.length,
        hp:s.state.units.guardian.hp,slots:s.state.casters[actor].pools['slot-1'].remaining});
    }
    act('ability');act('cancel');assert.deepEqual(s.state,initial);
    act('ability');act('confirm');assert.equal(s.state.effects.length,2);
    const paused=copy(s.state);paused.turn=timing.trigger(paused.turn,actor,1,1);
    assert.throws(()=>transfer(paused,routes.start));
    act('go');act('go');act('ability');act('confirm');act('go');
    assert.equal(s.state.units.guardian.hp,10);assert.equal(s.state.clock,18);
    assert.equal(s.state.casters[actor].pools['slot-1'].remaining,1);
    assert.deepEqual(s.state.effects.map(e=>e.until-s.state.clock),[42,42]);
    assert.deepEqual(s.state.changes,initial.changes);assert.deepEqual(s.state.controllers,initial.controllers);
    assert.deepEqual(s.state.seen,initial.seen);assert.deepEqual(draws,[20,4,10]);
    return {trace,draws,publicViews,state:digest(s.state)};
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
if(require.main===module){
  const report=[];
  for(const actor of ['hero','ally']){
    const continuous=play(actor,false,false);
    assert.deepEqual(play(actor,false,true),continuous);
    const twin=play(actor,true,true);
    assert.deepEqual(twin.publicViews,continuous.publicViews);
    report.push({actor,...continuous,publicViews:digest(continuous.publicViews),hiddenTwin:digest(twin.publicViews)});
  }
  console.log(JSON.stringify(report));
}
module.exports={build};
