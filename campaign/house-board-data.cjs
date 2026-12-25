'use strict';
// Read only the archived encounter dimensions. No playable intro reader.
const fs=require('node:fs'),path=require('node:path');
const {Area:A}=require('./game-runtime.cjs');
const {check,digest}=require('./rules-expansion/record.cjs');
const source='71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a';
const root=path.resolve(__dirname,'../private');
function read(name,pin){
  const file=path.join(root,'campaigns',name);
  check(fs.realpathSync(file)===file);
  for(let p=file;p!==path.dirname(root);p=path.dirname(p)){
    const m=fs.lstatSync(p);
    check(m.uid===process.getuid()&&!(m.mode&0o077)&&(p===file?m.isFile()&&m.nlink===1:m.isDirectory()));
  }
  const raw=fs.readFileSync(file);
  check(digest(raw)===pin);
  return raw.toString('utf8');
}
module.exports={map:()=>A.read(read('production-maps/intro.andnd',source)).encounter.map};
