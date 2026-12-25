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
const H=require('../../campaign/spell-build/integration/overnight-high-spells.cjs');
const {remaining}=require('../../evidence/production/spells/overnight/dispatch/coverage.json');
const play='2'.repeat(32),actor='hero';
function history(id){
  const row=library.lookup(id);
  if(row.classes.includes('wizard'))return mage(actor,[id]);
  const cls=row.classes.includes('cleric')?'cleric':'druid',level=2*row.level-1;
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
const origin=p(2,1),target='guardian',center=p(4,0);
const cases={
  'melfs-minute-meteors':[[],{points:[]}],
  'flame-arrows':[['token'],{quiver:'token',instance:'case1'}],
  'elemental-weapon':[['token'],{weapon:'token',instance:'case1',energy:'cold'}],
  banishment:[[target],{}],
  'holy-weapon':[['token'],{weapon:'token',instance:'case1'}],
  'bigbys-hand':[[target],{origin:p(1,1),command:{mode:'fist',target,path:[]}}],
  'wall-of-light':[[],{origin:p(1,1),length:15,surveyed:true,along:p(1,0),up:p(0,0,1)}],
  forcecage:[[],{origin,shape:'box',feet:10,surveyed:true,pushes:[]}],
  sunbeam:[[],{direction:{q:0,r:-1}}],
  'move-earth':[[],{origin,width:10,depth:5,changes:[5,0],stable:true,clearance:true}],
  confusion:[[],{origin}],
  'dominate-beast':[[target],{target,fighting:false}],
  'dominate-person':[[target],{target,fighting:false}],
  'grasping-vine':[[],{origin,ground:true,target:null}],
  'guardian-of-faith':[[],{position:p(0,2),kind:'guardian',placementReviewed:true}],
  'locate-creature':[[],{kind:'kind',ref:'hawk',familiar:true,seenFeet:20}],
  'mordenkainens-faithful-hound':[[],{origin,passwordRef:'private-key'}],
  'otilukes-resilient-sphere':[['ally'],{target:'ally',willing:true}],
  'storm-sphere':[[],{origin:center}],
  contagion:[[target],{}],
  enervation:[[target],{target}],
  'far-step':[[],{kind:'destination',position:origin,landAllowed:true,arrivalReviewed:true}],
  maelstrom:[[],{center,medium:'ground'}],
  'rarys-telepathic-bond':[['hero','ally'],{}],
  seeming:[['ally'],{looks:[{target:'ally',ref:'cloak',limbPlan:'upright',deltaInches:2}]}],
  'tree-stride':[[],{kind:'self'}],
  'tensers-transformation':[[],{temp:'take'}],
  'true-seeing':[['ally'],{subject:'ally',touch:true,item:'salve'}],
  'otilukes-freezing-sphere':[[],{mode:'hold',freeHand:true}],
  'delayed-blast-fireball':[[],{center}],
  'divine-word':[[target],{hearing:{guardian:true}}],
  'mordenkainens-sword':[[target],{target,origin}],
  whirlwind:[[],{center,levelGround:true,clearance:true}]
};
function fixture(id){
  const r=history(id),rank=library.lookup(id).level;
  const {s,g,site,history:ledger}=prepare('field',r,[id]);
  const cells=Array.from({length:6},(_,r)=>Array.from({length:5},(_,q)=>p(q,r))).flat();
  if(id==='wall-of-light')cells.push(p(1,1,1),p(2,1,1),p(3,1,1));
  if(id==='move-earth'){
    site.terrainMeasured=true;
    site.soil={[require('../../campaign/spell-world/geometry.cjs').key(origin)]:'dirt'};
  }
  if(id==='banishment')Object.assign(site,{landingComplete:true,landingOrder:cells});
  g.cells=site.cells=g.observers.hero.cells=cells;
  g.rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
  site.links=g.links=cells.flatMap(from=>cells.filter(to=>distance(from,to)===5).map(to=>({from,to,walk:true,spread:true,feet:5})));
  g.observers.hero.willing=['ally'];
  for(const u of Object.values(s.units))Object.assign(u,{size:'medium',remaining:30,limbPlan:'upright',
    hp:80,maxHp:100,ac:12,scores:{int:12,str:12},resist:[],immune:[],temp:0,exhaustion:0,plane:'material'});
  const foe=s.units.guardian;
  foe.willing=false;
  if(id==='banishment')foe.nativePlane='material';
  if(id==='sunbeam')foe.position=p(2,1);
  if(id==='dominate-beast')foe.type='beast';
  if(id==='contagion')foe.position=p(2,4);
  if(id==='divine-word')foe.hp=45;
  const [subjects,terms]=cases[id];
  const a={actor,rank,spell:id,stamp:g.stamp,place:g.id,revision:s.revision,reviewed:true,subjects,
    contactFree:true,...terms};
  if(remaining.staged.includes(id)){
    a.token='field-choice';
    s.localChoice=structuredClone(a);
  }
  if(terms.instance){
    s.units.token={kind:'object',type:terms.weapon?'weapon':'quiver',occupies:false,position:p(2,4),place:g.id,
      destroyed:false,instance:terms.instance,magical:false,carriedBy:null,heldBy:null,wornBy:null};
    g.observers.hero.ids.push('token');
    s.weaponOffers={hero:{[a.token]:structuredClone(a)}};
  }
  if(terms.points)s.meteorOffers={hero:{[a.token]:structuredClone(a)}};
  const items={};
  function item(id,type,copper,label){
    s.casters.hero.components.items.push({owner:actor,id,type,copper,quantity:1});
    items[type]=label;
  }
  if(id==='forcecage')item('ruby','ruby-dust',150000,'Ruby dust');
  if(id==='true-seeing')item('salve','eye-ointment',2500,'Eye ointment');
  if(id==='mordenkainens-sword')item('tiny','miniature-platinum-sword',25000,'Miniature sword');
  const house={clock:s.clock,revision:1,actor,members:{hero:{status:'alive',place:g.id}},sheets:{hero:{hp:s.units.hero.hp}},world:{}};
  const reviewed={label:'Field choice',record:a};
  const config={library,play,rules:'c'.repeat(64),selection:[id],state:s,house,ledger,items,
    geometryFor:()=>g,approvedFor:()=>[structuredClone(reviewed)]};
  return {config,rank,g,reviewed,cls:r.policy.cls};
}
function verify(id,n,s){
  const effects=n.effects.filter(e=>e.spell===id&&e.caster===actor);
  switch(id){
    case 'banishment':assert(n.banishments?.guardian||n.banishmentTransit?.guardian);break;
    case 'holy-weapon':assert.equal(effects[0].weapon,'case1');break;
    case 'move-earth':assert.equal(effects[0].surface.plan.due,s.clock+600);break;
    case 'guardian-of-faith':assert.equal(effects[0].cells.length,4);break;
    case 'sunbeam':case 'wall-of-light':case 'bigbys-hand':
    case 'storm-sphere':assert(effects.length&&n.units.guardian.hp<s.units.guardian.hp);break;
    case 'far-step':assert.deepEqual(n.units.hero.position,origin);break;
    case 'tensers-transformation':assert.equal(n.units.hero.temp,50);break;
    case 'true-seeing':assert(effects.some(e=>e.target==='ally'));break;
    case 'melfs-minute-meteors':assert.equal(effects[0].remaining,6);break;
    case 'flame-arrows':assert.equal(effects[0].remaining,12);break;
    case 'elemental-weapon':assert.equal(effects[0].energy,'cold');break;
    case 'divine-word':assert(n.units.guardian.conditions.length>0||effects.length);break;
    case 'otilukes-freezing-sphere':assert(Object.keys(n.coldGlobes).length);break;
    case 'enervation':case 'mordenkainens-sword':assert(n.units.guardian.hp<s.units.guardian.hp);break;
    default:assert(effects.length>0,'missing live effect');
  }
}
function exercise(id){
  const {config,rank,g,reviewed,cls}=fixture(id);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'high-spells-')),draws=[];
  let store;
  function request({actor,revision,stamp,actions},verb){
    const matches=actions.filter(a=>a.verb===verb);
    assert.equal(matches.length,1,verb);
    assert.doesNotMatch(JSON.stringify(actions),/field-choice|localChoice|private-key|weaponOffers|spellLedger|meteorOffers/);
    return {actor,revision,stamp,id:matches[0].id,operation:String(revision+1).padStart(32,'0')};
  }
  try{
    const draw=n=>{draws.push(n);return n===20?(['contagion','mordenkainens-sword','bigbys-hand'].includes(id)?17:2):Math.min(n,3)};
    store=open(tmp);
    const run=H.open({...config,store,draw});
    const view=run.start(),start=run.snapshot().state;
    const proposal=run.choose(request(view,'ability')),confirm=request(proposal,'confirm');
    if(['far-step','true-seeing','melfs-minute-meteors'].includes(id)){
      const before=run.snapshot();
      reviewed.record.revision++;
      assert.throws(()=>run.choose(confirm));
      reviewed.record.revision--;
      assert.deepEqual(run.snapshot(),before);assert.equal(draws.length,0);
    }
    const response=run.choose(confirm);
    const saved=run.snapshot(),paid=saved.state;
    const pool='slot-'+rank;
    assert.equal(paid.casters.hero.pools[pool].remaining,start.casters.hero.pools[pool].remaining-1);
    assert.equal(paid.spellLedger.balances.hero.serial,start.spellLedger.balances.hero.serial+1);
    assert.deepEqual(paid.spellLedger.balances.ally,start.spellLedger.balances.ally);
    const bonus=library.lookup(id).casting[0][1]==='bonus';
    assert.equal(paid.turn.bonus,!bonus);
    assert.equal(paid.turn.actions,Number(bonus));
    verify(id,paid,start);
    store.close();store=open(tmp);
    const cold=H.open({...config,store,draw:()=>assert.fail('second debit or reroll')});
    assert.deepEqual(cold.choose(confirm),response);
    assert.deepEqual(cold.snapshot(),saved);
    return {id,rank,cls,draws:draws.length,protocol:remaining.staged.includes(id)?'staged':'lookup'};
  }finally{store?.close();fs.rmSync(tmp,{recursive:true,force:true})}
}
// Check the shared hook in memory until it is accepted. No app files change.
function denied(){
  const D=require('../../campaign/spell-build/integration/overnight-dispatch.cjs');
  let dispatcher=D;
  if(!dispatcher.openHigh){
    const file=require.resolve('../../campaign/spell-build/integration/overnight-dispatch.cjs');
    const diff=fs.readFileSync(path.join(__dirname,'../../evidence/production/spells/overnight/high-spells/integration.patch'),'utf8');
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
  const id='forcecage',low=require('../dm-spell-access.cjs').wizard(actor);
  const {s:state,g,history:ledger}=prepare('field',low,[id]);
  const house={clock:state.clock,revision:1,actor,members:{hero:{status:'alive',place:g.id}},sheets:{hero:{hp:15}},world:{}};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'high-denied-')),store=open(dir);
  try{
    const reader=dispatcher.openHigh({store,play,rules:'b'.repeat(64),state,house,ledger,library,selection:[id],
      geometryFor:()=>g,approvedFor:()=>assert.fail('approval requested for unearned spell'),
      draw:()=>assert.fail('unexpected roll')});
    assert.deepEqual(reader.start().actions,[]);
    assert.deepEqual(reader.snapshot().state.spellLedger.balances,ledger.balances);
  }finally{store.close();fs.rmSync(dir,{recursive:true,force:true})}
  console.log('PASS integrated entry, first-level grant refused before approval or debit');
}
if(require.main===module){
  if(process.argv.includes('denied')||process.argv.length===2)denied();
  const batch=process.argv.length>2?process.argv.slice(2).filter(x=>x!=='denied'):H.ids;
  for(const id of batch){
    try{console.log(JSON.stringify(exercise(id)))}
    catch(err){console.error(id,err.message.slice(0,95),err.stack.split('\n').filter(s=>s.includes('.cjs:')).slice(0,4).map(s=>s.split('/').pop()).join(' '));process.exitCode=1}
  }
}
module.exports={fixture,exercise};

// Reconcile archived passing cases only. No new campaigns or library sweep.
function reconcile(casts){
  const prior=require('../../evidence/production/spells/overnight/dispatch/coverage.json');
  const D=require('../../campaign/spell-build/integration/overnight-dispatch.cjs');
  const current=structuredClone(prior.remaining);
  assert.deepEqual(casts.map(r=>r.id).sort(),[...H.ids].sort());
  for(const {id,rank,protocol} of casts){
    assert.equal(library.lookup(id).level,rank);
    const group=current[protocol],i=group.indexOf(id);
    assert(i>=0);group.splice(i,1);
  }
  const union=[...D.ids,...H.ids],unresolved=Object.values(current).flat();
  const all=[...union,...unresolved,...prior.separateWindows];
  assert.deepEqual([...all].sort(),[...require('../../campaign/spell-build/bind.cjs').ids].sort());
  const byRank={};
  for(let rank=3;rank<=7;rank++){
    const count=set=>set.filter(id=>library.lookup(id).level===rank).length;
    byRank[rank]={catalog:count(all),prior:count(D.ids),paid:count(H.ids),combined:count(union),
      remaining:count(unresolved),otherWindows:count(prior.separateWindows)};
  }
  return {task:'N2.9',edition:library.edition,scope:'Opt-in host paths only. Paid column is this batch only.',
    registered:all.length,prior:D.ids.length,combined:union.length,byRank,casts:casts.sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id)),
    remaining:current,separateWindows:prior.separateWindows,denied:'Level-one wizard, Forcecage not offered'};
}
module.exports.reconcile=reconcile;
