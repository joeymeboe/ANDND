'use strict';
// PHB 223. A single secret decision covers all three possible answers.
const {handler,check,valid}=require('../../dm-spell-oracle.cjs');
module.exports=handler({id:'commune',components:'VSM',repeat:true,limit:3,
  material:{id:'incense-and-sacred-water'},
  inspect(s,actor,a){
    check(valid(a.source)&&a.access===true&&['deity','proxy'].includes(a.kind));
    return {source:a.source};
  },
  resolve:()=>true
});
