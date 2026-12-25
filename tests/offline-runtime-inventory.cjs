'use strict';
// Offline review only. Check every desktop operation against its native
// entry point, and fail closed when a desktop dependency appears.
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict'),crypto=require('node:crypto');
const B=require('../campaign/offline/runtime/bundle.cjs'),root=path.join(__dirname,'..');
const read=id=>fs.readFileSync(path.join(root,id),'utf8'),hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const operations={
 hello:'fresh negotiation only, sync 2 and pinned generation before transfers',
 performance:'opt-in v1 numeric diagnostics only, retry after authenticated negotiation, yield to play and save sync',
 'house-read':'fresh authenticated download from last verified offset, activate whole verified pack only',
 sync:'fresh v2 get or next durable put, stop on disconnect, revocation or unresolved conflict',
 new:'durable local creation with one operation and reader seed, register on reconnect',
 choose:'durable authorized decision including movement, advancement or confirmed DM suggestion, exact receipt',
 rules:'durable local preference revision and matching stamp',
 resume:'fresh local read, ask for latest roll only with a matching operation receipt',
 'expedition-backup':'v1 durable backup and explicit peer-bound current or previous readback. No gameplay commands.',
 'content-index':'fresh lookup after reconnect',
 'content-read':'resume the eligible pinned download, refuse partial activation',
 'content-status':'fresh read of the current installation',
 'content-receipt':'persist set and index digest until a matching confirmation',
 update:'fresh native check against actual app and staged version only',
 'update-receipt':'persist and revalidate code, staged and installed digests before each receipt',
 'dm-review':'online explicit request only, no draft queue',
 'dm-send':'online explicit send only, never replay or retry automatically',
 'dm-status':'fresh status for existing operation and review only, discard stale answers',
 'dm-cancel':'durable cancellation of an existing operation only, supersedes status'
};
const native='android/src/io/joey/briarwick/',host=read('campaign/session-zero44.cjs');
const ops=new Set([...read(native+'ZeroLink.java').matchAll(/"([\w-]+)"\.equals\(op\)/g)].map(x=>x[1]));
for(const m of read(native+'UpdateStore.java').matchAll(/\.put\("op",receipt\?"([\w-]+)":"([\w-]+)"\)/g)){ops.add(m[1]);ops.add(m[2])}
const nativeLink=read(native+'ZeroLink.java');
A(!nativeLink.includes('"content-play"'));
const exchange=nativeLink.slice(nativeLink.indexOf('private String exchange('),nativeLink.indexOf('static SSLSocket connect('));
A.match(exchange,/if \(!\([\s\S]*?"expedition-backup"\.equals\(op\) && Integer\.valueOf\(1\)\.equals\(request\.opt\("v"\)\)[\s\S]*?throw new IOException\(\);\s*try \(SSLSocket tls = connect/);
A(exchange.includes('"performance".equals(op) && Integer.valueOf(1).equals(request.opt("v"))'));
A.deepEqual([...ops].sort(),Object.keys(operations).sort());
const handlers=host+read('campaign/ask-dm47.cjs')+read('campaign/content-packs/transfer.cjs');
for(const op of ops)A(handlers.includes("'"+op+"'"),op);
for(const id of ['campaign/ask-dm47.cjs','campaign/content-packs/transfer.cjs']){
 const list=JSON.parse(read(id).match(/const commands=(\[[^;]+\]);/)[1].replaceAll("'",'"'));
 for(const op of list)A(ops.has(op),op);
}
const g=B.graph(),src=B.assemble(g),nodes={
 'node:assert/strict':'boolean, equal and deepEqual on data',
 'node:async_hooks':'synchronous visual projection scope only',
 'node:crypto':'shared SHA-256 over UTF-8 and bytes, Web Crypto random seed',
 'node:util':'plain record equality and structured clone rejection of unsupported input',
 'node:zlib':'PNG CRC32 and stored DEFLATE blocks within local 8 MiB reply budget'
};
A.deepEqual([...g.nodes].sort(),Object.keys(nodes).sort());
const adapters={
 'campaign/session-journal40.cjs':'synchronous snapshot reader or injected store, no SQLite',
 'campaign/session-rule-preferences.cjs':'same atomic checkpoint prefs or injected preferences',
 'campaign/dm-house-sources43.cjs':'verified pack sources',
 'campaign/house-board-data.cjs':'data-only encounter map',
 'campaign/shared-world/data.cjs':'validated Village geography or exact prior-reader absence',
 'campaign/room-geometry43.cjs':'verified geometry',
 'campaign/room-fittings43.cjs':'verified fittings',
 'campaign/mapmaking/v2/release/catalog.cjs':'verified approved room lookup'
};
for(const r of Object.values(g.imports))for(const id of Object.values(r))
 A(g.sources.has(id)||Object.hasOwn(nodes,id)||Object.hasOwn(adapters,id)||g.omitted.has(id),id);
A(!/node:(?:fs|vm|path|sqlite|net|tls|child_process)|\bimportScripts\(|\beval\(|\bnew Function\(|\bfetch\(|\bprivate\//.test(src));
const files=[...new Set([...g.input,...g.sources.keys(),'campaign/offline/runtime/reader41.json','campaign/offline/runtime/reader53.json',...['bundle','entry','shims'].map(x=>'campaign/offline/runtime/'+x+'.cjs')])].sort();
const pins=Object.fromEntries(files.map(k=>[k,hash(k.includes('/offline/runtime/')?read(k):B.reviewedSource(k))]));
const inherited=Object.entries(require('../campaign/offline/runtime/reader41.json')).filter(([,v])=>v.edits).map(([id])=>id);
A.equal(inherited.length,8);
for(const id of inherited)A(g.sources.has(id));
const result={task:'42.1.1',reader:41,operations,nativeOps:ops.size,nodes,adapters,
 replacements:{'node:vm':'compile desktop rules at build time into static factories','node:fs':'four exact public spell tables, verified data-only pack for room assets',
 'node:path':'pre-resolved imports in approved game and campaign paths','node:sqlite':'worker string CAS with one snapshot and outbox','Buffer':'UTF-8, byte array, PNG, base64 and integer subset',
 'desktop transport':'omitted mailbox, DM snapshot, delivery, legacy readers and pairing'},
 integration:{'game/session-ui.js':'separate playability from connectivity for startup, bookmarks, movement, dice, speech, sound and rule controls',
 'game/zero-link44.js':'keep actual enrollment and network state for Ask, transfers and update checks',
 'android/src/io/joey/briarwick/MainActivity.java':'worker lifecycle, persistence barrier, reconnect and explicit disconnect belong to app owner'},
 modules:g.sources.size,inputs:files.length,inherited,unavailableLazyImports:g.omitted.size,sha256:hash(src),bytes:Buffer.byteLength(src),sourcePins:hash(JSON.stringify(pins)),files};
console.log(JSON.stringify(result,null,2));
