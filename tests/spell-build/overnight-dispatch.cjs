'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {library}=require('../spell-engine/pilot.cjs');
const {host,cleric,wizard,record:classRecord}=require('../dm-spell-access.cjs');
const {healer}=require('./overnight-access.cjs');
const {setup}=require('../spell-world/cast.cjs'),{build}=require('../spell-world/encounter.cjs');
const {restore}=require('../../campaign/dm-spell-funding.cjs');
const {attach}=require('../../campaign/spell-ledger.cjs');
const {connect}=require('../../campaign/spell-reader.cjs');
const {open}=require('../../campaign/session-journal40.cjs');
const P=require('../../campaign/spell-preparation.cjs'),L=require('../../campaign/dm-spell-lists.cjs');
const D=require('../../campaign/spell-build/integration/overnight-dispatch.cjs');
const {previous,added}=require('../../campaign/spell-build/integration/overnight-selector-reviewed.cjs');
const {p}=require('../spell-world/scenes.cjs');
const {groups}=require('../../campaign/spell-build/integration/overnight-selector.cjs');
const privateGroups=groups(library);
const {options}=require('../../campaign/spell-options.cjs');
const Session=require('../../campaign/spell-session.cjs');
const {ledger}=require('../../campaign/spell-build/integration/knowledge-eligibility.cjs');
const play='2'.repeat(32);
function mage(actor,wanted){
  const r=wizard(actor);
  r.policy.books=[...new Set(['tce','xge',...wanted.map(id=>library.lookup(id).source).filter(b=>b!=='phb')])];
  const top=Math.max(5,...wanted.map(id=>2*library.lookup(id).level-1));
  const cantrip=wanted.find(id=>!library.lookup(id).level);
  if(cantrip==='sapping-sting')r.policy.subclass='subclass-egw-wizard-graviturgy';
  wanted=wanted.filter(id=>library.lookup(id).level);
  if(wanted.some(id=>library.lookup(id).source==='tce'&&id.startsWith('summon-'))){
    r.policy.optional=true;
    r.book=P.create(L.view(library,r.policy),{...r.book.actor,optional:true},
      {learned:r.book.learned[0],prepared:r.book.prepared});
  }
  for(let n=2;n<=top;n++){
    const view=L.view(library,{...r.policy,level:n}),a=structuredClone(r.book.actor);
    a.level=r.policy.level=n;
    if(r.policy.subclass)a.subclass=r.policy.subclass;
    if(n===4)a.cantrips.push(cantrip&&!a.cantrips.includes(cantrip)?cantrip:'mage-hand');
    if(n===10)a.cantrips.push('ray-of-frost');
    const available=view.entries.filter(x=>x.classes.includes('wizard')&&x.level>0&&x.level<=Math.ceil(n/2)
      &&!r.book.learned.flat().includes(x.id)).map(x=>x.id);
    const spells=[...wanted.filter(id=>available.includes(id)),...available.filter(id=>!wanted.includes(id))];
    r.book=P.advance(view,r.book,a,spells.slice(0,2));
  }
  const first=[...new Set([...wanted,...r.book.learned.flat()])].slice(0,top+3);
  r.book=P.prepare(L.view(library,r.policy),r.book,first,
    {kind:'long-rest',bookAvailable:true,complete:true,minutes:240}).state;
  return r;
}
function prepared(cls,id){
  const level=9;
  const r=classRecord('hero',cls,level,cls==='druid'?'subclass-phb-druid-moon':'subclass-phb-cleric-life');
  r.policy.optional=true;
  if(library.lookup(id).source==='xge')r.policy.books.push('xge');
  const {always,options}=L.lists(library,r.policy);
  const spells=options.filter(x=>library.lookup(x).level>0&&!always.includes(x)&&x!==id);
  const tricks=options.filter(x=>library.lookup(x).level===0);
  const cantrips=[...new Set([...tricks.includes(id)?[id]:[],...tricks])].slice(0,cls==='druid'?3:4);
  r.book=P.create(L.view(library,r.policy),{actor:'hero',cls,level,subclass:r.policy.subclass,
    mods:r.mods,optional:true,cantrips,always},{prepared:tricks.includes(id)?spells.slice(0,12):[id,...spells.slice(0,11)]});
  return r;
}
function ranger(){
  const K=require('../../campaign/dm-spell-learning.cjs'),{pick}=require('../dm-spell-learning.cjs');
  const r=classRecord('hero','ranger',17,'subclass-xge-ranger-gloom-stalker');
  r.policy.books=['xge'];r.steps=[];
  for(let i=1;i<=17;i++){
    const step=K.options(library,r.policy,r.steps);
    if(i===17){
      assert(step.school.includes('conjure-volley')&&step.newCount===1);
      r.steps.push(pick(step,{learn:['conjure-volley']}));
    }else r.steps.push(pick(step));
  }
  return r;
}
function prepare(mode,record,ids){
  const actor='hero',history=host({hero:record,ally:cleric('ally')});
  const env=mode==='field'?setup(mode,actor):build(mode,actor,2);
  const {encounter,...s}=env.initial??env.state,g=env.g??env.geometry;
  const {spellItems,spellAwards,awardsActive,records,balances}=history;
  const site={authorized:true,cells:g.cells??g.observers.hero.cells,links:[],plane:'material'};
  Object.assign(s,{spellItems,spellAwards,awardsActive,places:{[g.id]:site},turnNo:1,turnSerial:1,areas:{},walls:{}});
  for(const u of Object.values(s.units))Object.assign(u,{place:g.id,saves:{dex:1,wis:1,str:1,con:1,int:1,cha:1},
    grounded:true,conditionImmunities:[],scores:{int:12},inorganic:false,held:[],items:[],willing:true});
  for(const k of ['hero','ally'])s.casters[k]={...restore(library,history,k),components:{
    canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],items:[{owner:k,id:'pouch',type:'components',quantity:1}]}};
  g.objects=[];
  for(const o of Object.values(g.observers))o.ids=o.ids.filter(k=>k!=='book');
  g.permitted.hero=ids;
  return {s,g,site,frame:env.frame,history:{records,balances}};
}
const proof=(s,id,rank)=>({actor:'hero',reviewed:true,id,rank,stamp:s.sceneStamp,revision:s.revision});
function witness(s,id,rank,subjects,extra={}){
  const {id:spell,...common}=proof(s,id,rank);
  return {spell,...common,place:s.units.hero.place,subjects,...extra};
}
function mixed(){
  const ray='scorching-ray',orb='magic-missile',blast='lightning-bolt',ward='mirror-image';
  const ids=[ray,orb,blast,ward,'fire-bolt','bless','guidance'];
  const {s,g,history,frame}=prepare('board',mage('hero',[ray,orb,blast,ward]),ids);
  const records=new Map([ray,'fire-bolt'].map(id=>[id,{...proof(s,id,library.lookup(id).level),
    place:g.id,subjects:[{id:'guardian',label:'Guardian'}]}]));
  const group={...proof(s,ray,2),targets:['guardian','shade','guardian'],label:'Split rays'};
  const area={...proof(s,blast,3),targets:[],point:p(2,4),label:'North'};
  const offer={label:'Three darts',record:witness(s,orb,1,['guardian','shade','guardian'])};
  const requested=new Set();
  let witnessed=true;
  const config=D.create(library,()=>g,ids,{
    subjectsFor:(world,k,id)=>{requested.add(id);return records.get(id)},
    choicesFor:(world,k,id)=>{requested.add(id);return id===ray?[group]:id===blast?[area]:[]},
    approvedFor:(world,k,id)=>{requested.add(id);return witnessed&&id===orb?[offer]:[]}
  });
  assert.equal(new Set(config.handlers.map(h=>h.id)).size,config.handlers.length);
  assert.deepEqual(config.plans(s),[]);
  const live=attach(library,s,history);
  const plans=config.plans(live);
  assert.deepEqual(plans.map(x=>x.id).sort(),[ray,ray,orb,blast,ward,ward,'fire-bolt'].sort());
  assert(!requested.has('bless')&&!requested.has('guidance'));
  assert.deepEqual(plans.filter(x=>x.id===ray).map(x=>x.targets),[Array(3).fill('guardian'),group.targets]);
  const stale=structuredClone(live);
  stale.casters.hero.pools['slot-2'].remaining--;
  assert.throws(()=>config.plans(stale),/eligibility window/);
  const spot=records.get(ray);
  spot.revision--;
  assert.deepEqual(config.plans(live).filter(x=>x.id===ray).map(x=>x.targets),[group.targets]);
  spot.revision++;
  const savedLabel=group.label;
  group.label=plans.find(x=>x.id===ray).target;
  assert(!config.plans(live).some(x=>x.id===ray));
  group.label=savedLabel;
  g.revision=s.revision+1;
  assert.deepEqual(config.plans(live),[]);
  delete g.revision;
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'n24-')),draws=[];
  let store;
  const reader=()=>connect({store,play,rules:'1'.repeat(64),state:s,frame,options:config,
    ledger:history,draw:n=>{draws.push(n);return 1}});
  function request({actor,revision,stamp,actions},verb){
    const matches=actions.filter(a=>a.verb===verb&&a.label.includes(offer.label));
    assert.equal(matches.length,1);
    return {actor,revision,stamp,id:matches[0].id,operation:String(revision+1).padStart(32,'0')};
  }
  try{
    store=open(tmp);
    const run=reader(),view=run.start();
    assert.equal(view.actions.filter(x=>x.verb==='ability').length,plans.length);
    assert.doesNotMatch(JSON.stringify(view.actions),/w-[a-f0-9]{64}|spellLedger|subjects|decision|approvedFor/);
    const review=run.choose(request(view,'ability')),confirm=request(review,'confirm');
    const before=run.snapshot();
    witnessed=false;
    assert.throws(()=>run.choose(confirm));
    witnessed=true;
    assert.deepEqual(run.snapshot(),before);
    assert.deepEqual(draws,[]);
    const result=run.choose(confirm);
    store.close();store=open(tmp);
    const cold=reader();
    assert.deepEqual(cold.choose(confirm),result);
    const after=cold.snapshot().state;
    assert.deepEqual(draws,[4]);
    assert.equal(after.units.guardian.hp,s.units.guardian.hp-4);
    assert.equal(after.units.shade.hp,s.units.shade.hp-2);
    assert.equal(after.spellLedger.balances.hero.serial,history.balances.hero.serial+1);
    assert.deepEqual(after.spellLedger.balances.ally,history.balances.ally);
    assert.equal(after.casters.hero.pools['slot-1'].remaining,s.casters.hero.pools['slot-1'].remaining-1);
  }finally{store?.close();fs.rmSync(tmp,{recursive:true,force:true})}
  return {offered:plans.length,charged:orb,dice:draws,withdrawal:true,coldDuplicate:true};
}

const literalIds=require('../../campaign/spell-build/integration/overnight-selector-literals.cjs').ids;
const pointIds=require('../../campaign/spell-build/integration/overnight-selector-points.cjs').ids;
const elementIds=require('../../campaign/spell-build/integration/overnight-selector-elements.cjs').ids;
const cone={complete:true,direction:{q:1,r:0},includeOrigin:false};
const line={shape:'line',start:p(1,0),axis:'r',feet:20,clearance:true};
const spirits={'summon-beast':'land','summon-fey':'fuming','summon-undead':'ghostly','summon-shadowspawn':'despair',
  'summon-fiend':'devil','summon-aberration':'slaad','summon-construct':'stone','summon-elemental':'earth',
  'summon-draconic-spirit':'gem','summon-celestial':'defender','spirit-of-death':'reaper'};
function roster(s,record){
  const {spell:id,rank}=record,form=spirits[id];
  const rule=require('../../campaign/spell-levels/'+rank+'/'+id+'.cjs');
  const {material,copper}=rule.request(rank,form);
  const caster=s.casters.hero,grant=caster.grants.find(x=>x.mode==='slot'&&x.id===id&&x.rank===rank);
  caster.components.items.push({id:'focus',owner:'hero',type:material,copper,quantity:1});
  Object.assign(record,{form,profile:'selected',positions:[p(0,0)],rosterApproved:true});
  if(rule.sheet){
    record.receipt='approved-fixture';
    if(id==='summon-draconic-spirit')record.shared='force';
    s.summonSheets={selected:rule.sheet(grant,{approved:true,rank,form,receipt:record.receipt})};
  }else{
    s.summonSheets={selected:{...rule.profile(rank,form),allowed:[id],reviewed:true,attack:grant.attack,dc:grant.dc}};
  }
}
const surface=[...Object.keys(spirits),'wind-wall','moonbeam','spike-growth',
  'sleet-storm','stinking-cloud','sickening-radiance','cloudkill','web','darkness',
  'silence','flaming-sphere','tidal-wave','wall-of-water','wall-of-sand','evards-black-tentacles',
  'wall-of-fire','insect-plague','dawn','blade-barrier'];
const choices={
  'control-flames':[[],{mode:'light',point:p(2,4),token:'lantern',visible:true,fits:true,
    color:'amber',areaFactor:2,appearanceReviewed:true}],
  'mold-earth':[[],{mode:'pattern',point:p(2,4),token:'bank',subjectInstance:2,revisionOfSoil:3,pattern:'stripe'}],
  'shape-water':[[],{kind:'color',point:p(2,4),token:'bowl',instance:'portion',materialRevision:1,
    waterVisible:true,uniform:true,color:'#445566'}],
  'sapping-sting':[['guardian'],{}],
  'lightning-lure':[['guardian'],{complete:true,pathsReviewed:true,orderReviewed:true,pull:5,paths:{guardian:[p(2,4)]}}],
  light:[['token'],{touch:true,object:'folio',target:'token',accessible:true,holder:null,hostile:false,color:'amber'}],
  'magic-stone':[[],{stones:[{id:'token',serial:'pebble1'}]}],
  shillelagh:[[],{touch:true,item:'oak',instance:'oak1'}],
  'spare-the-dying':[['ally'],{touch:true}],
  'create-or-destroy-water':[[],{complete:true,mode:'create',store:'barrel',amount:10}],
  'purify-food-and-drink':[[],{complete:true,center:p(2,4),provisionsReviewed:true}],
  'tensers-floating-disk':[[],{complete:true,center:p(2,4),ground:true,unoccupied:true,clearance:true}],
  'protection-from-evil-and-good':[['ally'],{touch:true,willing:true}],
  'arcane-eye':[[],{at:p(2,4),region:'east',plane:'material',placementApproved:true}],
  'healing-spirit':[[],{center:p(2,4),volumeReviewed:true}],
  'galders-speedy-courier':[[],{at:p(2,4),siteApproved:true,contactFree:true}],
  'conjure-volley':[[],{point:p(3,1),supply:'one',kind:'ammunition',overhead:true,surveyed:true,ready:true}],
  ...Object.fromEntries(Object.keys(spirits).map(id=>[id,[[],{}]])),
  'wind-wall':[[],{ground:true,clearance:true,path:[p(1,0),p(1,1),p(1,2)]}],
  'moonbeam':[[],{center:p(3,1)}],
  'spike-growth':[[],{center:p(3,1),groundReviewed:true,witnesses:['hero']}],
  'beast-sense':[['ally'],{touch:true,target:'ally'}],
  'aura-of-vitality':[[],{}],
  'frost-fingers':[[],{...cone,liquidsReviewed:true}],
  'spray-of-cards':[[],cone],
  'rimes-binding-ice':[[],cone],
  'fear':[[],cone],
  'incite-greed':[['guardian'],{gem:'gem',presented:true,observers:{guardian:{seesGem:true,seesCaster:true}}}],
  'fast-friends':[['guardian'],{language:'common',observers:{guardian:{hears:true,seesCaster:true}}}],
  'web':[[],{corner:p(1,0),support:'layer-z',supportReviewed:true}],
  'darkness':[[],{center:p(3,1),lightReviewed:true,dimOverlap:false}],
  'silence':[[],{center:p(3,1)}],
  'flaming-sphere':[[],{center:p(2,1),ground:true}],
  'tidal-wave':[[],{...cone,point:p(2,1),flatGround:true,length:10,width:10,height:10}],
  'wall-of-water':[[],{...line,ground:true}],
  'wall-of-sand':[[],{...line,ground:true}],
  'evards-black-tentacles':[[],{groundReviewed:true,corner:p(1,0)}],
  'wall-of-fire':[[],{...line,solid:true,gridApproved:true,hotSide:'positive'}],
  'insect-plague':[[],{center:p(3,1)}],
  dawn:[[],{center:p(3,1)}],
  'blade-barrier':[[],line],
  'alter-self':[[],{mode:'aquatic-adaptation'}],
  'cloud-of-daggers':[[],{center:p(3,1)}],
  'locate-object':[[],{kind:'kind',ref:'books',familiar:true}],
  'ray-of-enfeeblement':[['guardian'],{target:'guardian',contactFree:true}],
  'shatter':[[],{center:p(3,1),objectsReviewed:true,silence:[],complete:true}],
  'find-traps':[[],{observer:'hero',complete:true,hazards:[]}],
  'protection-from-poison':[['ally'],{touch:true,afflictions:[]}],
  'sickening-radiance':[[],{center:p(3,1)}],
  'vampiric-touch':[['guardian'],{}],
  'life-transference':[['ally'],{}],
  harm:[['guardian'],{}],
  'stinking-cloud':[[],{center:p(3,1),coverageReviewed:true,fringe:[]}],
  'sleet-storm':[[],{center:p(3,1),groundReviewed:true}],
  'cloudkill':[[],{center:p(3,1)}],
  'skill-empowerment':[['ally'],{token:'Animal Handling'}],
  'borrowed-knowledge':[[],{token:'Arcana'}],
  'protection-from-energy':[['ally'],{token:'cold'}]
};
function field(id){
  const rank=library.lookup(id).level;
  const clerical=['find-traps','protection-from-poison','harm','insect-plague','silence','blade-barrier'].includes(id);
  const druid=['wind-wall','summon-beast','moonbeam','beast-sense','spike-growth','healing-spirit','magic-stone','shillelagh'].includes(id);
  const profile=id==='conjure-volley'?ranger():druid?prepared('druid',id):['summon-celestial','aura-of-vitality',
    'spare-the-dying','protection-from-evil-and-good','create-or-destroy-water','purify-food-and-drink'].includes(id)?
    prepared('cleric',id):clerical?healer('hero',[id]):mage('hero',[id]);
  const {s,g,site,history}=prepare('field',profile,[id]);
  if(id==='beast-sense')s.units.ally.type='beast';
  if(id==='control-flames'){
    s.units.lantern={kind:'object',place:g.id,position:p(2,4),instance:'wood-lantern',flameSerial:'ember-lantern',
      normalFlame:true,flammable:true,carriedBy:null,wornBy:null,destroyed:false,burning:true,occupies:false};
    g.observers.hero.ids.push('lantern');
  }
  if(id==='mold-earth'){
    site.soil={bank:{position:p(2,4),instance:2,revision:3,material:'earth',cubeFeet:5,
      approved:true,exposed:true,ground:true,loose:true}};
    site.soilPatterns={stripe:{token:'bank',artist:'hero',approved:true,kind:'both',appearance:'ochre-wave'}};
  }
  if(id==='shape-water'){
    site.waterVolumes={bowl:{kind:'water',position:p(2,4),instance:'portion',revision:1,sizeFeet:[5,5,5],
      measured:true,occupancyReviewed:true,bed:'land',flowing:false}};
    site.medium={[require('../../campaign/spell-world/geometry.cjs').key(p(2,4))]:'water'};
  }
  if(id==='lightning-lure'){
    const from=s.units.guardian.position=p(2,3),to=p(2,4);
    g.cells=[...g.cells,from];site.cells=g.observers.hero.cells=g.cells;
    g.rays.push({from:s.units.hero.position,to:from,visible:true,clear:true,cover:0});
    site.links.push({from,to,feet:5,walk:true,spread:true});
  }
  if(['light','magic-stone'].includes(id)){
    s.units.token={kind:'object',place:g.id,position:p(2,4),occupies:false,heldBy:null,carriedBy:null,wornBy:null,
      destroyed:false,instance:id==='light'?'folio':'pebble1',type:id==='light'?'book':'pebble',
      opaqueCover:false,dimensionsFeet:[1,1,1]};
    g.observers.hero.ids.push('token');
  }
  if(id==='spare-the-dying')Object.assign(s.units.ally,{hp:0,deathSaves:{success:1,failure:2}});
  if(id==='shillelagh')s.casters.hero.components.items.push({id:'oak',instance:'oak1',owner:'hero',quantity:1,
    type:'melee-weapon',weapon:'club',wooden:true,held:true});
  if(id==='create-or-destroy-water')s.stores={barrel:{kind:'container',place:g.id,position:p(3,1),open:true,
    clear:true,carriedBy:null,access:['hero'],accepts:'water',free:10}};
  if(id==='purify-food-and-drink'){
    s.stores={crate:{place:g.id,position:p(2,4)}};
    s.provisions={meal:[{kind:'food',site:'crate',amount:1,magical:false,poisons:['p'],diseases:[],spoils:150}]};
  }
  if(id==='protection-from-evil-and-good')s.casters.hero.components.items.push({
    id:'vial',type:'holy-water',owner:'hero',quantity:1,copper:2500});
  if(id==='galders-speedy-courier'){
    s.parcels={items:{},reviewed:true,vaults:{},dispatches:{}};
    s.casters.hero.components.items.push({owner:'hero',id:'offering',type:'courier-offering',quantity:1,copper:2500});
  }
  if(id==='conjure-volley')s.supplies={hero:{id:'one',owner:'hero',kind:'ammunition',magical:false,type:'piercing',
    approved:true,quantity:1,compatible:true}};
  const [targets,extra]=choices[id];
  if(id==='vampiric-touch')s.units.guardian.position=p(2,4);
  if(id==='skill-empowerment')s.units.ally.profile={trained:['Animal Handling'],expertise:[],proficiency:2};
  if(id==='borrowed-knowledge'){
    s.units.hero.profile={trained:[],proficiency:3};
    s.casters.hero.components.items.push({type:'book',owner:'hero',id:'manual',quantity:1,copper:2500});
  }
  g.observers.hero.willing=['ally'];
  if(id==='fast-friends')for(const u of Object.values(s.units))u.languages=['common'];
  if(id==='incite-greed')s.casters.hero.components.items.push({owner:'hero',id:'gem',type:'gem',copper:5000,quantity:1});
  if(id==='dawn')s.casters.hero.components.items.push({owner:'hero',id:'pendant',type:'sunburst-pendant',copper:10000,quantity:1});
  if(surface.includes(id)){
    const {distance}=require('../../campaign/spell-world/geometry.cjs');
    const cells=Array.from({length:6},(_,r)=>Array.from({length:5},(_,q)=>p(q,r))).flat();
    g.cells=site.cells=g.observers.hero.cells=cells;
    g.rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
    site.links=g.links=cells.flatMap(from=>cells.filter(to=>distance(from,to)===5).map(to=>({from,to,walk:true,spread:true,feet:5})));
  }
  const record=witness(s,id,rank,targets,{...extra});
  if(spirits[id])roster(s,record);
  if(id==='sleet-storm')record.ground=structuredClone(g.cells);
  if(privateGroups.staged.includes(id)&&!literalIds.includes(id)){
    record.token='field-proof';
    s.localChoice=structuredClone(record);
  }
  const label=literalIds.includes(id)?extra.token:'Surveyed choice';
  const config=D.create(library,()=>g,[id],{approvedFor:()=>[{record,label}]});
  const state=attach(library,s,history);
  const inventory=ledger(library,config.geometryFor,[id]);
  const session=Session.create({...config,inventory,...options({...config,inventory,items:{
    'courier-offering':'Courier offering','holy-water':'Holy water'}})});
  const menu=()=>session.menu({state,revision:1},play);
  return {state,g,menu,session,config,record,rank,cls:history.records.hero.policy.cls};
}
function exercise(id){
  const {state,g,menu,record,rank,cls}=field(id);
  const before=structuredClone(state),v=menu();
  assert.equal(v.actions.length,1,id);
  const command=v.resolve(v.stamp,v.actions[0].id);
  assert.equal(command.choice.id,id);
  assert.equal(command.choice.rank,rank);
  assert.deepEqual(command.choice.targets,record.subjects);
  assert.doesNotMatch(JSON.stringify(v.actions),/w-[a-f0-9]{64}|field-proof|subjects|decision/);
  assert.deepEqual(state,before);
  return {id,rank,cls,protocol:elementIds.includes(id)?'material':pointIds.includes(id)?'point':
    literalIds.includes(id)?'literal':privateGroups.lookup.includes(id)?'lookup':'staged'};
}

function settle(id){
  const {state,session,menu,g,record,rank}=field(id);
  const original=structuredClone(state),noDie=()=>assert.fail('Unexpected roll');
  function select(view,verb){
    const options=view.actions.filter(x=>x.verb===verb);
    assert.equal(options.length,1);
    return view.resolve(view.stamp,options[0].id);
  }
  const command=select(menu(),'ability'),review=session.execute(state,command,noDie);
  const confirm=select(session.menu({state:review,revision:2},play),'confirm');
  const before=structuredClone(review);
  if(id==='healing-spirit'){
    const old=record.center;
    record.center=p(4,5);
    assert.throws(()=>session.execute(review,confirm,noDie));
    record.center=old;
  }else if(id==='skill-empowerment'){
    g.observers.hero.willing=[];
    assert.throws(()=>session.execute(review,confirm,noDie));
    g.observers.hero.willing=['ally'];
  }else if(id==='summon-fey'){
    const changed=structuredClone(review);
    changed.summonSheets.selected.hp++;
    assert.throws(()=>session.execute(changed,confirm,noDie));
    const blocked=structuredClone(review);
    blocked.units.guardian.position={...record.positions[0]};
    assert.throws(()=>session.execute(blocked,confirm,noDie));
  }else assert.fail('Missing expected effect');
  assert.deepEqual(review,before);
  const paid=session.execute(review,confirm,noDie);
  assert.deepEqual(state,original);
  assert.equal(paid.casters.hero.pools['slot-'+rank].remaining,state.casters.hero.pools['slot-'+rank].remaining-1);
  assert.equal(paid.spellLedger.balances.hero.serial,state.spellLedger.balances.hero.serial+1);
  assert.deepEqual(paid.spellLedger.balances.ally,state.spellLedger.balances.ally);
  const links=paid.effects.filter(e=>e.spell===id&&e.caster==='hero'&&e.concentration);
  assert.equal(links.length,1);
  if(id==='skill-empowerment'){
    assert.equal(links[0].skill,'Animal Handling');
    assert.equal(links[0].target,'ally');
  }else if(id==='healing-spirit'){
    assert.equal(paid.turn.bonus,false);
    assert.deepEqual(links[0].surface.center,record.center);
    assert.deepEqual(paid.units,state.units);
  }else{
    const group=paid.summons[paid.last.local.group];
    assert.equal(group.members.length,1);
    const unit=paid.units[group.members[0]];
    assert.equal(unit.form,'fuming');
    assert.equal(unit.hp,30);
    assert.deepEqual(unit.position,p(0,0));
    assert.equal(group.order,'after-caster');
  }
  return id;
}

function denied(){
  const checks=[];
  function reject(id,why,change){
    const f=field(id);
    change(f);
    assert.deepEqual(f.menu().actions,[],why);
    checks.push(why);
  }
  reject('borrowed-knowledge','Already trained',({state})=>state.units.hero.profile.trained.push('Arcana'));
  reject('skill-empowerment','Already doubled',({state})=>state.units.ally.profile.expertise.push('Animal Handling'));
  reject('protection-from-energy','No party consent',({g})=>delete g.observers.hero.willing);
  reject('arcane-eye','Only stale stage',({state})=>state.localChoice.revision++);
  reject('conjure-volley','No verified supply',({state})=>state.supplies.hero.approved=false);
  reject('galders-speedy-courier','Unreviewed custody',({state})=>state.parcels.reviewed=false);
  reject('summon-draconic-spirit','Replaced profile',({state})=>state.summonSheets.selected.receipt='other');
  reject('summon-beast','Missing profile',({state})=>delete state.summonSheets);
  reject('dawn','Insufficient material',({state})=>state.casters.hero.components.items.find(t=>t.id==='pendant').copper--);
  reject('lightning-lure','Missing measured edge',({state})=>state.places.field.links=[]);
  reject('purify-food-and-drink','Outside reviewed range',({record})=>record.center=p(3,1));
  reject('light','Object changed hands',({state})=>state.units.token.heldBy='ally');
  for(const selection of [[],['aid','aid'],['alarm'],['counterspell']])
    assert.throws(()=>D.create(library,()=>null,selection));
  return checks;
}

function points(){
  const id='mass-cure-wounds';
  const {s,g,history}=prepare('field',healer('hero',[id]),[id]);
  const state=attach(library,s,history);
  const a={id:'ally',actor:'hero',label:'Basin · Ally',point:p(3,5),stamp:g.stamp,reviewed:true,revision:s.revision};
  const b={...proof(s,id,5),point:p(3,5),label:'Basin · Both',targets:['ally','hero']};
  const config=D.create(library,()=>g,[id],{
    pointFor:(_s,_k,_id,rank)=>rank===5?a:null,choicesFor:()=>[b]
  });
  const choices=()=>config.plans(state).map(x=>x.targets);
  assert.deepEqual(choices(),[['ally'],['ally','hero']]);
  a.stamp='expired';
  assert.deepEqual(choices(),[['ally','hero']]);
  b.targets.pop();
  assert.deepEqual(choices(),[]);
}

function material(){
  const {state,session,record,menu}=field('shape-water');
  const noDraw=()=>assert.fail('No dice for a color change');
  const view=menu(),cmd=view.resolve(view.stamp,view.actions[0].id);
  assert.doesNotMatch(JSON.stringify(view.actions),/portion|bowl|e-[a-f0-9]{64}/);
  const review=session.execute(state,cmd,noDraw),v=session.menu({state:review,revision:2},play);
  const confirm=v.resolve(v.stamp,v.actions.find(x=>x.verb==='confirm').id);
  const changed=structuredClone(review);
  changed.places.field.waterVolumes.bowl.revision++;
  assert.throws(()=>session.execute(changed,confirm,noDraw));
  record.point=p(3,1);
  assert.throws(()=>session.execute(review,confirm,noDraw));
  record.point=p(2,4);
  record.kind='freeze';
  assert.deepEqual(menu().actions,[]);
  record.kind='color';
  const done=session.execute(review,confirm,noDraw);
  assert.equal(done.effects.find(e=>e.spell==='shape-water').element.color,'#445566');
  assert.equal(done.turn.actions,0);
  assert.deepEqual(done.casters.hero.pools,state.casters.hero.pools);
  assert.deepEqual(done.places,state.places);
}

function inventory(){
  const dir=path.resolve(__dirname,'../../evidence/production/spells/overnight');
  const n2=require(path.join(dir,'world/coverage.json'));
  const area=require(path.join(dir,'area/coverage.json')).partition;
  const prior=require(path.join(dir,'selector/coverage.json'));
  assert.equal(n2.edition,library.edition);
  assert.equal(prior.edition,library.edition);
  assert.deepEqual(previous,prior.fieldIds);
  const sorted=rows=>[...rows].sort();
  assert.deepEqual(sorted(D.directIds),sorted([...n2.existing,...Object.keys(n2.measured),
    ...Object.keys(n2.focused),n2.point.id,...area.newAreaIds]));
  assert.equal(area.additionalGroupModes.filter(id=>D.directIds.includes(id)).length,16);
  assert.equal(new Set(D.ids).size,D.ids.length);
  const extra=sorted([...added,...literalIds,...pointIds,...elementIds]);
  assert.deepEqual(extra,Object.keys(choices).sort());
  assert.deepEqual(sorted(D.privateIds),sorted([...previous,...extra]));
  const partitions=Object.entries(prior.remaining);
  const remaining=Object.fromEntries(partitions.map(([k,list])=>[k,list.filter(id=>!extra.includes(id))]));
  assert.deepEqual(sorted([...Object.values(remaining).flat(),...D.privateIds]),
    sorted(n2.excluded['private decision required']));
  assert.deepEqual(sorted([...D.ids,...Object.values(remaining).flat(),...area.separateWindows]),
    sorted(require('../../campaign/spell-build/bind.cjs').ids));
  // Registration only. No broad scene generation or full spell trials.
  const combined=D.create(library,()=>null,D.ids),handlers=combined.handlers.map(h=>h.id);
  assert.equal(handlers.length,new Set(handlers).size);
  const native=D.ids.filter(id=>!handlers.includes(id));
  for(const id of native)
    assert.equal(require('../../campaign/spell-build/bind.cjs').describe(library.lookup(id)).route,'native');
  const groups={material:elementIds,point:pointIds,literal:literalIds,
    staged:added.filter(id=>privateGroups.staged.includes(id)),lookup:added.filter(id=>privateGroups.lookup.includes(id))};
  assert.deepEqual(sorted(Object.values(groups).flat()),extra);
  return {task:'N2.4',edition:library.edition,
    scope:'Isolated, opt-in dispatcher. A field offer is not a verified campaign result or permission to cast.',
    registered:area.registered,dispatcher:D.ids.length,handlerCount:handlers.length,native:sorted(native),
    direct:sorted(D.directIds),overlap:area.additionalGroupModes,priorField:previous,
    newEarnedFields:groups,remaining,separateWindows:area.separateWindows};
}
module.exports={inventory,field,exercise,choices,prepare,mage,settle,mixed,material,denied,points};
if(require.main===module){
  const report=require('../../evidence/production/spells/overnight/dispatch/coverage.json');
  const checks={inventory:()=>{
    const {checks,...saved}=report;
    assert.deepEqual(inventory(),saved);
  },mixed:()=>assert.deepEqual(mixed(),report.checks.mixed),material,points,
    denied:()=>assert.equal(denied().length,report.checks.denials)};
  for(const id of report.checks.paidFields)checks['paid/'+id]=()=>settle(id);
  for(const id of Object.keys(choices))checks[id]=()=>exercise(id);
  const requested=process.argv.slice(2);
  for(const name of requested.length?requested:Object.keys(checks)){
    assert(Object.hasOwn(checks,name),'Unknown dispatch case '+name);
    checks[name]();
  }
  console.log('N2.4 OK',requested.length?requested.join(', '):'all dispatcher checks');
}
