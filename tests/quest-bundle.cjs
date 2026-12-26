// Test the shipped document, including code that may not have a visible launcher.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
// Run every assertion twice in a release. Catch retired entry points before
// approving a candidate and still inspect the actual document during packaging.
const preview=process.argv[2]==='--candidate';
if(preview)assert.equal(process.env.ANDND_AUDIT_53,'1','Diagnostic assembly only');
const html=preview ? require('../campaign/offline/release/candidate.cjs').assemble().html
  : fs.readFileSync('ANDND-Play.html','utf8');
// Only the read-only build checker may reference the Android document
// picker. Keep the storage, restore and export surfaces out of the app.
const review=fs.readFileSync('game/build-imports.js','utf8').trim();
assert(html.includes(review),'Missing the reviewed build comparison module');
assert(!html.replace(review,'').includes('AreaDisk'),'Unexpected legacy storage entry');
for(const entry of ["typeof globalThis.AreaDisk?.pick==='function'","globalThis.AreaDisk.pick(id)"])
  assert(review.includes(entry),'Missing build file picker operation');
assert(!review.replace("typeof globalThis.AreaDisk?.pick==='function'",'').replace("globalThis.AreaDisk.pick(id)",'').includes('AreaDisk'),'Only the file picker is allowed');
for(const term of [
 'window.Layout','window.Travel','const Trials','const Lantern','Classic sparring',
 'Spell practice','Lantern trials','Hex practice','Wolf practice','andnd.lantern.v1',
 'andnd.spell-practice.v1','briarwick.hud.v1','data-trials','Practice cast','beginBattle(',
 'Edit controls','data-layout=','id="stick"','Bell Lane','Beacon Watch','The Floodgate',
 'Mill Yard','areaCampaign','areaImport','areaLane','Adventure shelf',
 'const BellQuest','const BellSave','const WolfDuel','const AreaUI','const AreaPlay',
 'const AreaStore','const AreaDM','const SquareUI','const Square=','const StreetParty',
 'const Joystick','const Interiors','const ExploreUI','const TacticsUI','const CharacterUI',
 'const Board3D','const LockhouseMap','SquareDemo','FerryData','LockhouseStory','sceneMeta',
 'worldGeometry(','id="world"','id="allyMarker"','BellDisk','andnd.area.v1',
 'andnd.bell.v1','Ask DM','beginQuest','questYard','pickFighter','loadBuildDraft',
 'draftControls(','function saveDraft(','function approval(','outside-client','__APP_VERSION__'
])assert(!html.includes(term),'Unexpected legacy entry in app: '+term);
// The active character picker says "Choose an adventurer."
assert.doesNotMatch(html,/Choose an adventure\b/,'Unexpected legacy adventure menu');
for(const term of [
 'const CampaignApp=','function CampaignUI(','function CampaignCreator(','const Characters',
 'const ContextMap','RoomView','andnd.campaign.bookmarks.1','andnd.player.build.bell.1',
 'DMFolder','campaign-ready','campaign-pair','Restore desktop bookmark','Resume campaign',
 'New campaign','Journal & belongings','Save and leave','areaUpdate',
 'andnd://updates','window.briarBack','id="areaRoot"'
])assert(html.includes(term),'Missing active feature: '+term);
// Only the font contains bundled bytes. The other two references are
// runtime format markers. Neither a player portrait nor a map may ship.
assert.deepEqual(html.match(/data:[^;,\s]+;base64,/g),[
 'data:font/ttf;base64,','data:image/jpeg;base64,','data:image/png;base64,'
]);
assert(html.includes("img.src='data:image/jpeg;base64,'+data;"));
assert(html.includes("v.image.startsWith('data:image/png;base64,iVBORw0KGgo')"));
assert(!/<(?:script|img|iframe)\b[^>]*\bsrc\s*=/i.test(html));
console.log('PASS selected bundle markers, storage references and retired-name checks. Gameplay ownership remains unverified.');
