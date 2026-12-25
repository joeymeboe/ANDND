'use strict';
// Reuse only the two content-pinned disposable route helpers already used
// by the connected-floor check. No player file, captured state or writer.
const {readFileSync,lstatSync,realpathSync}=require('node:fs');
const {join,resolve}=require('node:path');
const {compileFunction}=require('node:vm');
const {createRequire}=require('node:module');
const {check,digest}=require('../campaign/rules-expansion/record.cjs');
const root=resolve(__dirname,'../private/campaigns/production-source/house');
const pins={
 'checks43.cjs':'a6997721d57a57bb4f87f9b7ee6f9291b05ae6c96a25ecd436c6cf09236e5372',
 'earned43.cjs':'85ce1a206caca377bba488530b71e2049e704a16ab28827cb83efa721f64217b'
};
function helper(name,replace){
  const file=join(root,name),stat=lstatSync(file);
  check(realpathSync(file)===file&&stat.uid===process.getuid()&&!(stat.mode&0o077)&&stat.isFile()&&stat.nlink===1);
  const text=readFileSync(file);
  check(digest(text)===pins[name]);
  const base=createRequire(file),m={exports:{}};
  compileFunction(text.toString(),['module','require'])(m,id=>replace(id,base)??base(id));
  return m.exports;
}
function route(host,draft){
  const f=helper('checks43.cjs',(id,r)=>r.resolve(id)===require.resolve('../campaign/dm-house43.cjs')?{open:()=>host.dm}:null);
  let party;
  const use={...f,player:seed=>party=f.player(seed,draft)};
  const earned=helper('earned43.cjs',id=>id==='./checks43.cjs'?use:null);
  try{earned.earn()}catch(e){
    const s=party?.s()?.play;
    throw Error('Route held at decision '+(s?.revision??0)+' battle '+!!s?.fight+' ending '+!!s?.ending+' '+e.name);
  }
  return party;
}
module.exports={route};
// Walk back on the witnessed path until the original companion is in reach.
// The reader still verifies all steps, crossings, adjacency and occupancy.
function regroup(a){
  const s=()=>a.s().play,here=()=>s().members.hero.place===s().members.ally.place;
  const seen=s().members.hero.visited.slice(),goal=seen.indexOf(s().members.ally.place);
  for(let i=seen.length-2;!here()&&i>=goal&&goal>=0;i--){
    const door=a.offers().find(c=>c.op==='go'&&c.destination===seen[i]);
    check(door);a.choose('go',door.target);
  }
  check(here());
  const {cells,occupied}=a.d.walkGraph(a.s());
  const by=new Map(cells.map(c=>[c.at.join(),c]));
  const start=s().members.hero.position,queue=[[start,[]]],visited=new Set();
  for(const [position,path] of queue){
    const key=position.join();
    if(visited.has(key))continue;
    visited.add(key);
    const cell=by.get(key);
    if(!cell)continue;
    if(cell.neighbors.some(q=>q.join()===occupied?.join())){
      for(const p of path){
        const step=a.offers().find(c=>c.op==='step'&&c.target.join()===p.join());
        check(step);a.send(step);
      }
      a.choose('switch');
      return;
    }
    for(const p of cell.neighbors)queue.push([p,[...path,p]]);
  }
  check(false);
}
module.exports.regroup=regroup;
