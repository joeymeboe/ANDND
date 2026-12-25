// Reconcile independent release, upgrade and local source evidence without
// launching another journey, contacting a device or touching a saved game.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const sha=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
const log=file=>read('evidence/production/'+file+'.log');
const [apk,html]=require('./production-dm-releases.cjs')['0.27'];
const signed=require('./pinned-android-html.cjs')('0.27'),sections=signed.split('\n;\n');
const parts=sections.map(sha);
for(const file of ['31/signed27','31/primary27','31/recovery27','08/upgrade27','08/mailbox27']){
  const contents=log(file);
  assert(contents.includes('PASS')&&contents.includes(apk)&&contents.includes(html),file);
}
const delivery=log('31/delivery27');
assert(delivery.includes('VERIFIED ANDND-0.27.apk')&&delivery.includes(apk));
const rows=[...log('02/isolated-source').matchAll(/^SHA-256 (game\/[-a-z]+\.js) (\w+)$/gm)];
assert.equal(rows.length,16);
for(const [,name,sum] of rows){
  if(parts.includes(sum))continue;
  const body=read(name);
  assert(sha(body)===sum&&signed.includes(body),name);
}
for(const file of ['10/reader-source-adapter','10/reader27-candidate']){
  for(const name of ['game/area-play.js','game/area-store.js']){
    const pin=rows.find(row=>row[1]===name)[2];
    assert(log(file).includes('SHA-256 '+name+' '+pin));
  }
}
const ui=log('10/furnished-ui');
for(const [idx,name] of [[37,'dm-tactics'],[38,'dm-tactics-ui']]){
  const text=read('game/'+name+'.js');
  assert(ui.includes(name+' '+sha(text)));
  assert.notEqual(sha(text),parts[idx]);
  sections[idx]=text;
}
const patched=sections.join('\n;\n');
assert(ui.includes('PASS isolated HTML '+sha(patched)));
assert(log('10/actions-furnished').includes('SHA-256 game/dm-tactics.js '+sha(sections[37])));
assert(!signed.includes(sections[37]));
console.log('PASS signed 0.27 APK',apk,'HTML',html);
console.log('PASS signature record, delivery checksum, both game journeys, upgrade and offline link fixture agree. 16 matching controller inputs include the two writer files tested in isolation.');
console.log('PASS two substituted DM scripts reproduce the separate browser test digest',sha(patched));
console.log('The signed game predates the doorway correction. The writer proposal was exercised separately and remains outside the working DM patch.');
