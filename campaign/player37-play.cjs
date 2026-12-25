'use strict';
const fs=require('node:fs'),path=require('node:path');
const {Area:A,Characters:C}=require('./game-runtime.cjs');
const {check,digest,fields}=require('./rules-expansion/record.cjs');
const index=['Stage presence','Investigation','Animal training','Language','Intimidation','Wrestling','Counter'];
const fmt='andnd.relay-checkpoint.1';
function serialize({seed,s,api}){
  const data=A.canonical({format:fmt,seed,save:api.checkpoint(s)});
  return {data,receipt:digest(data)};
}
function resume(data,receipt){
  check(typeof data==='string'&&digest(data)===receipt);
  const doc=A.parse(data,256*1024,6);
  fields(doc,['format','seed','save']);fields(doc.save,['text','head']);
  check(doc.format===fmt&&A.canonical(doc)===data);
  throw Error('Historical replay unavailable.');
}
function privateFile(id,ext){
  check(typeof id==='string'&&/^[a-z][a-z0-9-]{0,49}$/.test(id));
  const dir=path.resolve(__dirname,'../private/player-content');
  const owner=fs.lstatSync(dir);
  check(fs.realpathSync(dir)===dir&&owner.isDirectory()&&owner.uid===process.getuid()&&!(owner.mode&0o077));
  return path.join(dir,id+ext);
}
function load(id,receipt){
  const file=privateFile(id,'.relay'),st=fs.lstatSync(file);
  check(st.isFile()&&st.uid===process.getuid()&&!(st.mode&0o077)&&st.nlink===1&&st.size<=256*1024);
  return resume(fs.readFileSync(file,'utf8'),receipt);
}
const sample=n=>n===1?{background:'Traveler',skills:['Athletics','Intimidation'],kit:'unarmed'}:
  n===3?{club:7}:[4,8,12,16,19].includes(n)?{gains:['int','dex']}:{};



