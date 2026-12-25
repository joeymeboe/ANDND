'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const root='private/architecture-audit/',dir=root+'5.4/code/';
const dm=require('../../../campaign/dm-house43.cjs').open(),src=require('../../../campaign/shared-world/index.cjs').catalog();
const read=id=>{
 const {state,head}=JSON.parse(fs.readFileSync(root+'5.3/code/'+id+'.json')).data.local.snapshot;
 return dm.restore(state,head);
};
const entries=[],dirs=new Map(),subjects=new Set(),moves=new Set(),visited=new Set();
const C=require('../../../campaign/game-runtime.cjs').Characters,K=C.house43.creator;
let state=dm.start({play:'b'.repeat(32),seed:process.argv.includes("--prints")?2:7,partyBuild:K.party(K.defaults('fighter'),K.defaults('cleric'))});
const inspect=()=>dm.scene(state);
const choice=a=>{
 assert(a,'Missing choice');state=dm.choose(state,{head:dm.head(state),id:a.id});
 if(state.play.pending)choice(inspect().actions.find(v=>v.op==='confirm'));
};
function take(id){
 const sc=inspect(),m=state.play.members[state.play.actor],node=src.nodes[m.place],loc=node.env.anchors[id];
 assert(loc,'Missing anchor '+id+' '+m.place);
 const find=()=>inspect().actions.find(a=>a.op==='subject'&&a.target===id||a.op==='go'&&dm.linkAnchor(a.target)===id);
 assert(find(),'Absent '+id+' '+sc.place);
 const at=node.at(loc.at);
 let tree=dirs.get(String(at));
 if(!tree){
  const queue=[at];tree=new Map([[String(at),null]]);
  for(const q of queue)for(const next of node.byAt.get(String(q)).neighbors)
   if(!tree.has(String(next))){tree.set(String(next),q);queue.push(next)}
  dirs.set(String(at),tree);
 }
 assert(tree.has(String(m.position)),'unreachable '+id);
 for(let q=tree.get(String(m.position));q;q=tree.get(String(q)))
  choice(inspect().actions.find(a=>a.op==='step'&&String(a.target)===String(q)));
 const a=find();assert(a,id);choice(a);
 (a.op==='go'?moves:subjects).add(id);
 visited.add(m.place);visited.add(inspect().place);
 entries.push({id,revision:state.play.revision,head:dm.head(state)});
 console.log(id,state.play.revision);
}
function run(keys){for(const k of keys.split(' '))take(k)}
function retry(action,next){
 for(let i=0;i<30&&!inspect().actions.some(a=>a.target===next||a.op==='go'&&dm.linkAnchor(a.target)===next);i++)take(action);
}
for(const op of ['follow','go','go'])choice(inspect().actions.find(v=>v.op===op&&(op!=='go'||!v.destination||v.destination==='street'||!state.play.started)));
const start=state;
run('e4 look');
if(inspect().actions.some(v=>v.target==='prints'))take('prints');
if(process.argv.includes('--prints')){
 assert(subjects.has('prints'));dm.verifiedEffects(state);
 fs.writeFileSync(dir+'prints.json',JSON.stringify({entries,seed:2}));process.exit();
}
run('persuade');state=start;
run('e2 e4 assure request-help report');state=start;
run('arrival e1 e2 e3 e4 e5 e6 e7 accept knock request-help enter-e4 inspect-e4 leave-e4 enter-e1 inspect-e1 leave-e1 enter-e2 inspect-e2 leave-e2');
retry('force-e3','enter-e3');
run('enter-e3 inspect-e3 ascend-e3 inspect-upper-e3 comfort-e3 descend-e3 leave-e3 enter pray past listen rope church-pass-3 office church-pass-2 church-pass-4 lit church-pass-5 church-pass-8 bed church-pass-9 church-pass-7 chain');
retry('break','pull');retry('pull','church-pass-10');
run('church-pass-10 landing church-pass-1 church-pass-6');
const leave=src.data.pack.links.find(q=>q.from==='church-2'&&q.to==='village-1');
take(leave.id);
for(let n=1;n<=19;n++){
 take('leg-'+n);
 if(n===11)take('post');
}
run('trail west east large fire tale');
const ready=state;
take('insult');assert(state.play.fight);state=ready;
for(let n=19;n>=1;n--)take('back-leg-'+n);
run('enter follow');take(leave.id);take('goal');
const expected=src.data.pack,report={entries,subjects:[...subjects],moves:[...moves],visited:[...visited],
 absent:[...expected.events,...expected.npcs,...expected.encounters,expected.objective].filter(a=>!subjects.has(a.id)).map(a=>a.id)};
dm.verifiedEffects(state);
fs.writeFileSync(dir+'village.json',JSON.stringify(report,null,1));
console.log(report.absent,subjects.size,moves.size,visited.size);
