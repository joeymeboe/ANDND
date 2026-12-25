'use strict';
const {Area,AreaPlay,Characters}=require('./game-runtime.cjs');
const {valid,keys,id,integer,plain,copy}=Area;
const HOUR=3600;
function clock(events){
  const seen=new Set();
  valid(Array.isArray(events)&&events.length<=128,'Invalid expedition events');
  for(const event of events){
    keys(event,'id at text stop');
    valid(id(event.id)&&!seen.has(event.id)&&integer(event.at,1,3153600000)&&
      plain(event.text,240)&&typeof event.stop==='boolean','Invalid timed event');
    seen.add(event.id);
  }
  return Object.freeze({});
}
module.exports={clock};
