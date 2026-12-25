'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {load}=require('../../campaign/production-source/actor-specials.cjs');
const {wire,digest}=require('../../campaign/rules-expansion/record.cjs');
const stats={profiles:0,copies:0,initiative:0,turns:0,checks:0,guards:0,repeatChecks:0,
  timedExpiry:0,earlyExpiry:0,endAmounts:0,fractionAmounts:0,denials:0,restores:0,
  retries:0,cancelled:0,verified:0,applied:0};
function read(name){
  const folder=path.resolve(__dirname,'../../private/campaigns/production-source');
  const filename=path.join(folder,name+'.json');
  for(const d of [path.resolve(folder,'../..'),path.dirname(folder),folder,filename]){
    const st=fs.lstatSync(d);
    assert.equal(st.uid,process.getuid());assert(!(st.mode&0o077));
    assert(d===filename?st.isFile()&&st.nlink===1:st.isDirectory());
  }
  return fs.readFileSync(filename,'utf8');
}
function files(){return {cast:read('roster-v2'),fields:read('actor-fields-v1'),profiles:read('profiles'),specials:read('actor-specials-v1')};}
function deny(f){assert.throws(f);stats.denials++;}
function main(){
  const raw=files(),factory=load(raw);
  const roster=JSON.parse(raw.cast).profiles,cards=JSON.parse(raw.profiles).profiles,features=JSON.parse(raw.specials).cases;
  const samples=[];
  for(const k of Object.keys(raw))deny(()=>load({...raw,[k]:raw[k]+' '}));
  for(const v of roster){
    const unit=cards.find(x=>x.id===v.id);
    const policy=features.find(p=>p.source===v.id)?.result;
    const actor={id:'visitor',level:1,scores:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:[],saves:[]};
    const lead={id:'lead',profile:v.id,hp:v.hp};
    const cfg={id:'case',members:[lead],party:[actor],events:[],releases:[]};
    if(v.category==='template'){
      cfg.members.push({...lead,id:'peer',hp:1},{...lead,id:'withdrawn',hp:0});stats.copies++;
    }else deny(()=>factory.open({...cfg,members:[lead,{...lead,id:'copy'}]}));
    if(unit.effect){
      const evidence={actor:{},scene:{}};
      for(const t of unit.effect.all)evidence[t.subject][t.key]=t.is;
      cfg.events.push({id:'decision',actor:actor.id,source:lead.id,trigger:unit.effect.trigger,evidence});
      const changed=structuredClone(cfg);
      changed.events[0].trigger='other';deny(()=>factory.open(changed));
      for(const p of unit.effect.all){
        const invalid=structuredClone(cfg);
        invalid.events[0].evidence[p.subject][p.key]=!p.is;
        deny(()=>factory.open(invalid));stats.guards++;
      }
      const add=(id,cue)=>cfg.releases.push({id,actor:actor.id,source:lead.id,event:'decision',cue});
      if(policy?.kind==='lasting')add('release',policy.until);
      if(policy?.kind==='repeat'){add('retry',policy.retry);add('second',policy.retry);add('early',policy.early);}
      if(cfg.releases.length){
        const bad=structuredClone(cfg);
        bad.releases[0].cue='other';deny(()=>factory.open(bad));
      }
    }
    const api=factory.open(cfg);
    let s=api.start();
    const cmd=(verb,more={})=>({verb,revision:s.revision,request:'step'+s.revision,...more});
    function act(verb,extra={}){
      const command=cmd(verb,extra),before=wire(s),out=api.send(s,command);
      assert.equal(before,wire(s));assert.deepEqual(api.send(out,command),out);
      stats.retries++;s=out;
      return s.entries.at(-1).result;
    }
    const no=(verb,extra={})=>deny(()=>api.send(s,cmd(verb,extra)));
    function resume(){
      const cp=api.checkpoint(s);
      assert.deepEqual(factory.open(cfg).restore(cp.text,cp.head),s);
      stats.restores++;
      const tampered={...s,clock:s.clock+1};
      deny(()=>api.restore(wire(tampered),digest(wire(tampered))));
    }
    function decide(verb,owner,id,faces,bad){
      const pending={owner,id};
      const before=structuredClone(s);
      act(verb,pending);
      no('elapsed',{seconds:1});no('end',{owner:lead.id});
      act('cancel',{owner,proposal:s.pending.proposal});
      assert.deepEqual(s.used,before.used);assert.deepEqual(s.actors,before.actors);
      assert.deepEqual(s.effects,before.effects);assert.deepEqual(s.amounts,before.amounts);stats.cancelled++;
      act(verb,pending);resume();
      const offer={owner,proposal:s.pending.proposal,faces};
      no('confirm',{...offer,owner:'outsider'});
      no('confirm',{...offer,proposal:'other'});no('confirm',{...offer,faces:bad});
      const cp=api.checkpoint(s),command=cmd('confirm',offer);
      const result=act('confirm',offer);
      const expected=api.checkpoint(s).head;
      samples.push({cfg,cp,command,expected});
      no('confirm',offer);no(verb,pending);resume();
      return result;
    }
    no('initiative',{faces:[0]});no('initiative',{faces:[12,13]});
    act('initiative',{faces:[12]});stats.profiles++;stats.initiative++;
    const dex=JSON.parse(raw.fields).profiles.find(x=>x.owner===v.id).scores.find(x=>x.ability==='dex').value;
    assert.equal(s.actors[0].initiative,12+Math.floor(dex/2)-5);
    assert.equal(s.order.length,cfg.members.filter(x=>x.hp).length);
    for(const owner of s.order){
      const current=s.actors.find(m=>m.id===owner);
      assert.equal(current.initiative,s.actors[0].initiative);stats.turns++;
      no('end',{owner:'withdrawn'});no('move',{owner,feet:unit.speed+1});
      if(unit.speed>0){act('move',{owner,feet:unit.speed});no('move',{owner,feet:1});}
      act('end',{owner});
    }
    assert.equal(s.round,2);assert.equal(s.actors[0].spent,0);
    resume();
    if(!unit.effect){no('offer',{id:'decision',owner:lead.id});continue;}
    const baseline=s;
    for(const pass of [false,true]){
      s=baseline;
      const face=unit.effect.check.dc-Number(!pass);
      const formula=policy?.formula;
      const amount=formula?Array.from({length:formula.number},(_,j)=>j?formula.sides:1):[];
      const verdict=decide('offer',lead.id,'decision',{check:[face],amount},{check:[21],amount});
      assert.deepEqual(verdict,{success:pass,total:face});
      stats.checks++;
      if(policy?.kind==='fraction'){
        assert.equal(s.amounts[0].recipient,actor.id);
        assert.equal(s.amounts[0].total,Math.floor(amount.reduce((a,b)=>a+b,0)/(pass?2:1)));
        assert.equal(s.amounts[0].applied,false);stats.fractionAmounts++;
      }
      if(pass||!policy||policy.kind==='fraction'){assert.equal(s.effects.length,0);continue;}
      const active=s.effects[0];
      assert(active.active&&active.recipient===actor.id&&active.source===lead.id);
      assert.deepEqual(active.statuses,policy.statuses??[policy.condition]);
      if(policy.kind==='lasting'){
        const die=policy.aftermath;
        act('elapsed',{seconds:86400});assert(s.effects[0].active);
        decide('release',actor.id,'release',Array(die.number).fill(die.sides),Array(die.number).fill(die.sides+1));
        assert.deepEqual(s.amounts,[{event:'decision',recipient:lead.id,total:die.sides*die.number,applied:false}]);
        assert.equal(s.effects[0].active,false);stats.endAmounts++;
      }else{
        const branch=s;
        act('elapsed',{seconds:policy.duration-1});assert(s.effects[0].active);resume();
        act('elapsed',{seconds:1});assert(!s.effects[0].active);stats.timedExpiry++;
        no('release',{owner:actor.id,id:'retry'});
        s=branch;
        decide('release',actor.id,'early',[],[1]);assert(!s.effects[0].active);stats.earlyExpiry++;
        s=branch;
        for(const [id,n] of [['retry',face],['second',face+1]]){
          const result=decide('release',actor.id,id,[n],[0]);assert.equal(result.ended,n>face);
          assert.equal(s.effects[0].active,n===face);stats.repeatChecks++;
        }
      }
    }
  }
  if(process.argv[2]==='--produce'){
    const fd=Number(process.argv[3]);assert(fd>=3&&fs.fstatSync(fd).isFIFO());
    fs.writeFileSync(fd,wire({stats,samples}));
  }else console.log(wire(stats));
}
function verify(){
  const {stats:t,samples}=JSON.parse(fs.readFileSync(0,'utf8')),factory=load(files());
  for(const {cfg,cp,command,expected} of samples){
    const api=factory.open(cfg),restored=api.restore(cp.text,cp.head);
    const result=api.send(restored,command);
    assert.equal(api.checkpoint(result).head,expected);
    assert.deepEqual(api.send(result,command),result);t.verified++;
  }
  console.log(wire(t));
}
try{if(process.argv[2]==='--verify')verify();else main();}
catch(e){
  const lines=String(e.stack).split('\n').flatMap(t=>t.match(/(?:actor-specials|record|interactions)\.cjs:\d+/g)||[]);
  console.error('Special check failed.',lines.slice(0,5).join(' '));process.exitCode=1;
}
