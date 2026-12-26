'use strict';
// Public yard v1. No campaign, live spell exchange, saved party or source loader.
// Share test inputs, never the incident resolver or the mutable world between cases.
const {mock}=require('node:test');
const assert=require('node:assert/strict');
const incidents=require('../campaign/dm-house-incidents43.cjs');
const data=require('../campaign/dm-house-sources43.cjs');
const live=require.resolve('../campaign/spell-build/integration/overnight-exchange-live.cjs');
const modes=Object.freeze({field:{hp:10,board:false},square:{hp:37,board:true}});

function yardV1(mode){
  assert(Object.hasOwn(modes,mode),'Unknown yard variant');
  const {hp,board}=modes[mode],previous=require.cache[live],restore=[];
  const ids=board?['test','armor']:['test'];
  const each=make=>Object.fromEntries(ids.map(id=>[id,make()]));
  const mark=()=>({trigger:[1,0,0],marks:[]});
  const profiles=each(()=>({label:'Test',hp,count:1,dex:-25,multi:0,immune:[],resist:[]}));
  const input={rules:{edition:'yard',locations:{},fights:{}},profiles:{profiles}};
  const replace=(obj,name,fn)=>{
    const handle=mock.method(obj,name,fn).mock;
    restore.push(()=>handle.restore());
    return handle;
  };
  const scoped=fn=>p=>{assert.equal(p,input.profiles);return each(fn)};
  try{
    const saves=replace(data,'wisdom',scoped(()=>({save:0})));
    const senses=replace(data,'perception',scoped(()=>({size:'medium',strSave:0,vision:'darkvision',
      visionFeet:60,proneImmune:false,blindImmune:false,canStand:true})));
    if(board)replace(require('../campaign/house-board-data.cjs'),'map',()=>require('../campaign/square.json'));
    else replace(require('../campaign/dm-house-board43.cjs'),'bind',()=>({revision:'unused'}));
    replace(require('../campaign/room-geometry43.cjs'),'proximity',()=>({
      edition:'yard',inputs:{},full:'test',records:{...each(mark),pit:mark()}
    }));
    // The live binding is frozen and requires private geometry. Disable it only for
    // this synchronous bind, restoring even when the real resolver rejects its inputs.
    require.cache[live]={exports:{bind:()=>null}};
    const room=incidents.bind(input,{},{});
    assert(saves.callCount()&&senses.callCount(),'Yard profile binding changed');
    return room;
  }finally{
    if(previous)require.cache[live]=previous;else delete require.cache[live];
    restore.reverse().forEach(fn=>fn());
  }
}
module.exports={yardV1};
