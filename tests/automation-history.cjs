'use strict';
// #7.3.3 early warning for handwritten history adapters. No play data or live reader.
// Suffix replay must strip every recorded-only field, including spatial handled
// separately by the canonical reader. A changed source shape demands explicit review.
const fs=require('node:fs'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(require.resolve('../campaign/'+name+'.cjs'),'utf8');
const reader=read('dm-house43'),worker=read('offline/runtime/entry'),host=read('offline/sync/desktop');

function fields(source,expr){
 const matches=[...source.matchAll(expr)];
 assert.equal(matches.length,1,'Replay schema no longer has a unique binding');
 const names=matches[0][1].split(',').map(k=>k.trim());
 assert(names.every(k=>/^[A-Za-z_$][\w$]*$/.test(k))&&new Set(names).size===names.length);
 return names;
}
function check(canonical,phone,desktop){
 const history=fields(canonical,/\bconst\s*\{([^{}]+?),\s*\.\.\.cmd\s*\}\s*=\s*entry\b/g);
 const separate=fields(canonical,/\bconst\s*\{([^{}]+?),\s*\.\.\.intent\s*\}\s*=\s*cmd\b/g);
 assert.deepEqual(separate,['spatial']);
 const expected=history.concat(separate).sort();
 assert.deepEqual(fields(phone,/\bconst\s*\{([^{}]+?),\s*\.\.\.intent\s*\}\s*=\s*cmd\b/g).sort(),expected,'Worker history field drift');
 assert.deepEqual(fields(desktop,/\bconst\s*\{([^{}]+?),\s*\.\.\.cmd\s*\}\s*of\s*p\.history\.slice\(/g).sort(),expected,'Desktop history field drift');
 return expected;
}
const names=check(reader,worker,host);
assert(names.includes('returnTogether'));
assert.throws(()=>check(reader,worker.replace('returnTogether,...intent','...intent'),host),/Worker history field drift/);
assert.throws(()=>check(reader,worker,host.replace('returnTogether,...cmd','unreviewed,returnTogether,...cmd')),/Desktop history field drift/);
console.log('PASS recorded-only fields agree in both adapters, omitted and extra cases detected.',names.join(', '));
