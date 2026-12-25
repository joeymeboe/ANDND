'use strict';
// Build-time comparison only. Neither the compiler nor its catalogue is
// the oracle for a spell's identity, level or earlier play evidence.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');

const inventory='246f88b2ec5cb2ed9d17a4298b8a89a9d48bcd343997d4c31893f48e60ae105d';
const coverage='a2cc6d02a405ce4880c2c6207ec361515c20fac7291166fed62172e83cea7a8c';
const edition='6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f';
const levels=[46,79,88,75,53,62,48,28];
const routes=()=>({template:0,custom:0,native:0,held:0});
const statuses=()=>({absent:0,'book-only':0,unverified:0,partial:0,proven:0});
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const compare=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;

function requirePin(ok,where){
  if(!ok)throw Error('Invalid pinned spell evidence at '+where);
}
function read(path,digest){
  const bytes=readFileSync(join(__dirname,'../../evidence/production/spells',path));
  requirePin(createHash('sha256').update(bytes).digest('hex')===digest,path);
  const doc=JSON.parse(bytes);
  requirePin(doc.edition===edition,path);
  return doc;
}

function baseline(){
  const path='1.8/r8/worklist.json',book=read(path,inventory);
  const prior=read('6/r59/coverage.json',coverage);
  requirePin(book.revision===8&&prior.revision===59&&prior.pins[path]===inventory,'revision');
  const expected=new Map(),counts=levels.map(()=>0);
  for(const {id,level} of book.spells){
    requirePin(!expected.has(id)&&Number.isInteger(level)&&level>=0&&level<levels.length,id);
    expected.set(id,level);
    counts[level]++;
  }
  requirePin(expected.size===479&&counts.every((n,i)=>n===levels[i]),'inventory totals');
  const status=statuses();
  for(const row of prior.rows){
    requirePin(expected.get(row.id)===row.level&&Object.hasOwn(status,row.status)&&
      row.qualified===false,row.id);
    expected.delete(row.id);
  }
  requirePin(!expected.size&&prior.qualified===0,'historical coverage');
  return prior.rows.sort(compare);
}

// Deliberately report all join failures together. Only the involved row
// indices and IDs belong in diagnostics, never a handler or a world packet.
function audit(records){
  if(!Array.isArray(records))throw TypeError('Expected an array of spell records.');
  const rows=baseline(),expected=new Map(rows.map(r=>[r.id,r.level]));
  const seen=new Set(),duplicates=new Set(),unknown=new Set(),matched=new Map();
  const wrongLevels=[],invalidRows=[];
  const byRoute=routes(),byLevel=levels.map((_,level)=>({level,total:0,byRoute:routes(),
    withWorldNeeds:0,prior:statuses()}));
  for(const [i,row] of records.entries()){
    if(!plain(row)||!Object.hasOwn(row,'id')||typeof row.id!=='string'||!row.id){
      invalidRows.push(i);
      continue;
    }
    const {id,level,route,world}=row;
    if(seen.has(id))duplicates.add(id);
    seen.add(id);
    if(!expected.has(id))unknown.add(id);
    else if(level!==expected.get(id))wrongLevels.push({id,expected:expected.get(id),index:i});
    if(!Object.hasOwn(row,'level')||!Object.hasOwn(row,'route')||typeof route!=='string'||
      !Object.hasOwn(byRoute,route)||!Object.hasOwn(row,'world')||!plain(world)||
      !Object.hasOwn(world,'needs')||!Array.isArray(world.needs)){
      invalidRows.push(i);
      continue;
    }
    matched.set(id,row);
  }
  const missingIds=rows.filter(r=>!seen.has(r.id)).map(r=>r.id);
  if(duplicates.size||unknown.size||wrongLevels.length||invalidRows.length||missingIds.length){
    const details={missingIds,duplicateIds:[...duplicates].sort(),unknownIds:[...unknown].sort(),
      wrongLevels,invalidRows};
    const summary=Object.entries(details).filter(([,v])=>v.length).map(([k,v])=>k+'='+v.length);
    const error=Error('Spell catalog join failed ('+summary.join(', ')+').');
    error.code='SPELL_CATALOG_JOIN';
    error.details=details;
    throw error;
  }

  const heldIds=[],evidence={revision:59,sha256:coverage,byStatus:statuses(),
    byRoute:Object.fromEntries(Object.keys(byRoute).map(k=>[k,statuses()])),
    partialIds:[],missingIds:[],qualified:0};
  for(const {id,level,status} of rows){
    const {route,world}=matched.get(id),group=byLevel[level];
    byRoute[route]++;
    group.total++;
    group.byRoute[route]++;
    if(world.needs.length)group.withWorldNeeds++;
    if(route==='held')heldIds.push(id);
    // A held route can have a historical example. A compiled route can
    // have none. Never infer a new result from the choice of implementation.
    evidence.byStatus[status]++;
    evidence.byRoute[route][status]++;
    group.prior[status]++;
    if(status==='partial')evidence.partialIds.push(id);
    else if(status!=='proven')evidence.missingIds.push(id);
  }
  return {edition,inventory,total:rows.length,byRoute,byLevel,missingIds,heldIds,evidence};
}
module.exports=Object.freeze({audit});
