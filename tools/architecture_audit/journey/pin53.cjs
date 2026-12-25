'use strict';
// Explicit review of named inputs only. The original reader ledger stays immutable.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../..'),file=path.join(root,'campaign/offline/runtime/reader53.json');
const base=require('../../../campaign/offline/runtime/reader41.json');
const pins=fs.existsSync(file)?require(file):{};
const sha=text=>require('node:crypto').createHash('sha256').update(text).digest('hex');
for(const id of process.argv.slice(2)){
 assert(/^(?:campaign|game)\/[\w/-]+\.(?:js|cjs|json)$/.test(id));
 assert(!id.split('/').includes('private')&&(Object.hasOwn(pins,id)||['campaign/game-runtime.cjs','game/creator-combat43.js','game/spell-data.js','campaign/session-powers43.cjs','campaign/field-effects.cjs','campaign/field-casting.cjs','campaign/mystic10/powers-room.cjs','campaign/session-images43.cjs','campaign/dm-house-board43.cjs','game/house-choices43.js','campaign/session-room-attacks.cjs','campaign/spell-build/integration/overnight-exchange-more.cjs','game/creator-casting43.js','game/tactics.js','campaign/unified-route.cjs','campaign/creature-sight.cjs','campaign/session-rest43.cjs','campaign/dm-house-battle43.cjs','campaign/encounter-turns.cjs','campaign/shared-world/components.cjs','campaign/unified-combat.cjs','game/expedition65/scene.js','campaign/shared-world/mine.cjs','campaign/shared-world/mine-data.json'].includes(id)),'New inputs require separate review');
 const name=path.join(root,id);
 assert.equal(fs.realpathSync(name),name);
 let text=fs.readFileSync(name,'utf8');
 if(id==='campaign/session-desktop40.cjs'){
  const limit=text.indexOf('// The Android document bridge');
  assert(limit>0);text=text.slice(0,limit);
 }
 assert(!base[id]||typeof base[id]==='string');
 const digest=sha(text);
 assert.notEqual(digest,base[id]);
 pins[id]={before:base[id]||null,sha256:digest};
}
if(process.argv.length>2)fs.writeFileSync(file,JSON.stringify(Object.fromEntries(Object.entries(pins).sort()),null,2)+'\n');
else{
 const read=require('../../../campaign/offline/runtime/bundle.cjs').reviewedSource;
 const ids=[...new Set([...Object.keys(base),...Object.keys(pins)])];
 const dirty=ids.filter(id=>{try{read(id);return false}catch{return true}});
 console.log(JSON.stringify({checked:ids.length,dirty}));
 if(dirty.length)process.exitCode=1;
}
