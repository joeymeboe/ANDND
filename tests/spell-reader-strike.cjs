'use strict';
// Join the paired reader to the measured room fixture from world-r43.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {assert,point:p,setup}=require('./dm-spell-instant.cjs');
const {open}=require('../campaign/session-journal40.cjs');
const {connect}=require('../campaign/spell-reader.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const steel=require('../campaign/spell-levels/5/steel-wind-strike.cjs');
function run(move){
  const actor=move?'hero':'ally',{s,other}=setup(steel,actor,5,'room');
  s.areas={};s.turnNo=2;
  s.casters[actor].components={freeHands:0,canSpeak:false,armorProficient:true,focusTypes:[],items:[
    {id:'token',type:steel.material.id,owner:actor,quantity:1,copper:10,held:true}]};
  s.units[other].position=p(6);s.units.guardian.position=p(2);
  Object.assign(s.localChoice,{kind:'strike',place:'room',attackVisibilityReviewed:true});
  const frame={actor,mode:'room',actions:1,foeIds:['guardian'],source:'room',
    units:Object.fromEntries(Object.entries(s.units).map(([id,u])=>[id,{hp:u.hp,position:u.position}]))};
  const {cells,links}=s.places.room;
  const geometryFor=st=>({mode:'room',id:'room',stamp:s.sceneStamp,feet:5,cells,links,
    observers:{[actor]:{ids:Object.keys(st.units),cells}},permitted:{[actor]:[steel.id]},
    rays:cells.flatMap(from=>cells.map(to=>({from,to,clear:true,visible:true,cover:0})))});
  const options={geometryFor,library,worldArrivals:true,handlers:[steel],
    plans:st=>st.revision===1?[{id:steel.id,targets:['guardian',other],target:'Two targets',decision:'opaque'}]:[],
    transitions:()=>[{key:'leave',label:'Leave room'}],transition:()=>assert.fail(),
    strikeDestination:st=>({label:'Beside companion',proof:{...s.localChoice,kind:'destination',token:'private-square',
      position:p(7),revision:st.revision,arrivalReviewed:true,landAllowed:move,beside:other}})};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-strike-'));
  let store,reader,rolls=0;
  function reopen(){
    store?.close();store=open(dir);
    reader=connect({store,play:'e'.repeat(32),rules:'9'.repeat(64),state:s,frame,options,
      draw:n=>{assert.equal(n,20);rolls++;return 1}});
  }
  const cmd=(v,i)=>({revision:v.revision,actor,stamp:v.stamp,id:v.actions[i].id,operation:String(v.revision+1).repeat(32)});
  try{
    reopen();
    const first=reader.start();
    assert.match(first.actions[0].label,/Steel Wind Strike/);
    const review=reader.choose(cmd(first,0));
    const prompt=reader.choose(cmd(review,0));
    const labels=['Stay here'];if(move)labels.push('Teleport · Beside companion');
    assert.deepEqual(prompt.actions.map(a=>a.label),labels);
    assert(prompt.pending&&reader.snapshot().changes.held);
    assert.doesNotMatch(JSON.stringify(prompt),/private-square|guardian|position|instance/);
    assert.throws(()=>reader.injury(prompt.revision,'8'.repeat(32)));
    reopen();assert.deepEqual(reader.view(),prompt);
    const req=cmd(prompt,Number(move));
    const end=reader.choose(req);assert(!end.pending);
    reopen();assert.deepEqual(reader.choose(req),end);
    const {state:n,changes}=reader.snapshot();
    assert(!changes.held&&!n.steelWind&&!n.strikeLabel&&!n.localChoice);
    assert.deepEqual(n.encounter.units[actor].position,p(move?7:0));
    assert.deepEqual(n.units[actor].position,n.encounter.units[actor].position);
    assert.equal(n.casters[actor].pools['slot-5'].remaining,s.casters[actor].pools['slot-5'].remaining-1);
    assert.equal(rolls,2);
    console.log('PASS',actor,n.last.local.arrival,'cold prompt, retry, one slot, two attacks');
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
run(true);run(false);
