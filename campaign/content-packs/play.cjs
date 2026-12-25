// New campaigns only. A resolver-issued set is necessary but never grants
// permission to learn, travel, rest or advance on behalf of a character.
'use strict';
const {isResolved}=require('./compat.cjs');
const {createHash}=require('node:crypto');

function check(ok){if(!ok)throw Error('Unavailable campaign option.')}
function open(pack,{campaign,enabled,base}){
 check(isResolved(pack)&&pack.index.campaign===campaign&&Array.isArray(enabled));
 const entries=pack.index.entries.filter(e=>enabled.includes(e.id)&&e.levels[0]===1);
 const catalog=Object.freeze({set:pack.digest,campaign,entries:Object.freeze(entries)});
 const defs=new Map(entries.map(e=>[e.id,{...pack.definitions[e.id],asset:e.sha256}]));
 function get(id,kind,level=1){
   const d=defs.get(id);
   check(d?.kind===kind&&level>=d.levels[0]&&level<=d.levels[1]);return d;
 }
 // The trusted reader chooses a known handler. No template import path,
 // output function, or grant is read from a downloaded file.
 const spellRows=new Map(),handlers=[...(base?.handlers||[])];
 for(const {id,kind,name,data:d} of defs.values()){
   if(kind!=='spell')continue;
   check(d.template==='ranged-attack'&&d.level===1&&d.classes.includes('wizard'));
   spellRows.set(id,{id,name,classes:d.classes,level:d.level,casting:[[1,'action']],components:'VS',
     range:['point','feet',d.range],duration:[['instant']],attack:['R'],damageTypes:[d.hit.type],tags:[]});
 }
 const edition=base?createHash('sha256').update(JSON.stringify([base.library.edition,pack.digest])).digest('hex'):pack.digest;
 const library=Object.freeze({edition,lookup:id=>spellRows.has(id)?structuredClone(spellRows.get(id)):
   (typeof id==='string'&&!id.includes(':')?base?.library.lookup(id):undefined)});
 
 
 
 return Object.freeze({catalog,library,handlers:Object.freeze(handlers)});
}
module.exports={open};
