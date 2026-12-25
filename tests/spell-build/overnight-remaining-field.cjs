'use strict';
// Public disposable field sessions. Preparation and balances are rebuilt by
// the grant ledger. The clock host below has no spell list or permissions.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
// Apply only the scoped proposed diff to these two modules in memory.
// A joined checkout runs directly and no project file is rewritten.
function overlay(){
  const patch=fs.readFileSync(path.join(__dirname,'../../evidence/production/spells/overnight/remaining-field/integration.patch'),'utf8');
  const sources=new Map();
  for(const block of patch.split(/^--- a\//m).slice(1)){
    const [head,body,...extra]=block.split(/^@@ .*@@\n/m);assert(!extra.length);
    const file=head.split('\n')[0];
    assert(['campaign/spell-ledger.cjs','campaign/spell-build/integration/overnight-dispatch.cjs'].includes(file));
    const src=path.join(__dirname,'../..',file),s=fs.readFileSync(src,'utf8');
    const side=omit=>body.trimEnd().split('\n').filter(x=>x[0]!==omit).map(x=>x.slice(1)).join('\n')+'\n';
    if(s.includes(side('-')))continue;
    assert.equal(s.split(side('+')).length,2);
    sources.set(require('node:url').pathToFileURL(src).href,s.replace(side('+'),()=>side('-')));
  }
  if(!sources.size)return;
  return require('node:module').registerHooks({load(name,ctx,next){
    return sources.has(name)?{format:'commonjs',source:sources.get(name),shortCircuit:true}:next(name,ctx);
  }});
}
const hook=require.main===module&&process.argv[2]!=='summary'?overlay():null;
const {library}=require('../spell-engine/pilot.cjs');
const {prepare,mage}=require('./overnight-dispatch.cjs');
const {record}=require('../dm-spell-access.cjs');
const P=require('../../campaign/spell-preparation.cjs'),L=require('../../campaign/dm-spell-lists.cjs');
const {p}=require('../spell-world/scenes.cjs');
const {distance}=require('../../campaign/spell-world/geometry.cjs');
const {open}=require('../../campaign/session-journal40.cjs');
const H=require('../../campaign/spell-build/integration/overnight-remaining-field.cjs');
const Dispatcher=require('../../campaign/spell-build/integration/overnight-dispatch.cjs');
if(hook)hook.deregister();
const {remaining}=require('../../evidence/production/spells/overnight/high-more/coverage.json');
const play='2'.repeat(32),actor='hero';
function history(id){
  const row=library.lookup(id);
  if(id==='contingency'){
    const K=require('../../campaign/dm-spell-learning.cjs'),{pick}=require('../dm-spell-learning.cjs');
    const r=record(actor,'bard',14,'subclass-phb-bard-lore');r.steps=[];
    for(let n=1;n<=14;n++){
      const opt=K.options(library,r.policy,r.steps),ch=pick(opt);
      if(n===1)ch.learn=['cure-wounds',...ch.learn.filter(x=>x!=='cure-wounds')].slice(0,opt.newCount);
      if(n===14){assert(opt.secrets.options.includes(id));ch.secrets=[id,...ch.secrets.filter(x=>x!==id)].slice(0,2)}
      r.steps.push(ch);
    }
    return r;
  }
  if(id==='encode-thoughts'){
    const B=require('../../campaign/dm-spell-background.cjs'),r=require('../dm-spell-access.cjs').wizard(actor);
    r.policy.books.push('ggr');
    r.background={actor,group:'background-ggr-dimir-operative',earned:true,sourceAllowed:true,edition:r.edition,revision:r.revision};
    r.book=P.create(B.view(library,r.policy,r.background),{...r.book.actor,cantrips:['light','fire-bolt',id]},
      {learned:r.book.learned[0],prepared:r.book.prepared});
    return r;
  }
  if(id==='enthrall'||['ranger','bard','warlock'].includes(row.classes[0])&&row.classes.length===1){
    const cls=row.classes[0],subclass={ranger:'subclass-xge-ranger-gloom-stalker',bard:'subclass-phb-bard-lore',warlock:'subclass-phb-warlock-fiend'}[cls];
    const K=require('../../campaign/dm-spell-learning.cjs'),{pick}=require('../dm-spell-learning.cjs');
    const r=record(actor,cls,Math.max(5,cls==='ranger'?row.level*4-3:row.level*2-1),subclass);
    r.policy.books=[...new Set(['xge','tce',row.source])];r.steps=[];
    for(let n=1;n<=r.policy.level;n++){
      const opts=K.options(library,r.policy,r.steps),ch=pick(opts);
      if(opts.school.includes(id)&&opts.newCount)ch.learn=[id,...ch.learn.filter(k=>k!==id)].slice(0,opts.newCount);
      r.steps.push(ch);
    }
    return r;
  }
  if(row.source==='egw'||row.source==='tce'&&row.level&&row.classes.includes('wizard')){
    const r=require('../dm-spell-access.cjs').wizard(actor);
    if(row.source==='egw')r.policy.subclass='subclass-egw-wizard-graviturgy';
    if(["magnify-gravity","temporal-shunt"].includes(id))r.policy.subclass='subclass-egw-wizard-chronurgy';
    if(!r.policy.books.includes(row.source))r.policy.books.push(row.source);
    if(row.source==='tce'){
      r.policy.optional=true;
      r.book=P.create(L.view(library,r.policy),{...r.book.actor,optional:true},
        {learned:r.book.learned[0],prepared:r.book.prepared});
    }
    const top=Math.max(5,2*row.level-1);
    for(let level=2;level<=top;level++){
      r.policy.level=level;
      const view=L.view(library,r.policy),draft={...structuredClone(r.book.actor),level};
      if(r.policy.subclass)draft.subclass=r.policy.subclass;
      if(level===4)draft.cantrips.push('mage-hand');
      if(level===10)draft.cantrips.push('ray-of-frost');
      const pool=view.entries.filter(x=>x.classes.includes('wizard')&&x.level>0&&x.level<=Math.ceil(level/2)
        &&!r.book.learned.flat().includes(x.id)).map(x=>x.id);
      r.book=P.advance(view,r.book,draft,[...new Set([...pool.includes(id)?[id]:[],...pool])].slice(0,2));
    }
    const first=[...new Set([id,...r.book.learned.flat()])].slice(0,top+3);
    r.book=P.prepare(L.view(library,r.policy),r.book,first,{kind:'long-rest',bookAvailable:true,complete:true,minutes:240}).state;
    return r;
  }
  if(row.classes.includes('wizard'))return mage(actor,[id]);
  const cls=row.classes.includes('cleric')?'cleric':'druid',level=Math.max(5,2*row.level-1);
  const r=record(actor,cls,level,cls==='cleric'?'subclass-phb-cleric-life':'subclass-phb-druid-moon');
  r.policy.optional=true;
  if(row.source!=='phb'&&!r.policy.books.includes(row.source))r.policy.books.push(row.source);
  const {always,options}=L.lists(library,r.policy);
  assert(options.includes(id));
  const pool=options.filter(k=>library.lookup(k).level>0&&!always.includes(k)&&k!==id);
  const cantrips=options.filter(k=>library.lookup(k).level===0).slice(0,(cls==='cleric'?4:3)+Number(level>=10));
  const draft={actor,cls,level,mods:r.mods,subclass:r.policy.subclass,cantrips,always,optional:true};
  r.book=P.create(L.view(library,r.policy),draft,{prepared:always.includes(id)?pool.slice(0,level+3):[id,...pool.slice(0,level+2)]});
  return r;
}
const origin=p(2,1),target='guardian';

const at=p(2,4);

const cases={
  'heroes-feast':[[],{castPoint:at}],
  'create-homunculus':[[],{form:'mm-homunculus'}],
  contingency:[[actor],{condition:'wounded',linked:{id:'cure-wounds',rank:2,provider:'class',mode:'slot'}}],
  'draconic-transformation':[[],{point:at}],
  'fire-storm':[[],{origin:p(1,0),gridApproved:true,sparePlants:true,cubes:[p(1,0),p(3,0)]}],
  'project-image':[[],{kind:'projection',origin:'self',site:'hill',replica:'mini'}],
  'reverse-gravity':[[],{center:origin,surveyed:true}],
  teleport:[[actor],{kind:'journey',route:'post',routeRevision:4,surveyed:true,landing:{approved:true,projectionVerified:true,to:{place:'field',position:origin},positions:[origin]}}],
  'tether-essence':[['ally',target],{voluntary:[true,false]}],
  'plane-shift':[['ally'],{authorized:true,handsLinked:true,ring:[actor,'ally'],rod:'material',destination:'route'}],
  sending:[['ally'],{option:'first',authority:{contacts:{hero:{ally:{authorized:true,crossPlane:false,
    messages:{first:'private-message'},replies:{first:{yes:'Understood.'}}}}}}}],
  'speak-with-dead':[[target],{option:'first',authority:{actor,target,clear:true,feet:5,canAsk:true,hearers:[actor]}}],
  passwall:[[],{surface:'panel',width:5,height:8,depth:5}],
  'transmute-rock':[[],{mode:'rock-to-mud',layer:'ground',stable:true,tiles:['east'],contacts:{guardian:true}}],
  'arcane-gate':[[],{near:{point:p(2,3),ground:true,clearance:true,facing:'west'},far:{point:origin,ground:true,clearance:true,facing:'east'}}],
  'bones-of-the-earth':[[],{pillars:[{point:origin,ground:true,widthFeet:5,height:10,clearance:10}]}],
  'gravity-fissure':[[],{includeOrigin:true,direction:{q:0,r:-1},pathsReviewed:true,orderReviewed:true,
    paths:{guardian:[origin],ally:[at]}}],
  'wall-of-ice':[[],{shape:'panels',axis:'r',panels:Array.from({length:10},(_,i)=>p(i*2,0)),solid:true,
    clearance:true,placementApproved:true,placement:'between',pushes:[]}],
  'wall-of-thorns':[[],{shape:'line',start:origin,axis:'r',feet:15,clearance:true,solid:true}],
  'control-water':[[],{survey:'plot',castPoint:origin,selection:{mode:'flood',rise:20}}],
  'control-winds':[[],{survey:'plot',castPoint:origin,selection:{mode:'updraft'}}],
  'wrath-of-nature':[[],{survey:'plot',castPoint:origin,selection:{mode:'animate'}}],
  'giant-insect':[['body'],{restorationApproved:true,templatesApproved:true,clearance:true,species:'centipede'}],
  'danse-macabre':[['body'],{restorationApproved:true,templatesApproved:true,clearance:true}],
  'leomunds-secret-chest':[[],{chest:'chest',replica:'token',pairVerified:true,contact:true,
    dimensionsVerified:true,layerAuthorized:true,cargo:[{id:'parcel',offset:[0,0,0]}]}],
  'stone-shape':[[],{castPoint:at,touch:true,job:'work',workRevision:1,nonblocking:true,permitted:true,shapeReviewed:true}],
  'create-spelljamming-helm':[[],{castPoint:at,touch:true,job:'work',workRevision:1,nonblocking:true,permitted:true}],
  'watery-sphere':[[],{origin,ground:true,exitChoices:true,order:[target],exits:{guardian:p(4,1)}}],
  'modify-memory':[[target],{fighting:false}],
  'swift-quiver':[[],{supply:'quiver',touch:true}],
  telekinesis:[['box'],{target:'box',mode:'move',movementReviewed:true,path:[p(2,3)],airborne:false}],
  'wall-of-stone':[[],{surveyed:true,origin:p(0,0),axis:'r',profile:'vertical',panels:10,width:10,thickness:3,
    mergedStone:true,supported:true,unsupportedFeet:0,clearance:true,enclosureReviewed:true,pushes:[],enclosed:[]}],
  'spirit-guardians':[['ally'],{alignment:'good'}],
  'word-of-recall':[[],{option:'designate',dedicated:true,origin:'field',allowed:true}],
  'transport-via-plants':[[],{from:'tree',to:'exit',permitted:true,clear:true}],
  'mass-suggestion':[[target],{option:'wait',courses:{wait:{sentences:['Wait here.'],language:'common',reasonable:true,harmful:false,reviewed:true}},
    observers:{guardian:{feet:distance(p(2,5),p(3,1)),seen:true,hears:true,clear:true}}}],
  scatter:[['ally'],{points:[origin],ground:[origin]}],
  'dimension-door':[[actor,'ally'],{authority:{reviewed:true,place:'field',knownDestination:true,method:'direction',
    arrivals:[{id:actor,position:origin},{id:'ally',position:p(1,1)}]}}],
  polymorph:[['ally'],{authority:{reviewed:true,place:'field',form:'sample',templateVerified:true,beasts:{sample:{
    type:'beast',cr:1,maxHp:14,ac:12,conSave:1,saves:{wis:0},conditions:[]}}}}],
  'wall-of-force':[[],{authority:{reviewed:true,place:'field',axis:'q',panels:[p(2,0)],prepared:{clearOrigin:true},geometryVerified:true}}],
  'animate-objects':[['tiny'],{authority:{reviewed:true,place:'field'}}],
  'jims-glowing-coin':[[target],{coin:'copper-one',center:origin,landingReviewed:true,royalty:{reviewed:true,receipt:'fee-paid',copper:200,settled:true}}],
  antagonize:[['ally'],{victim:target,reaction:true,strike:'strike',nextTurn:3}],
  'conjure-barrage':[[],{includeOrigin:false,direction:{q:0,r:-1},item:'ammo',type:'ammunition',damageType:'piercing',canLaunch:true,magical:false}],
  'dispel-magic':[['ally'],{kind:'creature',standard:true}],
  'hunger-of-hadar':[[],{center:origin,coverageReviewed:true,fringe:[p(4,5)]}],
  'pulse-wave':[[],{includeOrigin:false,direction:{q:0,r:-1},pathsReviewed:true,orderReviewed:true,mode:'pull',paths:{guardian:[p(2,2),p(2,3),at]}}],
  'plant-growth':[[],{use:'overgrowth',center:at,exclude:[origin]}],
  'encode-thoughts':[[],{kind:'write',point:at,vacant:true,approved:true}],
  'animal-messenger':[[target],{target,destination:'bell-yard',visited:true,message:'The bell is mended.',description:'Caretaker in blue',routeReviewed:true,miles:10}],
  'calm-emotions':[[],{origin:p(3,0),recipients:{guardian:{reviewed:true,voluntaryFailure:false,mode:'indifferent',toward:[actor]}}}],
  'cordon-of-arrows':[[],{center:at,groundReviewed:true,stock:'supply',serial:'one',exempt:[actor]}],
  'crown-of-madness':[[target],{target,nextCasterTurn:4}],
  'detect-thoughts':[[],{mode:'scan',barriers:Object.fromEntries([target,'ally'].map(k=>[k,{reviewed:true,rockInches:0,metalInches:0,lead:false,protected:false}]))}],
  'dust-devil':[[],{air:true,center:origin}],
  enthrall:[['ally',target],{listeners:{ally:{hears:true,fighting:true},guardian:{hears:true,fighting:false}}}],
  'gentle-repose':[[target],{target,touch:true,remainsReviewed:true,death:'death.1',at:0,remains:'body',
    coins:[{item:'first',serial:'piece.1'},{item:'second',serial:'piece.2'}]}],
  'gust-of-wind':[[],{direction:{q:0,r:-1},side:1}],
  'heat-metal':[['plate'],{target:'plate',contactsComplete:true,contacts:[{id:'ally',kind:'worn',canDrop:false}],nextCasterTurn:4}],
  'immovable-object':[['token'],{item:'token',objectInstance:'prop-one',touch:true,passwordRef:'approved',designees:['ally']}],
  wristpocket:[[],{item:'token',objectInstance:'prop-one',exclusive:true}],
  levitate:[[actor],{target:actor,floor:p(2,5),floorReviewed:true,rise:10}],
  'locate-animals-or-plants':[[],{observer:actor,ref:'private-herb',familiar:true,kind:'plant',
    candidates:[{kind:'plant',ref:'private-herb',matches:true,permitted:true,feet:120,bearing:'north',blocked:false}]}],
  'magic-weapon':[['item'],{touch:true,weapon:'item',instance:'item.1',nonmagicalReviewed:true}],
  'maximilians-earthen-grasp':[[target],{target,origin,ground:true}],
  'nathairs-mischief':[[],{center:origin,volumeReviewed:true}],
  'nystuls-magic-aura':[['door'],{target:'door',object:'oak-door',touch:true,accessible:true,historyReviewed:true,day:5,magical:false,aura:'conjuration',mask:null}],
  'phantasmal-force':[[target],{target,damage:true,illusion:{reviewed:true,id:'embers',stationary:true,harmful:true,cells:[origin,p(3,1)]}}],
  pyrotechnics:[[],{mode:'fireworks',source:'wood',fits:true,nextCasterTurn:4}],
  'rope-trick':[['rope'],{scene:'field',rope:'rope',foot:at,top:p(2,4,2),mapRevision:31,clear:true,touch:true}],
  'wither-and-bloom':[[target,'ally'],{center:p(3,3),harm:[target],healing:{target:'ally',count:1,approved:true}}],
  'zone-of-truth':[[],{origin}],
  'booming-blade':[[target],{item:'held',instance:'test-1',nextCasterTurn:4}],
  'green-flame-blade':[[target],{item:'held',instance:'test-1'}],
  catapult:[['stone'],{orderReviewed:true,pathsReviewed:true,objectsReviewed:true,groundReviewed:true,
    trajectoryReviewed:true,path:[p(2,3),p(2,2),origin]}],
  'tashas-caustic-brew':[[],{includeOrigin:false,direction:{q:0,r:-1}}],
  'beast-bond':[[target],{beast:target,touch:true,friendly:true}],
  'magnify-gravity':[[],{origin,nextCasterTurn:4,nextTurns:{guardian:3}}],
  'earthbind':[[target],{target,floor:p(3,1),floorReviewed:true}],
  'dragons-breath':[['ally'],{recipient:'ally',element:'cold'}],
  'enlarge-reduce':[['ally'],{target:'ally',gearReviewed:true,spaceReviewed:true,mode:'enlarge',maxFactor:2}],
  'misty-step':[[],{kind:'destination',position:origin,landAllowed:true,arrivalReviewed:true}],
  'vortex-warp':[['ally'],{target:'ally',position:origin,support:'liquid',supports:true,squeeze:false,
    arrivalReviewed:true,willingFail:true,consentReviewed:true}],
  'spiritual-weapon':[[target],{target,origin}],
  'warding-bond':[['ally'],{target:'ally',touch:true,rings:['ring-hero','ring-ally']}],
  'warding-wind':[[],{}],
  'warp-sense':[[],{kind:'self'}],
  'skywrite':[[],{skyReviewed:true,skyPoint:origin,visibleSky:true,strongWind:false,message:'rain'}],
  'suggestion':[[target],{hears:true,target,course:{id:'seat',reviewed:true,trigger:'bell',language:'common',
    sentences:['When the bell rings, please sit down.'],reasonable:true,harmful:false}}],
};
function fixture(id){
  const r=history(id),rank=library.lookup(id).level;
  const {s,g,site,history:ledger}=prepare('field',r,[id]);
  const cells=Array.from({length:6},(_,r)=>Array.from({length:5},(_,q)=>p(q,r))).flat();
  if(id==='levitate')cells.push(p(2,5,1),p(2,5,2));
  if(['wall-of-ice','wall-of-stone'].includes(id))for(let q=5;q<20;q++)cells.push(p(q,0),p(q,1));
  if(id==='passwall')cells.splice(0,cells.length,...cells.filter(x=>x.q!==1));
  if(id==='bones-of-the-earth')cells.push(p(2,1,2));
  if(id==='fire-storm')for(let r=0;r<2;r++)for(let q=1;q<5;q++)cells.push(p(q,r,1));
  if(id==='reverse-gravity')for(const u of Object.values(s.units))cells.push({...u.position,z:20});
  g.cells=site.cells=g.observers.hero.cells=cells;
  g.rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
  if(id==='passwall')for(const ray of g.rays)if((ray.from.q===0)!==(ray.to.q===0)){
    ray.visible=false;ray.clear=false;ray.cover=null;
  }
  site.links=g.links=cells.flatMap(from=>cells.filter(to=>distance(from,to)===5).map(to=>({from,to,walk:true,spread:true,feet:5})));
  if(id==='wall-of-stone')site.links=g.links=g.links.filter(({from,to})=>from.q===to.q||from.r===to.r);
  g.observers.hero.willing=['ally'];
  for(const u of Object.values(s.units))Object.assign(u,{kind:'creature',speed:30,weightLb:150,languages:['common'],size:'medium',remaining:30,limbPlan:'upright',
    hp:80,maxHp:100,ac:12,scores:{int:12,str:12},resist:[],immune:[],temp:0,exhaustion:0,plane:'material'});
  const foe=s.units.guardian;
  foe.willing=false;
  const [subjects,terms]=cases[id];
  const a={actor,rank,spell:id,stamp:g.stamp,place:g.id,revision:s.revision,reviewed:true,subjects,
    contactFree:true,complete:true,...terms};
  if(require('../../campaign/spell-build/bind.cjs').describe(library.lookup(id)).adapter==='direct'){
    a.token='field-choice';
    s.localChoice=structuredClone(a);
  }
  const items={};
  function item(id,type,copper,label,quantity=1){
    s.casters.hero.components.items.push({owner:actor,id,type,copper,quantity});
    items[type]=label;
  }

  if(id==='booming-blade'||id==='green-flame-blade'){
    foe.position=at;
    item('held','melee-weapon',10,'Held item');
    Object.assign(s.casters.hero.components.items.at(-1),{instance:'test-1',held:true});
    s.units.hero.melee={id:'held',instance:'test-1',reviewed:true,ordinary:true,reach:5,attack:6,
      ability:'str',flat:3,sides:6,count:1,type:'slashing',magical:false};
  }
  if(id==='catapult'){
    s.units.stone={kind:'object',place:g.id,position:at,occupies:false,heldBy:null,wornBy:null,carriedBy:null,
      secured:false,flammable:false,burning:false,weightLb:3,hp:20,maxHp:20,simpleDamage:true};
    g.observers.hero.ids.push('stone');
  }
  if(id==='beast-bond')Object.assign(foe,{type:'beast',scores:{int:3},position:at,willing:true});
  if(id==='tashas-caustic-brew'||id==='catapult')foe.position=origin;
  if(id==='dragons-breath')s.units.ally.hasMouth=true;
  if(id==='skywrite')s.skyMessages={rain:{author:actor,reviewed:true,language:'common',words:'Rain at dusk'}};
  if(id==='warding-bond')for(const who of ['hero','ally']){
    item('ring-'+who,'platinum-ring',5000,'Platinum ring');s.casters.hero.components.items.at(-1).wornBy=who;
  }
  if(id==='earthbind'){s.roundNo=1;foe.airborne=false}
  function object(name,position,x){
    s.units[name]={kind:'object',position,place:g.id,occupies:false,destroyed:false,...x};
    g.observers.hero.ids.push(name);
  }
  if(id==='encode-thoughts')s.thoughtAccess={hero:{actor,from:actor,verified:true,token:a.token,stamp:g.stamp,
    revision:s.revision,packet:'sealed-note',kind:'idea'}};
  if(id==='animal-messenger')Object.assign(foe,{type:'beast',size:'tiny',flying:true});
  if(id==='calm-emotions')Object.assign(foe,{hostileTo:[actor],type:'humanoid'});
  if(id==='cordon-of-arrows')object('supply',s.units.hero.position,{type:'arrow',instance:'one',owner:actor,
    carriedBy:actor,magical:false,quantity:4});
  if(id==='crown-of-madness')Object.assign(foe,{type:'humanoid',melee:{reviewed:true,weaponAttack:true,
    ability:'str',reach:5,attack:6,count:1,sides:6,flat:2,type:'bludgeoning',magical:false}});
  if(id==='detect-thoughts')s.units.hero.mods={int:3};
  if(id==='gentle-repose'){
    Object.assign(foe,{dead:true,hp:0,diedAt:0,deathId:a.death,remains:'body',eyeCount:2,position:at});
    a.coins.forEach((c,eye)=>object(c.item,at,{instance:c.serial,type:'copper-piece',copper:1,onRemains:target,eye,
      heldBy:null,wornBy:null,carriedBy:null}));
  }
  if(id==='heat-metal')object('plate',s.units.ally.position,{metal:true,manufactured:true,instance:'plate-a',wornBy:'ally'});
  if(a.objectInstance){
    const pocket=id==='wristpocket',holder=pocket?actor:null;
    object('token',pocket?s.units.hero.position:at,{instance:a.objectInstance,heldBy:holder,carriedBy:holder,
      wornBy:null,weightLb:5,airborne:false});
    if(pocket){s.units.hero.held=['token'];s.units.hero.items=['token']}
    else item('gold','gold-dust',2500,'Gold dust');
  }
  if(id==='levitate')s.units.hero.airborne=false;
  if(id==='magic-weapon')object('item',s.units.hero.position,{type:'weapon',magical:false,instance:a.instance,heldBy:actor,carriedBy:actor});
  if(id==='maximilians-earthen-grasp')foe.mods={str:1};
  if(id==='nystuls-magic-aura')object('door',at,{instance:a.object,closed:true,closable:true});
  if(id==='phantasmal-force'){s.round=1;foe.skills={investigation:3}}
  if(id==='pyrotechnics')object('wood',origin,{instance:'wood-one',burning:true,flameSerial:'flame-one',normalFlame:true});
  if(id==='rope-trick'){
    site.revision=a.mapRevision;
    object('rope',at,{instance:'cord-a',type:'rope',feet:10,carriedBy:null});
    s.ropeOffers={hero:{[a.token]:structuredClone(a)}};
  }
  if(id==='wither-and-bloom'){
    s.units.ally.hitDice={sides:8,total:4,remaining:3};
    Object.assign(site,{vegetationComplete:true,vegetation:{fern:{at:origin,normal:true}}});
  }
  if(id==='jims-glowing-coin')item('copper-one','coin',1,'Copper coin');
  if(id==='antagonize'){
    s.units.ally.melee={id:'strike',ordinary:true,only:true,reviewed:true,reach:5,attack:4,flat:2,count:1,sides:6,
      type:'bludgeoning',magical:false,permitted:{guardian:true,hero:false}};
    foe.position=p(3,4);s.turn.reactions.ally=true;
  }
  if(id==='conjure-barrage')item('ammo','ammunition',1,'Ammunition');
  if(id==='dispel-magic')s.effects=[{spell:'water-breathing',target:'ally',caster:target,rank:3,instance:9,concentration:false,start:0,until:600}];
  if(id==='pulse-wave')foe.position=origin;
  if(id==='plant-growth')Object.assign(site,{vegetationComplete:true,vegetation:{fern:{at,normal:true}}});
  if(id==='spirit-guardians'){s.areas={};s.units.hero.alignment='good';item('symbol','holy-symbol',500,'Holy symbol')}
  if(id==='transport-via-plants'){
    const plant={largeOrLarger:true,inanimate:true,alive:true,place:'field'};
    site.plane='material';
    s.units.hero.knownPlants=['exit'];
    s.plants={tree:{...plant,position:at},exit:{...plant,position:origin,arrivals:[p(1,1)]}};
  }
  if(a.authority){
    s.walls={};
    for(const k of [actor,'ally'])Object.assign(s.units[k],{id:k,size:2,canCarry:true,level:5,shapechanger:false});
  }
  if(id==='animate-objects')object('tiny',at,{id:'tiny',size:'tiny',magical:false,worn:false,carried:false,legs:true,fixed:false});
  if(a.survey){
    const zone={place:g.id,reviewed:true,stamp:g.stamp,spell:id,volumeReviewed:true,center:origin,side:id==='wrath-of-nature'?60:100};
    s.natureSites={plot:zone};s.areas={};s.roundNo=1;
    if(id==='control-water')zone.water={kind:'standing',free:true,cells:[origin,p(2,2)],flood:{rise:20,reviewed:true,spill:[p(2,3)]}};
    if(id==='control-winds')Object.assign(zone,{volumeVisible:true,air:true});
    if(id==='wrath-of-nature'){
      Object.assign(zone,{ground:[origin,foe.position,at],growth:[origin],trees:[at]});foe.grounded=true;
    }
  }
  if(a.templatesApproved){
    const bug=id==='giant-insect';
    const sheet={hp:22,ac:12,initiative:1,width:1,speed:30,source:'mm',page:1,reviewed:true,pin:'synthetic',
      cr:1,allowed:[id],species:bug?'giant-centipede':'zombie',type:bug?'beast':'undead'};
    s.summonSheets={sample:sheet};
    a.roster=[{id:'body',profile:'sample',digest:require('../../campaign/dm-spell-called.cjs').pin(sheet)}];
    s.localChoice=structuredClone(a);
    object('body',at,{authorized:true,origin:'source-one',...(bug?{type:'beast',species:a.species,size:'tiny',
      hp:1,maxHp:1,kind:'creature'}:{remains:'corpse',size:'medium'})});
  }
  if(a.chest){
    item('chest','rare-chest',500000,'Chest');item('token','chest-replica',5000,'Replica');
    site.plane='material';
    s.parcels={items:{parcel:{id:'parcel',holder:actor,nonliving:true,size:[18,24,24]}},reviewed:true,vaults:{},dispatches:{}};
  }
  if(a.job){
    const work={actor,spell:id,approved:true,revision:1,position:at,input:'lot'};
    const lot={id:'lot',kind:'object',position:at,unattended:true,approved:true,magic:false,size:'medium'};
    s.workshops={field:{owner:actor,authorized:true,stamp:g.stamp,revision:1,jobs:{work},objects:{lot}}};
    if(id==='stone-shape'){
      Object.assign(lot,{material:'stone',detached:true,inches:[60,12,20]});
      Object.assign(work,{sameStone:true,detail:'simple',hinges:2,latches:1,form:'box',inches:[24,30,20],structural:false});
    }else{
      Object.assign(lot,{size:'large',form:'chair',occupied:false});
      item('rod','crystal-rod',500000,'Crystal rod');s.casters.hero.components.items.at(-1).held=true;
    }
  }
  if(id==='swift-quiver')s.supplies={hero:{id:'quiver',owner:actor,kind:'quiver',quantity:1,approved:true,magical:false,
    possession:true,profile:{reviewed:true,compatible:true,range:60,magical:false,attack:7,flat:3,type:'piercing',ability:'dex',sides:6}}};
  if(id==='telekinesis'){
    object('box',at,{instance:'crate',type:'container',weightLb:12,fixed:false,carriedBy:null,wornBy:null,closable:true,closed:true,fasteners:[]});
    s.casters.hero.proficiency=4;
  }
  if(id==='wall-of-stone'){s.walls={};foe.position=p(3,3)}
  if(['passwall','transmute-rock','arcane-gate','bones-of-the-earth','gravity-fissure','wall-of-ice','wall-of-thorns'].includes(id)){
    s.walls={};s.areas={};site.plane='material';site.landingComplete=true;site.landingOrder=cells;
  }
  if(id==='passwall')site.passwallSurfaces={panel:{measured:true,material:'wood',face:p(2,2),axis:'q',sign:-1,
    thickness:5,width:5,height:8,exitReviewed:true}};
  if(id==='transmute-rock'){
    site.terrainMeasured=true;site.rockSurvey={east:{at:foe.position,layer:'ground',depth:5,reviewed:true,nonmagical:true,material:'rock'}};
    foe.checks={str:3};
  }
  if(id==='gravity-fissure')s.units.ally.position=p(3,4);
  if(id==='draconic-transformation'){
    item('dragon','dragon-statuette',50000,'Dragon statuette');s.units.hero.hasMouth=true;
  }
  if(id==='fire-storm')site.vegetation={};
  if(id==='project-image'){
    item('mini','personal-replica',500,'Personal replica');s.casters.hero.components.items.at(-1).depicts=actor;
    s.imageSites={hill:{position:origin,place:g.id,anchor:s.units.hero.position,from:g.id,measured:true,
      feet:distance(s.units.hero.position,origin),seenBy:[actor],approved:true}};
  }
  if(id==='reverse-gravity'){
    a.columns=Object.keys(s.units).map(id=>({id,mode:'free',ceiling:false,
      top:{...s.units[id].position,z:20},floor:s.units[id].position}));
    s.localChoice=structuredClone(a);
  }
  if(id==='teleport'){
    Object.assign(site,{plane:'material',landingComplete:true,landingOrder:cells});
    s.teleportRoutes={post:{place:g.id,actor,authorized:true,known:true,revision:4,plane:'material',
      feet:distance(s.units.hero.position,origin),position:origin,familiarity:'circle',sequence:'door'}};
    s.circles={door:{place:g.id,position:origin,approved:true,permanent:true}};
    s.circleKnowledge={hero:['door']};
  }
  if(id==='tether-essence')item('cord','platinum-cord',25000,'Platinum cord');
  if(id==='plane-shift'){
    item('material','forked-metal-rod',25000,'Attuned rod');
    s.casters.hero.components.items.at(-1).attunedPlane='two';
    for(const k of [actor,'ally'])Object.assign(s.units[k],{canLinkHands:true,willing:true});
    site.plane='material';s.places.hall={authorized:true,plane:'two',cells:[origin,p(1,1)],links:[],
      landingComplete:true,landingOrder:[origin,p(1,1)]};
    s.planeRoutes={hero:{route:{kind:'general',plane:'two',place:'hall',approved:true,inOrNear:true,positions:[origin,p(1,1)]}}};
  }
  if(id==='sending'){s.units.hero.familiar=['ally'];s.units.ally.intelligence=12}
  if(id==='speak-with-dead'){
    Object.assign(foe,{type:'humanoid',position:at,hp:0,dead:true,hasMouth:true,diedAt:0});
    a.authority={...a.authority,stamp:g.stamp};
  }
  if(id==='heroes-feast')item('bowl','gem-bowl',100000,'Gem bowl');
  if(id==='create-homunculus'){
    for(const v of require('../../campaign/spell-levels/6/create-homunculus.cjs').component.material.alternatives[0])
      item('stock-'+v.id,v.id,v.minCopper,v.id.replaceAll('-',' '));
  }
  if(id==='contingency'){
    item('ivory','figurine',150000,'Figurine');
    Object.assign(s.casters.hero.components.items.at(-1),{represents:actor,carried:true});
    g.permitted.hero=[id,'cure-wounds'];
  }
  const member=()=>({status:'alive',place:g.id,lines:[],immune:[]});
  const house={clock:s.clock,revision:1,actor,members:{hero:member(),ally:member()},sheets:{hero:{hp:80},ally:{hp:80}},
    world:{},delays:[],awards:{}};
  const reviewed={label:'Field choice',record:a};
  const config={library,play,rules:'c'.repeat(64),selection:[id],state:s,house,ledger,items,
    geometryFor:()=>g,approvedFor:current=>[{label:reviewed.label,record:{...structuredClone(a),revision:current.revision}}]};
  if(id==='jims-glowing-coin'){
    const wallet={before:300,after:100,owner:actor,revision:s.revision,spell:id,receipt:'fee-paid'};
    config.royaltyFor=(state,k,name)=>wallet.owner===k&&wallet.revision===state.revision&&wallet.spell===name?
      {reviewed:true,receipt:wallet.receipt,copper:wallet.before-wallet.after,settled:true}:null;
  }
  return {config,rank,g,reviewed,cls:r.policy.cls};
}
function verify(id,n,s){
  const effects=n.effects.filter(e=>e.spell===id&&e.caster===actor);

  switch(id){
    case 'heroes-feast':
      assert.equal(n.feasts['cast-'+n.revision].ready,n.clock);
      assert(!n.casters.hero.components.items.some(i=>i.id==='bowl'&&i.quantity));break;
    case 'create-homunculus':
      assert.equal(n.last.creation.form,'mm-homunculus');assert.equal(n.units.hero.hp,74);assert(!n.homunculi);
      assert.deepEqual(n.casters.hero.components.items.filter(i=>i.quantity&&i.id.startsWith('stock-')).map(i=>i.type),['jewelled-dagger']);break;
    case 'contingency':
      assert.equal(n.contingencies.hero.spell,'cure-wounds');
      assert.equal(n.casters.hero.pools['slot-2'].remaining,s.casters.hero.pools['slot-2'].remaining-1);break;
    case 'passwall':case 'bones-of-the-earth':assert(Object.values(n.wards).some(w=>w.spell===id));break;
    case 'arcane-gate':assert.equal(effects[0].surface.rings.length,2);break;
    case 'fire-storm':assert(n.units.guardian.hp<80);break;
    case 'draconic-transformation':assert(n.units.guardian.hp<80&&effects.length);break;
    case 'reverse-gravity':assert.equal(n.units.guardian.position.z,20);break;
    case 'teleport':assert(n.lastJourney.arrived&&!n.travelPending);assert.deepEqual(n.units.hero.position,origin);break;
    case 'plane-shift':assert.equal(n.units.hero.place,'hall');assert.equal(n.units.ally.place,'hall');break;
    case 'sending':case 'speak-with-dead':
      assert.equal(n.last.continuation.kind,id==='sending'?'reply':'question');
      assert.equal(n.conversations[n.last.continuation.instance].spell,id);break;
    case 'gravity-fissure':assert(n.units.guardian.hp<80);break;
    case 'giant-insect':case 'danse-macabre':assert.equal(n.units.body.owner,actor);break;
    case 'telekinesis':assert.deepEqual(n.units.box.position,p(2,3));break;
    case 'leomunds-secret-chest':assert.equal(n.parcels.vaults.hero.phase,'hidden');break;
    case 'stone-shape':case 'create-spelljamming-helm':assert.equal(Object.values(n.workshops.field.objects)[0].origin.spell,id);break;
    case 'scatter':assert.deepEqual(n.units.ally.position,origin);break;
    case 'word-of-recall':assert.deepEqual(n.sanctuaries.hero.position,s.units.hero.position);break;
    case 'transport-via-plants':assert.equal(Object.values(n.linksBySpell)[0].to,'exit');break;
    case 'dimension-door':assert.deepEqual(n.units.hero.position,origin);break;
    case 'encode-thoughts':assert.equal(n.strands.hero.packet,'sealed-note');break;
    case 'antagonize':assert(n.units.ally.hp<80);break;
    case 'conjure-barrage':assert(n.units.guardian.hp<80);break;
    case 'dispel-magic':assert.equal(n.effects.length,0);break;
    case 'pulse-wave':assert(n.units.guardian.hp<80);assert.deepEqual(n.units.guardian.position,at);break;
    case 'plant-growth':assert(n.places.field.vegetation.fern.overgrown);break;
    case 'locate-animals-or-plants':assert(n.witnesses.hero[0].includes('120'));break;
    case 'heat-metal':assert(n.units.ally.hp<s.units.ally.hp);break;
    case 'wither-and-bloom':assert(n.units.ally.hp>s.units.ally.hp&&n.units.guardian.hp<s.units.guardian.hp);break;
    case 'pyrotechnics':assert.equal(n.units.wood.burning,false);break;
    case 'rope-trick':assert(Object.keys(n.pockets).length);break;
    case 'booming-blade':case 'green-flame-blade':case 'spiritual-weapon':case 'magnify-gravity':case 'catapult':
      assert(n.units.guardian.hp<s.units.guardian.hp);break;
    case 'misty-step':assert.deepEqual(n.units.hero.position,origin);break;
    case 'vortex-warp':assert.deepEqual(n.units.ally.position,origin);break;
    default:assert(effects.length>0,'missing live effect');
  }
}
function exercise(id){
  const {config,rank,cls}=fixture(id);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'high-spells-')),draws=[];
  let store;
  function request({actor,revision,stamp,actions},verb){
    const matches=actions.filter(a=>a.verb===verb);
    assert.equal(matches.length,1,verb);
    assert.doesNotMatch(JSON.stringify(actions),/sealed-note|fee-paid|Quiet water|field-choice|localChoice|private-message|private-words|counterfeit|spellLedger|intervalFor/);
    return {actor,revision,stamp,id:matches[0].id,operation:String(revision+1).padStart(32,'0')};
  }
  try{

    const draw=n=>{draws.push(n);return n===20?(['booming-blade','green-flame-blade','spiritual-weapon'].includes(id)?19:2):Math.min(n,3)};

    store=open(tmp);
    const run=Dispatcher.openRemaining({...config,store,draw});
    const view=run.start(),start=run.snapshot().state;
    const proposal=run.choose(request(view,'ability')),confirm=request(proposal,'confirm');
    let response=run.choose(confirm),retry=reader=>reader.choose(confirm);
    const [[count,unit]]=library.lookup(id).casting,seconds=count*({minute:60,hour:3600,action:0,bonus:0}[unit]);
    const opened=run.snapshot().state;
    assert.equal(opened.turn.actions,Number(unit==='bonus'));assert.equal(opened.turn.bonus,unit!=='bonus');
    if(seconds){
      assert.equal(opened.pending.remaining,seconds);assert.deepEqual(opened.casters,start.casters);
      assert.deepEqual(opened.spellLedger,start.spellLedger);
      if(id==='contingency')assert.match(proposal.actions.find(a=>a.verb==='confirm').label,/Cure Wounds/);
      const rev=response.revision,op=String(rev+1).padStart(32,'0');
      retry=reader=>reader.advance(rev,op);
      response=retry(run);
    }
    const saved=run.snapshot(),paid=saved.state;
    assert(!paid.pending);
    assert.equal(paid.clock,start.clock+seconds);assert.equal(paid.clock,paid.fieldHost.clock);
    assert.equal(paid.spellLedger.balances.hero.serial,start.spellLedger.balances.hero.serial+1);
    assert.deepEqual(paid.spellLedger.balances.ally,start.spellLedger.balances.ally);
    if(!rank){
      assert.deepEqual(paid.casters,start.casters);
    }else{
      const pool=cls==='warlock'?'pact':'slot-'+rank;
      assert.equal(paid.casters.hero.pools[pool].remaining,start.casters.hero.pools[pool].remaining-1);
    }
    verify(id,paid,start);
    store.close();store=open(tmp);
    const cold=Dispatcher.openRemaining({...config,store,draw:()=>assert.fail('second debit or reroll')});
    assert.deepEqual(retry(cold),response);
    assert.deepEqual(cold.snapshot(),saved);
    return {id,rank,cls,draws:draws.length,seconds:paid.clock-start.clock,interrupt:false,
      protocol:config.state.localChoice?'staged':'lookup'};
  }finally{store?.close();fs.rmSync(tmp,{recursive:true,force:true})}
}

if(require.main===module){
  for(const id of process.argv.length>2?process.argv.slice(2):H.ids){
    if(id==='summary'){console.log(JSON.stringify(reconcile(),null,2));break}
    if(id==='guards'){guards();break}
    try{console.log(JSON.stringify(exercise(id)))}
    catch(err){console.error(id,process.env.DEBUG?err.stack:err.message.slice(0,95),err.stack.split('\n').filter(s=>s.includes('.cjs:')).slice(0,4).map(s=>s.split('/').pop()).join(' '));process.exitCode=1}
  }
}
module.exports={fixture,exercise,history};

// Denials are selection checks only. Reuse existing paid examples.
function guards(){
  for(const [suffix,file] of [['','field'],['Room','room'],['Reaction','reactions']]){
    const open=Dispatcher['openRemaining'+suffix];
    assert.equal(typeof open,'function');
    const target=require('../../campaign/spell-build/integration/overnight-remaining-'+file+'.cjs');
    assert.equal(typeof target.open,'function');assert.throws(()=>open({}));
  }
  const {attach}=require('../../campaign/spell-ledger.cjs');
  function offers(id,alter){
    const {config:c}=fixture(id),s=attach(library,c.state,c.ledger);
    alter(s,c);
    return H.create(library,c.geometryFor,[id],c.approvedFor,c.royaltyFor).plans(s);
  }
  assert.deepEqual(offers('jims-glowing-coin',(_,c)=>delete c.royaltyFor),[]);
  assert.deepEqual(offers('rope-trick',s=>s.ropeOffers.hero['field-choice'].mapRevision++),[]);
  assert.deepEqual(offers('teleport',s=>s.teleportRoutes.post.familiarity='casual'),[]);
  assert.deepEqual(offers('contingency',(_,c)=>c.geometryFor().permitted.hero=['contingency']),[]);
  assert.deepEqual(offers('sending',s=>s.units.ally.hidden=true),[]);
  assert.deepEqual(offers('antagonize',(_,c)=>{const src=c.approvedFor;c.approvedFor=s=>[...src(s),...src(s)]}),[]);
  const id='heroes-feast',low=require('../dm-spell-access.cjs').wizard(actor);
  const {s,g,history}=prepare('field',low,[id]);
  const c=H.create(library,()=>g,[id],()=>assert.fail('unearned review'));
  assert.deepEqual(c.plans(attach(library,s,history)),[]);
  console.log('PASS proposed dispatcher loads all three entries. Missing fee, mismatched rope, uncertain journey, forbidden linked cast, hidden subject, ambiguous review and unearned rank withheld.');
}

function reconcile(){
  const dir=path.join(__dirname,'../../evidence/production/spells/overnight/remaining-field');
  const prior=require('../../evidence/production/spells/overnight/high-more/coverage.json');
  const registry=require('../../campaign/spell-build/bind.cjs');
  const group=name=>require('../../campaign/spell-build/integration/overnight-'+name+'.cjs').ids;
  const previous=[...Dispatcher.ids,...group('high-spells'),...group('high-more')];
  assert.equal(prior.combined,previous.length);assert.equal(library.edition,prior.edition);
  const field=H.ids,room=group('remaining-room'),reaction=group('remaining-reactions');
  const addition=[...field,...room,...reaction],combined=[...previous,...addition];
  assert.deepEqual([...field].sort(),Object.keys(cases).sort());
  assert.deepEqual([...addition].sort(),[...Object.values(remaining).flat(),...prior.separateWindows].sort());
  assert.deepEqual([...combined].sort(),[...registry.ids].sort());
  assert.equal(new Set(combined).size,combined.length);
  const casts=fs.readdirSync(dir).filter(f=>f.endsWith('.jsonl')).flatMap(file=>
    fs.readFileSync(path.join(dir,file),'utf8').trim().split('\n').map(line=>({...JSON.parse(line),file})))
    .sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id));
  assert.deepEqual(casts.map(c=>c.id).sort(),[...addition].sort());
  for(const c of casts){
    const row=library.lookup(c.id),[[n,u]]=row.casting,adapter=registry.describe(row).adapter;
    const protocol=room.includes(c.id)?'room':reaction.includes(c.id)?'reaction':adapter==='direct'?'staged':'lookup';
    assert.equal(c.protocol,protocol);assert.equal(c.rank,row.level);assert(!c.interrupt);
    assert.equal(c.seconds,n*({minute:60,hour:3600,action:0,bonus:0,reaction:0}[u]));
    assert(Number.isInteger(c.draws)&&c.draws>=0);
    c.adapter=adapter;
    c.priorGroup=Object.keys(remaining).find(k=>remaining[k].includes(c.id))??'separateWindows';
    c.path=field.includes(c.id)?'field':protocol;
  }
  const byRank={};
  for(let i=0;i<=7;i++){
    const count=ids=>ids.filter(id=>library.lookup(id).level===i).length;
    byRank[i]={prior:count(previous),added:count(addition),combined:count(combined)};
  }
  const tally=k=>Object.fromEntries([...new Set(casts.map(c=>c[k]))].sort().map(x=>[x,casts.filter(c=>c[k]===x).length]));
  return {task:'N2.11',edition:library.edition,scope:'One approved offline branch per added ID. Prior coverage includes menu-only cases. No campaign enablement.',
    registered:registry.ids.length,prior:previous.length,completed:casts.length,combined:combined.length,
    paid:casts.filter(c=>c.rank>0).length,cantrips:casts.filter(c=>!c.rank).length,long:casts.filter(c=>c.seconds).length,
    byRank,paths:tally('path'),protocols:tally('protocol'),classes:tally('cls'),durations:tally('seconds'),
    origins:tally('priorGroup'),remaining:{},separateWindows:[],casts};
}
module.exports.reconcile=reconcile;
