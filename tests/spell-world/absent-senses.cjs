'use strict';
// One scoped observer at a time. No campaign, pairing or provider state.
const assert=require('node:assert/strict'),eq=assert.deepEqual;
const {load}=require('./pilot.cjs');
const {setup,cold,hash}=require('./knowledge.cjs');
const K=require('../../campaign/spell-rulings/knowledge.cjs');
const {receive}=require('../../campaign/spell-rulings/senses.cjs');
const {bind}=require('../../campaign/spell-world/targets.cjs');
const {adapt}=require('../../campaign/spell-world/scene.cjs');
const {returnAtStart}=require('../../campaign/spell-levels/5/temporal-shunt.cjs');
const {next}=require('../../game/spell-timing.js');
const effect=(target,condition)=>({spell:'blindness-deafness',caster:'guardian',rank:2,concentration:false,
  target,condition,conditionId:'senses-'+condition,instance:8,start:100,until:160});
function shunt(s,k){
  const u=s.units[k];
  s.shunted={[k]:{actor:k,origin:u.position,place:u.place,turn:4,instance:8,event:5,omitFromMemory:true}};
  u.place=null;delete u.position;
}
function geometry(actor,mode){
  const {state:s,geometry:g,other}=load(actor,mode,false);
  s.sceneStamp='here';s.clock=100;
  const scene=(x=s,k=actor)=>adapt(x,g,k);
  const aim=(t,k=other,sight=true)=>bind(t,actor,{kind:'either',range:60,sight},[k]).result;
  const legacy=cold(s);delete legacy.effects;
  eq(aim(scene(legacy)),aim(scene()));
  const blind=effect(actor,'blinded');
  s.effects=[blind];
  const t=scene(),from=s.units[actor].position,to=s.units[other].position;
  assert(t.known(actor,other)&&t.knownPoint(actor,to));assert(!t.known(other,actor));
  assert.throws(()=>aim(t));eq(aim(t,other,false).ids,[other]);
  assert(!t.ray(from,to).visible&&t.ray(from,to).clear);
  assert(scene(s,other).ray(to,from,actor).visible);
  g.perceives=()=>true;assert.throws(()=>aim(scene()));
  g.localSight=(observer,target)=>observer===actor&&target===other;
  eq(aim(scene()).ids,[other]);assert.throws(()=>aim(scene(),'guardian'));
  s.units[other].hidden=true;assert.throws(()=>aim(scene()));delete s.units[other].hidden;
  if(mode==='room'){
    const r=g.rays.find(x=>x.from===from&&x.to===to);
    Object.assign(r,{clear:false,visible:false,cover:null});assert.throws(()=>aim(scene()));
    Object.assign(r,{clear:true,visible:true,cover:0});
  }
  delete g.localSight;
  blind.suppressed=true;aim(scene());blind.suppressed=false;
  aim(scene({...s,clock:160}));
  s.units[actor].conditionImmunities=['blinded'];aim(scene());delete s.units[actor].conditionImmunities;
  s.effects=[effect(actor,'deafened')];aim(scene());
  s.effects=[{spell:'invisibility',condition:'invisible',target:other,rank:2,
    caster:other,instance:6,conditionId:'veil',start:100,until:160,concentration:true}];
  aim(scene());delete g.perceives;assert.throws(()=>aim(scene()));aim(scene(),other,false);
  s.effects=[];
  s.familiarSight={[actor]:{member:'owl',channel:'both',packet:'private',blinded:true,deafened:true}};
  g.localSight=()=>true;
  const remote=scene();assert(remote.known(actor,actor)&&!remote.known(actor,other));
  assert(!remote.knownPoint(actor,to)&&!remote.ray(from,to,other).visible);
  assert.throws(()=>aim(remote,other,false));assert(scene(s,other).known(other,actor));
  delete s.familiarSight;delete g.localSight;aim(scene());
  // A missing place on old frames must never draw the absent body back in.
  const old=cold(s);shunt(old,other);
  assert(!scene(old).entities.some(u=>u.id===other));assert.throws(()=>scene(old,other));
  for(const u of Object.values(s.units))u.place=mode==='room'?'room':'yard';
  const desync=cold(s);desync.units[other].place='banishment-4-0';delete desync.units[other].position;
  desync.banishmentTransit={[other]:{native:true,inside:'banishment-4-0'}};
  assert(!scene(desync).known(actor,other));assert.throws(()=>scene(desync,other));
  desync.units[other].place='other';desync.units[other].position=to;
  desync.banishmentTransit[other]={native:false,homePlane:'far'};
  assert(!scene(desync).known(actor,other));assert.throws(()=>scene(desync,other));
  shunt(s,other);
  g.objects[0].heldBy=other;
  g.objects.push({id:other,team:'neutral',position:to});
  const absent=scene(),left=absent.entities.map(x=>x.id);
  assert(!left.includes(other)&&!left.includes('book'));
  assert(!absent.ray(from,to,other).visible);assert.throws(()=>aim(absent,other,false));
  assert.throws(()=>scene(s,other));eq(scene(cold(s)).entities,absent.entities);
  if(mode==='room'){
    g.objects.pop();s.turn=next(s.turn,other);s.turnSerial=6;
    s.places={room:{authorized:true,cells:g.cells,links:[],landingComplete:true,landingOrder:g.cells}};
    s.walls={};
    const cmd={actor:other,kind:'turn-start',firstSince:4,turn:6,instance:8,event:5,
      revision:s.revision,stamp:s.sceneStamp,reviewed:true};
    const back=returnAtStart(cold(s),cmd);
    assert(scene(back).known(actor,other)&&scene(back).known(actor,'book'));
    eq(back.units[other].position,to);assert.throws(()=>returnAtStart(back,cmd));
  }
  return {mode,absence:hash(absent.entities),returnChecked:mode==='room'};
}
function observations(actor){
  const {s,other}=setup(actor),u=s.units[actor];
  u.reads=['common'];
  const base=['true-seeing','detect-magic'].map(spell=>({spell,caster:actor,target:actor,start:100,until:200}));
  s.effects=cold(base);
  const proof={stamp:s.sceneStamp,revision:s.revision,actor};
  const common={actor,permitted:true,feet:5,visible:true,subject:other};
  const facts=[
    {...common,kind:'appearance',actual:'Silk',apparent:'Stone',truesightApplies:true},
    {...common,kind:'heard',audible:true,language:'common',speaker:other,spoken:'Hello'},
    {...common,kind:'written',language:'common',words:'Welcome'},
    {...common,kind:'magic',publicLabel:'Badge',school:'illusion'},
    {...common,kind:'appearance',actor:other,apparent:'private'},
    {...common,kind:'appearance',omitFromMemory:true,apparent:'private'}
  ];
  const receipt={...proof,kind:'aura'},frame={...proof,facts};
  const lines=(state,scene=frame)=>K.perceive(state,actor,scene,receipt);
  const sense='You sense magic nearby.',aura='Badge · illusion';
  const heard=state=>receive(state,actor,{...proof,audience:actor,kind:'spoken',medium:'speech',
    language:'common',speaker:other,permitted:true,audible:true,silence:false,words:'Hello'});
  const truth=state=>receive(state,actor,{...proof,audience:actor,kind:'visual-illusion',
    clear:true,seeable:true,feet:5,permitted:true,words:'Silk'});
  eq(lines(s),['Silk','Hello','Welcome',sense,aura]);eq(heard(s),'Hello');eq(truth(s),'Silk');
  const prior=K.observe(s,actor,frame,receipt);eq(K.view(prior,actor).memories,lines(s));
  eq(K.view(prior,other).memories,[]);assert.throws(()=>K.perceive(s,other,frame,receipt));
  assert.throws(()=>K.observe(prior,actor,frame,receipt));
  const blind=effect(actor,'blinded'),deaf=effect(actor,'deafened');
  s.effects.push(blind);eq(lines(s),['Hello',sense]);eq(truth(s),null);
  eq(lines(s,{...frame,localSight:(k,id)=>k===actor&&id===other}),['Stone','Hello','Welcome',sense,aura]);
  eq(lines(s,{...frame,known:()=>false,localSight:()=>true}),['Hello',sense]);
  s.effects.push(deaf);eq(lines(s),[sense]);eq(heard(s),null);
  eq(lines({...s,clock:160}),['Silk','Hello','Welcome',sense,aura]);
  blind.suppressed=true;eq(lines(s),['Silk','Welcome',sense,aura]);
  s.effects=cold(base);u.canHear=false;eq(heard(s),null);delete u.canHear;
  const listening={...s,effects:[{spell:'modify-memory',instance:11,caster:other,target:actor,
    start:100,until:160,condition:'charmed',conditionId:'listener'}]};
  eq(K.perceive(listening,actor,{...frame,localSight:()=>true}),['Hello']);
  const sand={...s,places:{room:{authorized:true}},effects:[{spell:'wall-of-sand',instance:12,caster:other,target:other,
    start:100,until:160,concentration:true,surface:{place:'room',cells:[u.position]}}]};
  sand.units=cold(s.units);for(const x of Object.values(sand.units))x.place='room';
  eq(K.perceive(sand,actor,frame),['Hello']);assert(!K.localSenses(sand,other).blinded);
  for(const [spell,more] of [['project-image',{origin:'copy'}],['mislead',{origin:'double'}],
    ['beast-sense',{listening:true}]]){
    const swap={...s,effects:[{spell,caster:actor,concentration:true,start:100,until:200,...more}]};
    assert(K.localSenses(swap,actor).remote);
    eq(K.perceive(swap,actor,frame),[]);assert(!K.localSenses({...swap,clock:200},actor).remote);
  }
  const flock={...s,familiarSight:{[actor]:{member:'owl',blinded:true,deafened:true,channel:'hearing'}}};
  eq(lines(flock,{...frame,localSight:()=>true}),[sense]);eq(heard(flock),null);eq(truth(flock),null);
  assert(K.comprehends(flock,actor,{medium:'speech',speaker:other,language:'common'},'sound'));
  assert(!K.localSenses(flock,other).remote);
  const away=cold(s);shunt(away,other);eq(lines(away),[]);eq(heard(away),null);
  assert.throws(()=>K.perceive(away,other,{...frame,actor:other}));
  assert.throws(()=>K.remember(away,other,'private'));
  eq(K.view(K.observe(away,actor,frame,receipt),actor).memories,[]);
  const stored={...s,calls:[{spell:'flock-of-familiars',stored:[{id:'owl'}]}]};
  const foreign=cold(s);foreign.units[other].place='elsewhere';eq(lines(foreign),[]);
  for(const key of ['subject','speaker','owner','target','source','heldBy','wornBy','carriedBy']){
    const scene={...frame,facts:facts.map(x=>({...x,[key]:'owl'}))};eq(lines(stored,scene),[]);
  }
  assert(!K.comprehends(stored,actor,{speaker:'owl',language:'common',medium:'speech'},'sound'));
  const hidden=cold(s);hidden.units[other].hidden=true;
  eq(lines(hidden),['Hello',sense]);eq(lines(s,{...frame,facts:[{...facts[3],visible:false}]}),[sense]);
  const identify={...proof,kind:'identify',subject:'band'};
  const identifyFrame={...frame,facts:[{...common,kind:'identified',subject:'band',
    contact:true,completed:true,publicFinding:'Known'}]};
  eq(K.perceive(s,actor,identifyFrame,identify),['Known']);
  eq(K.perceive(stored,actor,{...identifyFrame,facts:[{...identifyFrame.facts[0],owner:'owl'}]},identify),[]);
  return {observer:actor,clean:hash(K.view(prior,actor)),blind:true,deaf:true,absent:true};
}
function run(){return ['hero','ally'].map(k=>({...observations(k),scenes:['room','board'].map(m=>geometry(k,m))}))}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
