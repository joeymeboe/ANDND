// Private authoring inputs only. No output contains names, text, positions,
// role IDs or decisions. Every state and every recipient is disposable.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {load}=require('../../campaign/production-source/actor-trials.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const folder=path.resolve(__dirname,'../../private/campaigns/production-source');
const copy=structuredClone,raw=JSON.stringify;
const expanded=process.argv.includes('--expanded');
let stage='input';
const stats={profiles:0,templates:0,abilityTrials:0,skillTrials:0,saveTrials:0,immunities:0,rangeTrials:0,
  perceptionTrials:0,stationary:0,alternateModes:0,slotTracks:0,slotDebits:0,slotDeclines:0,
  resistanceUses:0,pendingRestores:0,crossGroup:0,visits:0,reports:0,retired:0,
  retries:0,refusals:0,restores:0,freshContinuations:0,productionChanges:0};
function owner(p,dir=false){
  const stat=fs.lstatSync(p);
  assert.equal(stat.uid,process.getuid());assert.equal(stat.mode&0o077,0);
  assert(dir?stat.isDirectory():stat.isFile()&&stat.nlink===1);
}
function read(name){
  owner(folder,true);
  const file=path.join(folder,name+'.json');
  owner(file);return fs.readFileSync(file);
}
function deny(fn){assert.throws(fn);stats.refusals++;}
function altered(b,fn){const q=JSON.parse(b);fn(q);return Buffer.from(raw(q)+'\n');}
function files(){
  return {cast:read('roster-v2'),data:read('actor-fields-v1'),sites:read('actor-sites-v1'),
    ...(expanded?{lines:read('actor-lines-v1')}:{})};
}
function run(){
  const input=files(),factory=load(input);
  const cast=JSON.parse(input.cast),profiles=JSON.parse(input.data).profiles;
  const legacy=expanded?load({cast:input.cast,data:input.data,sites:input.sites}):null;
  if(expanded){
    deny(()=>load({...input,lines:altered(input.lines,d=>d.permissions.push('play'))}));
    deny(()=>load({...input,lines:null}));
    for(const row of JSON.parse(input.lines).records)for(const f of row.additions){
      if(f.kind==='passive')cast.profiles.find(p=>p.id===row.owner).passive={value:f.value};
      else profiles.find(p=>p.owner===row.owner).features.push(f);
    }
  }
  const sites=new Map();
  for(const [group,pages] of Object.entries(JSON.parse(input.sites).groups)){
    for(const page of pages)for(const row of page.sites){
      if(!row.lexical||row.context==='heading')continue;
      if(!sites.has(row.lexical))sites.set(row.lexical,[]);
      sites.get(row.lexical).push({site:row.id,group,page:page.unit});
    }
  }
  deny(()=>load({...input,data:altered(input.data,d=>d.permissions.push('play'))}));
  deny(()=>load({...input,sites:altered(input.sites,d=>d.authority='play')}));
  deny(()=>load({...input,cast:input.cast.subarray(1)}));
  deny(()=>load({...input,sites:Buffer.from('')}));deny(()=>load({...input,extra:null}));
  const fresh=[];
  function setup(p){
    const points=sites.get(p.owner),first=points[0],other=points.find(x=>x.group!==first.group);
    const second=other||points.find(x=>x.page!==first.page)||first;
    const cohort=p.category==='template'?['lead','peer','third']:['lead'];
    const spec={scenario:'rehearsal',members:cohort.map(id=>({id,definition:p.owner})),
      visits:[first,second,first].map((q,i)=>({id:'visit'+i,participants:cohort.map(actor=>({actor,site:q.site}))})),
      events:[{id:'witness',visit:'visit0',present:['lead'],shareable:true},
        {id:'private',visit:'visit0',present:['lead'],shareable:false}]};
    const api=factory.rehearse(spec);
    if(other)stats.crossGroup++;
    const wrong=copy(spec);
    wrong.visits[0].participants[0].site=sites.get(profiles.find(q=>q.owner!==p.owner).owner)[0].site;
    deny(()=>factory.rehearse(wrong));
    const double=copy(spec);
    double.members.push({id:p.category==='individual'?'second':'peer',definition:p.owner});
    deny(()=>factory.rehearse(double));
    deny(()=>factory.rehearse({...spec,unknown:1}));
    deny(()=>factory.rehearse({...spec,events:[{...spec.events[0],present:['absent']}]}));
    return {api,spec};
  }
  for(const p of profiles){
    const parent=cast.profiles.find(a=>a.id===p.owner);
    const {api,spec}=setup(p);
    let s=api.start();
    stats.profiles++;
    const snap=()=>api.checkpoint(s);
    const view=(actor='lead')=>api.view(s,actor);
    const command=(verb,body={})=>({verb,request:'step'+s.revision,revision:s.revision,visit:s.visit,...body});
    const no=(verb,body={})=>deny(()=>api.send(s,command(verb,body)));
    const act=(verb,body={})=>{
      const old=raw(s),cmd=command(verb,body);
      const advanced=api.send(s,cmd);
      assert.equal(raw(s),old);
      assert.equal(advanced.revision,s.revision+1);
      s=advanced;
      assert.deepEqual(api.send(s,cmd),s);
      stats.retries++;
      return s.entries.at(-1).result;
    };
    const bad=(verb,body={})=>no(verb,{actor:'lead',...body});
    const step=(verb,body={})=>act(verb,{actor:'lead',...body});
    const round=()=>act('round');
    const arrive=visit=>{act('arrive',{visit});stats.visits++;};
    const cold=()=>{
      const {text,head}=snap();
      assert.deepEqual(api.restore(text,head),s);
      s=api.restore(text,head);
      stats.restores++;
      if(s.pending)stats.pendingRestores++;
    };
    const coldSample=(verb,body)=>{
      const checkpoint=snap(),cmd=command(verb,body);
      fresh.push({spec,checkpoint,cmd,expected:api.checkpoint(api.send(s,cmd)).head});
    };
    stage='visit';
    deny(()=>view());
    no('arrive',{visit:'visit1'});
    arrive('visit0');cold();
    act('observe',{event:'private'});act('observe',{event:'witness'});
    assert.equal(view().memory.length,2);
    no('observe',{event:'witness'});
    bad('report',{event:'witness',to:'lead'});
    bad('report',{event:'private',to:'peer'});
    bad('retire',{actor:'absent'});
    bad('reserve',{level:1});
    bad('ward',{condition:'unknown'});
    bad('range',{feet:1,sense:'unknown'});
    bad('perception',{sense:'unknown',dc:1});
    stage='ability';
    for(const f of p.scores){
      for(const face of [10,11]){
        round();
        const total=face+Math.floor(f.value/2)-5;
        const q={kind:'ability',name:f.ability,face,dc:11+Math.floor(f.value/2)-5};
        if(face===10)bad('check',{...q,face:0});
        assert.deepEqual(step('check',q),{total,success:face===11});
        bad('check',q);
        stats.abilityTrials++;
      }
    }
    stage='skill';
    for(const f of p.features.filter(f=>['save','skill'].includes(f.kind))){
      const dc=11+f.total;
      for(const face of [10,11]){
        round();
        const q={kind:f.kind,name:f.name,dc,face};
        bad('check',{...q,bonus:100});
        bad('check',{...q,name:'unsupported'});
        assert.deepEqual(step('check',q),{total:f.total+face,success:face===11});
        stats[f.kind+'Trials']++;
        const ticket=s.entries.at(-1).command.request;
        if(f.kind==='save'){
          assert.deepEqual(api.saveOutcome(s,'lead',ticket),{rolled:face===11,effective:s.pending?null:face===11});
          assert.throws(()=>api.saveOutcome(s,'peer',ticket));
        }else assert.throws(()=>api.saveOutcome(s,'lead',ticket));
        if(s.pending){
          assert.equal(f.kind,'save');assert.equal(face,10);
          assert.equal(s.pending.kind,'resist');
          cold();
          const before=view().actor.reserve;
          assert.deepEqual(step('decline',{proposal:s.pending.proposal}),{kind:'resist',accepted:false,amount:0});
          assert.equal(view().actor.reserve,before);
          assert.deepEqual(api.saveOutcome(s,'lead',ticket),{rolled:false,effective:false});
        }
      }
    }
    if(parent.resistance){
      const f=p.features.find(q=>q.kind==='save');
      assert(f);
      const q={kind:f.kind,name:f.name,dc:11+f.total,face:10};
      for(let i=parent.resistance.value;i>0;i--){
        round();step('check',q);
        assert.equal(s.pending.kind,'resist');cold();
        const body={actor:'lead',proposal:s.pending.proposal};
        coldSample('accept',body);
        no('round');no('arrive',{visit:'visit1'});
        bad('accept',{proposal:'other'});
        assert.deepEqual(act('accept',body),{kind:'resist',accepted:true,amount:1});
        assert.deepEqual(api.saveOutcome(s,'lead',body.proposal),{rolled:false,effective:true});
        assert.equal(view().actor.reserve,i-1);
        no('accept',body);
        stats.resistanceUses++;
      }
      round();step('check',q);assert.equal(s.pending,null);
    }
    stage='features';
    if(expanded){
      const total=parent.passive.value;
      for(const plus of [0,1]){
        assert.deepEqual(step('perception',{sense:'ordinary',dc:total+plus}),{total,success:plus===0});
        stats.perceptionTrials++;
      }
      const prior=legacy.rehearse(spec),snapshot=snap(),before=prior.checkpoint(prior.start());
      deny(()=>prior.restore(snapshot.text,snapshot.head));
      deny(()=>api.restore(before.text,before.head));
    }
    for(const f of p.features){
      if(f.kind==='ward'){
        for(const condition of f.conditions){
          assert.deepEqual(step('ward',{condition}),{immune:true});stats.immunities++;
        }
      }else if(f.kind==='sense'){
        for(const offset of [-1,0,1]){
          const expected={within:offset<=0};
          if(f.limit==='blind-beyond')expected.blindBeyond=offset>0;
          assert.deepEqual(step('range',{sense:f.sense,feet:f.feet+offset}),expected);
          stats.rangeTrials++;
        }
        bad('range',{sense:f.sense,feet:-1});
      }else if(f.kind==='keen'){
        for(const sense of f.senses)for(const plus of [5,6]){
          const total=parent.passive.value+5;
          assert.deepEqual(step('perception',{sense,dc:parent.passive.value+plus}),{total,success:plus===5});
          stats.perceptionTrials++;
        }
      }else if(f.kind==='still'){
        round();step('stationary');
        assert(view().actor.stationary);
        bad('stationary');
        if(parent.speed>0){
          step('move',{mode:'walk',feet:1});
          assert(!view().actor.stationary);bad('stationary');
        }else bad('move',{mode:'walk',feet:1});
        stats.stationary++;
      }else if(f.kind==='speed'){
        round();
        if(parent.speed>0)step('move',{mode:'walk',feet:1});
        const used=view().actor.spent;
        bad('move',{mode:f.mode,feet:f.feet+1-used});
        step('move',{mode:f.mode,feet:f.feet-used});
        assert.equal(view().actor.spent,f.feet);bad('move',{mode:f.mode,feet:1});
        stats.alternateModes++;
      }
    }
    stage='resource';
    round();bad('reserve',{level:10});
    const snapshotPeer=p.category==='template'?view('peer').actor:null;
    for(const f of p.features.filter(f=>f.kind==='slot')){
      stats.slotTracks++;
      round();
      const q={level:f.level};
      step('reserve',q);cold();
      const recorded={actor:'lead',proposal:s.pending.proposal};
      no('round');no('arrive',{visit:'visit1'});bad('retire');bad('reserve',q);
      bad('accept',{proposal:'stale'});
      no('accept',{...recorded,actor:'peer'});
      assert.deepEqual(act('decline',recorded),{kind:'slot',accepted:false,amount:0});
      stats.slotDeclines++;
      assert.equal(view().actor.slots.find(v=>v.level===f.level).left,f.count);
      for(let i=f.count;i>0;i--){
        round();step('reserve',q);
        const payment={actor:'lead',proposal:s.pending.proposal};
        if(i===f.count){coldSample('accept',payment);cold();}
        assert.deepEqual(act('accept',payment),{kind:'slot',accepted:true,amount:1});
        assert.equal(view().actor.slots.find(v=>v.level===f.level).left,i-1);
        bad('reserve',q);no('accept',payment);
        stats.slotDebits++;
      }
      cold();round();bad('reserve',q);
    }
    stage='continuity';
    const retained=view().actor;
    if(snapshotPeer)assert.deepEqual(view('peer').actor.slots,snapshotPeer.slots);
    coldSample('arrive',{visit:'visit1'});
    arrive('visit1');cold();
    assert.equal(view().memory.length,2);assert.deepEqual(view().actor.slots,retained.slots);
    assert.equal(view().actor.reserve,retained.reserve);
    no('arrive',{visit:'visit0'});
    if(snapshotPeer){
      stats.templates++;
      assert.deepEqual(view('peer').memory,[]);
      bad('report',{event:'private',to:'peer'});
      step('report',{event:'witness',to:'peer'});stats.reports++;
      assert.deepEqual(view('peer').memory,[{owner:'peer',event:'witness',by:'lead',source:'report'}]);
      bad('report',{event:'witness',to:'peer'});
      bad('report',{actor:'peer',event:'witness',to:'third'});
      assert.deepEqual(view('third').memory,[]);
      step('retire',{actor:'third'});stats.retired++;deny(()=>view('third'));
    }else bad('retire');
    arrive('visit2');cold();
    if(snapshotPeer){
      deny(()=>view('third'));
      assert.equal(view('peer').memory[0].source,'report');
    }
    assert.equal(view().memory.length,2);assert.deepEqual(view().actor.slots,retained.slots);
    assert.equal(view().actor.reserve,retained.reserve);
    const {text,head}=snap();
    deny(()=>api.restore(text,'0'.repeat(64)));
    for(const change of [v=>v.memory[0].owner='absent',v=>v.members[0].reserve=10,
       v=>v.entries.at(-1).command.visit='visit0',v=>v.members[0].stationary=true,v=>v.index=1]){
      const item=copy(s);change(item);const wire=raw(item);
      deny(()=>api.restore(wire,digest(wire)));
    }
    const other=factory.rehearse({...spec,scenario:'another'});
    deny(()=>other.restore(text,head));
  }
  stage='remaining';
  if(process.argv[2]==='--produce'){
    const pipe=Number(process.argv[3]);
    assert(Number.isSafeInteger(pipe)&&pipe>=3&&fs.fstatSync(pipe).isFIFO());
    fs.writeFileSync(pipe,raw({fresh,stats}));
    return;
  }
  process.stdout.write(raw(stats)+'\n');
}
function verify(){
  const {fresh,stats:prior}=JSON.parse(fs.readFileSync(0,'utf8'));
  const factory=load(files());
  assert.equal(fresh.length,prior.slotTracks+prior.resistanceUses+prior.profiles);
  for(const {spec,checkpoint,cmd,expected} of fresh){
    const api=factory.rehearse(spec);
    const restored=api.restore(checkpoint.text,checkpoint.head);
    const next=api.send(restored,cmd);
    assert.equal(api.checkpoint(next).head,expected);
    if(restored.pending?.kind==='resist'){
      assert.deepEqual(api.saveOutcome(next,cmd.actor,cmd.proposal),{rolled:false,effective:true});
    }
    assert.deepEqual(api.send(next,cmd),next);
    prior.freshContinuations++;
  }
  console.log(JSON.stringify(prior,null,2));
}
try{
  if(process.argv.includes('--verify'))verify();
  else run();
}catch(e){
  const lines=String(e.stack).split('\n').flatMap(line=>line.match(/(?:actor-trials|record)\.cjs:\d+/g)||[]);
  console.error('Private actor check failed.',stage,lines.slice(0,4).join(' '));
  process.exitCode=1;
}
