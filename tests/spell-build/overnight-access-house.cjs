'use strict';
// Join the current view of a real creator party, with no journal or rolls.
const assert=require('node:assert/strict');
const {library}=require('../spell-engine/pilot.cjs');
const {setup}=require('../spell-world/cast.cjs');
const {Characters:C}=require('../../campaign/game-runtime.cjs'),K=C.creator2;
const House=require('../../campaign/dm-house-events43.cjs');
const {fromSheet}=require('../../campaign/spell-access.cjs');
const {options}=require('../../campaign/spell-options.cjs');
const Field=require('../../campaign/spell-world/field.cjs');
const {admit,measured}=require('../../campaign/spell-build/admission.cjs');
const World=require('../../campaign/spell-build/integration/overnight-world.cjs');
const {join}=require('../../campaign/spell-build/integration/overnight-access.cjs');
const {local}=require('../../campaign/spell-build/integration/overnight-access-outcomes.cjs');
const partyBuild=K.party(K.defaults('cleric'),{...K.defaults('wizard'),name:'Echo'});
const play='c'.repeat(32),h=House.start({inventory:{entry:'field'}},{partyBuild,play,seed:9});
h.actor='hero';
const {state,geometry:g}=setup('field',h.actor);
for(const k of ['hero','ally']){
  const a=h.sheets[k];
  const items=a.inventory.filter(i=>['book','amulet'].includes(i.type)).map(({owner,id,type,quantity})=>
    ({owner,id,type,quantity,held:type==='amulet'}));
  state.casters[k]={...fromSheet(library,C,a),components:{armorProficient:true,canSpeak:true,
    freeHands:1,focusTypes:k==='hero'?['amulet']:[],items}};
  Object.assign(state.units[k],{hp:a.hp,maxHp:C.profile(a).maxHp,place:g.id});
}
state.units.guardian.place=g.id;
state.places={[g.id]:{authorized:true,cells:g.observers.hero.cells}};
const s=Field.attach(state,h);
const geometryFor=()=>g;
const eligible=['cure-wounds','healing-word','guidance'];
g.permitted.hero=[...eligible,'detect-magic'];
const target=()=>[{id:'hero',label:'Self'}];
const policies=[...measured(library,eligible,target),...World.measured(library,['detect-magic'],target)];
const o={library,geometryFor,spellPages:true,houseProjection:{view:(s,v)=>v},
  ...admit(library,geometryFor,policies),transition:()=>assert.fail('no command'),
  transitions:()=>Array.from({length:12},(_,i)=>({label:'Other '+i,key:'t'+i}))};
const before=structuredClone(s);
const project=join({play,options:o}).options.houseProjection.view;
const reader=Field.reader({...o,...options(o)});
function view(page){
  const {actions,stamp}=reader.menu({state:s,revision:5,page},play);
  return {revision:5,actor:'hero',stamp,actions,pending:false};
}
const v=view(0),out=project(s,v);
assert.deepEqual(out.actions,v.actions);
assert(out.previews?.some(r=>r.id==='cure-wounds'&&r.cost.includes('Slot 1')));
assert(out.previews.every(r=>v.actions.some(a=>a.id===r.button&&a.verb==='ability'&&a.label===r.label)));
assert(!/binding|decision|provider|profile|targets|approval/.test(JSON.stringify(out.previews)));
for(const change of [{actor:'ally'},{revision:6},{stamp:'bad'},{pending:true},{actions:v.actions.slice(1)}])
  assert(!project(s,{...v,...change}).previews);
assert(!project({...s,spellPage:1},view(1)).previews);
const stale=structuredClone(s);
stale.fieldHost.sheets.hero.slots[0]--;
assert(!project(stale,v).previews);
assert.deepEqual(s,before);
// Numeric rule examples for the local attack packets that lack hit/save
// descriptors. These do not assert a host subject, price or playable cast.
function outcome(id,rank,n,level=1){
  const a={id,rank,mode:rank?'slot':'cantrip',provider:'class'};
  return local({characterLevel:level,grants:[{...a,attack:5}]},
    {...a,targets:Array(n).fill('guardian')},{local:true},()=>null);
}
assert.match(outcome('guiding-bolt',3,1),/6d6 radiant .*avg 21/);
assert.match(outcome('eldritch-blast',0,3,11),/^3 beams, each 1d10 force/);
assert.match(outcome('inflict-wounds',2,1),/^4d10 necrotic/);
assert.match(outcome('magic-missile',1,3),/^3 darts .*avg 3.5/);
assert.equal(outcome('magic-missile',1,2),null);
console.log('N3 House view join passed:',out.previews.map(r=>r.id+'@'+r.mode).join(', '));
