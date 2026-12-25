'use strict';
// Standalone template. This source has no entry in the approved library.
const {digest}=require('../../rules-expansion/record.cjs');
const bytes=require('node:fs').readFileSync(require.resolve('./example.json'));
const source={edition:'2014',locator:'campaign/character-build/feats/example.json',digest:digest(bytes)};
const row={...JSON.parse(bytes),source};
const context={actor:'ally',seat:'ally',level:4,pin:row.revision,approved:[source.digest],
  acquisition:'ally-study',spent:[],switches:{feats:true},owned:[],scores:{wis:13,int:19},
  award:{actor:'ally',level:4,id:'ally-study',kind:'feat',verified:true}};
module.exports={row,context,picks:{increase:['int']}};
