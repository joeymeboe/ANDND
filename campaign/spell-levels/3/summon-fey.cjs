// TCE p. 112. The encounter owner supplies the mood-specific actions.
'use strict';
const {spirit}=require('../../spell-rulings/summons.cjs');
module.exports=spirit('summon-fey',3,112,'fey-spirit',
  ['fuming','mirthful','tricksy'],'gilded-flower',30000,
  rank=>({page:112,type:'fey',size:'small',ac:12+rank,hp:30+10*(rank-3),speed:40}));
