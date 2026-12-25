'use strict';
const {extraCards,extraSurges}=require('./n54-events.cjs');
const {cards,surges}=require('../character-build/mystic/expansion/tables.cjs');
const {strict:assert}=require('node:assert');
const priorCards=['moon','sun','oracle','scroll','slayer','wanderer','warden','warrior'].map(k=>'exp-card-'+k);
const priorSurges=[5,35,40,47];
const gap={
  'exp-card-exile':'Nested Darkness placement, duration and ranged denial',
  'exp-card-reaper':'Duration and undead attack restrictions',
  'exp-card-thief':'Nested Invisibility ownership and early breaks',
  'exp-card-witch':'Nested laughter save, ongoing checks and end conditions'
};
function reason(n){
  if(n===1)return 'Forced secondary surge exclusion, schedule and probability ruling';
  if([3,19,20,41].includes(n))return 'Unspecified status, lighting, cloud duration or doom trigger';
  if([18,24].includes(n))return 'Random branch policy and repeated trigger timing';
  if(n===21)return 'Hostile creature statistics, spawn, independent initiative and dismissal';
  if([23,34,43,44].includes(n))return 'Position swaps, terrain or forced movement and full area geometry';
  if([27,38].includes(n))return 'Nested cast and time interruption';
  return 'Dependent power grants, valid targets, timing and cleanup';
}
function row(r,prior,now){
  const key=r.roll??r.id;
  assert(!(prior.includes(key)&&now.includes(key)));
  const batch=prior.includes(key)?'N17G':now.includes(key)?'N54':null;
  const entry={id:r.id,name:r.name,...(r.roll?{roll:r.roll}:{}),status:batch?'bounded':'held',batch};
  if(!batch){entry.gap=r.roll?reason(r.roll):gap[r.id];assert(entry.gap)}
  return entry;
}
const inventory={cards:cards.map(c=>row(c,priorCards,extraCards)),surges:surges.map(r=>row(r,priorSurges,extraSurges))};
for(const [list,n] of [[inventory.cards,20],[inventory.surges,50]]){
  assert.equal(new Set(list.map(r=>r.id)).size,n);assert.equal(list.length,n);
}
if(require.main===module)process.stdout.write(JSON.stringify(inventory,null,2)+'\n');
module.exports=inventory;
