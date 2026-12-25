// The Lantern Relay. Original desktop checkpoints for an independently
// reviewed class. No Android saves, authorities or live campaign data load here.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {Area:A,Characters:C,AreaPlay:P,AreaStore:V,DMRules:R}=require('./game-runtime.cjs');
const {check,plain,fields,key,integer,digest}=require('./rules-expansion/record.cjs');
const {openClubs}=require('./player-history.cjs');
const {calculate}=require('./player-advancement.cjs');
const {prepare}=require('./club-lab31.cjs');
const content=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../game/player-content.js'),'utf8')+
  '\n;PlayerContent',{Area:A,Characters:C});
const hash=x=>digest(A.canonical(x));
const equal=(x,y)=>A.canonical(x)===A.canonical(y);
const limit=128*1024;
const stops=[
  'Quarry road','Woven bridge','Old toll house','Paper market','Wool hall',
  'Sawyer’s yard','Crooked gate','Plum orchard','Wagon court','Old canal',
  'Mirror quay','Rose garden','Limestone steps','Glass hill','Lower lift',
  'Snow gate','High meadow','Wind tunnel','Sky bridge','Summit light'
];
const adventures=Object.freeze({
  'The-Mill-Bell':'29a3c03335868f6a668c9be9c1d5cce6c75e6aed9ba0e0baaf50ba6bd8f7ee58',
  'High-Water':'d916f9f3c98c5a41b4c944027fb6c889d0ca846a3e9d9dcc0279aadbccf39a46',
  'The-Mill-Bell-Wharf':'1da6bcf1ba11db617654cc3acfdee96689e7ec1bbd5440941f2b9d5e2bb6d3bc'
});
function local(options){
  const dir=path.resolve(__dirname,'../private/player-content');
  const owner=fs.lstatSync(dir);
  check(fs.realpathSync(dir)===dir&&owner.isDirectory()&&owner.uid===process.getuid()&&!(owner.mode&0o077));
  const read=name=>{
    const p=path.join(dir,name),st=fs.lstatSync(p);
    check(st.isFile()&&st.uid===owner.uid&&!(st.mode&0o077)&&st.nlink===1&&st.size<=524288);
    return new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(p));
  };
  const pages=Array.from({length:11},(_,i)=>read('p'+String(i+1).padStart(2,'0')+'.txt'));
  return open({text:read('Pugilist-3.5.json'),index:read('pugilist-35-source-trace.json'),pages},options);
}
function open(source,{study,seed}){
  check(key(study)&&integer(seed,0,0xffffffff));
  const {text,index,pages}=source;
  const planner=openClubs(text,index,study,pages),clubRules=prepare({text,index,pages});
  const pack=A.freeze(content.read(text));
  const format='andnd.lantern-relay.1';
  const scope=hash([format,study,seed,digest(text),digest(index),R.version,stops]);
  function wire(commands){return A.canonical({format,scope,commands})}
  function restore(raw,head){
    check(typeof raw==='string'&&A.size(raw)<=limit&&digest(raw)===head);
    const data=A.parse(raw,limit,12);fields(data,['format','scope','commands']);
    check(data.format===format&&data.scope===scope&&Array.isArray(data.commands)&&
      data.commands.length<=160&&wire(data.commands)===raw);
    throw Error('Unverified historical rehearsal');
  }
  return Object.freeze({restore});
}
module.exports={local,open,adventures};
