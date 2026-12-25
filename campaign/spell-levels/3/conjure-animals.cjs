// 2014 PHB p. 225. The player chooses the quantity tier, the host the beast.
'use strict';
const {check}=require('../../spell-rulings/host.cjs');
const {build}=require('../../spell-rulings/summons.cjs');
module.exports=build({id:'conjure-animals',source:'phb',page:225,level:3,feet:60,animals:true,
  branches({base,rank}){
    check([1,2,4,8].includes(base));
    return [{type:'beast',max:2/base,count:base*Math.floor((rank-1)/2)}];
  }});
