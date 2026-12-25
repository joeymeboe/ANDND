'use strict';
// Public, disposable award and casting records. No existing character is read.
const {library}=require('../spells.cjs');
const {digest}=require('../../dm-spell-lists.cjs');

function sample(id,picks={},actor='hero',level=4){
  const book=id.split('-')[1],acquisition=actor+'-award-'+level;
  const record={edition:library.edition,revision:digest,mods:{int:3,wis:3,cha:2,con:2},
    policy:{actor,cls:'fighter',level,subclass:null,books:book==='phb'?[]:[book]}};
  const context={actor,seat:actor,level,pin:'2014',approved:[digest],acquisition,spent:[],
    award:{id:acquisition,actor,level,kind:'feat',verified:true},switches:{feats:true},
    record,owned:[],scores:{int:16,wis:16,cha:14,con:14}};
  return {key:{kind:'feat',id,revision:'2014'},context,picks};
}
function wood(actor='hero',level=4){
  const input=sample('feat-xge-wood-elf-magic',{cantrip:'produce-flame'},actor,level);
  input.context.lineage={actor,race:'Elf',subrace:'Wood',verified:true,since:1};
  return input;
}
module.exports={sample,wood};
