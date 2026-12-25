'use strict';

// Standalone sample. Never imported by the approved catalog.
const {createHash}=require('node:crypto');
const bytes=require('node:fs').readFileSync(require.resolve('./example.json'));
const digest=createHash('sha256').update(bytes).digest('hex');
const source={edition:'2014',locator:'campaign/character-build/classes/example.json',digest};
const row={...JSON.parse(bytes),source};
const context={actor:'hero',seat:'hero',cls:'fighter',level:3,pin:row.revision,
  approved:[digest],acquisition:'example-level-3',spent:[]};
module.exports={row,context,picks:{}};
