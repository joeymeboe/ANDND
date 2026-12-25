'use strict';
// PHB 234. The priced unit is the complete, suitable offering with incense.
const {handler,check,valid,review,remember}=require('../../dm-spell-oracle.cjs');
module.exports=handler({id:'divination',level:4,minutes:0,components:'VSM',repeat:true,
  material:{id:'incense-and-offering',minCopper:2500,consume:true},copper:2500,
  inspect(s,actor,a,prior){
    check(a.suitable===true&&a.question?.specific===true&&valid(a.question.key)&&
      ['goal','activity','event'].includes(a.question.kind)&&Number.isSafeInteger(a.question.seconds)&&
      a.question.seconds>=0&&a.question.seconds<=7*86400&&a.reply?.accurate===true);
    const allowed=r=>{
      check(r?.witness===actor&&r.question===a.question.key);
      return review(r);
    };
    const actual=allowed(a.reply);
    if(!prior)return {actual};
    check(Array.isArray(a.lots)&&a.lots.length>=2&&a.lots.length<=100&&
      new Set(a.lots.map(x=>x.key)).size===a.lots.length);
    return {actual,alternates:a.lots.map(allowed)};
  },
  resolve({s,c,data,miss,secret}){
    const words=miss?data.alternates[secret(data.alternates.length)-1]:data.actual;
    remember(s,c.actor,words);
  }
});
