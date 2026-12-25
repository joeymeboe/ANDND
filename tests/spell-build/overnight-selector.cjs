'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {library}=require('../spell-engine/pilot.cjs');
const {setup}=require('../spell-world/cast.cjs'),{build}=require('../spell-world/encounter.cjs');
const {host,cleric,wizard,record:classRecord}=require('../dm-spell-access.cjs');
const {healer}=require('./overnight-access.cjs');
const {restore}=require('../../campaign/dm-spell-funding.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {connect}=require('../../campaign/spell-reader.cjs');
const {open}=require('../../campaign/session-journal40.cjs');
const Prep=require('../../campaign/spell-preparation.cjs'),L=require('../../campaign/dm-spell-lists.cjs');
const {create,groups}=require('../../campaign/spell-build/integration/overnight-selector.cjs');
const {describe}=require('../../campaign/spell-build/bind.cjs');
const {p}=require('../spell-world/scenes.cjs');
function establish(s,g){
  s.places={[g.id]:{authorized:true,cells:g.cells??g.observers.hero.cells,links:[]}};
  s.turnNo=1;s.turnSerial=1;s.areas={};s.walls={};
  for(const u of Object.values(s.units))Object.assign(u,{place:g.id,metalArmor:false,armored:false,
    saves:{dex:1,int:1,wis:1,cha:1,con:1,str:1},conditionImmunities:[],scores:{dex:12,int:12},
    reads:['common'],languages:['common'],bodyPlan:'humanoid',grounded:true,magicSleepImmune:false});
}
function hands(actor){
  return {canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],items:[
    {id:'pouch',type:'components',owner:actor,quantity:1},
    {id:'gem',type:'diamond',owner:actor,quantity:1,copper:5000}]};
}
function approved(s,id,rank,subjects,extra={}){
  const actor=s.turn.active;
  return {reviewed:true,spell:id,stamp:s.sceneStamp,place:s.units[actor].place,actor,
    revision:s.revision,rank,subjects,...extra};
}
function prepared(actor){
  const r=wizard(actor);
  for(const [level,learned] of [[2,['mage-armor','sleep']],[3,['invisibility','mirror-image']]]){
    r.policy.level=level;
    r.book=Prep.advance(L.view(library,r.policy),r.book,{...r.book.actor,level},learned);
  }
  r.book=Prep.prepare(L.view(library,r.policy),r.book,['invisibility',...r.book.learned.flat().slice(0,5)],
    {kind:'long-rest',bookAvailable:true,complete:true,minutes:100}).state;
  return r;
}
function optionalCleric(actor){
  const r=classRecord(actor,'cleric',5,'subclass-phb-cleric-life');
  r.policy.optional=true;
  const {always,options}=L.lists(library,r.policy);
  const prepared=['spirit-shroud',...options.filter(x=>x!=='spirit-shroud'&&
    !always.includes(x)&&library.lookup(x).level>0).slice(0,7)];
  r.book=Prep.create(L.view(library,r.policy),{actor,cls:'cleric',level:5,mods:r.mods,
    subclass:r.policy.subclass,optional:true,always,cantrips:['guidance','light','resistance','sacred-flame']},{prepared});
  return r;
}
function paid(id){
  const pilot=id==='magic-missile',direct=id==='blindness-deafness',literal=id==='spirit-shroud',
    actor=direct||literal?'ally':'hero',other=actor==='hero'?'ally':'hero',
    mode=pilot?'board':'room',rank=library.lookup(id).level;
  const history=host({[actor]:literal?optionalCleric(actor):direct?healer(actor,[id]):pilot?wizard(actor):prepared(actor),
    [other]:actor==='ally'?wizard(other):cleric(other)});
  const {records,balances,spellItems,spellAwards,awardsActive}=history;
  const {initial,frame,g}=build(mode,actor,2),{encounter,...state}=initial;
  establish(state,g);
  Object.assign(state,{spellItems,spellAwards,awardsActive});
  for(const k of [actor,other])state.casters[k]={...restore(library,history,k),components:hands(k)};
  g.permitted[actor]=[id];
  const record=approved(state,id,rank,literal?[]:pilot?['guardian','shade','guardian']:direct?['guardian']:[other],
    literal?{token:'radiant'}:direct?{token:'opaque-witness',modes:{guardian:'blind'}}:pilot?{}:{touch:true});
  if(direct)state.localChoice=structuredClone(record);
  const label=literal?'Radiant':pilot?'Guardian twice and Shade once':direct?'Blind the Guardian':'Companion';
  let offer={label,record};
  const geometryFor=()=>g;
  const options={library,geometryFor,eligibleIds:[id],...create(library,geometryFor,[id],()=>[offer])};
  const play='a'.repeat(32),rules='b'.repeat(64),rolls=[];
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'n23-selector-'));
  let store;
  const reader=()=>connect({store,state,frame,play,rules,options,ledger:{records,balances},
    draw:n=>{rolls.push(n);return 1}});
  function request({actor,stamp,revision,actions},verb){
    const choices=actions.filter(r=>r.verb===verb);
    assert.equal(choices.length,1,id+' '+JSON.stringify(actions));
    assert(choices[0].label.includes(label)&&choices[0].label.includes('Slot '+rank));
    return {actor,stamp,revision,id:choices[0].id,operation:String(revision+1).padStart(32,'0')};
  }
  try{
    store=open(dir);
    const live=reader(),menu=live.start();
    const review=live.choose(request(menu,'ability')),confirm=request(review,'confirm');
    const pending=live.snapshot();
    assert.deepEqual(pending.state.spellLedger.balances,balances);
    offer={label,record:{...record,reviewed:false}};
    assert.throws(()=>live.choose(confirm));
    offer={label,record};
    assert.deepEqual(live.snapshot(),pending);
    assert.deepEqual(rolls,[]);
    const result=live.choose(confirm);
    store.close();store=open(dir);
    const cold=reader();
    assert.deepEqual(cold.choose(confirm),result);
    const saved=cold.snapshot().state;
    assert.equal(saved.spellLedger.balances[actor].serial,balances[actor].serial+1);
    assert.deepEqual(saved.spellLedger.balances[other],balances[other]);
    const pool='slot-'+rank;
    assert.equal(restore(library,{...history,balances:saved.spellLedger.balances},actor).pools[pool].remaining,
      state.casters[actor].pools[pool].remaining-1);
    assert.doesNotMatch(JSON.stringify([menu,review,result]),/opaque-witness|w-[a-f0-9]{64}|spellLedger|decision|subjects|approval|reviewed/);
    if(literal){
      assert.deepEqual(rolls,[]);
      assert.equal(saved.effects.filter(e=>e.spell===id&&e.caster===actor&&e.target===actor&&
        e.concentration&&e.type==='radiant').length,1);
    }else if(pilot){
      assert.deepEqual(rolls,[4]);
      assert.equal(saved.units.guardian.hp,state.units.guardian.hp-4);
      assert.equal(saved.units.shade.hp,state.units.shade.hp-2);
    }else{
      assert.deepEqual(rolls,direct?[20]:[]);
      assert.equal(saved.effects.filter(e=>e.spell===id&&e.target===(direct?'guardian':other)&&
        e.condition===(direct?'blinded':'invisible')).length,1);
    }
    return {id,actor,mode,rank,debits:1,rolls,withdrawn:true,coldRetry:true};
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}

const {options}=require('../../campaign/spell-options.cjs');
const Session=require('../../campaign/spell-session.cjs');
const table=new Map();
function add(names,subjects=[],extra={}){
  for(const id of names.split(' ')){
    assert(!table.has(id));table.set(id,{subjects,extra});
  }
}
const ally=['ally'],foe=['guardian'],touch={touch:true,willing:true},complete={complete:true};
add('acid-splash',['ally','hero']);
add('poison-spray word-of-radiance',ally);
add('toll-the-dead sacred-flame',foe);
add('frostbite',foe,{nextTargetTurn:2});
add('vicious-mockery',foe,{nextTargetTurn:2,hears:true});
add('thunderclap sword-burst arms-of-hadar',[],complete);
add('mind-sliver chill-touch ray-of-frost guiding-bolt ray-of-sickness',foe,{nextCasterTurn:3});
add('eldritch-blast produce-flame witch-bolt',foe);
add('chromatic-orb',foe,{damageType:'cold'});
add('ice-knife',foe,complete);
add('chaos-bolt',foe,{routeReviewed:true,critical:'original-pair',hops:[],
  preference:['acid','cold','fire','force','lightning','poison','psychic','thunder']});
add('jims-magic-missile',['guardian','guardian','guardian'],{royalty:{
  settled:true,reviewed:true,actor:'hero',spell:'jims-magic-missile',rank:1,receipt:'synthetic',copper:100}});
add('ensnaring-strike hail-of-thorns searing-smite thunderous-smite wrathful-smite');
add('armor-of-agathys divine-favor');
add('inflict-wounds primal-savagery',ally);
add('shocking-grasp',ally,{nextTargetTurn:2});
add('thorn-whip',foe,{pull:0});
add('bane cause-fear tashas-hideous-laughter hunters-mark',foe);
add('sanctuary',ally);
add('hex',foe,{ability:'str'});
add('compelled-duel',foe,{alliesReviewed:true,allies:['ally']});
add('command',foe,{language:'common',word:'halt',recipients:{guardian:{safe:true,reviewed:true,audible:true,nextTurn:2}}});
add('heroism longstrider mage-armor',ally,touch);
add('jump',ally,{...touch,complete:true});
add('blade-ward',[],{nextCasterTurn:3});
add('true-strike',foe,{nextCasterTurn:3});
add('expeditious-retreat',[],{dash:false});
add('false-life comprehend-languages speak-with-animals');
add('friends',[],{recipient:'guardian',hostile:false});
add('animal-friendship',foe,{hears:{guardian:true}});
add('charm-person',foe,{fighting:{guardian:true}});
add('disguise-self',[],{appearance:'traveler',bodyPlan:'humanoid',appearanceReviewed:true,heightDeltaInches:6});
add('sleep',[],{complete:true,point:p(3,1),order:['hero','ally','guardian']});
add('color-spray',[],{complete:true,direction:{q:1,r:0},includeOrigin:false,nextCasterTurn:3,order:['ally'],canSee:{ally:true}});
add('faerie-fire',[],{complete:true,point:p(3,1),color:'violet',objectsReviewed:true,lightReviewed:true});
add('create-bonfire',[],{complete:true,ground:true,objectsReviewed:true,center:p(3,1)});
add('burning-hands',[],{complete:true,objectsReviewed:true,direction:{q:1,r:0},includeOrigin:false});
add('fire-shield',[],{shield:'warm'});
add('mind-spike',foe);
add('melfs-acid-arrow',foe,{target:'guardian',nextTargetTurn:2});
add('finger-of-death',foe,{formResolved:true,typeReviewed:true,target:'guardian',origin:'synthetic',nextCasterTurn:3});
add('air-bubble',ally,{globes:[{target:'ally',head:'first'}]});
add('tashas-mind-whip',foe,{contactFree:true,nextTurns:{guardian:2}});
add('crown-of-stars',[],{contactFree:true});
add('entangle grease',[],{complete:true,ground:true,center:p(3,1)});
add('fog-cloud',[],{complete:true,center:p(3,1),windMph:9});
add('mage-hand',[],{complete:true,center:p(4,5),clearance:true});
add('dancing-lights',[],{complete:true,mode:'separate',points:[p(4,5),p(2,4)]});
add('druidcraft',[],{complete:true,mode:'forecast',cue:'Rain',weatherReviewed:true,hours:24,location:'field'});
add('minor-illusion silent-image',[],{complete:true,mode:'image',at:p(4,5),cue:'Painted shade',harmless:true,
  appearanceReviewed:true,form:'object',feet:[3,4,2]});
add('prestidigitation',[],{complete:true,mode:'trinket-or-image',palmSized:true,form:'image',
  harmless:true,nextTurn:4,cue:'Tiny sun'});
add('catnap haste',ally);
add('gaseous-form',ally,{touch:true});
add('bestow-curse',ally,{touch:true,curse:'attacks'});
add('slow',foe,{point:p(3,1)});
add('blink',[],{ethereal:'veil'});
add('hypnotic-pattern',[],{point:p(3,1),observers:{hero:{seesPattern:false},
  ally:{seesPattern:false},guardian:{seesPattern:true}}});
add('enemies-abound flesh-to-stone mental-prison ottos-irresistible-dance',foe);
add('eyebite',foe,{mode:'sickened'});
add('tongues',ally,{touch:true,subject:'ally'});
add('invisibility',ally,{touch:true});
add('magic-missile',['guardian','guardian','guardian']);
add('blindness-deafness',foe,{modes:{guardian:'deaf'}});
add('message',ally,{medium:'speech',language:'common',audience:'ally',words:'Synthetic greeting',
  permitted:true,routeReviewed:true,silence:false,barriers:[],path:[p(2,5),p(3,5)],nextCasterTurn:4});
const fact={audience:'hero',place:'field',position:p(3,1),permitted:true,rayReviewed:true,
  barriers:[],location:'north',subject:'guardian'};
add('detect-evil-and-good',[],{complete:true,facts:[{...fact,kind:'creature'}]});
add('detect-poison-and-disease',[],{complete:true,facts:[{...fact,kind:'disease',name:'fever',confirmed:true}]});
add('unseen-servant',[],{clearance:true,contactFree:true,ground:true,at:p(4,5)});
add('branding-smite',[],{arm:true});
add('kinetic-jaunt',[],{kind:'self'});
add('enhance-ability',ally,{touch:true,mode:'cats-grace'});
add('spider-climb',ally,{touch:true});
add('shadow-blade flame-blade',[],{contactFree:true,hand:'left',handFree:true});
add('pass-without-trace',['hero','ally']);
add('elemental-bane',foe,{token:'acid'});
add('guardian-of-nature',[],{token:'primal-beast'});
add('spirit-shroud',[],{token:'radiant'});
add('destructive-wave',foe,{token:'necrotic'});
add('raulothims-psychic-lance',foe,{token:'visible'});
add('aganazzars-scorcher',[],{complete:true,direction:{q:1,r:0},includeOrigin:false});
add('snillocs-snowball-swarm',[],{complete:true,center:p(3,1)});
add('gust',[],{complete:true,mode:'sensory',at:p(4,5),cue:'Rustle',channel:'sound',sensoryReviewed:true,harmless:true});
add('thaumaturgy',[],{complete:true,mode:'voice'});
add('earth-tremor',[],{complete:true,groundReviewed:true,ground:[p(2,5),p(3,5),p(2,4),p(4,5)].map(cell=>({cell,material:'stone'}))});
const motion={complete:true,pathsReviewed:true,orderReviewed:true,contactFree:true};
add('infestation',ally,{...motion,neighborsReviewed:true,speedReviewed:true,speed:30});
add('dissonant-whispers',ally,{...motion,hearingReviewed:true,audible:true,speedReviewed:true,speed:5,
  hazardsReviewed:true,safe:true,maximum:true,noOpportunityAttacks:true,path:[p(4,5)]});
// The synthetic field ends at (4,5). No second cell exists in that row.
add('thunderwave',[],{...motion,direction:{q:1,r:0},includeOrigin:false,objectsReviewed:true,paths:{ally:[p(4,5)]},stops:['ally']});
function sample(id){
  const {state:s,geometry:g}=setup('field','hero');
  establish(s,g);g.permitted.hero=[id];
  // No unmeasured loose prop can be included in a burst.
  g.objects=[];
  for(const o of Object.values(g.observers))o.ids=o.ids.filter(k=>k!=='book');
  s.places[g.id].plane='material';
  for(const u of Object.values(s.units))Object.assign(u,{size:'medium',shield:false,instance:1,held:[]});
  s.turn.reactions.ally=true;
  if(id==='sleep')for(const u of Object.values(s.units))u.items=[];
  if(id==='finger-of-death')s.units.guardian.origin='synthetic';
  if(['catnap','haste','gaseous-form','spider-climb'].includes(id))Object.assign(s.units.ally,{willing:true,incorporeal:false});
  if(id==='message')s.places[g.id].links.push({from:p(2,5),to:p(3,5),walk:true,spread:true,feet:5});
  if(['infestation','dissonant-whispers','thunderwave'].includes(id)){
    const a=p(3,5),b=p(4,5);
    for(const [from,to] of [[a,b],[b,a]])s.places[g.id].links.push({from,to,feet:5,walk:true,spread:true});
  }
  if(id==='blink'){
    s.places[g.id].ethereal='veil';
    s.places.veil={authorized:true,cells:g.cells,links:[],plane:'ethereal'};
  }
  if(id==='flesh-to-stone')s.units.guardian.flesh=true;
  if(id==='detect-evil-and-good')s.units.guardian.type='fey';
  if(id==='air-bubble')s.units.ally.respiration={form:'human',heads:{first:'lungs'}};
  if(id==='animal-friendship')Object.assign(s.units.guardian,{type:'beast',scores:{int:2}});
  const {subjects,extra}=table.get(id);
  const row=library.lookup(id),rank=row.level,cls=row.classes.find(c=>c!=='warlock'||rank<=5);
  assert(cls,id);
  const level=cls==='warlock'?Math.max(1,2*rank-1):
    ['ranger','paladin','artificer'].includes(cls)?Math.max(2,4*rank-3):Math.max(1,2*rank-1);
  const profile=s.casters.hero=derive(library,{actor:'hero',cls,level,mods:{int:3,wis:3,cha:3},
    ...rank?{learned:[id],prepared:[id]}:{cantrips:[id]}});
  profile.components=hands('hero');
  const record=approved(s,id,rank,[...subjects],structuredClone(extra));
  if(describe(row).adapter==='direct'&&!record.token&&describe(row).definition?.template!=='measured-area'){
    record.token='opaque-witness';
    s.localChoice=structuredClone(record);
  }
  const offer={record,label:subjects.length?subjects.join(' then '):'Reviewed scene'};
  const offered=[offer],geometryFor=()=>g;
  const api=create(library,geometryFor,[id],()=>offered);
  const session=Session.create({library,geometryFor,handlers:api.handlers,...options({library,plans:api.plans})});
  const menu=()=>session.menu({state:s,revision:1},'e'.repeat(32));
  return {s,g,api,record,offer,offered,session,menu};
}
function field(id){
  const {s,menu,record}=sample(id);
  const before=structuredClone(s),view=menu();
  assert.equal(view.actions.length,1,id);
  const a=view.actions[0],cmd=view.resolve(view.stamp,a.id);
  assert.equal(a.verb,'ability');
  assert.equal(cmd.choice.id,id);assert.equal(cmd.choice.rank,record.rank);
  assert.deepEqual(cmd.choice.targets,record.subjects);
  assert(!JSON.stringify(view.actions).includes(cmd.choice.decision));
  assert.deepEqual(s,before);
  return {id,adapter:describe(library.lookup(id)).adapter,cls:s.casters.hero.cls,rank:record.rank};
}

function denials(){
  const denied=[];
  function reject(name,id,edit){
    const f=sample(id);edit(f);
    assert.deepEqual(f.api.plans(f.s),[],name);
    denied.push(name);
  }
  const orb='chromatic-orb';
  for(const key of ['reviewed','actor','place','revision','stamp','spell','subjects','rank'])
    reject('missing '+key,orb,({record})=>delete record[key]);
  for(const [key,value] of Object.entries({actor:'ally',place:'board',revision:42,stamp:'other',spell:'hex',
    rank:2,subjects:['unobserved']}))reject('wrong '+key,orb,({record})=>record[key]=value);
  reject('concealed',orb,({s})=>s.units.guardian.hidden=true);
  reject('missing permission',orb,({g})=>g.permitted.hero=[]);
  reject('unwitnessed',orb,({g})=>g.observers.hero.ids=['hero','ally']);
  reject('unfunded',orb,({s})=>s.casters.hero.pools['slot-1'].remaining=0);
  reject('no component',orb,({s})=>s.casters.hero.components.items=[]);
  reject('waiting for counter',orb,({s})=>s.counterOffers={guardian:['hero']});
  reject('delayed',orb,({s})=>s.pending={});
  reject('no hearing evidence','vicious-mockery',({record})=>delete record.hears);
  reject('no sight evidence','color-spray',({record})=>delete record.canSee);
  reject('out of touch','jump',({s})=>s.units.ally.position=p(3,2));
  reject('no willingness','haste',({s})=>delete s.units.ally.willing);
  reject('unpaired plane','blink',({s})=>delete s.places.veil);
  reject('blocked path','message',({s})=>s.places.field.links=[]);
  reject('unstaged','fire-shield',({s})=>delete s.localChoice);
  reject('stage drift','fire-shield',({record})=>record.shield='chill');
  reject('wrong token','fire-shield',({record})=>record.token='elsewhere');
  reject('unapproved name','raulothims-psychic-lance',({record})=>record.token='name');
  reject('invalid literal','elemental-bane',({record})=>record.token='poison');
  reject('literal with extras','elemental-bane',({record})=>record.override=true);
  reject('ambiguous label',orb,({offered,offer})=>offered.push({...offer,record:{...offer.record,damageType:'fire'}}));
  reject('duplicate proof',orb,({offered,offer})=>offered.push({...offer,label:'Other label'}));
  reject('non-data',orb,({record})=>record.terms=()=>true);
  reject('sparse',orb,({record})=>record.terms=Array(1));
  let calls=0;
  reject('accessor',orb,({record})=>Object.defineProperty(record,'terms',{enumerable:true,get(){calls++}}));
  reject('proxy',orb,({offer})=>offer.record=new Proxy(offer.record,{ownKeys(){calls++}}));
  assert.equal(calls,0);
  const f=sample(orb),[base]=f.api.plans(f.s);
  assert.match(base.decision,/^w-[a-f0-9]{64}$/);
  f.offer.record=Object.fromEntries(Object.entries(f.record).reverse());
  assert.deepEqual(f.api.plans(f.s),[base]);
  const view=f.menu(),command=view.resolve(view.stamp,view.actions[0].id);
  let rolls=0;
  const draw=()=>{rolls++;return 1};
  const reviewing=f.session.execute(f.s,command,draw);
  const confirm=f.session.menu({state:reviewing,revision:2},'e'.repeat(32));
  const step=verb=>confirm.resolve(confirm.stamp,confirm.actions.find(x=>x.verb===verb).id);
  const before=structuredClone(reviewing);
  f.offer.record.damageType='fire';
  assert.notEqual(f.api.plans(f.s)[0].decision,base.decision);
  assert.throws(()=>f.session.execute(reviewing,step('confirm'),draw));
  assert.deepEqual(reviewing,before);
  assert.deepEqual(f.session.execute(reviewing,step('cancel'),draw),f.s);
  assert.equal(rolls,0);
  denied.push('changed valid choice on confirm');
  const literal=sample('elemental-bane');
  literal.offered.push({label:'Other element',record:{...literal.record,token:'fire'}});
  assert.deepEqual(literal.api.plans(literal.s).map(p=>p.decision),['acid','fire']);
  assert.equal(literal.menu().actions.length,2);
  const ritual=sample('comprehend-languages'),grants=ritual.s.casters.hero.grants;
  grants.push({...grants[0],mode:'ritual',pool:null});
  const ritualMenu=ritual.menu();
  assert.equal(ritualMenu.actions.length,1);
  assert.match(ritualMenu.actions[0].label,/Slot 1/);
  denied.push('ritual route');
  return denied;
}

// One mixed menu uses a real caster. No offers for a different spell may
// become valid simply because the choice payloads happen to be identical.
function joined(){
  const {s,g}=sample('elemental-bane');
  const ids=['elemental-bane','magic-missile','fire-shield','invisibility'];
  const profile=s.casters.hero=derive(library,{actor:'hero',cls:'wizard',level:7,mods:{int:3,wis:3,cha:3},
    learned:ids,prepared:ids});
  profile.components=hands('hero');
  g.permitted.hero=ids;
  const offers=new Map(ids.map(id=>[id,sample(id).offer]));
  const geometryFor=()=>g;
  const api=create(library,geometryFor,ids,(world,actor,id)=>[offers.get(id)]);
  const session=Session.create({library,geometryFor,handlers:api.handlers,...options({library,plans:api.plans})});
  const list=()=>{
    const m=session.menu({state:s,revision:1},'e'.repeat(32));
    return m.actions.map(a=>m.resolve(m.stamp,a.id).choice.id).sort();
  };
  assert.deepEqual(list(),['elemental-bane','invisibility','magic-missile']);
  s.localChoice=structuredClone(offers.get('fire-shield').record);
  assert.deepEqual(list(),['fire-shield']);
  delete s.localChoice;
  offers.set('magic-missile',offers.get('invisibility'));
  assert.deepEqual(list(),['elemental-bane','invisibility']);
}

const directory=path.resolve(__dirname,'../../evidence/production/spells/overnight/selector');
function inventory(){
  const partitions=groups(library);
  const baseline=require('../../evidence/production/spells/overnight/world/coverage.json');
  assert.equal(baseline.edition,library.edition);
  const previous=baseline.excluded['private decision required'].slice().sort();
  assert.equal(previous.length,403);
  assert.deepEqual(Object.values(partitions).flat().sort(),previous);
  const fieldIds=[...table.keys()].sort(),tried={},remaining={};
  for(const [name,ids] of Object.entries(partitions)){
    tried[name]=ids.filter(id=>table.has(id)).sort();
    remaining[name]=ids.filter(id=>!table.has(id)).sort();
  }
  assert.deepEqual(Object.values(tried).flat().sort(),fieldIds);
  return {task:'N2.3',edition:library.edition,sourceCount:previous.length,
    scope:'Synthetic field authorization and private menu resolution only. Payment and cold retry proved only for the paid entries.',
    fieldIds,tried,remaining};
}
module.exports={paid,table,sample,field,denials,joined,inventory};
if(require.main===module){
  const flags=process.argv.slice(2);
  const manifest=require(path.join(directory,'coverage.json'));
  if(!flags.length||flags.includes('inventory')){
    const {paid:receipts,denials:count,joined:combined,...expected}=manifest;
    assert.deepEqual(inventory(),expected);
    assert(receipts.every(x=>expected.fieldIds.includes(x.id))&&combined===true&&count>0);
  }
  if(!flags.length||flags.includes('denials'))assert.equal(denials().length,manifest.denials);
  if(!flags.length||flags.includes('joined'))joined();
  for(const id of table.keys())if(!flags.length||flags.includes(id))field(id);
  for(const item of manifest.paid)
    if(!flags.length||flags.includes('paid/'+item.id))assert.deepEqual(paid(item.id),item);
  for(const flag of flags)assert(['inventory','joined','denials'].includes(flag)||table.has(flag)||
    manifest.paid.some(item=>flag==='paid/'+item.id),'Unknown check '+flag);
  console.log('N2.3 OK',flags.length?flags.join(', '):'all selector checks');
}
