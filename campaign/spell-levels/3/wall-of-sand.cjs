// XGE 2017 p. 170. Two five-foot lanes across the width.
'use strict';
const Z=require('../../spell-world/zones.cjs');
module.exports=Z.rule({id:'wall-of-sand',range:90,seconds:600,material:'handful-of-sand',
  inspect:(s,a,f)=>({cells:Z.straight(a,f,2),height:10,thickness:10}),
  create(s,link,data){Object.assign(link.surface,data)}});
