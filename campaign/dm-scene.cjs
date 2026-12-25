// Lossless local snapshots. Never hand these objects to a provider.
'use strict';
const {Area:A,AreaStore:S}=require('./game-runtime.cjs');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const modules=['renderer','navigation','spell-data','spell-practice','characters','combat',
 'wolf-rules','wolf-duel','party','tactics-map','tactics','bell-save','bell-quest'];
const source=modules.map(x=>fs.readFileSync(path.join(__dirname,'../game/'+x+'.js'),'utf8')).join('\n;');
const legacy=vm.runInNewContext(source+';({BellSave,BellQuest,Characters,Party})',{});
// Validate the original projection on older checkpoints. The state carries
// the full decision even when a v1 summary omitted its owner or target.
function originalScene(engine,state){
 if(engine==='bell'){
   const s=legacy.BellSave.validate(A.copy(state));
   A.valid(!!s.battle?.order,'Expected an active party encounter');
   return {id:s.run,revision:s.revision,grid:'hex',clock:null,
     actor:s.battle.active,pending:s.battle.pending||null,order:s.battle.order,units:s.battle.units};
 }
 A.valid(engine==='area');
 S.inspect(state,true);
 const {play:p,board:b,area:a}=state;
 const scene=b?{grid:'square',floor:b.floor,units:b.battle?.units||b.actors,positions:b.positions,
    actor:b.battle?.active||b.selected,order:b.battle?.order||[],pending:b.battle?.pending||b.walk||state.tacticalDraft||null}
   :{grid:'named',actor:p.actor,positions:p.at,order:[],pending:p.pending};
 return {id:p.play,revision:p.revision,boardRevision:b?.revision??null,digest:a.digest,
   clock:a.clock?{tick:p.tick,unit:a.clock.unit}:null,memories:p.memory,...scene};
}
function decisionScene(original,state){
 if(original.grid==='named')return original;
 const square=original.grid==='square',battle=square?state.board.battle:state.battle;
 const story=square&&state.play.pending;
 const actor=battle?.pending?.actorId??battle?.active??(story?state.play.actor:original.actor);
 const pending=original.pending??battle?.aim??(story||null);
 return {...original,actor,pending};
}
function save(engine,state){
 const scene=decisionScene(originalScene(engine,state),state);
 // Bell Lane carries floating point walking coordinates. Encode that engine's
 // bytes as a string and let its own validator handle those coordinates.
 const content={version:2,engine,scene:JSON.stringify(scene),state:JSON.stringify(state)};
 const text=JSON.stringify({...content,hash:A.hash(A.canonical(content))});
 A.valid(A.size(text)<=2097152);
 return text;
}
function load(text){
 const row=A.parse(text,2097152,60);
 A.keys(row,'version engine scene state hash');
 const {hash,...body}=row;
 A.valid([1,2].includes(row.version)&&A.hash(A.canonical(body))===hash);
 const state=JSON.parse(row.state),original=originalScene(row.engine,state);
 const scene=decisionScene(original,state);
 A.valid(JSON.stringify(state)===row.state&&JSON.stringify(row.version===1?original:scene)===row.scene);
 return A.freeze({...body,state,scene});
}
module.exports={save,load,legacy};
