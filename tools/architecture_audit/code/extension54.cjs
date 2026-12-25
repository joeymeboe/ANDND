'use strict';
// Isolated author pack. Register both releases through the trusted host
// loader, then select one exact identity before the first player is opened.
const fs=require('node:fs'),A=require('node:assert/strict'),path=require('node:path');
const catalog=require('../../../campaign/catalog66/index.cjs');
const {pin}=require('../../../campaign/compiler64/verify.cjs');
const output='private/architecture-audit/5.4/code/',root=fs.mkdtempSync(output+'pack-');
const id='audit-crossroads',dir=path.join(root,id);
const read=name=>JSON.parse(fs.readFileSync(path.join(catalog.root,'pool-road-preview',name+'.json')));
const write=(name,x)=>fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(x));
const m=read('manifest'),p=read('pack'),w=read('world'),title='Crossroads study';
m.id=p.id=id;m.title=p.title=title;
p.events.find(x=>x.id==='arrival').name='Listen at the crossroads';
const test=p.npcs.find(x=>x.id==='e2');
if(test)test.name='Crossroads witness';
w.revision=p.revision=pin(p);
const host=require('../../../campaign/shared-world/data.cjs');
let data,registered;
try{
 fs.mkdirSync(dir);
 for(const k of ['mine','death-house','pool-road-preview'])fs.cpSync(path.join(catalog.root,k),path.join(root,k),{recursive:true});
 write('manifest',m);write('pack',p);write('world',w);write('interiors',read('interiors'));
 write('extra',{});
 A.throws(()=>host.registry(root),/expected manifest/);
 fs.unlinkSync(path.join(dir,'extra.json'));
 const registry=host.registry(root);
 registered=registry.entries;
 A.deepEqual(registered.map(v=>v.id),[id,'pool-road-preview']);
 A.throws(()=>registry.select(id,registered[1].revision));
 A.throws(()=>registry.select('missing',registered[0].revision));
 data=registry.select(id,registered[0].revision);
 A.throws(()=>registry.select(registered[1].id,registered[1].revision));
 data.pack.title='Caller copy';
 data=host.load();
 A.equal(data.pack.title,title);
}finally{fs.rmSync(root,{recursive:true,force:true})}
A.equal(data.pack.id,id);
const {fixture}=require('./journey53.cjs'),f=fixture(undefined,true),{choose,scene,dm}=f;
const src=require('../../../campaign/shared-world/index.cjs').catalog();
A.equal(src.data.pack.id,id);
const across=anchor=>{
 const node=src.nodes[scene().place],to=node.at(node.env.anchors[anchor].at);
 const dirs=new Map([[String(to),null]]),queue=[to];
 for(const q of queue)for(const next of node.byAt.get(String(q)).neighbors)
  if(!dirs.has(String(next))){dirs.set(String(next),q);queue.push(next)}
 for(let q=dirs.get(String(scene().position));q;q=dirs.get(String(q)))
  choose(a=>a.op==='step'&&String(a.target)===String(q));
 choose(a=>a.op==='go'&&dm.linkAnchor(a.target)===anchor);
};
choose('follow');choose('go');choose(a=>a.destination==='street');
A(dm.view(f.state).actions.some(a=>a.label.includes('Listen at the crossroads')));
across('enter-e2');
A.equal(scene().place,'interior-e2');
const psi=()=>f.state.play.sheets.hero.resources.psi,start=psi();
choose(a=>/Exaltation.*Sage.*6 temp HP.*1 psi/.test(a.label));
f.resume();A.equal(psi(),start-1);
A(f.state.play.buffs.some(r=>r.spell==='exp-exaltation'&&r.hp===6));
across('leave-e2');f.resume();A.equal(scene().place,'village-1');A.equal(psi(),start-1);
const result={id,revision:data.revision,head:dm.head(f.state),stepsAndActions:f.state.play.revision,extraRejected:true,paid:1,resumed:true,returned:true,
 registered:registered.map(({id,revision})=>({id,revision})),wrongRevisionRefused:true,rebindRefused:true,copyIsolated:true,scope:'Two registered standard-2014 revisions, one explicit selection through the host registry. Existing geography and new labels. No installation or publication.'};
fs.writeFileSync(output+'extension.json',JSON.stringify(result,null,1));console.log(result);
