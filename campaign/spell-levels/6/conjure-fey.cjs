// 2014 PHB p. 226. Loss of concentration differs from dispelling the spell.
'use strict';
const {check}=require('../../spell-rulings/host.cjs');
const {build}=require('../../spell-rulings/summons.cjs');
module.exports=build({id:'conjure-fey',source:'phb',page:226,level:6,feet:90,minute:true,fey:true,
  branches({form,rank}){
    check(['fey','fey-beast'].includes(form));
    return [{type:form==='fey'?'fey':'beast',max:rank,count:1}];
  }});
