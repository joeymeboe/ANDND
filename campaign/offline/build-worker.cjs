// Only audited rules and a fixed data verifier ship in the signed APK.
// The pack itself is installed through the enrolled desktop connection.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const previous='30f4c340753979a91eff265cd1f4e5aa16549cce0240a236e91ed6080478dce2';
// The original worker signed state and historical links only. Admit that
// issuer only on the reviewed target, never on an arbitrary later reader.
// To renew after a review, compare the assembled runtime to the pinned APK
// (tests/loading-checkpoints.cjs). Check reducer, history, effects and roll
// semantics. Only then record policy(graph).build here and run the upgrade.
// 0.169 includes the V2 ledger and dice. Only the phone envelope and
// its private accessors changed in the reviewed runtime.
const v2='b7fd443a9b7cd67925bbcf85a9fc69da605db5fdab2f3b372cd66852261c4ae2';
const target='1804cc7e526d72243c98722973634f42ef1d34717d526cf9a85724c41c015256';
const bundle=require('./runtime/bundle.cjs');
// These reviewed factories draw already-admitted observations. None supplies
// authoritative state, decisions or persistence. Do not generalize by path.
const display=new Set([
 'campaign/terrain53.cjs','game/world72-geometry.js','game/world72-scenery.js',
 'campaign/room-art31.cjs','campaign/room-preview31.cjs','campaign/room-surface43.cjs',
 'campaign/room-orbit.cjs','campaign/room-orbit-furnished.cjs',
 'campaign/room-build/render/indexed-png.cjs',
 ...['index','surfaces','lighting','joinery','earth','masonry'].map(name=>'campaign/room-build/render/shell/'+name+'.cjs')
]);
function policy(graph){
 // Keep every dependency of the reducer, ledger, receipts, pack and journal
 // even if a later version starts importing an old presentation module.
 const reachable=new Set(),sources=new Map(graph.sources);
 function visit(id){
   if(reachable.has(id))return;
   reachable.add(id);
   for(const child of Object.values(graph.imports[id]||{}))visit(child);
 }
 for(const name of ['dm-house43','session-effects43','roll-public','game-runtime','combat-feedback',
     'offline/pack/worker','offline/pack/read','offline/sync/phone','offline/sync/engine']){
   const root='campaign/'+name+'.cjs';
   if(!sources.has(root))return {build:hash('andnd.load.strict\n'+bundle.assemble(graph)),legacy:null};
   visit(root);
 }
 for(const id of display)if(sources.has(id)&&!reachable.has(id))sources.set(id,'/* presentation */');
 // Retain factory names and order, imports, adapters, entry, shims and rules.
 const build=hash('andnd.load.v2\n'+bundle.assemble({...graph,sources}));
 return {build,legacy:build===target?previous:null,v2:build===target?v2:null};
}
function build(){
 require('../../tools/architecture_audit/guidance/gate.cjs').requireGate('worker');
 const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
 const graph=bundle.graph(),runtime=bundle.assemble(graph);
 const stamp=hash(runtime),compatibility=policy(graph);
 // Android allows only this signed worker URL. The clipping worker has
 // no reader, persistence or transport and sees only the approved mesh.
 const source=[read('../../game/room-mesh.js'),'if(globalThis.name!=="andnd-room-clips-1"){',
   runtime,'const loadingBuild='+JSON.stringify(stamp),read('loading.js').replace('/*build policy*/null',JSON.stringify(compatibility)),
   read('pack/install.js'),read('../../game/room-travel.js'),require('../../game/route-tree-source.cjs')(),read('../../game/waypoint-tree.js'),
   read('sync/snapshot-worker.js'),read('worker.js'),'}'].join('\n;\n');
 new Function(source);
 return source;
}
if(require.main===module)throw Error('Worker output is held for independent acceptance.');
module.exports={build,policy};
