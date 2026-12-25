'use strict';
// Supply an existing effect on its next turn. Initial casting was checked
// separately. Here only the later controls, confirmation and journal change.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open}=require('../campaign/session-journal40.cjs');
const {connect}=require('../campaign/spell-reader.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {build}=require('./spell-world/encounter.cjs');
const actor='hero',play='d'.repeat(32),rules='3'.repeat(64);
function setup(id){
  const rank=library.lookup(id).level;
  const h=require('../campaign/spell-levels/'+rank+'/'+id+'.cjs');
  const {initial,frame,g}=build('board',actor,2),{encounter,...state}=initial;
  g.permitted[actor]=[id];
  state.revision=5;state.turnNo=3;
  const instance=2,link={spell:id,caster:actor,target:actor,rank,instance,concentration:true,start:0,until:60,dc:17};
  const plan={id,instance,label:'Near the gate'};
  state.effects=[link];
  for(const u of Object.values(state.units)){
    u.saves={con:0,dex:0};u.grounded=true;
  }
  if(id==='melfs-minute-meteors'){
    plan.decision='aim-private';
    state.meteorOffers={[actor]:{[plan.decision]:{actor,stamp:state.sceneStamp,
      revision:state.revision,reviewed:true,points:[state.units.guardian.position]}}};
    Object.assign(link,{remaining:5,lastTurn:1});
  }else if(id==='holy-weapon'){
    Object.assign(link,{target:'blade',weapon:'inventory-a'});
    state.units.blade={hp:1,kind:'object',instance:'inventory-a',destroyed:false,position:{q:2,r:4,z:0}};
    frame.units.blade={hp:1,position:state.units.blade.position};
    plan.targets=['guardian'];
  }else if(id==='feign-death'){
    Object.assign(link,{target:'ally',concentration:false});
    plan.target='ally';plan.label='Companion';
  }else if(id.startsWith('investiture-')){
    if(id!=='investiture-of-stone')plan.point={q:3,r:5,z:0};
    plan.label=id==='investiture-of-stone'?'Nearby ground':'East';
  }else if(id==='mislead'){
    link.double={place:'yard',position:state.units.hero.position};
    link.origin='self';plan.kind='switch';plan.label='See through the double';
  }else{
    link.castTurn=1;plan.target='ally';plan.label='Companion';
  }
  const options={library,handlers:[h],geometryFor:()=>g,plans:()=>[],ongoing:()=>[plan]};
  return {state,frame,options};
}
module.exports={setup};
function trial(id){
  const {state,frame,options}=setup(id);
  let store,reader,view,draws=0;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-follow-'));
  function reopen(){
    store?.close();store=open(dir);
    reader=connect({store,play,rules,state,frame,options,draw:()=>{draws++;return 1}});
  }
  function choose(verb){
    const {revision,actor,stamp,actions}=view;
    const row=actions.find(a=>a.verb===verb);
    assert.ok(row,id+' missing '+verb);
    if(verb!=='cancel')assert.match(row.label,/No new slot/);
    const request={actor,stamp,revision,id:row.id,operation:String(revision+1).padStart(32,'0')};
    view=reader.choose(request);return request;
  }
  try{
    reopen();view=reader.start();
    assert.doesNotMatch(JSON.stringify(view),/inventory-a|aim-private|guardian|instance|points/);
    choose('ability');choose('cancel');choose('ability');
    assert.equal(draws,0);reopen();assert.deepEqual(reader.view(),view);
    const request=choose('confirm'),count=draws;
    reopen();assert.deepEqual(reader.choose(request),view);
    const next=reader.snapshot().state;
    assert.equal(draws,count);assert.equal(next.revision,state.revision+1);
    assert.deepEqual(next.casters,state.casters);assert(!view.actions.length);
    if(id==='melfs-minute-meteors'){assert.equal(next.effects[0].remaining,4);assert(count>0)}
    if(id==='holy-weapon'){assert(next.lastBurst.events.length===1);assert(count>0)}
    if(id==='fizbans-platinum-shield')assert.equal(next.effects[0].target,'ally');
    if(id==='mislead')assert.equal(next.effects[0].origin,'double');
    if(id.startsWith('investiture-'))assert(next.turn.actions===0&&next.lastInvestiture.hits.length&&count>0);
    else if(id==='feign-death')assert(!next.effects.length&&next.turn.actions===0);
    else assert(!next.turn.bonus);
    console.log('PASS',id,'cancel, reopen, confirm, lost reply, no new slot');
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
if(require.main===module)for(const id of ['melfs-minute-meteors','holy-weapon','fizbans-platinum-shield','feign-death',
  'investiture-of-flame','investiture-of-ice','investiture-of-stone','mislead'])
  if(!process.argv[2]||process.argv.slice(2).includes(id))trial(id);
