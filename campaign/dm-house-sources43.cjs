'use strict';
// No caller-supplied paths. These files contain game-master material.
const fs=require('node:fs'),path=require('node:path');
const {check,digest}=require('./rules-expansion/record.cjs');
const {Area}=require('./game-runtime.cjs');
const pins={
  profiles:'188136a582063d61573174be79d8d35c9ff3f8bb95273287e086fb74cba5f50f',
  rules:'4b8ebe939e99eb5face763184969398ce29ef8b165db1f731f9f56389e7117c7',
  inventory:'fcf9f19b939d3bc486e53e35ee9caa67ed1139b8f04391569710e0d55bb2847c',
  conditions:'68c6943abbd5f2479711884f769ced46071c50fc1e0c7362039c0f2b850860b4'
};
const root=path.resolve(__dirname,'../private');
// The optional utility adapter is a separate development input. Require
// its exact comparison with the core inventory before enabling it.
const additions=Object.freeze({
  perception:'5d4e5be993c347e1dda7b199e495dbf9a41a616d2645fe2f922846d9f4a43944',
  subjects:'74fa76becb640a2c92575d5a540fc7b10745badb3203d94d4b622bc4faa7390b',
  wisdom:'a2281d131a3e34e24785c62180fa3e4a6509538751ce466913915bd24e80e00c'
});
function read(name){
  check(Object.hasOwn(pins,name)||Object.hasOwn(additions,name));
  const file=path.resolve(root,'campaigns',name==='geometry'?'production-maps/house43/geometry.json':
    'production-source/house/'+name+'43.json');
  check(fs.realpathSync(file)===file);
  for(let p=file;p!==path.dirname(root);p=path.dirname(p)){
    const meta=fs.lstatSync(p);
    check(meta.uid===process.getuid()&&!(meta.mode&0o077)&&
      (p===file?meta.isFile()&&meta.nlink===1:meta.isDirectory()));
  }
  const bytes=fs.readFileSync(file);
  check(digest(bytes)===(pins[name]??additions[name]));
  return Area.freeze(JSON.parse(bytes));
}
function sources(){
  const data=Object.fromEntries(Object.keys(pins).map(k=>[k,read(k)]));
  for(const v of Object.values(data)){
    check(v.edition===data.inventory.edition&&v.revision===data.inventory.revision);
  }
  return Object.freeze(data);
}
function wisdom(profiles){
  const doc=read('wisdom');
  check(doc.profiles===pins.profiles&&doc.edition===profiles.edition&&doc.revision===profiles.revision);
  check(Object.keys(doc.saves).length===Object.keys(profiles.profiles).length);
  for(const [id,p]of Object.entries(profiles.profiles)){
    const v=doc.saves[id];
    check(v&&v.source===(profiles.book[p.page]??profiles.item)&&Number.isInteger(v.score)&&
      v.score>=1&&v.score<=30&&v.save===Math.floor((v.score-10)/2));
  }
  return doc.saves;
}
function perception(profiles){
  const doc=read('perception');
  check(doc.profiles===pins.profiles&&doc.edition===profiles.edition&&doc.revision===profiles.revision&&
    Object.keys(doc.facts).length===Object.keys(profiles.profiles).length);
  for(const [id,p] of Object.entries(profiles.profiles)){
    const v=doc.facts[id];
    check(v&&v.source===(profiles.book[p.page]??profiles.item)&&
      Number.isInteger(v.strSave)&&v.strSave>=-5&&v.strSave<=10&&
      ['small','medium','large'].includes(v.size)&&['blindsight','darkvision'].includes(v.vision)&&
      Number.isInteger(v.visionFeet)&&v.visionFeet>0&&
      [v.proneImmune,v.blindImmune,v.canStand].every(b=>typeof b==='boolean')&&
      (!v.canStand||!v.proneImmune&&p.speed>0));
  }
  return doc.facts;
}
module.exports={sources,pins:Object.freeze(pins),additions,subjects:()=>read('subjects'),wisdom,perception};
