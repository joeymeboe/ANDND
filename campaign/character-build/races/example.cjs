'use strict';
// Synthetic inherited trait. Never included in either inventory or compile().
const {createHash}=require('node:crypto');
const bytes=require('node:fs').readFileSync(require.resolve('./example.json'));
const digest=createHash('sha256').update(bytes).digest('hex');
const source={edition:'2014',locator:'campaign/character-build/races/example.json',digest};
const row={...JSON.parse(bytes),source};
const context={actor:'hero',seat:'hero',level:1,pin:row.revision,approved:[digest],
  acquisition:'sample-origin',spent:[],lineage:{race:'Elf',subrace:'Wood',actor:'hero',verified:true,since:1}};
module.exports={row,context,picks:{}};
