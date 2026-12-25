'use strict';
// Called only after the House has chosen the ritual method. These are the
// exploration rituals implemented by session-senses43.
function seconds(s,id,stored=false){
 if(!['ceremony','illusory-script','comprehend-languages','identify','detect-magic','detect-poison-and-disease'].includes(id))
   throw Error('Unsupported ritual');
 return !stored&&!s.fight&&s.quickRitual===1?6:id==='ceremony'?4200:(id==='identify'||id==='illusory-script')?660:606;
}
function cost(seconds){
 return 'Ritual · '+(seconds===6?'1 action (6s)':seconds===4200?'70 min':seconds===660?'11 min':'10m 6s')+' · no slot';
}
module.exports={seconds,cost};
