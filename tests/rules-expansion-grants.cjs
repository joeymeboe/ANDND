'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const C=vm.runInNewContext(['spell-data','characters'].map(n=>
  fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n')+'\nCharacters');
const M=require('../campaign/rules-expansion/modifiers.cjs').createModifiers(C);
const {digest}=require('../campaign/rules-expansion/record.cjs');
const actor='hero',decision='tryone';
const scope=()=>({id:'trial',actors:[C.intro('wizard'),C.intro('fighter','ally')],
  grants:[{id:'g',type:'guidance',actor},{id:'i',type:'inspiration',actor,sides:8},
          {id:'r',type:'resistance',actor}],
  decisions:['tryone','trytwo','trythree','save','another'].map((id,i)=>i<3?
    {id,actor,check:{kind:'skill',skill:'Insight',ability:'wis',dc:22,advantage:1},
      effects:{lucky:true},grants:['g','i']}:
    {id,actor,check:{kind:'save',ability:'dex',dc:16},effects:{bless:true,bane:true},grants:['r','i']})
});
const commands=[
  ['prepare'],['cancel'],['prepare'],['roll',{faces:[1,5],reroll:{index:0,face:12}}],
  ['confirm',{bonus:{}}],['prepare'],['roll',{faces:[1,1],reroll:{index:1,face:1}}],
  ['confirm',{bonus:{guidance:2,inspiration:3}}],['prepare'],['roll',{faces:[20,3]}],
  ['confirm',{bonus:{}}],['prepare'],['roll',{faces:[14],bane:4}],
  ['confirm',{bonus:{bless:1,resistance:4}}],['prepare'],['roll',{faces:[2],bane:1}],
  ['confirm',{bonus:{}}]
].map(([verb,more],revision)=>({verb,actor,decision:revision<5?decision:
  revision<8?'trytwo':revision<11?'trythree':revision<14?'save':'another',
  revision,request:'r'+revision,...more}));
const s=M.session(scope());
const chain=[s.start()];
for(const cmd of commands)chain.push(s.send(chain.at(-1),cmd));
const records=chain.map(s.checkpoint);
if(process.argv[2]==='produce'){
  process.stdout.write(JSON.stringify(records));
}else{
  assert.equal(process.argv[2],'verify');
  const previous=JSON.parse(fs.readFileSync(0,'utf8'));
  assert.deepEqual(previous,records);
  let refused=0;
  function no(fn){assert.throws(fn);refused++;}
  const foreign=M.session({...scope(),id:'elsewhere'});
  for(const [i,{text,head}] of previous.entries()){
    const restored=s.restore(text,head);
    assert.deepEqual(restored,chain[i]);
    assert.deepEqual(commands.slice(i).reduce(s.send,restored),chain.at(-1));
    no(()=>foreign.restore(text,head));
    no(()=>s.restore(text,records[(i+1)%records.length].head));
    for(const field of ['revision','pending','spent','settled','basis']){
      const fake=JSON.stringify({...restored,[field]:'untrusted'});
      no(()=>s.restore(fake,digest(fake)));
    }
    if(i){
      const cmd=commands[i-1];
      assert.deepEqual(s.send(restored,cmd),restored);
      no(()=>s.send(restored,{...cmd,actor:'ally'}));
      no(()=>s.send(restored,{...cmd,request:'again'}));
    }
  }
  const end=chain.at(-1);
  assert.deepEqual(chain[5].spent,[]);
  assert.deepEqual(chain[8].spent,['g','i']);
  assert.deepEqual(end.spent,['g','i','r']);
  assert.deepEqual(end.entries.filter(e=>e.result).map(e=>[e.result.total,e.result.success]),
    [[16,false],[10,false],[24,true],[17,true],[3,false]]);
  const bad=(i,more)=>no(()=>s.send(chain[i],{...commands[i],...more}));
  bad(0,{actor:'ally'});bad(0,{effects:{guidance:true}});
  bad(3,{faces:[1,5],reroll:{index:1,face:20}});
  bad(4,{verb:'cancel'});bad(4,{verb:'roll',faces:[20,20]});
  bad(4,{bonus:{inspiration:9}});bad(4,{faces:[20,20]});
  bad(5,{decision});bad(10,{bonus:{guidance:1}});bad(10,{bonus:{inspiration:2}});
  bad(13,{bonus:{inspiration:4}});bad(16,{bonus:{resistance:2}});
  const forged=structuredClone(end);
  forged.entries[4].result.total++;
  no(()=>s.restore(JSON.stringify(forged),digest(JSON.stringify(forged))));
  for(const change of [
    x=>x.grants.push(x.grants[0]),x=>x.grants[1].sides=7,x=>x.grants[0].actor='ally',
    x=>x.decisions[2].effects.guidance=true,x=>x.decisions[0].grants.push('g'),
    x=>x.decisions[0].grants.push('r'),x=>x.decisions[0].grants=['missing'],
    x=>x.decisions[2].actor='ally',x=>x.decisions[0].check.dc=0
  ]){const cfg=scope();change(cfg);no(()=>M.session(cfg));}
  const fractured=scope();
  const copy=M.session(fractured);
  fractured.grants[0].actor='ally';
  assert.deepEqual(commands.reduce(copy.send,copy.start()),end);
  console.log('PASS',previous.length,'independent prefix restores,',commands.length,
    'exact retries, 3 single uses, 5 final decisions,',refused,'refusals.');
}
