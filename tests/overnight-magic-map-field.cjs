'use strict';
// Native MagicSession projection with synthetic committed receipts in both
// seat orders. No resolver, save, target discovery, payment or game commands.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../evidence/production/spells/overnight/map-host');
const modes=fs.readFileSync(path.join(dir,'modes.ndjson'),'utf8').trim().split('\n').map(JSON.parse);
const {peer,personal:party}=require('./overnight-magic-map-fixtures.cjs');
const map=require('../campaign/magic-map.cjs');
const {personal}=require('../campaign/magic-map-personal.cjs');
const session=require('../campaign/magic-session.cjs');
function sample(r,k,target){
  const {v,state,before,dm,rows}=party(k,target);
  delete state.play.buffs;delete v.magic;
  const id=r.id==='goodberry'&&r.mode==='field/consume'?'eat-berry':r.id;
  const key={id,target},row=rows[0];
  if(target===k)row.audience=[k];
  row.cause='personal.'+id;
  row.data.id=id;
  before.pending.key=key;
  if(r.mode==='field/magic'){before.pending={op:'illuminate',key:'magic'};row.cause='light'}
  if(r.mode==='field/end')key.tint='end';
  if(r.mode==='field/inspect')key.method='inspect';
  if(id==='message')key.signal='agree';
  if(id==='mage-hand')row.cause='action.object';
  if(r.mode==='room/measured'){
    v.encounter=true;
    before.pending={op:'battle',key:{action:id}};
    row.cause='turn';
    rows.push({...row,cause:'attack',line:'Impact.'});
  }
  const ordinary=structuredClone({v,state,before,rows});
  v.magic=session.project(v,state.play,before,rows);
  assert.equal(session.project(v,state.play,before,rows.map(x=>({...x,audience:[]}))),null);
  const receipts=personal(v,state,before,dm);
  const {magicMap,magic,...base}=map.attach(v,peer,undefined,receipts);
  assert.deepEqual({v:base,state,before,rows},ordinary);
  assert.deepEqual(magic,v.magic);
  const result=magicMap?'mapped':magic?'compact':'silent';
  assert.equal(result,r.decision,r.id+' '+r.mode+' '+k+' '+target);
  if(magicMap){
    assert.deepEqual(magicMap.items.map(x=>x.actor),target==='both'?[0,1]:[target===k?0:1]);
    assert.equal(magic.events[0].kind,r.kind);
    assert.equal(magic.events[0].material,r.material);
  }
  return result;
}
const diff=[];
for(const r of modes){
  if(r.group!=='reader'||r.decision==='held'||!(r.mode.startsWith('field/')||r.mode==='room/measured'))continue;
  const record={id:r.id,mode:r.mode,source:r.source};
  for(const k of ['hero','ally']){
    const other=k==='hero'?'ally':'hero';
    const targets=r.mode==='field/both'?['both']:r.mode==='field/recipient'?[k,other]:[k];
    record[k]=targets.map(t=>sample(r,k,t));
  }
  assert.deepEqual(record.hero,record.ally);
  diff.push(record);
}
const results=diff.flatMap(r=>r.hero);
const totals={modes:diff.length,perViewer:results.length,unchanged:results.length*2,
  ...Object.fromEntries(['mapped','silent','compact'].map(d=>[d,results.filter(x=>x===d).length]))};
if(process.argv[2]==='--receipt')
  fs.writeFileSync(path.join(dir,'field.json'),JSON.stringify({totals,diff},null,2)+'\n');
console.log(totals);
