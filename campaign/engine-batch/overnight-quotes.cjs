'use strict';
// Offline only. Rebuild one independent synthetic career per ID. A prior
// receipt chooses the path, but supplies neither grants nor menu choices.
const assert=require('node:assert/strict');
const {source}=require('../../tests/dm-spell-eligibility.cjs');
const {host,record}=require('../../tests/dm-spell-access.cjs');
const {setup}=require('../../tests/spell-world/cast.cjs');
const {library}=require('../../tests/spell-engine/pilot.cjs');
const prior=require('../../evidence/production/spells/1.6/r6/earned.json');
const existing=require('../../evidence/production/spells/overnight/world/coverage.json').existing;
const L=require('../dm-spell-lists.cjs'),P=require('../spell-preparation.cjs');
const Funding=require('../dm-spell-funding.cjs'),Ledger=require('../spell-ledger.cjs');
const Field=require('../spell-world/field.cjs'),Admission=require('../spell-build/admission.cjs');
const World=require('../spell-build/integration/overnight-world.cjs');
const Focus=require('../spell-build/integration/overnight-world-focused.cjs');
const Point=require('../spell-build/integration/overnight-world-point.cjs');
const {create,funded}=require('../spell-build/integration/overnight-access.cjs');
const ids=[...existing,...World.ids,...Focus.ids,Point.id];
const insert=(ids,id)=>[id,...ids.filter(x=>x!==id)].slice(0,ids.length);
function career(id){
  const {cls,acquired:n}=prior.rows.find(x=>x.actor==='hero'&&x.id===id);
  const row=library.lookup(id),r=source('hero',cls,n);
  r.policy.books=[...new Set([...r.policy.books,row.source])];
  if(r.steps){
    const last=r.steps.at(-1),key=last.secrets?'secrets':'learn';
    last[key]=insert(last[key],id);
  }else{
    const optional=!L.lists(library,r.policy).options.includes(id);
    r.policy.optional=optional;
    const v=L.view(library,r.policy),a={...r.book.actor,optional};
    if(!row.level)a.cantrips=insert(a.cantrips,id);
    const prepared=row.level?insert(r.book.prepared,id):r.book.prepared;
    if(cls==='wizard'){
      const batches=r.book.learned;
      if(row.level)batches[n-1]=insert(batches[n-1],id);
      const init=n===1?prepared:source('hero',cls,1).book.prepared;
      for(let level=1;level<=n;level++){
        const view=L.view(library,{...r.policy,level});
        const actor=level===n?a:{...source('hero',cls,level).book.actor,optional};
        r.book=level===1?P.create(view,actor,{prepared:init,learned:batches[0]}):
          P.advance(view,r.book,actor,batches[level-1]);
      }
      r.book=P.prepare(v,r.book,prepared,{kind:'long-rest',complete:true,minutes:180,bookAvailable:true}).state;
    }else r.book=P.create(v,a,{prepared});
  }
  return host({hero:r,ally:record('ally','fighter',n)});
}
function policies(id){
  const ally={id:'ally',label:'Companion'};
  if(existing.includes(id))return Admission.measured(library,[id],()=>[ally]);
  if(World.ids.includes(id))return World.measured(library,[id],()=>[id==='goodberry'?{id:'hero',label:'Self'}:ally]);
  if(Focus.ids.includes(id))return Focus.focused(library,[id],()=>[id.endsWith('-restoration')?
    {...ally,condition:id==='lesser-restoration'?'known-poison':'exhaustion'}:ally]);
  return Point.atPoint(library,(s,actor)=>({actor,revision:s.revision,stamp:s.sceneStamp,reviewed:true,
    point:s.units.hero.position,...ally}));
}
function fixture(id){
  const h=career(id),{state:s,geometry:g}=setup('field','hero');
  const {spellItems,spellAwards,awardsActive}=h,proof={actor:'hero',stamp:s.sceneStamp,revision:s.revision};
  Object.assign(s,{spellItems,spellAwards,awardsActive,turnSerial:1,turnNo:1,
    places:{[g.id]:{authorized:true,cells:g.observers.hero.cells,links:[]}},
    audible:{hero:{ally:true}},misleadOrigin:{hero:'self'},charmCombat:{...proof,fighting:{ally:false}},
    compulsionHearing:{...proof,reviewed:true,heardBy:['ally']}});
  for(const u of Object.values(s.units))u.place=g.id;
  Object.assign(s.units.ally,{conditionImmunities:[],saves:{wis:2,dex:2,con:1}});
  if(id==='lesser-restoration')s.units.ally.conditions=[{id:'known-poison',kind:'poisoned',magical:false}];
  if(id==='greater-restoration')s.units.ally.exhaustion=1;
  g.permitted.hero=[id];g.observers.hero.willing=['ally'];
  for(const owner of ['hero','ally']){
    const items=[{owner,type:'components',id:'pouch',quantity:1}];
    const copper=library.lookup(id).costCp;
    if(copper)items.push({owner,copper,quantity:1,id:'special',type:id==='shadow-of-moil'?'gem-encased-undead-eye':
      id==='fizbans-platinum-shield'?'platinum-plated-dragon-scale':'diamond-dust'});
    s.casters[owner]={...Funding.restore(library,h,owner),
      components:{freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],items}};
  }
  const state=Field.attach(Ledger.attach(library,s,h),{clock:s.clock,revision:s.revision,actor:'hero',world:{},
    members:{hero:{status:'alive',place:g.id}},sheets:{hero:{hp:s.units.hero.hp}}});
  const geometryFor=()=>g,opts={library,geometryFor,items:{'diamond-dust':'Diamond dust'},...funded(library,geometryFor,policies(id))};
  return {state,api:create(opts),opts};
}
function quote(id){
  const {state,api}=fixture(id),before=structuredClone(state);
  const [a]=api.audit(state,'hero');
  assert(a.earnedRanks.length&&a.fundedRanks.length,id);
  assert.deepEqual(state,before,id);
  return {id,level:a.level,cls:state.casters.hero.cls,characterLevel:state.casters.hero.characterLevel,
    earned:a.earnedRanks,funded:a.fundedRanks,quoted:a.offeredRanks};
}
function report(){
  assert.equal(prior.edition,library.edition);
  assert.equal(prior.revision,L.digest);
  const rows=ids.map(quote);
  return {ids:rows.length,reached:rows.filter(x=>x.quoted.length).length,
    quotedRanks:rows.reduce((n,x)=>n+x.quoted.length,0),rows};
}
module.exports={report,fixture,ids,quote};
if(require.main===module)console.log(JSON.stringify(report(),null,2));
