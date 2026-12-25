'use strict';
// Run from the desktop. There is no writer or approval endpoint on the phone.
const fs=require('node:fs'),path=require('node:path');
const C=require('./catalog.cjs');
const base=path.resolve(__dirname,'../../../..');
const repo=path.join(base,'private/zerotier44');
const catalog=snapshot=>path.join(snapshot,'private/mapmaking/v2/live');
function release(name){
  if(!/^release[0-9]+[a-z]*$/.test(name))throw Error('Expected desktop release name');
  return path.join(repo,name);
}
function liveName(){
  const unit=fs.readFileSync(path.join(base,'campaign/andnd-zerotier.service'),'utf8');
  const name=unit.match(/^ExecStart=.* private\/zerotier44\/(release[0-9]+[a-z]*)\/campaign\/session-zero44\.cjs$/m)?.[1];
  if(!name)throw Error('No recognized deployment in service definition');
  return name;
}
function live(){
  const dir=catalog(release(liveName()));
  if(!C.current(dir).head)throw Error('Service has no v2 catalog');
  return dir;
}
const modules=['room-house43','room-orbit-furnished','mapmaking/survey/sight/index',
  'room-build/visibility/index','room-build/authoring/schema/footprint','mapmaking/v2/release/catalog','mapmaking/v2/release/host',
  'mapmaking/v2/runtime/index','mapmaking/v2/runtime/camera','mapmaking/v2/runtime/projection',
  'mapmaking/v2/space/project','mapmaking/v2/space/sight'].map(x=>'campaign/'+x+'.cjs');
// Host migration. Work in a sibling snapshot, retain all old readers
// and the exact released game. Ordinary subsequent content uses publish().
// The pinned service is nested below private/zerotier44. Preserve the
// original shared journal, enrollment and prior reader paths at that depth.
function stageWalking(work){
  for(const n of ['session-desktop40','session-zero44','dm-house-sources43','room-walk','dm-house43','connected-floors']){
    const file='campaign/'+n+'.cjs';
    let text=fs.readFileSync(path.join(base,file),'utf8');
    if(n.startsWith('session-')||n==='dm-house-sources43'){
      if(!text.includes("path.resolve(__dirname,'../private"))throw Error('Review private path mapping');
      text=text.replaceAll("path.resolve(__dirname,'../private","path.resolve(__dirname,'../../..");
    }
    fs.writeFileSync(path.join(work,file),text,{mode:0o600});
  }
  for(const name of ['android/AndroidManifest.xml','ANDND-Play.html',
      ...['room-travel.js','hero-styles.js','hero-appearance.js','room-hero.js','room-orbit.js','minimap.js','minimap.css',
          'zero-link44.js','session-ui.js','creator-ui.js','creator.css','campaign.css','build.cjs'].map(n=>'game/'+n)]){
    fs.copyFileSync(path.join(base,name),path.join(work,name));
  }
  // Snapshot only the reviewed actor range. Never require the demo map.
  const hero=require(path.join(base,'game/hero-pack.cjs')).script();
  fs.writeFileSync(path.join(work,'game/hero-pack.cjs'),
      'module.exports={script:()=>'+JSON.stringify(hero)+'};\n',{mode:0o600});
  const page=fs.readFileSync(path.join(work,'ANDND-Play.html'),'utf8');
  if(require(path.join(work,'game/build.cjs')).assemble()!==page)throw Error('Mismatched client');
  for(const name of ['session-desktop40','session-zero44','connected-floors','room-walk'])
    require(path.join(work,'campaign',name+'.cjs'));
}
// Small reviewed overlay for ordinary play. Keep unapproved spell authoring
// modules, full books and isolated journal experiments out of the release.
function stageSpells(work){
  // Desktop only. Reviewed dependency closure, never an authoring directory.
  const exchange=fs.readFileSync(path.join(base,'evidence/production/spells/overnight/exchange-live/allowlist.json'));
  if(require('node:crypto').createHash('sha256').update(exchange).digest('hex')!==
    '89acec991bb091029d71ea2821b6f886e9773fabe2d810cae8b7ffd869b5cc15')throw Error('Review exchange overlay');
  // Inherit the live exchange implementations while offline world adapters
  // are under review. These modules need their own complete dependency set.
  const inherited=new Set(['campaign/spell-build/bind.cjs','campaign/spell-decision.cjs',
    'campaign/spell-engine/controlled.cjs','campaign/spell-ledger.cjs','campaign/spell-support.cjs',
    'campaign/spell-engine/conditions.cjs','campaign/spell-engine/saves.cjs','campaign/spell-focus.cjs']);
  for(const file of inherited)if(!fs.statSync(path.join(work,file)).isFile())throw Error('Missing exchange predecessor');
  for(const file of [...JSON.parse(exchange).filter(file=>!inherited.has(file)),'campaign/spell-build/integration/overnight-exchange-more.cjs','game/spell-data.js','game/creator-classes.js','game/spell-practice.js','game/creator-casting43.js','game/tactics.js','game/house-choices43.js','game/creator-spells43.js','game/growth-ui.js',
    'game/creator-combat43.js','game/hound44.js','game/square-map.js','campaign/dm-house-rooms43.cjs',
    'campaign/dm-house-crossings43.cjs','game/session-ui.js',
    'game/characters.js','game/creator-rules.js','game/creator-growth43.js','game/mystic-orders10.js','game/mystic10.js','game/optional-rules.js',
    'game/campaign-app.js','game/build-imports.js','game/build-import-source.js','game/scene-score.js','game/scene-sound.js','game/speech-player.js',
    'campaign/session-speech10.cjs','campaign/skill-suggestions10.cjs','campaign/personal-flames11.cjs',
    'game/local-portraits.js','game/local-portraits.css','game/creator-gear.js','game/carry-weight.js','game/racial-feat10.js',
    'game/area-play.js','game/optional-rules-ui.js','game/dm-link.js',
    'campaign/decision-stamp.cjs','campaign/carry-weight10.cjs','campaign/session-journal40.cjs',
    'campaign/quick-ritual.cjs','campaign/session-senses43.cjs','campaign/session-extended-buffs.cjs',
    'campaign/mystic10/powers-rules.cjs','campaign/mystic10/powers-room.cjs','campaign/mystic10/n61-resonance.cjs','campaign/mystic10/n75-focus.cjs','campaign/mystic10/n89-board.cjs','campaign/mystic10/n206-knock.cjs','campaign/mystic10/n158-avatar.cjs',
    'campaign/mystic10/n109-pools.cjs','campaign/mystic10/n109-aura.cjs','campaign/dm-house-return43.cjs',
    'campaign/mystic10/n127-orders.cjs','campaign/mystic10/n134-omens.cjs','campaign/mystic10/n117-space.cjs','campaign/mystic10/n117-contact.cjs',
    'game/roll-prompt.js','game/roll-prompt.css','game/roll-dice.js','game/roll-dice.css',
    'game/content-packs/compat.js','game/content-packs/install.js','game/content-packs/panel.js','game/content-packs/panel.css',
    'game/magic-map-wire.js','game/magic-map-render.js','game/magic-player.js','game/magic.css',
    ...['game-runtime','session-powers43','session-exchange-next','dm-house-events43','session-utility57','session-spell-preview','spell-preview',
      'session-room-attacks','session-volley','dm-house-battle43','magic-session','session-focus-bridge',
      'dm-house-incidents43','dm-house-board43','session-restoration43',
      'session-kit43','session-aid43','session-rest43','session-cards44','session-signals43','dm-house-lifecycle43',
      'magic-map','magic-map-personal','magic-map-reply','magic-map-stage','magic-map-battle','magic-map-encounter','magic-map-encounter-sight',
      'content-packs/compat','content-packs/transfer',
      'content-packs/retention','spell-journal','spell-replay','routine-actions','dm-house-subjects43','paired-effects','roll-public',
      'ask-dm47','chatgpt47','chatgpt-stream47',
      'dm-reasoning/evidence','dm-reasoning/evidence-core','dm-reasoning/evidence-native',
      'dm-reasoning/answer','dm-reasoning/answer-language',
      'session-images43','spell-levels/2/mirror-image','spell-levels/2/blur',
      'spell-levels/0/fire-bolt','spell-levels/2/scorching-ray'].map(name=>'campaign/'+name+'.cjs')]){
    const dest=path.join(work,file);
    fs.mkdirSync(path.dirname(dest),{recursive:true,mode:0o700});
    fs.copyFileSync(path.join(base,file),dest);
  }
  require(path.join(work,'campaign/session-spell-preview.cjs'));
  // The first write, unlike the menu, lazily binds the replay adapter.
  for(const name of ['spell-journal'])
    require(path.join(work,'campaign',name+'.cjs'));
}
function stage(){
  require('../../../../tools/architecture_audit/guidance/gate.cjs').requireGate('stage',Array.from(arguments));
  throw Error('Packaging held pending shared gameplay and recovery review.'); }
function main(command,...args){
  if(command==='stage-spells')return stage(args[0],args[1],true,true);
  if(command==='stage-walking')return stage(args[0],args[1],true);
  if(command==='stage')return stage(...args);
  const where=args.shift();
  const dir=where==='workspace'?C.home:where==='live'?live():catalog(release(where));
  if(command==='status')return C.current(dir);
  if(command==='init'&&where==='workspace')return require('../index.cjs').bootstrap(dir);
  if(command==='rollback')return C.rollback(dir,args[0]);
  if(command==='publish'){
    const [authorization,folder]=args;
    const {expected,approvals}=C.read(authorization);
    const {output,changeSet}=require('../index.cjs');
    const changes=changeSet(folder??output,approvals);
    return C.publish(dir,changes,approvals,expected);
  }
  throw Error('Use status, init, stage, stage-walking, stage-spells, publish or rollback');
}
module.exports={release,catalog,modules,main,liveName};
if(require.main===module){
  process.umask(0o077);
  const {head,previous,rooms,changed}=main(...process.argv.slice(2));
  console.log({head,previous,count:Object.keys(rooms).length,...(changed===undefined?{}:{changed})});
}
