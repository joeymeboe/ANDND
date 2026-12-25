'use strict';
// Field-only alternate payments for the same named spells. No saved game.
const assert=require('node:assert/strict');
const {setup}=require('../spell-world/cast.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {control}=require('../dm-spell-access.cjs');
const {restore}=require('../../campaign/dm-spell-funding.cjs');
const Ledger=require('../../campaign/spell-ledger.cjs');
const Field=require('../../campaign/spell-world/field.cjs');
const {measured}=require('../../campaign/spell-build/integration/overnight-world.cjs');
const {focused}=require('../../campaign/spell-build/integration/overnight-world-focused.cjs');
const {create,funded}=require('../../campaign/spell-build/integration/overnight-access.cjs');
const {state,geometry:g}=setup('field','hero');
const h=control('hero'),{spellItems,spellAwards,awardsActive}=h;
Object.assign(state,{spellItems,spellAwards,awardsActive,
  places:{field:{authorized:true,cells:g.observers.hero.cells}}});
for(const u of Object.values(state.units))u.place=g.id;
for(const k of ['hero','ally'])state.casters[k]={...restore(library,h,k),
  components:{armorProficient:true,freeHands:1,canSpeak:true,focusTypes:[],
    items:[{type:'components',id:'pouch',owner:k,quantity:1}]}};
state.units.ally.conditions=[{id:'private-condition',kind:'poisoned'}];
state.effects=[{caster:'hero',target:'ally',instance:1,concentration:true,spell:'guidance',start:0,until:60}];
const s=Field.attach(Ledger.attach(library,state,h),{
  clock:0,revision:1,actor:'hero',world:{},members:{hero:{status:'alive',place:g.id}},sheets:{hero:{hp:10}}});
const eligibleIds=g.permitted.hero=['bless','detect-magic','lesser-restoration'];
const target={id:'ally',label:'Companion'};
const policies=[...measured(library,eligibleIds.slice(0,2),()=>[target]),
  ...focused(library,['lesser-restoration'],()=>[{...target,condition:'private-condition'}])];
const geometryFor=()=>g;
const api=create({library,geometryFor,...funded(library,geometryFor,policies),
  features:{'item-recovery':'Staff','award-recovery':'Charm','item-detect':'Wand',
    'feat-tce-fey-touched':'Fey Touched'}});
const rows=api.preview(s,'hero'),select=id=>rows.filter(r=>r.id===id);
assert.deepEqual(select('detect-magic').map(r=>r.mode).sort(),['ritual','slot','use']);
assert.match(rows.find(r=>r.mode==='ritual').cost,/Ritual · No slot · 10m 6s/);
assert.match(rows.find(r=>r.cost.startsWith('Wand')).cost,/1 charge · 1 left/);
assert.equal(select('bless').length,3);
assert.equal(new Set(rows.map(r=>r.key)).size,8);
assert.deepEqual(select('lesser-restoration').map(r=>r.cost.split(' · ')[1]).sort(),['Charm','Staff']);
assert(rows.every(r=>r.concentration===(r.id!=='lesser-restoration')));
assert(!/private-condition|item-detect|binding|serial/.test(JSON.stringify(rows)));
const revoked=structuredClone(s);
revoked.spellItems.find(r=>r.instance==='detect').holder='ally';
assert.deepEqual(api.preview(revoked,'hero').filter(r=>r.id==='detect-magic').map(r=>r.mode).sort(),['ritual','slot']);
assert.throws(()=>api.resolve(revoked,'hero',rows.find(r=>r.cost.startsWith('Wand')).key));
console.log('N3 field routes passed: '+rows.length+' offers including ritual, feat, wand, staff and award');
