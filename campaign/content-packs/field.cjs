'use strict';
// One deliberately small, separately authorized campaign type. The anchor is
// an open field. Its three positions, encounter and advancement permissions
// are host rules, never instructions interpreted from a content definition.
const {Area:A}=require('../game-runtime.cjs');
const {resolve}=require('./compat.cjs');
const revision='open-field.1';
function configure(pack,permit){
 if(!permit||permit.reader!==revision||permit.set!==pack.digest||
    permit.campaign!==pack.index.campaign||!Array.isArray(permit.enabled)||
    !/^[a-z][a-z0-9-]{0,63}$/.test(permit.anchor)||!Number.isInteger(permit.ceiling)||
    permit.ceiling<1||permit.ceiling>20)throw Error('Missing field permit');
 const allowed=new Set(permit.enabled),defs=pack.definitions;
 if(!allowed.size||allowed.size!==permit.enabled.length||
   !permit.enabled.every(id=>typeof id==='string'&&Object.hasOwn(defs,id)&&defs[id].levels[0]===1))
   throw Error('Unsupported field option');
 const ids=kind=>permit.enabled.filter(id=>defs[id].kind===kind);
 const spells=ids('spell'),anchor=permit.anchor;
 if(!spells.length||!spells.every(id=>defs[id].data.classes.includes('wizard'))||
    !ids('map').every(id=>defs[id].data.anchor===anchor))throw Error('Incompatible field');
 const rules=A.hash(A.canonical([revision,permit]));
 return {campaign:pack.index.campaign,enabled:[...allowed],rules
};
}
function open(dir,desk){
 const config=id=>{
   const permit=desk.permit(id);
   if(!permit)return null;
   const entry=desk.load(id);
   if(!entry)return null;
   return configure(resolve(entry.bundle,entry.policy),permit);
 };
 return require('./host.cjs').open(dir,{desk,config});
}
module.exports={configure,open,revision};
