'use strict';
// One tiny public cast per new binding, no catalog sweep or live activity.
const {assert,setup,view,cold,point}=require('../dm-spell-instant.cjs');
const library=require('../spell-source-join.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {bind}=require('../../campaign/spell-build/bind.cjs');
const {definitions,build}=require('../../campaign/spell-build/integration/knowledge.cjs');
const {pin}=require('../../campaign/dm-spell-called.cjs');
const Links=require('../../campaign/spell-engine/links.cjs');
const K=require('../../campaign/spell-rulings/knowledge.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const T=require('../../game/spell-timing.js');
const ids=definitions.map(d=>d.id);
const lookup=(s,k)=>({pick:{...s.hostOffer,actor:k,revision:s.revision}});
const handlers=bind(library,ids,new Map(ids.map(k=>[k,{lookup}])));
const scene=s=>{
  const f=view(s);
  return {...f,id:'room',entities:f.entities.map(e=>({...e,kind:s.units[e.id].kind??'creature'}))};
};
const engine=create(library,scene,handlers);
const H=id=>handlers.find(t=>t.id===id),hero='hero',foe='guardian',token='token';
const no=()=>assert.fail('unexpected roll');
function event(s,actor=hero){
  return {reviewed:true,revision:s.revision,stamp:s.sceneStamp,actor,caster:hero,
    place:'room',instance:s.last.local.instance,turn:s.turnSerial};
}
function cast(id,targets,extras={},prepare=()=>{},opts={}){
  const h=H(id),rank=opts.rank??h.level;
  const {s,q}=setup(h,hero,rank,'field');
  Object.assign(s,{areas:{},turnNo:1,turn:T.start(hero,[hero,foe,'ally'])});
  Object.assign(q,{mode:opts.ritual?'ritual':rank?'slot':'cantrip',targets,decision:'pick'});
  s.hostOffer={actor:hero,spell:id,rank,reviewed:true,place:'room',stamp:s.sceneStamp,subjects:targets,...extras};
  for(const u of Object.values(s.units))Object.assign(u,{bodyPlan:'humanoid',reads:['common'],languages:['common'],
    conditionImmunities:[],saves:{wis:0,dex:0,con:0}});
  s.units.guardian.position=point(2);s.units.ally.position=point(4);
  function item(type,copper=0){
    s.casters.hero.components.items.push({owner:hero,id:type,type,copper,quantity:1});
  }
  if(targets.includes(token))s.units.token={kind:'object',instance:'folio',place:'room',position:point(1),
    writable:true,dimensionsFeet:[1,1,1],destroyed:false,heldBy:null,wornBy:null,opaqueCover:false};
  if(opts.ritual)item('book');
  prepare(s,q,item);
  const quote=engine.quote(s,q);
  assert(!/public-room|private-words|counterfeit|foli(o|um)/.test(JSON.stringify(quote)));
  const before=cold(s),draw=opts.draw??no;
  let result=engine.commit(s,q,cold(quote),null,draw);
  if(opts.time){
    assert.equal(quote.seconds,opts.time);assert.equal(result.pending.remaining,opts.time);
    assert.deepEqual(result.casters.hero,s.casters.hero);
    if(opts.breakContact){
      const bad=cold(result);bad.hostOffer.continuous=false;
      assert.throws(()=>engine.progress(bad,bad.revision,opts.time,false,no));
    }
    result=engine.progress(cold(result),result.revision,opts.time,false,draw);
  }
  assert.deepEqual(s,before);
  assert.equal(result.last.local.id,id);
  const pool='slot-'+rank;
  if(rank)assert.equal(result.casters.hero.pools[pool].remaining,s.casters.hero.pools[pool].remaining-Number(!opts.ritual));
  return cold(result);
}
function social(){
  const f=H('friends'),s=cast(f.id,[],{hostile:false,recipient:foe});
  assert.equal(f.advantage(s,hero,foe),1);
  const end=f.reconcile(s,Links.advance(s,60));
  assert(f.hostile(end,foe,hero));assert(!f.hostile(end,'ally',hero));
  const animal=cast('animal-friendship',[foe],{hears:{guardian:true}},s=>{
    Object.assign(s.units.guardian,{type:'beast',scores:{int:2}});
  },{draw:()=>1});
  assert(C.list(animal,foe).some(x=>x.kind==='charmed'));
  const h=H('charm-person'),n=cast(h.id,[foe,'ally'],{fighting:{guardian:true,ally:false}},
    s=>s.units.ally.saves.wis=30,{draw:()=>1,rank:2});
  assert.equal(n.last.events[0].save.die.length,2);
  assert(h.friendly(n,foe,hero));assert(!h.friendly(n,'ally',hero));
  const lost=h.harm(n,{...event(n),kind:'harm',target:foe,companion:false,harmful:true});
  assert(!h.friendly(lost,foe,hero));assert.equal(h.remembered(lost,foe).length,1);
  const d=H('disguise-self'),b=cast(d.id,[],{appearance:'traveler',bodyPlan:'humanoid',
    appearanceReviewed:true,heightDeltaInches:6});
  b.turn=T.next(b.turn,foe);b.units.guardian.investigation=3;
  assert.equal(d.appearance(b,hero,foe,scene(b)),'traveler');
  const t=d.examine(b,event(b,foe),()=>20,scene(b));
  assert.equal(d.appearance(t,hero,foe,scene(t)),null);
  assert.equal(d.appearance(t,hero,'ally',scene(t)),'traveler');
}
function objects(){
  const touch={target:token,object:'folio',accessible:true,touch:true};
  const h=H('light'),s=cast(h.id,[token],{...touch,color:'amber',hostile:true,holder:foe},s=>{
    s.units.guardian.position=point(1);s.units.token.heldBy=foe;
  },{draw:()=>1});
  assert.equal(h.light(s,token).bright,20);
  s.units.token.opaqueCover=true;assert.equal(h.light(s,token),null);
  const n=cast('identify',[token],{...touch,continuous:true,findings:{actor:hero,subject:token,permitted:true,
    complete:true,magical:true,properties:['private-words'],attunement:true,charges:2,use:'Read aloud.',
    createdBy:null,spells:[]}},(s,q,item)=>item('pearl',10000),{time:660,ritual:true,breakContact:true});
  assert(K.view(n,hero).memories.includes('private-words'));
  assert.equal(n.casters.hero.components.items.find(i=>i.type==='pearl').quantity,1);
  const script=H('illusory-script'),b=cast(script.id,[token],{...touch,continuous:true,writingApproved:true,
    original:'private-words',readers:['ally'],decoy:{words:'counterfeit',hand:'other',language:'common'}},
    (s,q,item)=>item('lead-based-ink',1000),{time:60});
  assert(!b.casters.hero.components.items.some(i=>i.type==='lead-based-ink'&&i.quantity));
  for(const k of [foe,'ally']){
    const out=script.read(b,{...event(b,k),audience:k,target:token,object:'folio',permitted:true,visible:true},scene(b));
    assert.deepEqual(K.view(out,k).memories,[k===foe?'counterfeit':'private-words']);
  }
}
function communication(){
  const h=H('message'),a={medium:'speech',language:'common',audience:foe,words:'private-words',permitted:true,
    routeReviewed:true,silence:false,barriers:[],path:[point(0),point(1),point(2)],nextCasterTurn:4};
  const s=cast(h.id,[foe],a,(s,q)=>{
    const bad=cold(s);bad.hostOffer.barriers=[{material:'lead',inches:0.01}];
    bad.hostOffer.beyond=true;bad.units.hero.familiar=[foe];
    assert.throws(()=>engine.quote(bad,q));
    assert.throws(()=>engine.quote({...s,blocked:true},q));
  });
  assert.deepEqual(K.view(s,foe).memories,['private-words']);assert.deepEqual(K.view(s,'ally').memories,[]);
  const r={...event(s,foe),...a,audience:hero,words:'reply',path:[...a.path].reverse()};
  const n=h.reply(s,r,scene(s));assert.deepEqual(K.view(n,hero).memories,['reply']);
  assert.throws(()=>h.reply(n,{...r,revision:n.revision},scene(n)));
  const c=H('comprehend-languages'),b=cast(c.id,[],{},s=>s.units.guardian.languages=['elvish']);
  const p={...event(b),audience:hero,medium:'speech',literal:true,encoded:false,words:'literal',
    language:'elvish',speaker:foe,permitted:true,audible:true,silence:false};
  assert.throws(()=>c.comprehend(b,{...p,encoded:true},scene(b)));
  assert.deepEqual(K.view(c.comprehend(b,p,scene(b)),hero).memories,['literal']);
  const talk=H('speak-with-animals'),v=cast(talk.id,[],{},s=>s.units.guardian.type='beast');
  const out=talk.converse(v,{...event(v),beast:foe,speaker:foe,audience:hero,voluntary:true,
    permitted:true,audible:true,silence:false,languageReviewed:true,aware:true,witnessedAt:0,words:'rain'},scene(v));
  assert.deepEqual(K.view(out,hero).memories,['rain']);
}
function detection(){
  const fact={audience:hero,place:'room',position:point(2),permitted:true,rayReviewed:true,
    barriers:[],location:'east',subject:foe};
  const h=H('detect-evil-and-good'),f={...fact,kind:'creature'};
  const n=cast(h.id,[],{complete:true,facts:[{...f,barriers:[{material:'stone',inches:12}]}]},
    s=>s.units.guardian.type='fey');
  assert.deepEqual(K.view(n,hero).memories,[]);
  const changed=h.observe(n,{...event(n),complete:true,facts:[f]},scene(n));
  assert.deepEqual(K.view(changed,hero).memories,['Presence · east']);
  const v=cast('detect-poison-and-disease',[],{complete:true,facts:[
    {...fact,kind:'disease',name:'fever',confirmed:true},
    {...fact,kind:'poison',name:'private-words',confirmed:true,permitted:false}]});
  assert.deepEqual(K.view(v,hero).memories,['fever · east']);
}
function servant(){
  const hand=H('unseen-servant'),common={clearance:true,contactFree:true};
  const s=cast(hand.id,[],{...common,ground:true,at:point(1)},s=>{
    s.units.guardian.position=point(5);
    s.units.linen={kind:'object',place:'room',position:point(3),domestic:true,secured:false,folded:false};
  });
  const key='servant-'+s.last.local.instance;
  const ordered=hand.command(s,{...event(s),option:'work',contactFree:true,task:{household:true,approved:true,
    destination:point(2),path:[{from:point(1),to:point(2),open:true,feet:5}],interactions:1,
    touch:true,object:'linen',kind:'fold',completed:true}},scene(s));
  assert.equal(ordered.turn.bonus,false);assert.equal(ordered.servants[key].hp,1);
  assert(ordered.units.linen.folded);
  assert(!Links.advance(ordered,3600).servants[key]);
}
function familiar(){
  const common={clearance:true,contactFree:true};
  const owl={reviewed:true,source:'mm',page:333,pin:'public-owl',allowed:['find-familiar'],
    type:'beast',species:'owl',hp:1,speed:5,width:1,ac:11,initiative:1,cr:0};
  const found=cast('find-familiar',[],{...common,existing:null,brazier:true,familiarReview:true,templatesApproved:true,
    spirit:'fey',roster:[{id:'scout',profile:'owl',digest:pin(owl),at:point(1)}]},
    (s,q,item)=>{s.familiarOwners={hero:null};s.summonSheets={owl};
      item('incense-charcoal-herbs',1000);item('brass-brazier')},{time:3600,draw:()=>8});
  assert.equal(found.familiarOwners.hero,'scout');assert.equal(found.units.scout.mayAttack,false);
  assert.equal(found.units.scout.initiative,9);
  assert(!found.casters.hero.components.items.some(i=>i.type==='incense-charcoal-herbs'&&i.quantity));
  return found;
}
function stream(){
  const h=H('find-familiar'),s=familiar(),member='scout',packet='loft';
  s.turn.actions=1;
  const evt=n=>({...event(n),member,packet});
  const listening=h.contact(s,{...evt(s),kind:'senses',witnessApproved:true});
  assert.equal(listening.turn.actions,0);
  assert(K.localSenses(listening,hero).remote&&!K.localSenses(listening,'ally').remote);
  const seen=(n,changes={},cmd={})=>h.witness(n,{...evt(n),...cmd},()=>{
    const p={...evt(n),at:n.units.scout.position,contactLive:true,approved:true};
    const f={actor:hero,packet,origin:member,place:'room',stamp:p.stamp,revision:p.revision,
      live:true,permitted:true,sensed:true,pathReviewed:true,kind:'observation',subject:foe,
      at:n.units[foe].position,feet:5,channel:'sight',visible:true,words:'A lantern.'};
    return {...p,facts:[f,{...f,actor:'ally',words:'Wrong owner.'},
      {...f,revision:p.revision-1,words:'Old.'},{...f,channel:'sound',audible:true,words:'A bell.'}],
      ...changes};
  });
  for(const changes of [{actor:'ally'},{packet:'other'},{approved:false},{instance:-1},{contactLive:false}])
    assert.throws(()=>seen(listening,changes));
  assert.throws(()=>seen(listening,{},{actor:'ally'}));
  const read=seen(cold(listening));
  assert.deepEqual(K.view(read,hero).memories,['A lantern.','A bell.']);
  assert.deepEqual(K.view(read,'ally').memories,[]);
  const blind=cold(listening);blind.units.scout.canSee=false;
  assert.deepEqual(K.view(seen(blind),hero).memories,['A bell.']);
  read.turnSerial++;assert.throws(()=>seen(read));
  const released=h.releaseSight(read,{...evt(read),startOfTurn:true});
  assert(!K.localSenses(released,hero).remote);assert.throws(()=>seen(released));
}
function continuation(){
  const hand=H('unseen-servant');
  const s=cast(hand.id,[],{clearance:true,contactFree:true,ground:true,at:point(1)},s=>{
    s.units.guardian.position=point(9);s.units.ally.position=point(10);
    s.units.linen={kind:'object',instance:'linen-one',place:'room',position:point(7),domestic:true,
      secured:false,folded:false,clean:false};
  });
  const key='servant-'+s.last.local.instance;
  const legs=(...qs)=>qs.map(q=>({from:point(q),to:point(q+1),feet:5,open:true}));
  for(const kind of ['clean','fold']){
    const task={household:true,approved:true,destination:point(6),path:legs(1,2,3),
      object:'linen',kind,interactions:0,completed:false};
    const order={...event(s),option:'linen',contactFree:true,task};
    const pending=hand.command(s,order,scene(s));
    assert.equal(pending.turn.bonus,false);assert.deepEqual(pending.units,s.units);
    const move=(state,edits={},cmd={})=>hand.resumeTask(state,{...order,...event(state),...cmd,
      task:{...task,path:legs(4,5),touch:true,interactions:1,completed:true,...edits}},scene(state));
    assert.throws(()=>move(pending));
    const later=cold(pending);later.turnSerial++;later.turn.bonus=kind==='fold';
    const before=cold(later);
    for(const edits of [{kind:kind==='fold'?'clean':'fold'},{object:'guardian'},{destination:point(5)},
        {path:legs(5)},{approved:false},{attack:true},{touch:false},{interactions:0}])assert.throws(()=>move(later,edits));
    for(const obj of [{instance:'linen-two'},{secured:true},{wornBy:hero}]){
      const changed=cold(later);Object.assign(changed.units.linen,obj);assert.throws(()=>move(changed));
    }
    assert.throws(()=>move(later,{},{option:'new'}));
    const done=move(later),field=kind==='fold'?'folded':'clean';
    assert.deepEqual(later,before);assert.equal(done.turn.bonus,before.turn.bonus);
    assert.deepEqual(done.casters,s.casters);assert.equal(done.units.linen[field],true);
    assert(!done.servants[key].job&&!done.servants[key].order);
    assert.deepEqual(move(cold(later)),done);
    done.turnSerial++;assert.throws(()=>move(done));
    assert.throws(()=>move(Links.advance(later,3600)));
  }
}
const groups={social,objects,communication,detection,servant,continuation,familiar,stream};
function verify(selection=Object.keys(groups)){
  assert.equal(handlers.length,14);assert.throws(()=>build({...definitions[0],level:7},lookup));
  const failures=[];
  for(const name of selection)try{groups[name]();console.log(name,'PASS')}
  catch(e){failures.push(name);console.error(name,e.stack)}
  assert.deepEqual(failures,[]);
}
if(require.main===module)verify(process.argv.length>2?process.argv.slice(2):undefined);
module.exports={verify};
