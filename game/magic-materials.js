// Local sRGB swatches. Geometry, clock, visibility and gameplay stay outside the palette.
const MagicMaterials=(()=>{
  'use strict';
  const swatches=Object.create(null);
  function ink(name,base,light,dark,core){
    swatches[name]=Object.freeze({base,light,dark,core});
  }
  ink('force',    '#9866ef','#d8afff','#34215d','#fff3ff');
  ink('fire',     '#f25b21','#ffb33c','#721531','#fff7bb');
  ink('ice',      '#529fcc','#a1ecff','#21406d','#f8ffff');
  ink('acid',     '#a5d52a','#e0ff55','#375023','#ffffd2');
  ink('water',    '#158fba','#58e1ef','#11345f','#e6fffc');
  ink('earth',    '#aa7047','#e2ad6c','#46273a','#ffe2a5');
  ink('nature',   '#3e9d67','#a8e065','#153f3a','#f6ffb3');
  ink('radiant',  '#e89a33','#ffdb75','#773b2c','#fffde1');
  ink('shadow',   '#6750a2','#b49fe4','#201630','#f1dfff');
  ink('lightning','#556eff','#86cfff','#302978','#f3fdff');
  ink('poison',   '#7dba42','#bfed8a','#284436','#f8ffd1');
  ink('psychic',  '#df4d9c','#ff9dc7','#621c5e','#fff1f9');
  ink('thunder',  '#827ecb','#b7c6ff','#302859','#f2f4ff');
  ink('air',      '#76babb','#b7efef','#254659','#f7fffb');
  const names=Object.freeze(Object.keys(swatches));
  return Object.freeze({names,get:name=>typeof name==='string'?swatches[name]:undefined});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MagicMaterials;
