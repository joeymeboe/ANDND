'use strict';
// Public disposable field sessions. Preparation and balances are rebuilt by
// the grant ledger. The clock host below has no spell list or permissions.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {library}=require('../spell-engine/pilot.cjs');
const {prepare,mage}=require('./overnight-dispatch.cjs');
const {record}=require('../dm-spell-access.cjs');
const P=require('../../campaign/spell-preparation.cjs'),L=require('../../campaign/dm-spell-lists.cjs');
const {p}=require('../spell-world/scenes.cjs');
const {distance}=require('../../campaign/spell-world/geometry.cjs');
const {open}=require('../../campaign/session-journal40.cjs');
const H=require('../../campaign/spell-build/integration/overnight-high-more.cjs');
const {remaining}=require('../../evidence/production/spells/overnight/high-spells/coverage.json');
const play='2'.repeat(32),actor='hero';
function history(id){
  const row=library.lookup(id);
  if(row.classes.length===1&&row.classes[0]==='paladin'){
    const cls='paladin',level=row.level*4-3,subclass='subclass-phb-paladin-devotion';
    const r=record(actor,cls,level,subclass);
    if(row.source!=='phb')r.policy.books.push(row.source);
    const {always,options}=L.lists(library,r.policy);
    const spells=options.filter(k=>library.lookup(k).level===1&&!always.includes(k));
    r.book=P.create(L.view(library,r.policy),{actor,cls,level,mods:r.mods,subclass,always,cantrips:[]},
      {prepared:[id,...spells.slice(0,Math.floor(level/2)+1)]});
    return r;
  }
  if(['gift-of-alacrity','fortunes-favor','linked-glyphs','dream-of-the-blue-veil','tashas-otherworldly-guise'].includes(id)){
    const r=require('../dm-spell-access.cjs').wizard(actor);
    if(row.source==='egw')r.policy.subclass='subclass-egw-wizard-graviturgy';
    if(id==='linked-glyphs')r.policy.discovery=true;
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

const fact={key:'clue',permitted:true,witness:actor,accurate:true,words:'Quiet water'};
const at=p(2,4);
const footprint=Array.from({length:36},(_,i)=>p(i%6,Math.floor(i/6)));
const gate=(a,b)=>({reviewed:true,clear:true,width:5,height:10,position:a,approaches:[b]});
function layout(){
  const {grid,rail}=require('../spell-world/geometry.cjs');
  const {cells,links}=grid([rail(4)]);
  cells.push(p(0,0,1));
  return {authorized:true,complete:true,cubes:rail(2),cells,links,foyer:gate(p(0,0),p(1,0)),
    style:'pine',staff:'mist',attire:'silver',goods:[]};
}
function summon(type,cr,n=1){
  return {templatesApproved:true,placement:true,selectionApproved:true,castPoint:at,
    roster:Array.from({length:n},(_,i)=>({id:'visitor-'+i,template:'synthetic',kind:'creature',type,cr,swarm:false,
      place:'field',position:cr===5?p(1,1):p(2+i,4),hp:20,maxHp:20,initiativeMod:1,...(cr===5?{element:'fire'}:{})}))};
}
const gateTerms={target:'door',object:'oak-door',touch:true,accessible:true};
const hall=[p(1,0),p(1,2),p(1,4),p(1,5)];
const cases={
  'ashardalons-stride':[[],{self:actor}],
  'call-lightning':[[],{cloud:p(2,5,8),surveyed:true,clearRadius:60,clearHeight:10,outdoors:true,storm:true,verticalClear:true,point:p(3,1)}],
  daylight:[[],{kind:'point',point:at,darknessReviewed:true}],
  'major-image':[[],{at,ref:'bird'}],
  'meld-into-stone':[['stone'],{touch:true,fits:true,gearFits:true,feet:5}],
  nondetection:[['ally'],{touch:true,kind:'creature'}],
  'remove-curse':[['ally'],{touch:true,kind:'creature',standard:true}],
  'speak-with-plants':[[],{}],
  'thunder-step':[[],{complete:true,supported:true,load:{hero:true,ally:true},noLarger:true,destination:origin,spaces:[p(1,1)],spacesReviewed:true}],
  'globe-of-invulnerability':[[],{self:actor}],
  'tashas-otherworldly-guise':[[],{item:'symbol',plane:'lower'}],
  'programmed-illusion':[[],{at,program:'cue'}],
  'prismatic-spray':[[],{complete:true,includeOrigin:false,direction:{q:0,r:-1}}],
  etherealness:[[],{self:actor,surveyed:true,ethereal:'hall'}],
  sequester:[['ally'],{subject:'ally',touch:true,kind:'creature',clocksReviewed:true,item:'dust',trigger:{kind:'event',token:'bell'}}],
  'find-steed':[[],{castPoint:at,position:at,language:'common',spirit:'celestial',bondsReviewed:true,clearance:true,templatesApproved:true}],
  'find-greater-steed':[[],{castPoint:p(1,2),position:p(1,2),language:'common',spirit:'celestial',bondsReviewed:true,clearance:true,templatesApproved:true}],
  mending:[['pot'],{complete:true,touch:true,accessible:true,object:'pot-1',site:'seam'}],
  simulacrum:[[actor],{member:'new-body',newOrigin:'new-identity',profile:'example',casterOrigin:'maker',approved:true,
    touch:true,placement:true,templatesApproved:true,clearance:true,position:at,subject:actor,sourceOrigin:'maker',
    appearanceVerified:true,blank:'sculpture',friends:[],replacing:[],cleanupApproved:true}],
  reincarnate:[[target],{target,at:0,end:3600,position:at,body:'piece',death:'sample',type:'humanoid',touch:true,
    oldAge:false,siteApproved:true,repose:[],available:true,willing:true,npcApproved:true,traitsReviewed:true,
    loadoutVerified:true,adult:true,hpReviewed:true,hp:8,method:'choose',forms:[{form:'human',picks:{},approved:true}]}],
  'planar-binding':[[target],{target,identity:'subject',independent:true,defensesReviewed:true,started:0}],
  'gift-of-alacrity':[['ally'],{target:'ally',touch:true,willing:true}],
  'fortunes-favor':[['ally'],{}],
  'linked-glyphs':[[],{anchor:'box',effectAnchor:'stone',mode:'alarm',rule:'approved',diameter:5,trigger:'open',container:true,
    closable:true,point:at,effectPoint:p(2,5),touch:true,effectTouch:true,discovered:true}],
  'leomunds-tiny-hut':[[],{color:'blue'}],
  'create-food-and-water':[[],{portions:[{site:'here',kind:'food',amount:45},{site:'cask',kind:'water',amount:30}]}],
  alarm:[[],{complete:true,mode:'audible',exclusions:[],at,cells:[at],footprintReviewed:true}],
  snare:[[],{complete:true,ground:true,center:at}],
  'find-familiar':[[],{clearance:true,existing:null,brazier:true,familiarReview:true,templatesApproved:true,spirit:'fey'}],
  identify:[['door'],{...gateTerms,continuous:true,findings:{actor,subject:'door',permitted:true,complete:true,magical:true,
    properties:['private-words'],attunement:true,charges:2,use:'Read aloud.',createdBy:null,spells:[]}}],
  'illusory-script':[['door'],{...gateTerms,continuous:true,writingApproved:true,original:'private-words',readers:['ally'],
    decoy:{words:'counterfeit',hand:'other',language:'common'}}],
  'raise-dead':[[target],{}],
  resurrection:[[target],{}],
  revivify:[[target],{subject:target,body:true,at:0,oldAge:false,willing:true,available:true,viable:true,touch:true}],
  'guards-and-wards':[[],{structure:true,surveyed:true,height:20,walkedApproved:true,access:[],
    floor:footprint.filter(v=>v.q<5),floorApproved:true,corridors:hall,junctions:[p(1,0)],stairs:[p(2,0)],
    doors:[p(3,0)],hidden:[p(3,0)],friends:[actor],exempt:{fog:['ally']},password:true,
    extra:{kind:'lights',programApproved:true,distinctCorridors:true,frames:[hall]}}],
  'mirage-arcane':[[],{authorized:true,origin:p(0,0),feet:10,complete:true,surveyed:true,costReviewed:true,shapePreserved:true,
    appearanceReviewed:true,tiles:footprint.filter(v=>v.q<2&&v.r<2).map(at=>({at,source:'natural',kind:'natural',
      visuals:{sight:'marsh',sound:'frogs',smell:'peat',touch:'moss'},terrain:'difficult',base:'normal'})),pieces:[]}],
  'dream-of-the-blue-veil':[[actor,'ally'],{kind:'dream',method:'born',subject:'ally',witness:actor,safe:true,surveyed:true,
    origin:'guide',anchor:at,to:{place:'garden',position:p(1,1)}}],
  'create-magen':[[],{member:'new-body',newOrigin:'new-identity',profile:'example',casterOrigin:'maker',
    approved:true,touch:true,placement:true,templatesApproved:true,clearance:true,position:at,
    variant:'demos-magen',lifeSized:true,rodVerified:true,creatorBlood:true,maximumReviewed:true,acceptedLoss:2,maximum:100}],
  'flock-of-familiars':[[],{templatesApproved:true,clearance:true,touch:true,familiarReview:true,existing:null,spirit:'fey'}],
  divination:[[],{question:{key:'plan',kind:'activity',specific:true,seconds:604800},suitable:true,reply:{...fact,question:'plan'}}],
  augury:[[],{courseReviewed:true,course:'open-door',startsInSeconds:60,answer:{witness:actor,key:'open-door',permitted:true,words:'Weal'}}],
  ceremony:[['ally'],{rite:'coming-of-age',approved:true,touch:true,people:['person-ally']}],
  'distort-value':[[],{item:'relic',identified:true,change:'lower',touch:true}],
  'arcane-lock':[['door'],{...gateTerms,allow:[],passwordRef:null}],
  'magic-mouth':[['door'],{...gateTerms,message:'The bell rings twice.',trigger:'bell',sense:'audible',voice:'recorded',
    voiceReviewed:true,seconds:5,face:'hinge',repeat:true}],
  'continual-flame':[['door'],gateTerms],
  knock:[['door'],{...gateTerms,visible:true,lock:'bolt'}],
  'conjure-celestial':[[],summon('celestial',4)],
  'conjure-elemental':[[],{...summon('elemental',5),castPoint:p(0,0),element:'fire',filled:true,matchedMaterial:true}],
  'conjure-minor-elementals':[[],{...summon('elemental',1,2),group:2,materialSubstitute:true}],
  'conjure-woodland-beings':[[],{...summon('fey',1,2),group:2,materialSubstitute:true}],
  'infernal-calling':[[],{castPoint:at,position:at,templatesApproved:true,clearance:true,initiativeReviewed:true,defensesReviewed:true,talisman:null}],
  'summon-greater-demon':[[],{castPoint:at,position:at,templatesApproved:true,clearance:true,initiativeReviewed:true,defensesReviewed:true,blood:'blood',circle:false}],
  'animate-dead':[['body'],{mode:'animate'}],
  'create-undead':[['body'],{mode:'animate',night:'moon'}],
  'conjure-animals':[[],{profile:'pony',base:1,positions:[at]}],
  'summon-lesser-demons':[[],{outcomes:[2,4,8].map(n=>({profile:'manes',positions:footprint.filter(v=>v.q<3).slice(0,n)})),contain:false}],
  'glyph-of-warding':[[],{anchor:'altar',mode:'runes',rule:'test',diameter:5,energy:'cold',trigger:'stand',container:false,closable:false,point:at,touch:true}],
  symbol:[[],{anchor:'tablet',mode:'sleep',rule:'threshold',diameter:5,trigger:'stand',container:false,point:at,touch:true}],
  'druid-grove':[[],{surveyed:true,site:'outdoors',corner:p(0,0),side:30,floor:footprint,structures:[],
    floorApproved:true,trees:[],friends:[actor],password:true,fog:[p(2,0)],vines:[p(5,0)],extra:{kind:'spikes',center:p(5,0),seen:[actor]}}],
  'mordenkainens-magnificent-mansion':[[],{surveyed:true,portalsComplete:true,designated:true,casterInstance:1,guests:[],
    entrance:gate(origin,p(1,1)),layout:layout()}],
  'conjure-fey':[[],{profile:'sprite',form:'fey',positions:[at]}],
  geas:[[target],{approvedOrder:true,order:'safe',certainDeath:false,kind:'service',heard:true,language:'common',
    calendarReviewed:true,yearEnds:31622460}],
  dream:[[actor],{sleeper:target,monster:false,familiar:true,contactApproved:true,sample:null}],
  scrying:[[],{at:origin,atPlace:'field',region:'grove',approvedSite:true,accessReviewed:true,kind:'location',seenBy:actor}],
  'prayer-of-healing':[['ally'],{}],
  awaken:[[target],{target,touch:true,language:'common'}],
  'hallucinatory-terrain':[[],{castPoint:origin,region:'grove',origin,natural:true,apparentNatural:true,
    surveyed:true,clearVolume:true,feet:150,image:'plateau'}],
  'mordenkainens-private-sanctum':[[],{castPoint:origin,region:'grove',origin,surveyed:true,clearVolume:true,feet:10,seals:['sensors']}],
  hallow:[[],{castPoint:at,touch:true,surveyed:true,clearVolume:true,origin:at,radius:10,exclude:['fey'],
    extra:{mode:'energy-protection',scope:'all',damage:'fire'}}],
  creation:[[],{castPoint:at,touch:true,job:'work',workRevision:1,nonblocking:true,permitted:true,matched:true}],
  fabricate:[[],{castPoint:at,touch:true,job:'work',workRevision:1,nonblocking:true,permitted:true}],
  'teleportation-circle':[[],{castPoint:at,kind:'portal',aperturesComplete:true,ground:true,surveyed:true,sequence:'tower',
    to:{place:'field',position:p(0,0)},cells:[at,p(1,4),p(1,3),p(2,3)]}],
  'wind-walk':[[actor,'ally'],{}],
  'gate-seal':[[],{corner:p(0,0),surveyed:true,portalsComplete:true}],
  'magic-circle':[[],{center:at,ground:true,types:['fiend','undead'],inverted:false}],
  forbiddance:[[],{floor:[at,p(1,4),p(0,4)],floorApproved:true,types:['fiend'],damage:'radiant',password:true}],
  'galders-tower':[[],{floor:[p(0,1),p(1,1),p(0,2),p(1,2)],door:p(1,1),outside:p(2,1),
    stories:['empty','study'],shape:'round',fabric:'stone',volumeApproved:true,clearance:20}],
  'temple-of-the-gods':[[],{authorized:true,origin:p(0,0),feet:10,surveyed:true,visibleGround:true,unoccupied:true,
    openInterior:true,appearance:'cedar',light:'dim',dedication:'sun',symbol:'symbol',keepers:[{id:'ally',instance:2}],
    types:['fiend','undead'],feature:{kind:'altar',at:p(0,1)},windows:[p(1,1)],
    door:{inside:p(1,0),outside:p(2,0),reviewed:true,open:false}}],
  'phantom-steed':[[],{profile:'steed',rider:actor,appearance:'dappled',positions:[p(1,3)]}],
  'tiny-servant':[['relic'],{touch:['relic'],mode:'animate'}],
  'drawmijs-instant-summons':[['relic'],{gem:'stone',touch:true,bookAvailable:true}],
  'find-the-path':[[],{destination:'arch',keyItem:'route-object'}],
  'magic-jar':[[],{item:'vessel',held:true,ornamental:true}],
  'planar-ally':[[],{visitor:'guest',patron:'patron',request:'named',position:at}],
  commune:[[],{source:'guide',kind:'proxy',access:true}],
  'contact-other-plane':[[],{source:'guide',access:true,extraplanar:true}],
  'commune-with-nature':[[],{measured:true,environment:'outdoors',facts:[{...fact,topic:'land',selected:true,feet:85}]}],
  'legend-lore':[[],{legendary:true,kind:'object',subject:'bell',described:true,known:[],reply:{...fact,subject:'bell'}}],
  clairvoyance:[[],{location:'post',at,sense:'seeing',focus:'glass-eye'}]
};
function fixture(id){
  const r=history(id),rank=library.lookup(id).level;
  const {s,g,site,history:ledger}=prepare('field',r,[id]);
  const cells=Array.from({length:6},(_,r)=>Array.from({length:5},(_,q)=>p(q,r))).flat();
  if(id==='call-lightning')cells.push(p(2,5,8));
  if(id==='druid-grove')cells.push(...footprint.filter(v=>v.q===5));
  if(id==='mordenkainens-magnificent-mansion')cells.push(p(2,1,1));
  if(id==='conjure-elemental')cells.push(p(0,0,1),p(1,0,1),p(0,1,1),p(1,1,1));
  g.cells=site.cells=g.observers.hero.cells=cells;
  g.rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
  site.links=g.links=cells.flatMap(from=>cells.filter(to=>distance(from,to)===5).map(to=>({from,to,walk:true,spread:true,feet:5})));
  g.observers.hero.willing=['ally'];
  for(const u of Object.values(s.units))Object.assign(u,{size:'medium',remaining:30,limbPlan:'upright',
    hp:80,maxHp:100,ac:12,scores:{int:12,str:12},resist:[],immune:[],temp:0,exhaustion:0,plane:'material'});
  const foe=s.units.guardian;
  foe.willing=false;
  const [subjects,terms]=cases[id];
  const a={actor,rank,spell:id,stamp:g.stamp,place:g.id,revision:s.revision,reviewed:true,subjects,
    contactFree:true,...terms};
  if(require('../../campaign/spell-build/bind.cjs').describe(library.lookup(id)).adapter==='direct'){
    a.token='field-choice';
    s.localChoice=structuredClone(a);
  }
  const items={};
  function item(id,type,copper,label,quantity=1){
    s.casters.hero.components.items.push({owner:actor,id,type,copper,quantity});
    items[type]=label;
  }

  if(id==='legend-lore'){item('incense','incense',25000,'Incense');item('strips','ivory-strip',5000,'Ivory strips',4)}
  if(id==='clairvoyance'){
    site.sensors={post:{at,approved:true,available:true,region:'north',familiar:[actor],obvious:[]}};
    item('eye','glass-eye',10000,'Glass eye');
    a.focus='eye';
  }
  if(id==='gate-seal')item('key','broken-portal-key',0,'Broken key');
  if(id==='magic-circle')item('vial','circle-water',10000,'Holy water');
  if(['forbiddance','galders-tower','temple-of-the-gods'].includes(id))
    s.wardCalendar={reviewed:true,day:1,yearDays:365,validThrough:180000};
  if(id==='forbiddance'){
    item('vial','holy-water',0,'Holy water');item('rare','rare-incense',0,'Incense');item('ruby','ruby-powder',100000,'Ruby powder');
  }
  if(id==='temple-of-the-gods'){
    item('symbol','holy-symbol',500,'Holy symbol');
    s.casters.hero.components.items.at(-1).dedication='sun';
    for(const u of Object.values(s.units))u.kind='creature';
    s.units.hero.mods={wis:3};s.units.hero.instance=1;s.units.ally.instance=2;foe.instance=3;
  }
  if(id==='phantom-steed'){
    s.summonSheets={steed:{reviewed:true,species:'riding-horse',source:'mm',page:336,pin:'mm.336.riding-horse',
      allowed:[id],type:'beast',cr:0.25,ac:10,hp:13,speed:60,initiative:0,width:2}};
    Object.assign(site,{groundReviewed:true,ground:cells,steedLooks:['dappled']});s.units.hero.speed=30;
  }
  if(subjects.includes('relic')){
    s.units.relic={kind:'object',origin:'origin-1',place:g.id,position:at,occupies:false,hp:8,size:'tiny',
      magical:false,attached:false,authorized:true,heldBy:null,wornBy:null,carriedBy:null,destroyed:false,
      weightLb:1,longestIn:6,spokenName:'Bell'};
    g.observers.hero.ids.push('relic');
  }
  if(id==='drawmijs-instant-summons'){
    item('stone','sapphire',100000,'Sapphire');s.casters.hero.components.items.at(-1).held=true;
  }
  if(id==='find-the-path'){
    site.routeComplete=true;
    s.destinations={arch:{authorized:true,familiar:[actor],specific:true,fixed:true,plane:site.plane,place:g.id,position:p(2,2)}};
    s.routeObjects={'route-object':{verified:true,owner:actor,from:'arch'}};
    item('tools','divinatory-tools',10000,'Tools');item('route-object','route-object',0,'Route object');
  }
  if(id==='magic-jar')item('vessel','ornamental-vessel',50000,'Vessel');
  if(id==='planar-ally'){
    Object.assign(s.units.hero,{knownPowers:['patron'],knownServants:['named']});
    s.planarVisitors={guest:{available:true,approved:true,patron:'patron',unit:{...structuredClone(s.units.ally),type:'celestial'}}};
  }
  if(id==='conjure-fey')s.summonSheets={sprite:{reviewed:true,species:'sprite',source:'mm',page:283,
    pin:'mm.283.sprite',allowed:[id],type:'fey',cr:0.25,ac:15,hp:2,speed:10,initiative:4,width:1}};
  if(['geas','dream','awaken'].includes(id))s.units.hero.languages=foe.languages=['common'];
  if(id==='dream'){
    s.units.hero.familiar=[target];
    Object.assign(foe,{sleeps:true,asleep:true,sleepId:'night'});
  }
  if(id==='awaken'){
    Object.assign(foe,{size:'small',type:'beast',position:at,scores:{int:3}});
    item('agate','agate',100000,'Agate');
  }
  if(id==='scrying')item('mirror','scrying-focus',100000,'Silver mirror');
  if(id==='hallow')item('herbs','herbs-oils-incense',100000,'Herbs and oils');
  if(id==='teleportation-circle'){
    site.landingComplete=true;site.landingOrder=cells;
    s.circles={tower:{approved:true,permanent:true,place:g.id,position:p(0,0)},
      farm:{approved:true,permanent:true,place:g.id,position:p(4,4)}};
    s.circleKnowledge={hero:['tower','farm']};item('chalk','circle-chalk-ink',5000,'Chalk and ink');
  }
  if(terms.job){
    const plan={actor,spell:id,approved:true,revision:1,position:at,nonliving:true,magic:false};
    const room={owner:actor,authorized:true,stamp:a.stamp,revision:1,jobs:{work:plan},objects:{}};
    s.workshops={[g.id]:room};
    if(id==='creation')Object.assign(plan,{form:'model',seenBy:actor,inches:[12,12,8],result:'figure',materials:['plant']});
    else{
      s.units.hero.artisanTools=['weavers-tools'];
      room.objects.lot={id:'lot',kind:'object',position:at,unattended:true,approved:true,magic:false,size:'medium',
        material:'wool',raw:true,family:'fiber',quantity:8,quality:'fine'};
      Object.assign(plan,{input:'lot',material:'wool',inches:[60,60,2],form:'rug',size:'large',tool:'weavers-tools',
        quantity:8,yieldApproved:true});
    }
  }
  if(['summon-greater-demon','infernal-calling'].includes(id)){
    const demon=id==='summon-greater-demon';
    const profile={hp:22,ac:12,initiative:1,width:1,speed:30,source:'mm',page:1,reviewed:true,pin:'synthetic',
      cr:rank+1,allowed:[id],type:'fiend',species:'test-fiend',subtype:demon?'demon':'devil',
      chaSave:1,magicResistance:false,individual:'chosen',insight:2};
    s.summonSheets={visitor:profile};
    s.units.hero.skills={persuasion:2};
    a.roster=[{id:'visitor',profile:'visitor',digest:require('../../campaign/dm-spell-called.cjs').pin(profile)}];
    s.localChoice=structuredClone(a);
    if(demon){
      s.casters.hero.components.items=[];
      item('blood','humanoid-blood',0,'Blood');s.bloodSources={blood:{owner:actor,verified:true,humanoid:true,death:0}};
    }else item('ruby','ruby',99900,'Ruby');
  }
  if(id==='glyph-of-warding')item('dust','incense-and-diamond-dust',20000,'Diamond dust');
  if(id==='symbol')item('dust','mercury-phosphorus-diamond-opal',100000,'Opal and diamond');
  if(id==='druid-grove')item('sprig','full-moon-golden-sickle-mistletoe',0,'Mistletoe');
  if(id==='mordenkainens-magnificent-mansion'){
    for(const type of ['ivory-portal','polished-marble','silver-spoon'])item(type,type,500,type.replace('-',' '));
    site.landingComplete=true;site.landingOrder=cells.filter(v=>!v.z);
    s.units.hero.kind='creature';s.units.hero.instance=1;
  }
  if(subjects.includes('body')){
    s.units.body={kind:'object',origin:'source',position:at,place:g.id,occupies:false,
      remains:id==='animate-dead'?'bones':'corpse',authorized:true,humanoid:true,size:'medium'};
    g.observers.hero.ids.push('body');
    if(id==='create-undead'){
      site.nights={moon:{reviewed:true,start:0,end:40000}};
      item('pot','grave-dirt-pot',0,'Grave dirt');item('vial','brackish-water-pot',0,'Water');item('gem','black-onyx',15000,'Black onyx');
    }
  }
  if(id==='conjure-animals')s.summonSheets={pony:{reviewed:true,species:'pony',source:'mm',page:335,
    pin:'mm.335.pony',allowed:[id],type:'beast',cr:0.125,ac:10,hp:11,speed:40,initiative:0,width:1}};
  if(id==='summon-lesser-demons')s.summonSheets={manes:{reviewed:true,species:'manes',source:'mm',page:60,
    pin:'mm.60.manes',allowed:[id],type:'fiend',demon:true,cr:0.125,ac:9,hp:9,speed:20,initiative:-1,width:1}};
  if(id==='guards-and-wards'){
    for(const type of ['burning-incense','brimstone','oil','knotted-string','umber-hulk-blood','silver-rod'])
      item(type,type,type==='silver-rod'?1000:0,type.replaceAll('-',' '));
    s.wardCalendar={day:3,yearDays:365,validThrough:86400,reviewed:true};
  }
  if(id==='mirage-arcane'){s.units.hero.instance=1;s.units.ally.instance=2;foe.instance=3}
  if(id==='dream-of-the-blue-veil'){
    s.units.hero.knownWorlds=['far'];site.world='near';
    s.places.garden={...structuredClone(site),world:'far'};
    s.veilOrigins={guide:{kind:'born',approved:true,magic:false,subject:'ally',world:'far',place:'garden',position:at}};
    item('token','veil-origin',0,'Origin token');
  }
  if(id==='create-magen'){
    s.units.hero.origin='maker';
    s.replicaBook={complete:true,verified:true,records:[]};
    const profile={reviewed:true,pin:'example-v1',spell:id,profile:'example',width:1,speed:30,hp:31,ac:13,initiative:1,
      type:'construct',source:'idrotf',appendix:'C',species:'demos-magen',cr:2};
    s.summonSheets={example:profile};
    a.digest=require('../../campaign/dm-spell-called.cjs').pin(profile);s.localChoice=structuredClone(a);
    item('doll','human-doll',0,'Doll');item('quicksilver','quicksilver',50000,'Quicksilver');item('rod','crystal-rod',150000,'Crystal rod');
  }
  if(id==='flock-of-familiars'){
    s.summonSheets={};s.familiarOwners={hero:null};
    a.roster=['owl','frog','bat'].map((species,i)=>{
      const sheet=s.summonSheets[species]={hp:22,ac:12,initiative:1,width:1,speed:30,
        source:'mm',page:1,reviewed:true,pin:'synthetic',cr:1,allowed:[id],species,type:'beast'};
      return {id:species,profile:species,digest:require('../../campaign/dm-spell-called.cjs').pin(sheet),at:p(i+1,4),clear:true};
    });
    s.localChoice=structuredClone(a);
  }
  if(id==='divination')item('offering','incense-and-offering',2500,'Offering');
  if(id==='augury')item('token','divination-tokens',2500,'Divination tokens');
  if(id==='ceremony'){
    s.rites={complete:true,records:[]};
    for(const [k,u] of Object.entries(s.units))Object.assign(u,{riteIdentity:'person-'+k,type:'humanoid'});
    s.units.ally.youngAdult=true;item('silver','powdered-silver',2500,'Powdered silver');
  }
  if(id==='distort-value')s.appraisals={relic:{kind:'object',verified:true,id:'relic',present:true,copper:123,at,
    inches:[12,8,6],place:g.id}};
  if(subjects.includes('door')){
    s.units.door={instance:'oak-door',kind:'object',place:g.id,position:at,closed:true,closable:true,
      destroyed:false,fasteners:[{id:'bolt',kind:'lock',engaged:id==='knock'}]};
    g.observers.hero.ids.push('door');
    if(id==='arcane-lock')item('gold','gold-dust',2500,'Gold dust');
    if(id==='magic-mouth')item('jade','honeycomb-jade-dust',1000,'Jade dust');
    if(id==='continual-flame')item('ruby','ruby-dust',5000,'Ruby dust');
  }
  if(id==='planar-binding'){
    Object.assign(foe,{identity:'subject',type:'celestial'});item('jewel','jewel',100000,'Jewel');
  }
  if(id==='fortunes-favor'||id==='identify')item('pearl','pearl',10000,'Pearl');
  if(id==='linked-glyphs')item('dust','incense-and-diamond-dust',30000,'Diamond dust');
  if(id==='leomunds-tiny-hut'){
    site.dome={reviewed:true,static:true,complete:true,flatFloor:true,colorChoices:['blue']};
    for(const u of Object.values(s.units))u.largerThanMedium=false;
  }
  if(id==='create-food-and-water'){
    const here={place:g.id,kind:'ground',position:at,clear:true,viewers:[actor],access:[actor]};
    s.stores={here,cask:{...here,kind:'container',free:30,accepts:'water',carriedBy:null}};
  }
  if(id==='snare'){item('rope','rope-25-ft',0,'Rope');site.groundReviewed=true;site.ground=cells;g.isGround=()=>true}
  if(id==='find-familiar'){
    const owl={reviewed:true,source:'mm',page:333,pin:'public-owl',allowed:[id],type:'beast',species:'owl',hp:1,speed:5,width:1,ac:11,initiative:1,cr:0};
    s.familiarOwners={hero:null};s.summonSheets={owl};
    a.roster=[{id:'scout',profile:'owl',digest:require('../../campaign/dm-spell-called.cjs').pin(owl),at}];
    item('incense','incense-charcoal-herbs',1000,'Incense');item('brazier','brass-brazier',0,'Brass brazier');
  }
  if(id==='identify'||id==='illusory-script'){
    Object.assign(s.units.door,{writable:true,dimensionsFeet:[1,1,1],heldBy:null,wornBy:null,opaqueCover:false});
    s.units.hero.languages=s.units.hero.reads=['common'];
    if(id==='illusory-script')item('ink','lead-based-ink',1000,'Ink');
  }
  if(['raise-dead','resurrection','revivify'].includes(id)){
    Object.assign(foe,{type:'humanoid',dead:true,hp:0,diedAt:0,deathId:'sample',position:at,deathSaves:{failures:3},
      vitalParts:true,remains:'body',wounds:['old'],missingParts:[],conditions:[{id:'down',kind:'unconscious',cause:'zero-hp'}]});
    if(id==='revivify')item('gems','diamonds',30000,'Diamonds');
    else{
      Object.assign(a,{target,at:0,end:3600,position:at,body:'body',death:'sample',type:'humanoid',touch:true,oldAge:false,
        siteApproved:true,repose:[],available:true,willing:true,viable:true,afflictions:structuredClone(foe.conditions)});
      if(id==='resurrection')Object.assign(a,{restorationReviewed:true,anniversaries:{first:31536000,hundredth:3153600000,reviewed:true,death:'sample'}});
      s.localChoice=structuredClone(a);item('gem','diamond',id==='resurrection'?100000:50000,'Diamond');
    }
  }
  if(id==='find-steed'||id==='find-greater-steed'){
    const greater=id==='find-greater-steed';
    s.steedBonds={hero:null};s.units.hero.languages=['common'];
    const sheet={hp:22,ac:12,initiative:1,width:greater?2:1,speed:30,
      source:'mm',page:1,reviewed:true,pin:'synthetic',cr:1,allowed:[id],type:'beast',
      species:greater?'dire-wolf':'pony',int:greater?4:2,languages:[]};
    s.summonSheets={mount:sheet};
    a.roster=[{id:'companion',profile:'mount',digest:require('../../campaign/dm-spell-called.cjs').pin(sheet)}];
    s.localChoice=structuredClone(a);
  }
  if(id==='mending'){
    s.units.pot={kind:'object',place:g.id,position:at,occupies:false,heldBy:null,wornBy:null,carriedBy:null,
      secured:false,instance:'pot-1',destroyed:false,weightLb:4,airborne:false,repairable:true,
      damageSites:[{id:'seam',kind:'break',partsPresent:true,inches:[12,1,2]}],magicLost:true};
    g.observers.hero.ids.push('pot');
  }
  if(id==='simulacrum'){
    Object.assign(s.units.hero,{origin:'maker',species:'fixture',maxHp:80,unarmoredAC:13,speed:30,initiativeMod:1});
    s.replicaBook={complete:true,verified:true,records:[],blanks:{sculpture:{verified:true,owner:actor,ready:true,
      place:g.id,position:at,material:'ice',lifeSized:true,sampleInside:true,sampleFrom:'maker'}}};
    const profile={reviewed:true,pin:'example-v1',spell:id,profile:'example',width:1,speed:30,hp:80,ac:13,initiative:1,
      type:'humanoid',source:'reviewed-sheet',from:'maker',species:'fixture',unequipped:true,level:s.casters.hero.level};
    s.summonSheets={example:profile};
    a.digest=require('../../campaign/dm-spell-called.cjs').pin(profile);s.localChoice=structuredClone(a);
    item('powder','ruby-powder',150000,'Ruby powder');
  }
  if(id==='reincarnate'){
    const C=require('../../campaign/game-runtime.cjs').Characters.creator2;
    const initial=C.adjust({...C.defaults('fighter'),background:'Charlatan',picks:{...C.defaults('fighter').picks,
      'class-skills':['Survival','History']}});
    a.before=C.adjust({...initial,origin:'Tiefling'});
    const human=C.adjust({...a.before,origin:'Human'});
    a.forms=[{form:'human',approved:true,picks:Object.fromEntries(Object.entries(human.picks).filter(([k])=>k.startsWith('origin-')))}];
    s.units.guardian={place:g.id,position:at,hp:0,dead:true,diedAt:0,deathId:'sample',type:'humanoid',remains:'piece',
      vitalParts:false,conditions:[{id:'down',kind:'unconscious',cause:'zero-hp'}],wounds:[],missingParts:[],
      ...require('../../campaign/dm-spell-revival.cjs').body(a.before)};
    s.localChoice=structuredClone(a);item('oils','rare-oils-and-unguents',100000,'Rare oils');
  }
  if(id==='major-image'){
    site.imagery={bird:{reviewed:true,harmless:true,feet:[20,2,2],actors:[actor],look:'A bird.',sound:'Chirp.',
      scent:'Pine.',temperature:'Cool.',placements:[at],follow:['bird']}};
    s.units.hero.investigation=3;
  }
  if(id==='meld-into-stone'){
    s.units.stone={place:g.id,kind:'object',position:at,destroyed:false,material:'stone',occupies:false};
    site.landingComplete=true;site.landingOrder=cells;g.observers.hero.ids.push('stone');
  }
  if(id==='nondetection')item('diamond','diamond-dust',2500,'Diamond dust');
  if(id==='remove-curse')s.units.ally.conditions=[{kind:'curse',id:'oath',reversible:true}];
  if(id==='globe-of-invulnerability')item('bead','glass-bead',0,'Glass bead');
  if(id==='tashas-otherworldly-guise')item('symbol','planar-emblem',50000,'Planar emblem');
  if(id==='programmed-illusion'){
    site.programs={cue:{approved:true,actors:[actor],harmless:true,trigger:'bell',medium:'audible',seconds:300,
      feet:[10,5,5],cells:[at,p(1,4)],cues:[{at:0,look:'A flag.',sound:null},{at:5,look:'A folded flag.',sound:'A rustle.'}]}};
    item('wool','fleece',1,'Fleece');item('dust','jade-dust',2500,'Jade dust');
  }
  if(id==='etherealness'){
    site.ethereal='hall';site.solidCells=[];site.landingComplete=true;site.landingOrder=cells;
    s.places.hall={authorized:true,plane:'ethereal',cells,links:g.links};
  }
  if(id==='sequester')item('dust','sequester-gem-powder',500000,'Gem powder');
  if(id==='prismatic-spray')foe.position=origin;
  const member=()=>({status:'alive',place:g.id,lines:[],immune:[]});
  const house={clock:s.clock,revision:1,actor,members:{hero:member(),ally:member()},sheets:{hero:{hp:80},ally:{hp:80}},
    world:{},delays:[],awards:{}};
  if(id==='commune')house.members.hero.light={until:12};
  const reviewed={label:'Field choice',record:a};
  const config={library,play,rules:'c'.repeat(64),selection:[id],state:s,house,ledger,items,
    geometryFor:()=>g,approvedFor:current=>[{label:reviewed.label,record:{...structuredClone(a),revision:current.revision}}]};
  if(id==='ceremony'||id==='planar-binding'||id==='simulacrum'){
    // The disposable host observed the whole quiet interval. The adapter
    // cannot certify this from the beginning and end positions alone.
    const trace=id==='simulacrum'?{token:a.token,sourceOrigin:'maker',casterOrigin:'maker',place:g.id,from:0,through:43200,maxFeet:0}:
      id==='ceremony'?{token:a.token,place:g.id,from:0,through:3600,people:a.people,maxFeet:5}:
      {target,identity:'subject',start:0,end:3600,continuousRange:true};
    config.intervalFor=state=>{
      assert.equal(state.pending.remaining,0);
      assert.equal(state.clock,trace.through??trace.end);
      assert.equal(state.clock,state.fieldHost.clock);
      return {actor,verified:true,revision:state.revision,stamp:g.stamp,...trace};
    };
  }
  return {config,rank,g,reviewed,cls:r.policy.cls};
}
function verify(id,n,s){
  const effects=n.effects.filter(e=>e.spell===id&&e.caster===actor);
  switch(id){
    case 'call-lightning':case 'prismatic-spray':assert(n.units.guardian.hp<s.units.guardian.hp);break;
    case 'thunder-step':assert.deepEqual(n.units.hero.position,origin);assert(n.units.ally.hp<s.units.ally.hp);break;
    case 'remove-curse':assert.deepEqual(n.units.ally.conditions,[]);break;
    case 'etherealness':assert.equal(n.units.hero.place,'hall');assert(n.etherealTransit.hero);break;
    case 'globe-of-invulnerability':assert(Object.keys(n.globeBeads).length);break;
    case 'find-steed':case 'find-greater-steed':assert.equal(n.units.companion.owner,actor);break;
    case 'mending':assert.deepEqual(n.units.pot.damageSites,[]);assert(n.units.pot.magicLost);break;
    case 'simulacrum':assert.equal(n.units['new-body'].hp,40);break;
    case 'reincarnate':assert.equal(n.units.guardian.origin,'Human');assert.equal(n.units.guardian.hp,8);break;
    case 'linked-glyphs':assert(Object.values(n.wards).some(row=>row.spell===id));break;
    case 'leomunds-tiny-hut':assert(Object.keys(n.shelters).length);break;
    case 'create-food-and-water':assert(Object.keys(n.provisions).length);break;
    case 'find-familiar':assert.equal(n.familiarOwners.hero,'scout');break;
    case 'identify':assert(require('../../campaign/spell-rulings/knowledge.cjs').view(n,actor).memories.length);break;
    case 'raise-dead':case 'resurrection':case 'revivify':
      assert.equal(n.units.guardian.dead,false);assert.equal(n.units.guardian.hp,id==='resurrection'?100:1);break;
    case 'guards-and-wards':case 'mirage-arcane':
      assert(Object.values(n.wards).some(row=>row.spell===id&&row.start===n.clock));break;
    case 'dream-of-the-blue-veil':assert(Object.values(n.veilDreams).length&&effects.length===2);break;
    case 'create-magen':assert.equal(n.units.hero.maxHp,s.units.hero.maxHp-2);assert(n.units['new-body']);break;
    case 'flock-of-familiars':assert.equal(n.calls[0].members.length,3);break;
    case 'divination':case 'augury':assert.equal(n.oracles.hero.count[id],1);
      assert.equal(require('../../campaign/spell-rulings/knowledge.cjs').view(n,actor).memories.length,1);break;
    case 'ceremony':assert.equal(n.rites.records.length,1);break;
    case 'distort-value':assert(n.appraisals.relic.illusion);break;
    case 'arcane-lock':assert(n.units.door.arcaneLock);break;
    case 'knock':assert.equal(n.units.door.fasteners[0].engaged,false);break;
    case 'conjure-celestial':case 'conjure-elemental':case 'conjure-minor-elementals':case 'conjure-woodland-beings':
      assert.equal(n.conjurations[0].members.length,cases[id][1].roster.length);break;
    case 'infernal-calling':case 'summon-greater-demon':assert(n.units.visitor&&n.calls.length);break;
    case 'animate-dead':case 'create-undead':assert.equal(n.units.body.form,id==='animate-dead'?'skeleton':'ghoul');break;
    case 'conjure-animals':case 'summon-lesser-demons':assert(Object.keys(n.summons).length);break;
    case 'conjure-fey':assert(Object.values(n.units).some(u=>u.hp===2&&u.type==='fey'));break;
    case 'awaken':assert.equal(n.units.guardian.scores.int,10);break;
    case 'prayer-of-healing':assert(n.units.ally.hp>s.units.ally.hp);break;
    case 'creation':case 'fabricate':
      assert.equal(Object.values(n.workshops.field.objects)[0].origin.spell,id);break;
    case 'teleportation-circle':assert(Object.values(n.portals).some(x=>x.open));break;
    case 'glyph-of-warding':case 'symbol':case 'druid-grove':case 'mordenkainens-magnificent-mansion':
    case 'gate-seal':case 'forbiddance':case 'temple-of-the-gods':case 'galders-tower':case 'magic-circle':
      assert(Object.values(n.wards).some(row=>row.spell===id&&row.start===n.clock));break;
    case 'wind-walk':assert.equal(effects.filter(e=>e.cloud).length,2);break;
    case 'phantom-steed':assert(Object.keys(n.summons).length);break;
    case 'tiny-servant':assert(Object.values(n.units).some(u=>u.form==='tiny-servant'));break;
    case 'drawmijs-instant-summons':assert(n.inscribedGems.stone);break;
    case 'magic-jar':assert.equal(n.jarSouls.hero.item,'vessel');break;
    case 'planar-ally':assert(n.units.guest&&n.planarServices.guest);break;
    case 'commune':case 'contact-other-plane':assert.equal(n.oracles.hero.audiences[0].start,n.clock);break;
    case 'commune-with-nature':case 'legend-lore':
      assert.deepEqual(require('../../campaign/spell-rulings/knowledge.cjs').view(n,actor).memories,['Quiet water']);break;
    default:assert(effects.length>0,'missing live effect');
  }
}
function exercise(id,interrupt=false){
  const {config,rank,cls}=fixture(id);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'high-spells-')),draws=[];
  let store;
  function request({actor,revision,stamp,actions},verb){
    const matches=actions.filter(a=>a.verb===verb);
    assert.equal(matches.length,1,verb);
    assert.doesNotMatch(JSON.stringify(actions),/Quiet water|field-choice|localChoice|private-words|counterfeit|spellLedger|intervalFor/);
    return {actor,revision,stamp,id:matches[0].id,operation:String(revision+1).padStart(32,'0')};
  }
  try{

    const draw=n=>{draws.push(n);return n===20?(['geas','planar-binding'].includes(id)?2:19):Math.min(n,3)};
    if(interrupt)config.state.effects.push({caster:'ally',target:actor,instance:3,spell:'fixture',condition:'stunned',
      conditionId:'timer',start:24,until:30});
    store=open(tmp);
    let revoked=false,reached=false;
    if(id==='planar-binding'){
      const getTrace=config.intervalFor;
      config.intervalFor=s=>({...getTrace(s),continuousRange:!revoked});
    }
    if(id==='commune'&&!interrupt){
      const approve=config.approvedFor;
      config.approvedFor=(s,k,name)=>{
        assert.equal(s.clock,s.fieldHost.clock);
        if(s.clock===60){
          assert.equal(s.fieldHost.members.hero.light,null);
          reached=true;
          if(revoked)return [];
        }
        return approve(s,k,name);
      };
    }
    let run=H.open({...config,store,draw});
    const view=run.start(),start=run.snapshot().state;
    const proposal=run.choose(request(view,'ability')),confirm=request(proposal,'confirm');
    let response=run.choose(confirm),retry=reader=>reader.choose(confirm);
    const [[count,unit]]=library.lookup(id).casting,seconds=count*({minute:60,hour:3600,action:0,bonus:0}[unit]);
    assert(Number.isSafeInteger(seconds));
    if(!seconds){
      const paid=run.snapshot().state;
      assert.equal(paid.turn.actions,Number(unit==='bonus'));assert.equal(paid.turn.bonus,unit!=='bonus');
    }
    if(seconds){
      const during=run.snapshot().state;
      assert.equal(during.pending.remaining,seconds);
      assert.equal(during.turn.actions,0);
      assert.deepEqual(during.casters,start.casters);
      assert.deepEqual(during.spellLedger,start.spellLedger);
      for(let i=0;i<(id==='commune'?2:1);i++){
        const rev=response.revision,op=String(rev+1).padStart(32,'0');
        retry=reader=>reader.advance(rev,op);
        if(id==='commune'&&!interrupt&&i===1){
          // Reopen while mid-cast. A valid prior review cannot authorize
          // a revoked final leg, even after a cold resume and clock change.
          const hold=run.snapshot();
          store.close();store=open(tmp);run=H.open({...config,store,draw});
          assert.deepEqual(run.snapshot(),hold);
          revoked=true;
          assert.throws(()=>run.advance(rev,'e'.repeat(32)));
          assert(reached);assert.equal(draws.length,0);
          assert.deepEqual(run.snapshot(),hold);
          revoked=false;
        }
        if(id==='planar-binding'){
          const hold=run.snapshot();revoked=true;
          assert.throws(()=>run.advance(rev,'d'.repeat(32)));
          assert.deepEqual(run.snapshot(),hold);assert.deepEqual(draws,[]);
          revoked=false;
        }
        response=retry(run);
        if(id==='commune'&&i===0){
          const split=run.snapshot().state;
          assert.equal(split.clock,12);assert.equal(split.pending.remaining,seconds-12);
          assert.deepEqual(split.spellLedger,start.spellLedger);
          assert.equal(split.fieldHost.members.hero.light,null);
        }
      }
    }
    const saved=run.snapshot(),paid=saved.state;
    assert(!paid.pending);
    assert.equal(paid.clock,start.clock+(interrupt?24:seconds));
    assert.equal(paid.clock,paid.fieldHost.clock);
    if(interrupt){
      assert.deepEqual(paid.spellLedger,start.spellLedger);
      assert.deepEqual(paid.casters,start.casters);assert(!paid.oracles);
    }else{
      if(!rank){
        assert.deepEqual(paid.spellLedger,start.spellLedger);
        assert.deepEqual(paid.casters,start.casters);
      }else{
        const pool='slot-'+rank;
        assert.equal(paid.casters.hero.pools[pool].remaining,start.casters.hero.pools[pool].remaining-1);
        assert.equal(paid.spellLedger.balances.hero.serial,start.spellLedger.balances.hero.serial+1);
        assert.deepEqual(paid.spellLedger.balances.ally,start.spellLedger.balances.ally);
      }
      verify(id,paid,start);
    }
    store.close();store=open(tmp);
    const cold=H.open({...config,store,draw:()=>assert.fail('second debit or reroll')});
    assert.deepEqual(retry(cold),response);
    assert.deepEqual(cold.snapshot(),saved);
    return {id,rank,cls,draws:draws.length,seconds:paid.clock-start.clock,interrupt,
      protocol:config.state.localChoice?'staged':'lookup'};
  }finally{store?.close();fs.rmSync(tmp,{recursive:true,force:true})}
}
// Check the shared hook in memory until it is accepted. No app files change.
function denied(){
  const D=require('../../campaign/spell-build/integration/overnight-dispatch.cjs');
  let dispatcher=D;
  if(!dispatcher.openMore){
    const file=require.resolve('../../campaign/spell-build/integration/overnight-dispatch.cjs');
    const diff=fs.readFileSync(path.join(__dirname,'../../evidence/production/spells/overnight/high-more/integration.patch'),'utf8');
    const [header,body]=diff.split(/^@@ .*@@\n/m);
    assert.equal(header.split('\n')[0],'--- a/campaign/spell-build/integration/overnight-dispatch.cjs');
    const side=omit=>body.trimEnd().split('\n').filter(s=>s[0]!==omit).map(s=>s.slice(1)).join('\n')+'\n';
    const source=fs.readFileSync(file,'utf8');
    assert.equal(source.split(side('+')).length,2);
    const {registerHooks}=require('node:module'),url=require('node:url').pathToFileURL(file).href;
    const hook=registerHooks({load(name,context,next){
      if(name===url)return {format:'commonjs',source:source.replace(side('+'),()=>side('-')),shortCircuit:true};
      return next(name,context);
    }});
    const prior=require.cache[file];
    try{delete require.cache[file];dispatcher=require(file)}finally{hook.deregister();require.cache[file]=prior}
  }
  assert(!dispatcher.ids.some(id=>H.ids.includes(id)));
  const {config}=fixture('planar-binding');
  assert.throws(()=>dispatcher.openMore({...config,intervalFor:undefined}),/Unsupported field authorization/);
  const id='commune',low=require('../dm-spell-access.cjs').wizard(actor);
  const {s:state,g,history:ledger}=prepare('field',low,[id]);
  const house={clock:state.clock,revision:1,actor,members:{hero:{status:'alive',place:g.id}},sheets:{hero:{hp:15}},world:{}};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'high-denied-')),store=open(dir);
  try{
    const reader=dispatcher.openMore({store,play,rules:'b'.repeat(64),state,house,ledger,library,selection:[id],
      geometryFor:()=>g,approvedFor:()=>assert.fail('approval requested for unearned spell'),
      draw:()=>assert.fail('unexpected roll')});
    assert.deepEqual(reader.start().actions,[]);
    assert.deepEqual(reader.snapshot().state.spellLedger.balances,ledger.balances);
  }finally{store.close();fs.rmSync(dir,{recursive:true,force:true})}
  console.log('PASS integrated entry, first-level grant refused before approval or debit');
}
if(require.main===module&&process.argv[2]==='summary'){
  const dir=path.resolve(__dirname,'../../evidence/production/spells/overnight/high-more');
  const logs=fs.readdirSync(dir).filter(f=>/^b[1-8](fix)?\.jsonl$|^(interval|boundary)\.jsonl$/.test(f)).sort();
  const outcomes=new Map();
  for(const file of logs){
    const lines=fs.readFileSync(path.join(dir,file),'utf8').trim().split('\n');
    for(const row of lines.map(JSON.parse)){
      const key=row.id+'/'+row.interrupt;
      if(outcomes.has(key)){
        assert.equal(file,'interval.jsonl');
        assert.deepEqual(outcomes.get(key),row);
      }
      outcomes.set(key,row);
    }
  }
  console.log(JSON.stringify(reconcile([...outcomes.values()]),null,2));
}else if(require.main===module){
  if(process.argv.includes('denied')||process.argv.length===2)denied();
  const batch=process.argv.length>2?process.argv.slice(2).filter(x=>x!=='denied'):[...H.ids,'interrupt'];
  for(const id of batch){
    try{console.log(JSON.stringify(id==='interrupt'?exercise('commune',true):exercise(id)))}
    catch(err){console.error(id,process.env.DEBUG?err.stack:err.message.slice(0,95),err.stack.split('\n').filter(s=>s.includes('.cjs:')).slice(0,4).map(s=>s.split('/').pop()).join(' '));process.exitCode=1}
  }
}
module.exports={fixture,exercise};

// Reconcile stored passing outcomes only. This does not start a reader or
// infer any campaign grant from a spelling, a plan or a registered handler.
function reconcile(results){
  const prior=require('../../evidence/production/spells/overnight/high-spells/coverage.json');
  const registry=require('../../campaign/spell-build/bind.cjs');
  const original=require('../../campaign/spell-build/integration/overnight-dispatch.cjs');
  const earlier=require('../../campaign/spell-build/integration/overnight-high-spells.cjs');
  const previous=[...original.ids,...earlier.ids];
  assert.equal(prior.combined,previous.length);
  assert.equal(prior.edition,library.edition);
  const stopped=results.filter(x=>x.interrupt),current=structuredClone(remaining);
  assert.equal(stopped.length,1);
  assert.equal(stopped[0].id,'commune');assert.equal(stopped[0].seconds,24);
  const casts=results.filter(x=>x.interrupt===false).sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id));
  assert.deepEqual(casts.map(x=>x.id).sort(),[...H.ids].sort());
  assert.deepEqual(Object.keys(cases).sort(),[...H.ids].sort());
  for(const {id,rank,protocol,seconds} of casts){
    const row=library.lookup(id),[[n,unit]]=row.casting;
    assert.equal(row.level,rank);assert.equal(seconds,n*({minute:60,hour:3600,action:0,bonus:0}[unit]));
    assert.equal(protocol,registry.describe(row).adapter==='direct'?'staged':'lookup');
    const group=current[seconds?'long':protocol],index=group.indexOf(id);
    assert(index>=0,id);group.splice(index,1);
  }
  assert.deepEqual(current.long,[]);
  const combined=[...previous,...H.ids],remainder=Object.values(current).flat();
  const all=[...combined,...remainder,...prior.separateWindows];
  assert.deepEqual([...all].sort(),[...registry.ids].sort());
  const byRank={};
  for(let rank=0;rank<=7;rank++){
    const count=set=>set.filter(id=>library.lookup(id).level===rank).length;
    byRank[rank]={catalog:count(all),prior:count(previous),completed:count(H.ids),
      long:count(remaining.long),paid:rank?count(H.ids):0,combined:count(combined),
      remaining:count(remainder),otherWindows:count(prior.separateWindows)};
  }
  const tally=k=>Object.fromEntries([...new Set(casts.map(c=>c[k]))].sort().map(x=>[x,casts.filter(c=>c[k]===x).length]));
  return {task:'N2.10',edition:library.edition,scope:'Explicit field adapter. Combined includes prior menu-only cases.',
    registered:all.length,prior:previous.length,combined:combined.length,completed:casts.length,
    long:remaining.long.length,paid:casts.filter(c=>c.rank).length,byRank,classes:tally('cls'),protocols:tally('protocol'),
    durations:tally('seconds'),stopped,casts,remaining:current,separateWindows:prior.separateWindows};
}
module.exports.reconcile=reconcile;
