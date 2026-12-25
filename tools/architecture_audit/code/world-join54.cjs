'use strict';
// Verify the enrolled test itself is current. The provisional overlay is historical only.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const id='tests/overnight-world-join.cjs',report=require('../../../private/architecture-audit/5.4/code/incremental.json')[id];
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
assert(report.status==='passed'&&report.source===hash(id)&&report.proof===hash(report.proofFile));
const proof=JSON.parse(fs.readFileSync(report.proofFile));
assert(proof.verified);assert.deepEqual(proof.command,['node',id]);
