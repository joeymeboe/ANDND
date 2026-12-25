'use strict';
// Optional desktop campaign layer. The shipping checkpoint remains an opaque
// replayable input. Only the existing sync engine may advance the House.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {generation}=require('./offline/pack/index.cjs');
const {Characters}=require('./game-runtime.cjs');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');

function open(world,initial){
  const dm=require('./dm-house43.cjs').open();
  const sync=require('./offline/sync/engine.cjs').bind(dm,generation);
  const base=structuredClone(initial);
  let cp=base, inspected=sync.inspect(cp), commands=[];
  const atStreet=()=>{
    const {state,view}=inspected,scene=dm.scene(state);
    return !view.pending&&!view.paused&&!state.play.fight&&!state.play.ending&&
      ['hero','ally'].every(k=>scene.at[k]==='street');
  };
  const journal={mode:'house',position:world.street,flags:{},rolls:[],seconds:0,log:[]};
  let roster;
  function party(){
    return roster??=['hero','ally'].map(id=>{
      const actor=dm.member(inspected.state,id);
      return {id,level:actor.level,scores:actor.scores,expertise:actor.expertise,
        tools:Characters.house43.creator.profile(actor).tools,
        items:dm.carried(inspected.state,id).filter(o=>o.quantity>0).map(o=>o.type)};
    });
  }
  
  
  function save(){
    const body={version:1,world:world.pin,base,commands,head:cp.digest,journal};
    return structuredClone({...body,digest:digest(body)});
  }
  throw Error('Campaign replay unavailable.');
}
function restore(world,data){
  assert(data.version===1&&data.world===world.pin&&Array.isArray(data.commands)&&data.commands.length<=50000);
  throw Error('Campaign replay unavailable.');
}
module.exports={open,restore,digest};
