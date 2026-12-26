// Development assets only. This command has no release, installation or desktop path.
// Keep this ordering in sync with game/build.cjs and campaign/offline/build-worker.cjs.
// Only the assembly recipe lives here. Gameplay and reviewed reader inputs stay shared.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const game=name=>read('game/'+name);
const routeTree=require('../../game/route-tree-source.cjs');
const scripts=`
area spell-data dm-rules player-content characters creator-origins tarocchi-deck44
pugilist44 mastermind44 expanded-classes44 advancement44 creator-classes creator-gear
carry-weight racial-feat10 mystic-orders10 mystic10 creator-rules creator-martial43
creator-caster43 creator-spells43 creator-growth43 growth-ui house-choices43 party-ledger
dm-link perf-delivery walk-debug app-trace house-reports house-offline legacy-recovery
party73-sync zero-link44 content-packs/compat content-packs/install content-packs/panel
hero-assets hero-equipment hero-appearance local-portraits roll-prompt roll-dice room-hero room-mesh room-memory
room-distance room-orbit room-travel route-tree waypoint-tree dm-link-ui world72-geometry
minimap magic-materials magic-directed magic-area magic-burst magic-draw magic-map-wire
magic-map-render magic-player party73-effects optional-rules optional-rules-ui
build-imports build-import-source creator-ui speech-player scene-score scene-sound
object-hud object-session combat-tracker combat-markers combat-overlay game-log combat-hud
session-ui campaign-app`.trim().split(/\s+/);
const styles=`campaign creator minimap optional-rules growth magic local-portraits roll-dice
roll-prompt content-packs/panel object-hud object-session combat-tracker game-log combat-hud`.split(/\s+/);
const join='\n;\n';
function script(name){
 if(name==='route-tree')return routeTree();
 if(name==='consequences')return read('campaign/consequences/core.cjs');
 if(name==='room-hero')return [require('../../game/hero-pack.cjs').script(),game('hero-styles.js'),game('room-hero.js')].join(join);
 const text=game(name+'.js');
 if(!['area','party-ledger','dm-link'].includes(name))return text;
 let count=0;
 const result=text.replace(/\/\* outside-client \*\/[\s\S]*?\/\* end-outside-client \*\//g,()=>{count++;return ''});
 if(count!==2||result.includes('outside-client'))throw Error('Review client boundaries in '+name);
 return result;
}
function client(){
 const manifest=read('android/AndroidManifest.xml');
 const version=manifest.match(/android:versionName="([0-9.]+)"/)?.[1];
 const code=manifest.match(/android:versionCode="(\d+)"/)?.[1];
 if(!version||!code)throw Error('Expected Android version name and code.');
 const mine=JSON.parse(read('campaign/adventures/mine/manifest.json'));
 const {startLevel,pack}=JSON.parse(read('campaign/shared-world/mine-data.json'));
 if(mine.id!=='mine'||mine.reader!=='mine-2014'||!mine.credits||pack.id!==mine.id||
    !Number.isSafeInteger(startLevel)||startLevel<1||startLevel>20)throw Error('Check Mine catalog and progression.');
 const catalog=[{id:'house',title:'Death House'},{...mine,startLevel,licenseURL:'https://creativecommons.org/licenses/by-sa/3.0/'}];
 const sources=scripts.map(script);
 sources.splice(scripts.indexOf('creator-ui'),0,'const CampaignCatalog=Object.freeze('+
   JSON.stringify(catalog).replaceAll('<','\\u003c')+'.map(Object.freeze));');
 sources.splice(scripts.indexOf('creator-rules'),0,'const ANDND_CREATOR_PREVIEW=true;');
 const js=sources.join(join).replace('__APP_VERSION__',version).replace('__PERF_BUILD__',code);
 new Function(js);
 const font=fs.readFileSync(path.join(root,'game/Cinzel.ttf')).toString('base64');
 const css='@font-face{font-family:Cinzel;font-weight:400 900;src:url(data:font/ttf;base64,'+font+')}\n'+
   styles.map(name=>game(name+'.css')).join('\n');
 return game('index.html').replace('/*GAME_SKIN*/',()=>css).replace('/*GAME_CODE*/',()=>js)
   .replace('<!--LANDSCAPE-->',()=>game('campaign-sky.svg'))
   .replace('</html>',()=>('<!--\n'+game('Cinzel-OFL.txt')+'\n--></html>'));
}
function worker(){
 const bundle=require('../../campaign/offline/runtime/bundle.cjs');
 const graph=bundle.graph(),runtime=bundle.assemble(graph);
 const policy=require('../../campaign/offline/build-worker.cjs').policy(graph);
 const offline=file=>read('campaign/offline/'+file);
 const js=[game('room-mesh.js'),'if(globalThis.name!=="andnd-room-clips-1"){',runtime,
   'const loadingBuild='+JSON.stringify(hash(runtime)),
   offline('loading.js').replace('/*build policy*/null',JSON.stringify(policy)),
   offline('pack/install.js'),game('room-travel.js'),routeTree(),game('waypoint-tree.js'),
   offline('sync/snapshot-worker.js'),offline('worker.js'),'}'].join(join);
 new Function(js);
 return js;
}
function generate(directory){
 if(!directory||!path.isAbsolute(directory))throw Error('Expected an absolute debug asset directory.');
 // A recipe change warrants a fresh comparison with a reviewed APK before updating these pins.
 for(const [file,pin] of Object.entries({
   'game/build.cjs':'9f5c4035bb56094cd731202dd812a9695a09c9e5a5c1de14ec5ab6562a93ec0c',
   'campaign/offline/build-worker.cjs':'04f93778677f9ebb61d045828cf2f04e52aeffbefd59c6a6c50ee14df1edafb4'
 }))if(hash(read(file))!==pin)throw Error('Review the debug asset recipe against '+file+' and check LF endings.');
 const assets={'ANDND-Play.html':client(),'house-worker.js':worker()};
 fs.mkdirSync(directory,{recursive:true});
 const out=fs.realpathSync(directory);
 if(out===root||fs.readdirSync(out).some(file=>!Object.hasOwn(assets,file)))
   throw Error('Use a dedicated generated asset directory.');
 for(const [name,body] of Object.entries(assets)){
   const file=path.join(out,name),temporary=file+'.tmp-'+crypto.randomUUID();
   fs.writeFileSync(temporary,body,{flag:'wx'});
   try{fs.renameSync(temporary,file)}finally{fs.rmSync(temporary,{force:true})}
 }
}
if(require.main===module){
 if(process.argv.length!==3)throw Error('Usage: node tools/studio/assets.cjs <absolute debug asset directory>');
 generate(process.argv[2]);
}
module.exports={generate};
