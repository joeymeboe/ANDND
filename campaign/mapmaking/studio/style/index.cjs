'use strict';
// Source layers are explicitly supplied in increasing specificity. A visible
// fixture never emits light unless its own state and source are both supplied.
const fields=['finish','wear','ambient','fixtureState'];
const allowed={finish:['wood','stone','earth'],wear:['new','worn','weathered','unknown'],ambient:['dark','dim','bright','unknown'],fixtureState:['lit','unlit','spent','unknown']};
function style(environment={},overrides={}){
 const findings=[],value={origins:{},fixtures:[],emitters:[]};
 const issue=(code,subject,cause)=>findings.push({code,owner:'chat4',severity:'hold',subject,cause,suggestedChange:'Provide a supported, unambiguous source value.',evidenceRef:null});
 if(!environment||typeof environment!=='object'||!overrides||typeof overrides!=='object')return {version:1,value:null,findings:[{code:'invalid-style',owner:'chat4',severity:'hold',subject:'environment',cause:'Invalid input',suggestedChange:'Supply plain source layers',evidenceRef:null}]};
 const layers=[['environment',environment.defaults||{}],['floor',environment.floor||{}],['room',environment.room||{}],['override',overrides]];
 for(const [origin,layer] of layers){
  for(const key of fields)if(Object.hasOwn(layer,key)){
   const val=layer[key];if(!allowed[key].includes(val)){issue('unsupported-value',key,origin);continue}
   value[key]=val;value.origins[key]=origin;
  }
 }
 const fixtures=overrides.fixtures??environment.fixtures??[];
 if(!Array.isArray(fixtures)){issue('invalid-fixtures','fixtures','Expected array');return {version:1,value,findings}}
 const ids=new Set();
 for(const item of fixtures){
  if(!item||typeof item.id!=='string'||!item.id||ids.has(item.id)||!['lit','unlit','spent','unknown'].includes(item.state)){
   issue('invalid-fixture',item?.id||'fixture','Invalid or duplicate fixture');continue;
  }
  ids.add(item.id);value.fixtures.push({id:item.id,state:item.state,origin:item.origin||'fixture'});
  if(item.state==='lit'){
   const light=item.light;
   if(!light||!Array.isArray(light.at)||light.at.length!==3||!light.at.every(Number.isFinite)||!['amber','moon'].includes(light.tone)||!Number.isFinite(light.radius)||light.radius<=0||light.radius>100){
    issue('missing-emitter',item.id,'Lit fixture lacks a valid explicit source');continue;
   }
   value.emitters.push({at:light.at.slice(),tone:light.tone,radius:light.radius,fixture:item.id});
  } else if(item.light) issue('conflicting-light',item.id,'Unlit fixture has an explicit emitter');
 }
 return {version:1,value,findings};
}
module.exports={style};
