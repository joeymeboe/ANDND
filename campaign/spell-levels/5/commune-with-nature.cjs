'use strict';
// PHB 224. The room provides the actual natural boundary and relevant facts.
const {handler,check,review,remember}=require('../../dm-spell-oracle.cjs');
module.exports=handler({id:'commune-with-nature',
  inspect(s,actor,a){
    check(['outdoors','natural-underground','built'].includes(a.environment)&&a.measured===true);
    if(a.environment==='built')return {facts:[]};
    const limit=a.environment==='outdoors'?15840:300;
    check(Array.isArray(a.facts)&&a.facts.length<=3&&a.facts.length>0&&
      new Set(a.facts.map(t=>t.key)).size===a.facts.length);
    return {facts:a.facts.map(t=>{
      check(['land','prevalence','powerful-creatures','planar-influence','buildings'].includes(t.topic)&&
        t.selected===true&&t.accurate===true&&t.witness===actor&&Number.isFinite(t.feet)&&t.feet>=0&&t.feet<=limit);
      return review(t);
    })};
  },
  resolve({s,c,data}){for(const t of data.facts)remember(s,c.actor,t)}
});
