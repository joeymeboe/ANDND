'use strict';
// PHB 226. No half damage on the save. The consequence stays with the
// original actor past the audience until specific restoration or long rest.
const {handler,check,valid}=require('../../dm-spell-oracle.cjs');
const {creature,save,dice}=require('../../dm-spell-instant.cjs');
module.exports=handler({id:'contact-other-plane',components:'V',limit:5,
  inspect(s,actor,a){
    creature(s,actor,'int');
    check(a.extraplanar===true&&a.access===true&&valid(a.source));
    return {source:a.source};
  },
  resolve({s,c,scene,draw}){
    const {actor,instance}=c;
    // The last elapsed step has paid and incremented the writer serial.
    // Bind defenses to its actual measured scene, retaining the new clock.
    check(scene.revision===s.revision-1);
    const e={id:actor,...save({...s,revision:scene.revision},actor,'int',15,draw,scene,false)};
    s.last.events=[e];
    if(e.save.passes)return true;
    require('../../spell-engine/attacks.cjs').damage(s,e,{type:'psychic',...dice(draw,6,6)},{},draw);
    const u=s.units[actor];
    if(!u.dead)(u.conditions??=[]).push({kind:'other-plane-insanity',id:'plane-'+instance,instance,magical:true});
    return false;
  }
});
