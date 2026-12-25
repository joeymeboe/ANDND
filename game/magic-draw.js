// The only bridge from a public v1 presentation to local, fixed Canvas renderers.
// Timings, textures and drawing instructions are never supplied by a save or host.
const MagicDraw=(()=>{
  'use strict';
  const groups=Object.freeze({
    ray:1,beam:1,missile:1,arc:1,spray:1,wave:1,
    aura:2,heal:2,ward:2,vines:2,glyph:2,wall:2,field:2,teleport:2,
    burst:3,splash:3
  });
  const kinds=Object.freeze(Object.keys(groups));
  const materials=Object.freeze('force fire ice acid water earth nature radiant shadow lightning poison psychic thunder air'.split(' '));
  const phases=['cast','hit','miss','block','hold','end'];
  const fields=['id','kind','material','phase','from','to','count','targets'];
  const anchor=p=>p==='actor'||p==='source'||p==='target';
  const record=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
  function valid(packet,stamp){
    if(!record(packet,['v','stamp','events','active'])||packet.v!==1||packet.stamp!==stamp||
      typeof stamp!=='string'||!/^[0-9a-f]{64}$/.test(stamp))return false;
    const seen=new Set();
    for(const list of [packet.events,packet.active]){
      if(!Array.isArray(list)||list.length>12)return false;
      for(const c of list){
        if(!record(c,fields)||typeof c.id!=='string'||!/^[0-9a-f]{16}$/.test(c.id)||seen.has(c.id)||
          !kinds.includes(c.kind)||!materials.includes(c.material)||!phases.includes(c.phase)||
          (c.phase==='hold')!==(list===packet.active)||!anchor(c.from)||!anchor(c.to)||
          !Number.isInteger(c.count)||c.count<1||c.count>12)return false;
        if('targets' in c&&(!Array.isArray(c.targets)||c.targets.length!==c.count||!c.targets.every(anchor)))return false;
        seen.add(c.id);
      }
    }
    return seen.size>0;
  }
  function draw(ctx,frame){
    // The gallery also accepts private, normalized sample geometry. Only
    // validated packets enter the session player. No dynamic code lookup.
    const id=groups[frame.cue.kind];
    if(![1,2,3].includes(id)||!materials.includes(frame.cue.material))return false;
    ctx.save();
    try{
      const renderer=id===1?MagicDirected:id===2?MagicArea:MagicBurst;
      renderer.draw(ctx,frame);
      return true;
    }finally{ctx.restore()}
  }
  return Object.freeze({valid,draw,kinds,materials});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MagicDraw;
