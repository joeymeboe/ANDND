'use strict';
// PHB 2014. A null duration in seconds uses the verified caster turn,
// including the end of that turn, instead of a six-second clock tick.
const definitions=Object.freeze([
  {id:'blade-ward',level:0,template:'next-turn',page:218,range:'self',components:'VS',seconds:null},
  {id:'shillelagh',level:0,template:'held-implement',page:275,range:'touch',components:'VSM',
    material:'mistletoe-shamrock',seconds:60,bonus:true},
  {id:'true-strike',level:0,template:'next-turn',page:284,range:'feet',components:'S',
    seconds:null,focus:true},
  {id:'expeditious-retreat',level:1,template:'bonus-dash',page:238,range:'self',components:'VS',
    seconds:600,focus:true,bonus:true},
  {id:'false-life',level:1,template:'temporary-hp',page:239,range:'self',components:'VSM',
    material:'alcohol-or-distilled-spirits',seconds:3600,scales:true},
  {id:'heroism',level:1,template:'turn-grant',page:250,range:'touch',components:'VS',
    seconds:60,focus:true,group:true,scales:true,willing:true},
  {id:'longstrider',level:1,template:'touch-benefit',page:256,range:'touch',components:'VSM',
    material:'dirt',seconds:3600,group:true,scales:true},
  {id:'mage-armor',level:1,template:'touch-benefit',page:256,range:'touch',components:'VSM',
    material:'cured-leather',seconds:28800,willing:true},
  {id:'protection-from-evil-and-good',level:1,template:'touch-benefit',page:270,range:'touch',
    components:'VSM',consume:true,seconds:600,focus:true,willing:true}
].map(r=>Object.freeze({...r,source:'phb'})));
module.exports=definitions;
