'use strict';
// PHB 254. All four strips stay available. Only the incense is spent.
const {handler,check,review,remember,valid}=require('../../dm-spell-oracle.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
module.exports=handler({id:'legend-lore',components:'VSM',minutes:10,ritual:false,copper:25000,
  material:{alternatives:[[
    {id:'incense',quantity:1,minCopper:25000,consume:true},
    {id:'ivory-strip',quantity:4,minCopper:5000,consume:false}
  ]]},
  inspect(s,actor,a){
    check(['person','place','object'].includes(a.kind)&&valid(a.subject)&&a.described===true&&
      typeof a.legendary==='boolean'&&equal(a.known,s.witnesses?.[actor]??[]));
    if(!a.legendary)return {finding:null};
    check(a.reply?.accurate===true&&a.reply.witness===actor&&a.reply.subject===a.subject);
    return {finding:review(a.reply)};
  },
  resolve({s,c,data}){if(data.finding)remember(s,c.actor,data.finding)}
});
