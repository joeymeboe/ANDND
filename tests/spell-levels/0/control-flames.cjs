'use strict';
// Measured public fixtures. Every cast, including the second seat's
// concurrent alteration, goes through a real cantrip grant and journal.
const assert=require('node:assert/strict'),eq=assert.deepEqual;
const {fixture,grant,none,scene:baseScene}=require('../../spell-world/authority.cjs');
const {p,cold}=require('../../spell-world/travel.cjs');
const {hash}=require('../../../campaign/spell-world/surfaces.cjs');
const {wall}=require('../../../campaign/spell-world/space.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {next}=require('../../../game/spell-timing.js');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const h=require('../../../campaign/spell-levels/0/control-flames.cjs');
const ember=(name,q,burning=true)=>({kind:'object',instance:'wood-'+name,normalFlame:true,
  place:'room',position:p(q,0),flammable:true,carriedBy:null,wornBy:null,destroyed:false,
  burning,...burning?{flameSerial:'ember-'+name}:{},occupies:false});
function scene(s,k){
  const frame=baseScene(s,k);
  for(const e of frame.entities)if(s.units[e.id].kind==='object'){e.kind='object';e.team='neutral'}
  return frame;
}
function setup(actor,react=false){
  const {s,other}=fixture(actor,h.id,0,{counter:react,build:h.handler});
  if(!react)s.casters[other]=grant(other,h.id);
  s.casters[actor].components.canSpeak=false;
  Object.assign(s.units,{log:ember('log',12),coal:ember('coal',12),fuel:ember('fuel',13,false),
    lantern:ember('lantern',4),candle:ember('candle',6),brazier:ember('brazier',7),
    magical:{...ember('magical',12),normalFlame:false}});
  const options={
    one:{token:'log',mode:'light',appearanceReviewed:true,areaFactor:2,color:'amber'},
    two:{token:'lantern',mode:'light',appearanceReviewed:true,areaFactor:0.5},
    three:{token:'candle',mode:'shape',appearanceReviewed:true,simple:true,
      form:'creature',symbol:'owl',animation:'soar'},
    four:{token:'brazier',mode:'light',appearanceReviewed:true,color:'blue'},
    five:{token:'log',mode:'extend',fuelReviewed:true,ordinaryFuel:true,direction:p(1,0),fuel:'fuel'},
    six:{token:'log',mode:'quench',complete:true},
    seven:{token:'coal',mode:'light',appearanceReviewed:true,color:'green'},
    eight:{token:'fuel',mode:'extend',fuelReviewed:true,ordinaryFuel:true,direction:p(-1,0),fuel:'log'}
  };
  const lookup=(state,k)=>Object.fromEntries(Object.entries(options).map(([id,o])=>[id,{
    actor:k,spell:h.id,rank:0,subjects:[],reviewed:true,revision:state.revision,stamp:state.sceneStamp,
    place:'room',visible:true,fits:true,...o}]));
  const handlers=[h.handler(lookup),...(react?[counter]:[])];
  const engine=create(library,scene,handlers);
  const choice=(st,decision)=>({schema:1,actor:st.turn.active,id:h.id,mode:'cantrip',provider:'class',
    revision:st.revision,rank:0,trigger:null,targets:[],decision,
    point:{...st.units[options[decision].token].position}});
  const confirm=(st,id)=>{
    const q=choice(st,id),quote=engine.quote(st,q);
    eq(quote.pool,null);assert(!/amber|soar|wood-|ember-|lantern|coal|brazier|candle|fuel|areaFactor/.test(JSON.stringify(quote)));
    return {kind:'confirm',choice:q,quote,replace:null};
  };
  const reader=segment(library,scene,s,handlers,{execute(state,cmd,draw){
    if(cmd.kind==='confirm')return engine.commit(state,cmd.choice,cmd.quote,null,draw);
    if(cmd.kind==='respond')return engine.respond(state,cmd.command,draw);
    if(cmd.kind==='dismiss')return h.dismiss(state,cmd);
    assert(cmd.kind==='next'&&state.revision===cmd.revision);
    return {...state,turn:next(state.turn,cmd.actor),turnNo:state.turnNo+1,revision:state.revision+1};
  }});
  return {s,other,options,engine,choice,confirm,reader};
}
const view=(s,k)=>h.presentation(s,'room',k);
function simultaneous(actor){
  const {s,other,reader,confirm}=setup(actor),original=cold(s);
  let rec=reader.begin(),casts=0;
  function push(command){
    const state=rec.state,prior=cold(state);
    rec=reader.append(cold(rec),command,none);
    eq(state,prior);eq(rec.state.casters,s.casters);eq(rec.state.revision,state.revision+1);
    eq(rec.state.turn.actions,Number(command.kind==='next'));
    eq(rec.state.clock,s.clock);
    if(command.kind==='confirm'){
      casts++;eq(rec.state.last.rolls,[]);
      assert.throws(()=>reader.append(rec,command,none));
    }
    return rec.state;
  }
  const turn=k=>push({kind:'next',revision:rec.state.revision,actor:k});
  const cast=id=>push(confirm(rec.state,id));
  const first=cast('one'),instance=first.last.local.instance;
  eq(first.units,s.units);eq(first.effects[0].until,s.clock+3600);
  eq(view(first,'log'),{brightAreaFactor:2,dimAreaFactor:2,color:'amber',shape:null});
  eq(view(advance(first,3599),'log'),view(first,'log'));eq(view(advance(first,3600),'log'),null);
  const dismiss=(t,who=actor)=>({kind:'dismiss',actor:who,stamp:t.sceneStamp,reviewed:true,revision:t.revision,instance});
  assert.throws(()=>h.dismiss(first,dismiss(first)));
  const opp=turn(other);assert.throws(()=>h.dismiss(opp,dismiss(opp,other)));
  cast('seven');turn(actor);
  assert.throws(()=>confirm(rec.state,'one'));
  const second=cast('two');eq(view(second,'lantern'),{brightAreaFactor:0.5,dimAreaFactor:0.5,color:null,shape:null});
  turn(actor);
  const third=cast('three');eq(view(third,'candle').shape,{form:'creature',symbol:'owl',animation:'soar'});
  eq(h.active(third,'room').length,4);
  const cap=turn(actor);assert.throws(()=>confirm(cap,'four'));
  const quiet=cold(cap);quiet.effects[0].suppressed=true;
  eq(view(quiet,'log'),null);assert.throws(()=>confirm(quiet,'four'));
  const spread=cast('five');
  assert(spread.units.fuel.burning&&spread.units.log.burning&&spread.units.fuel.normalFlame);
  eq(spread.effects,cap.effects);eq(view(spread,'fuel'),null);
  eq(spread.units[other],s.units[other]);eq(spread.units.watcher,s.units.watcher);
  const release=turn(actor),cmd=dismiss(release);
  for(const bad of [{reviewed:false},{revision:1},{instance:99},{stamp:'gone'}])
    assert.throws(()=>h.dismiss(release,{...cmd,...bad}));
  const ended=push(cmd);eq(view(ended,'log'),null);assert.throws(()=>h.dismiss(ended,cmd));
  eq(h.active(ended,'room').length,3);eq(ended.units,spread.units);
  turn(actor);const blue=cast('four');eq(view(blue,'brazier').color,'blue');
  eq(view(blue,'brazier').brightAreaFactor,1);
  const restored=reader.restore(cold(rec));eq(restored,blue);eq(s,original);
  const modified=cold(rec);modified.state.units.fuel.burning=false;assert.throws(()=>reader.restore(modified));
  return {journal:hash(rec),casts,concurrent:4,expired:hash(advance(blue,3600))};
}
function relight(actor){
  const {reader,confirm,other}=setup(actor);
  let rec=reader.begin();
  function cast(id,k){
    if(k)rec=reader.append(rec,{kind:'next',actor:k,revision:rec.state.revision},none);
    rec=reader.append(rec,confirm(rec.state,id),none);
    return rec.state;
  }
  const first=cast('one'),replacement=cold(first);
  replacement.units.log.flameSerial='other';eq(view(replacement,'log'),null);
  const soaked=cold(first);soaked.units.log.burning=false;
  eq(h.reconcile(soaked).effects,[]);eq(h.reconcile(soaked).revision,soaked.revision);
  const original=cast('seven',other);eq(h.active(original,'room').length,2);
  cast('five',actor);
  const off=cast('six',actor);
  eq(off.effects,[]);assert(!off.units.log.burning&&!off.units.coal.burning);
  assert(off.units.magical.burning&&off.units.fuel.burning&&off.units.lantern.burning);
  const lit=cast('eight',other);assert(lit.units.log.burning);
  assert.notEqual(lit.units.log.flameSerial,first.units.log.flameSerial);
  eq(view(lit,'log'),null);eq(lit.effects,[]);eq(reader.restore(cold(rec)),lit);
  return {relight:hash(rec),casts:5};
}
function controls(actor){
  const {s,options,choice,engine,confirm}=setup(actor);
  const denied=(id='one',st=s)=>assert.throws(()=>engine.quote(st,choice(st,id)));
  const q=choice(s,'one'),quote=confirm(s,'one').quote;
  eq(s.casters[actor].characterLevel,13);eq(s.casters[actor].cls,'wizard');
  const absent=cold(s);delete absent.casters[actor];denied('one',absent);
  for(const patch of [{point:p(11,0)},{rank:1},{targets:['watcher']},{decision:'unknown'},{mode:'slot'}])
    assert.throws(()=>engine.quote(s,{...q,...patch}));
  for(const [obj,name,value,id] of [[s.units.log,'burning',false],[s.units.log,'hidden',true],
    [s.units.log,'normalFlame',false],[s.units.log,'position',p(13,0)],[s.units.log,'destroyed',true],
    [s.casters[actor].components,'freeHands',0],[options.one,'visible',false],[options.one,'fits',false],
    [options.one,'reviewed',false],[options.one,'appearanceReviewed',false],[options.one,'areaFactor',3],
    [options.one,'color','arbitrary text'],[options.three,'simple',false,'three'],
    [options.three,'animation','script()','three'],[options.six,'complete',false,'six'],
    [s.units.fuel,'flammable',false,'five'],[s.units.fuel,'carriedBy',actor,'five'],
    [s.units.fuel,'heldBy',actor,'five'],[s.units.fuel,'burning',true,'five'],
    [s.units.fuel,'destroyed',true,'five'],[s.units.fuel,'hidden',true,'five'],
    [options.five,'direction',p(2,0),'five'],[options.five,'direction',p(-1,0),'five'],
    [options.five,'fuelReviewed',false,'five']]){
    const prior=obj[name];obj[name]=value;denied(id);
    if(prior===undefined)delete obj[name];else obj[name]=prior;
  }
  s.blocked=12;denied();delete s.blocked;
  const blocked=wall(s,s.revision,'barrier',{place:'room',edges:[[p(12,0),p(13,0)]]});
  denied('five',blocked);
  for(const pending of ['pendingContacts','pendingFall','focusSave','review','spellPath'])
    denied('one',{...s,[pending]:{}});
  const changed=cold(s);changed.units.log.flameSerial='fresh';
  assert.throws(()=>engine.commit(changed,q,quote,null,none));
  options.one.areaFactor=0.5;assert.throws(()=>engine.commit(s,q,quote,null,none));
}
function response(actor,kind){
  const {s,reader,engine,confirm,other}=setup(actor,true);
  const rec=reader.append(reader.begin(),confirm(s,'five'),none);
  assert(rec.state.interrupt);eq(rec.state.units,s.units);
  const command=engine.offers(rec.state).find(x=>x.kind===kind&&(kind==='pass'||x.approval.rank===3));
  const done=reader.append(cold(rec),{kind:'respond',command},none);
  const n=reader.restore(cold(done));eq(n,done.state);eq(n.turn.actions,0);
  eq(n.casters[actor],s.casters[actor]);
  eq(n.casters[other].pools['slot-3'].remaining,s.casters[other].pools['slot-3'].remaining-Number(kind==='counter'));
  if(kind==='counter'){assert(n.last.countered);eq(n.units,s.units)}
  else assert(n.units.fuel.burning);
  return hash(done);
}
function test(actor){
  controls(actor);
  return {actor,id:h.id,rank:0,actionsPerCast:1,slotSpent:0,visuals:simultaneous(actor),
    cleanup:relight(actor),pass:response(actor,'pass'),counter:response(actor,'counter')};
}
function run(){return ['hero','ally'].map(test)}
module.exports={run,test};
if(require.main===module)console.log(JSON.stringify(run()));
