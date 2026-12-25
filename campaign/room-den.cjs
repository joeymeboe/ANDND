'use strict';
// Desktop only. Load one reviewed scene without the compiler, stock library
// or any unreviewed placements. Neither filename comes from a phone request.
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {project}=require('./room-build/visibility/index.cjs');
const {canSee}=require('./dm-house-events43.cjs');
const {zeroTier}=require('./reply-limits.cjs');
const revision='d9a113a987c73c3d523e98e73fbccdb9e144700e209245bf28b49e6246659ae2';
const digest=data=>createHash('sha256').update(data).digest('hex');

function open(dm){
  const root=path.resolve(__dirname,'../private/room-builder/v1');
  const source=fs.readFileSync(path.join(root,'5.1/candidate',revision+'.json'));
  const registered=JSON.parse(fs.readFileSync(path.join(root,'2.1/register.json'),'utf8')).rooms.den;
  if(digest(source)!=='99e46dd7470e1577394c2d01a8c4750346f4b745f134bf16966bc36689aa6ec1'||
     digest(JSON.stringify(registered))!=='ecd5e2619d44388cbf58bab775f94c891a7d818dd5050049447782864562e37b')
    throw Error('Unreviewed room');
  const scene=JSON.parse(source);
  const controls=require('./room-build/controls/index.cjs').create();
  // Match the approved opening view toward the hearth.
  const reader=require('./room-orbit-furnished.cjs').create(controls,{faceSouth:true});
  function frame(state,house,session,width,orbit){
    const current=()=>{
      const {play,actor,revision}=state.play;
      return {play,actor,revision,head:dm.head(state)};
    };
    const stamp=current();
    if(session.revision!==stamp.revision||house.chart?.revision!==stamp.revision||
       session.chart!==house.chart||stamp.head!==house.head||stamp.actor!==session.actor)return null;
    const projection=project({dm,state,stamp,scene,registered,canSee});
    if(!projection)return null;
    // Every action, route and badge is rebuilt for this actor and revision.
    // Measure the real wrappers with just the old tile frame removed.
    return reader.frame({...projection,current,stamp,width,
      house:{...house,frame:null},session:{...session,frame:null}},orbit,zeroTier);
  }
  return {frame};
}
module.exports={open};
