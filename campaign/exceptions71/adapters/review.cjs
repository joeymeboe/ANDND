'use strict';
const {interpret} = require('../../interpretation68/index.cjs');
const {source, sheet, review} = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const result = interpret(source, {sheet, review});
const accepted = !!(review.approve === true && result.revision === review.revision &&
  result.loadable && result.pack && !result.stale && !result.faults.length);
console.log(JSON.stringify({
  revision: result.revision, accepted, stale: result.stale,
  packRevision: accepted ? result.pack.revision : null, emitted: !!result.pack
}));
