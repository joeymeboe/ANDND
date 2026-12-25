// Offline only. An author supplies the reviewed settlement boundaries and
// public places for one exact area. They are never inferred from place names.
'use strict';
const {Area:A,AreaStore:V,AreaPlay:P,Characters:C}=require('./game-runtime.cjs');
const {check,fields,plain,key,integer,list,journal}=require('./rules-expansion/record.cjs');
const {clock}=require('./expedition-clock.cjs');
function open(input,author){
  const slot=V.inspect(A.copy(input),true),{area,play,board}=slot;
  // This detached clock covers only untimed areas. Never start a second
  // clock for a campaign that already controls rest and journey times.
  check(!area.journey&&!area.clock&&!play.pending&&!play.ending&&!play.trip&&
    play.writer==='app'&&play.actor==='hero'&&P.canBuild(area,play.partyBuild)&&
    !slot.draft&&!slot.reserved&&!slot.tacticalDraft&&!V.readerLocked(slot)&&
    (!board||board.selected==='hero'&&!board.concentration));
  plain(author);
  const guide=structuredClone(author);
  fields(guide,['areaDigest','settlements','stops']);
  check(guide.areaDigest===area.digest);
  list(guide.settlements,1,32);list(guide.stops,0,64);
  const place=new Map(),seen=new Set(),ids=new Set(area.places.map(p=>p.id));
  for(const city of guide.settlements){
    fields(city,['id','places','public']);
    check(key(city.id)&&!seen.has(city.id));seen.add(city.id);
    list(city.places,1,128);list(city.public,0,city.places.length);
    for(const id of city.places){
      check(ids.has(id)&&!place.has(id));place.set(id,city);
    }
    check(new Set(city.public).size===city.public.length&&city.public.every(id=>place.get(id)===city));
  }
  const timer=clock(guide.stops.map((at,i)=>{
    check(integer(at,1,31536000)&&(!i||at>guide.stops[i-1]));
    return {id:'stop-'+i,at,text:'Pause',stop:true};
  }));
  throw Error('Retired settlement journal');
}
module.exports={open};
