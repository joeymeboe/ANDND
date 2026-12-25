// Load exactly the shared rules in the desktop process. No DOM or private files.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const files=['spell-data','spell-practice','dm-rules','player-content','characters','creator-origins','tarocchi-deck44','pugilist44','mastermind44','expanded-classes44','advancement44','creator-classes','creator-gear','carry-weight','racial-feat10','creator-rules','creator-martial43','creator-caster43','creator-spells43','creator-growth43','creator-combat43','creator-casting43','tarocchi-combat44','hound44','poker44','tactics-map','tactics','square-map','area','dm-link'];
files.push('house-choices43','house-members');
files.splice(files.indexOf('creator-rules'),0,'mystic-orders10','mystic10');
// House needs the grid compiler and the connected combat adapter only.
// The standalone square adventure and its command loop stay out of both
// the desktop reader and the generated worker.
const js=files.map(name=>{
  const source=fs.readFileSync(path.join(__dirname,'../game/'+name+'.js'),'utf8');
  if(name==='dm-link'){
    // Consent and packet shape checks are shared by the paired desktop.
    // Exclude the retired action picker and its Area state projection.
    const start=source.indexOf(' function task('),end=source.indexOf(' /* end-outside-client */');
    const list=',validate,task,choice,action';
    if(start<0||end<=start||source.split(list).length!==2)throw Error('Review DM contract boundary');
    const checked=(source.slice(0,start)+source.slice(end)).replace(list,',validate,action');
    if(/function (?:task|choice)\(/.test(checked))throw Error('Unexpected DM selector');
    return checked;
  }
  return name==='square-map'?source+'\n;const Square=Object.freeze({map:SquareMap.compile,connected:SquareMap.connected});':source;
}).join('\n;');
// The paired desktop and installed worker store a complete command tape
// in a 64 MiB snapshot. Even the shortest choice occupies a SHA-256 ID
// and JSON framing. This outer bound preserves the pending-choice reserve
// and all actual byte checks. Standalone Area files retain their own cap.
const maxHistory=Math.floor((64*1024*1024-1)/(JSON.stringify({id:'0'.repeat(64)}).length+1));
module.exports=vm.runInThisContext('(()=>{const module=undefined;'+js+'\n;return {RouteTree,TarocchiDeck44,ExpandedClasses44,Advancement44,Pugilist44,Mastermind44,Hound44,combatCost:id=>typeof CreatorCombat43==="undefined"?null:Pugilist44.cost?.(id)||Mastermind44.cost(id)||CreatorCombat43.cost(id),Area:{...Area,maxHistory:'+maxHistory+'},AreaPlay,DMRules,Square,DMLink,Tactics,CreatorCombat43,CreatorCasting43,SpellPractice,createTactics,Characters}})()');
