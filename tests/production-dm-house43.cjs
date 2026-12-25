'use strict';
// Gate private offline cases by known script hashes and redact all traces.
// Never log failed comparisons, arguments, state, random streams or labels.
const fs=require('node:fs'),path=require('node:path');
const {digest,check}=require('../campaign/rules-expansion/record.cjs');
const directory=path.resolve(__dirname,'../private/campaigns/production-source/house');
const helpers={
  checks43:'a6997721d57a57bb4f87f9b7ee6f9291b05ae6c96a25ecd436c6cf09236e5372',
  earned43:'85ce1a206caca377bba488530b71e2049e704a16ab28827cb83efa721f64217b'
};
const groups={
  tides43:'e6a1adff5d6a405cad0683ad0cbf1a8346257f9d5aee6cfca334de5a6fbadb72',
  jump43:'01006f0c97c613d27f8c10cf91f8c806707ae2ea89edd59e97a54968ab34fe00',
  sanctuary43:'83c16ca3572c4420986a09f9b825ec520c68614e151e596fefc8516f145822ee',
  adjacency43:'e7153b056ffdbe89b6a6fc69451cb4bbb023cccad8212c989e6271fe7d35224f',
  subjects43:'a2780bc404c300e9af78343ca5f868c39f574b4de356afbd8aa6568c849340ee',
  reactions43:'5082c5e589fe45eb6897c8d83a0729ff05b0a1af371fd8d6e8c2cbf2ff070e2e',
  wards43:'c8d5aa5d7e200271c58a3731d6af6829b11ab92de5f8810024f897319a1d285c',
  bindings43:'efe9d9bbe590f68fefcccf165dc889de87a64ecd724e3237c408acf6ee7047a4',
  lifecycle43:'cdef1e35cbceb761062b0f6934f63c17587879b3cb3b7c875c54a7f61597c9de',
  qualification43:'0450648983e02908308578e6e42310030da2bda846656af25b80707a04ce7f8a',
  joined43:'103ada331a7abfdb311c3bdb9e1cf46fb41f74d6cacc4d7c35f79884fda815fe',
  stops43:'14f456e34867593bc449467e050a421121900d709a69c51725170fac3a3e1601',
  hazards43:'0b21059ee816f9ff4539aa26c7c2f28735c71b45d5d869f7b3e717b7bb764c5e',
  encounters43:'3e9af161975953bc5c5b10ccb770cb3a363b109b92a32859bb235dc3ae96edc5',
  actions43:'8e72392081e80480abcd37ac95580a1f9c116091f55c68bf27a05e75a4d24021',
  outcomes43:'ede25821174b0f349ebd5046be14d9ebcafcc9992365840af3033b9545afdac5',
  timers43:'a16ad706ad979f58c765860ab37cafc53850dc1fdb8714cea3cc9c22767f6dd6',
  witness43:'2431f28960295cd2417b26b0cb784b7b0fb5913a924c80215c2d72e81bd87704',
  visits43:'222964eb10f0ca6779845ebc26f63347d1c060d067b2c2bf91273c60d8f4997e',
  boards43:'ce752ed48f6553699219be53bb96c5d3210c62898ecee3051d86f501fcaa9085'
};
function run(){
  const chosen=process.argv.slice(2);
  const ids=chosen.length?chosen:Object.keys(groups);
  check(ids.length&&ids.every(id=>Object.hasOwn(groups,id)));
  const imports=new Set(ids);
  if(ids.some(id=>['hazards43','stops43','lifecycle43','wards43','reactions43','subjects43','bindings43','adjacency43','sanctuary43','jump43','tides43'].includes(id)))imports.add('encounters43');
  const files={};
  for(const [name,hash]of Object.entries({...helpers,...groups})){
    if(!imports.has(name)&&!Object.hasOwn(helpers,name))continue;
    const file=files[name]=path.join(directory,name+'.cjs');
    const meta=fs.lstatSync(file);
    check(fs.realpathSync(file)===file&&meta.isFile()&&meta.nlink===1&&!(meta.mode&0o077)&&
      meta.uid===process.getuid()&&digest(fs.readFileSync(file))===hash);
  }
  const dm=require('../campaign/dm-house43.cjs').open();
  const totals={};
  for(const name of ids){
    const counts=require(files[name]).checks();
    check(Object.values(counts).every(v=>Number.isSafeInteger(v)&&v>=0));
    totals[name]=counts;
  }
  console.log('PASS house.1',dm.revision,dm.rules);
  console.log(JSON.stringify(totals));
}
try{run()}catch(e){
  console.error('Local case failed',e.name,e.stack.split('\n').filter(v=>/^    at /.test(v)).slice(0,6)
    .map(v=>v.match(/([a-z0-9_-]+\.(?:c?js):\d+):\d+/i)?.[1]??'internal'));
  process.exitCode=1;
}
