// TCE pp. 113–114. Keep the spell page separate from the body page.
'use strict';
const {spirit}=require('../../spell-rulings/summons.cjs');
module.exports=spirit('summon-shadowspawn',3,113,'shadow-spirit',
  ['fury','despair','fear'],'gem-with-tears',30000,
  rank=>({page:114,type:'monstrosity',size:'medium',ac:11+rank,hp:35+15*(rank-3),speed:40}));
