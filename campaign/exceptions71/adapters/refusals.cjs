'use strict';
// Exercise the real loader and compiler against disposable public fixtures only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {catalog} = require('../../catalog66/index.cjs');
const {compile} = require('../../compiler64/index.cjs');
const pack = require('../../compiler64/control.json');
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

const manifest = {version:1, id:'lantern', reader:'arbitrary', summary:'Control.', credits:'Original.'};
fs.mkdirSync('lantern');
fs.writeFileSync('lantern/manifest.json', JSON.stringify(manifest));
fs.writeFileSync('lantern/pack.json', JSON.stringify(pack));
assert.throws(() => catalog('.'), /lantern .*unsupported reader/);
const {sources, revision, ...draft} = require('../../../tests/fixtures/gameplay67/reed.json');
const build = () => compile(JSON.stringify(draft, null, 2));
build();
draft.gameplay.actions[0].actor = 'ghost';
assert.throws(build, e => e.holds?.[0].path === 'notes:2' && /unknown actor/.test(e.holds[0].reason));
console.log(JSON.stringify([sha([manifest, pack]), sha(draft)]));
