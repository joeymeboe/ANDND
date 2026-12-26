// Only the current portable campaign client may enter the Android package.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(require.main===module&&process.argv.length>2)throw Error('The release build takes no arguments.');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
// Character and advancement rules only. House content stays on the desktop.
const edition2=['creator-origins','creator-classes','creator-gear','carry-weight','racial-feat10','creator-rules',
  'creator-martial43','creator-caster43','creator-spells43','creator-growth43','growth-ui'];
const shared=new Set(['area','party-ledger','dm-link']);
function clientScript(name){
 if(name==='route-tree')return require('./route-tree-source.cjs')();
 if(name==='consequences')return read('../campaign/consequences/core.cjs');
 if(name==='hero-appearance')return [read('hero-assets.js'),read('hero-equipment.js'),read('hero-appearance.js')].join('\n;\n');
 if(name==='room-hero')return require('./hero-pack.cjs').script()+'\n;\n'+read('hero-styles.js')+'\n;\n'+read('room-hero.js');
 const source=read(name+'.js');
 if(!shared.has(name))return source;
 // Full shared modules still serve desktop readers and offline fixtures.
 // The client needs the message format and saved-draft reader only.
 let count=0;
 const script=source.replace(/\/\* outside-client \*\/[\s\S]*?\/\* end-outside-client \*\//g,()=>{count++;return ''});
 if(count!==2||script.includes('outside-client'))throw Error('Review client boundaries in '+name);
 return script;
}
const manifest=read('../android/AndroidManifest.xml');
const buildCode=manifest.match(/android:versionCode="(\d+)"/)[1];
const version=manifest.match(/android:versionName="([0-9.]+)"/)[1];
// Retain shared asset helpers and module lists for review. No alternate client edition is available.
function assemble(){
  if(arguments.length)throw Error('Only the shared client may be assembled.');
  require('../tools/architecture_audit/guidance/gate.cjs').requireGate('assembly');
  return documentFor();
}
// Preserve catalog input validation. The old selector did not consume the supplied catalog.
function assembleCatalog(directory){
  if(!path.isAbsolute(directory))throw Error('Expected an absolute catalog path.');
  throw Error('Packaging held pending shared gameplay and recovery review.');
}
function documentFor(){
  const release=true,expanded=true,withClasses=true;
  const creator=withClasses?edition2.flatMap(k=>k==='creator-origins'?
    ['creator-origins','tarocchi-deck44','pugilist44','mastermind44','expanded-classes44','advancement44']:[k]):edition2;
  const modules=['area','spell-data','dm-rules','player-content','characters',...(expanded?creator:[]),
    ...(release?['house-choices43']:[]),'party-ledger',
    'dm-link',...(release?['perf-delivery','walk-debug','app-trace','house-reports','house-offline','legacy-recovery','party73-sync','zero-link44','content-packs/compat','content-packs/install','content-packs/panel','hero-appearance','local-portraits','roll-prompt','roll-dice','room-hero','room-mesh','room-memory','room-distance','room-orbit','room-travel','route-tree','waypoint-tree']:[]),'dm-link-ui','world72-geometry','minimap',
    ...(release?['magic-materials','magic-directed','magic-area','magic-burst','magic-draw',
      'magic-map-wire','magic-map-render','magic-player','party73-effects']:[]),
    'optional-rules','optional-rules-ui',...(release?['build-imports','build-import-source']:[]),'creator-ui','session-ui','campaign-app'];
  const font=fs.readFileSync(path.join(__dirname,'Cinzel.ttf')).toString('base64');
  const css="@font-face{font-family:Cinzel;font-weight:400 900;src:url(data:font/ttf;base64,"+font+")}\n"+
    ['campaign','creator','minimap','optional-rules',...(expanded?['growth']:[]),...(release?['magic','local-portraits','roll-dice','roll-prompt','content-packs/panel','object-hud','object-session','combat-tracker','game-log','combat-hud']:[])].map(n=>read(n+'.css')).join('\n');
  if(release)modules.splice(modules.indexOf('session-ui'),0,'speech-player');
  if(release)modules.splice(modules.indexOf('creator-rules'),0,'mystic-orders10','mystic10');
  if(release)modules.splice(modules.indexOf('session-ui'),0,'scene-score','scene-sound');
  if(release)modules.splice(modules.indexOf('session-ui'),0,'object-hud','object-session','combat-tracker','combat-markers','combat-overlay','game-log','combat-hud');
  const scripts=modules.map(clientScript);
  const mine=JSON.parse(read('../campaign/adventures/mine/manifest.json'));
  if(mine.id!=='mine'||mine.reader!=='mine-2014'||!mine.credits)throw Error('Unverified Mine identity');
  const {startLevel,pack}=JSON.parse(read('../campaign/shared-world/mine-data.json'));
  if(!Number.isSafeInteger(startLevel)||startLevel<1||startLevel>20||pack.id!==mine.id)throw Error('Invalid Mine progression');
  const catalog=[{id:'house',title:'Death House'},{...mine,startLevel,licenseURL:'https://creativecommons.org/licenses/by-sa/3.0/'}];
  scripts.splice(modules.indexOf('creator-ui'),0,'const CampaignCatalog=Object.freeze('+
    JSON.stringify(catalog).replaceAll('<','\\u003c')+'.map(Object.freeze));');
  if(expanded)scripts.splice(modules.indexOf('creator-rules'),0,'const ANDND_CREATOR_PREVIEW=true;');
  const js=scripts.join('\n;\n').replace('__APP_VERSION__',version).replace('__PERF_BUILD__',buildCode);
  new Function(js);
  return read('index.html').replace('/*GAME_SKIN*/',()=>css).replace('/*GAME_CODE*/',()=>js)
    .replace('<!--LANDSCAPE-->',()=>read('campaign-sky.svg'))
    .replace('</html>',()=>('<!--\n'+read('Cinzel-OFL.txt')+'\n--></html>'));
}
if(require.main===module){
  if(process.env.ANDND_AUDIT_53==='1')throw Error('Diagnostics do not create a release document.');
  const file=path.resolve(__dirname,'../ANDND-Play.html'),body=assemble();
  if(fs.existsSync(file)){
    if(fs.realpathSync(file)!==file||fs.lstatSync(file).nlink!==1||fs.readFileSync(file,'utf8')!==body)
      throw Error('Prior document differs. Review the previous artifact before replacement.');
  }else{
    const temporary=file+'.'+process.pid+'.tmp';
    fs.writeFileSync(temporary,body,{flag:'wx',mode:0o600});
    try{fs.linkSync(temporary,file)}finally{fs.unlinkSync(temporary)}
  }
}
module.exports={assemble,assembleCatalog};
