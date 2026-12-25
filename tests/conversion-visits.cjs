'use strict';
// A pipe carries only disposable private inputs and receipts. Never log a case.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict');
const {bind}=require('../campaign/conversion/visits.cjs');
const {digest}=require('../campaign/rules-expansion/record.cjs');
const C=vm.runInNewContext(['spell-data','characters'].map(n=>
  fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n')+'\nCharacters');
const actors=['guard','mage','nearby','later','absent'].map(id=>C.intro(id==='guard'?'fighter':'wizard',id));
let denied=0, restored=0, retried=0, gateRefusals=0;
const no=fn=>{assert.throws(fn);denied++;};
function altered(obj,mutate){const y=structuredClone(obj);mutate(y);return y;}
function run({text,head,suites,previous}){
  const host=bind(C,text,head),batch=JSON.parse(text);
  const cases=new Map(batch.items.map(d=>[d.id,d]));
  no(()=>bind(C,text+' ',head));
  no(()=>bind(C,text,'0'.repeat(64)));
  for(const change of [
    x=>x.scope='live',x=>x.items[0].cue='content',x=>x.items[0].all[0].is=1,
    x=>x.items[0].onPass.audience='all',x=>x.items[0].check.kind='automatic',
    x=>x.items[0].check.advantage=1,x=>x.items[0].all.push(x.items[0].all[0]),
    x=>x.items[1]=x.items[0],x=>x.reportable.push(x.items[0].id),x=>x.items[0].proof='',
    x=>x.items[1].trigger=x.items[0].trigger,x=>x.items[1].onPass=x.items[0].onPass
  ]){
    const candidate=JSON.stringify(altered(batch,change))+'\n';
    no(()=>bind(C,candidate,digest(candidate)));
  }
  const traces=[];
  for(const [i,suite] of suites.entries()){
    const {id,visits,rolls}=suite,scope={id,actors,visits};
    const trial=host.journey(scope),other=host.journey({...scope,id:'foreign'});
    for(const change of [
      v=>v.present.splice(v.present.indexOf(v.actor),1),v=>v.witnesses.push('absent'),
      v=>v.witnesses.push(v.actor),v=>v.authority=true,v=>v.adjustment=2,v=>v.decision='unknown'
    ])no(()=>host.journey({...scope,visits:altered(visits,vs=>change(vs[0]))}));
    no(()=>host.journey({...scope,visits:[...visits,{...visits[0],id:'another'}]}));
    no(()=>host.journey({...scope,actors:[...actors,actors[0]]}));
    const snapshots=[];
    let state=trial.start();
    function save(){
      const cp=trial.checkpoint(state);
      const old=previous?previous[i][snapshots.length]:cp;
      assert.deepEqual(old,cp);
      state=trial.restore(old.text,old.head);
      restored++;
      no(()=>other.restore(cp.text,cp.head));
      no(()=>trial.restore(cp.text,'0'.repeat(64)));
      const bad=JSON.parse(cp.text);
      bad.memories.push({owner:'absent',fact:'forged'});
      no(()=>trial.restore(JSON.stringify(bad),digest(JSON.stringify(bad))));
      if(state.pending){
        const changed=JSON.parse(cp.text);
        changed.pending.plan.modifier++;
        no(()=>trial.restore(JSON.stringify(changed),digest(JSON.stringify(changed))));
      }
      snapshots.push(cp);
    }
    for(const [j,v] of visits.entries()){
      const task=cases.get(v.decision),faces=rolls[j];
      function packet(verb,extra={}){
        const revision=state.revision;
        const context={visit:v.id,actor:v.actor,play:id,proof:task.proof,revision};
        if(verb==='report')Object.assign(context,{actor:extra.actor??v.actor,source:extra.source,
          to:extra.to,present:v.present});
        else if(verb!=='cancel')Object.assign(context,{trigger:task.trigger,present:v.present,
          witnesses:v.witnesses,evidence:task.all.map(p=>({
            subject:p.subject,id:p.subject==='actor'?v.actor:v.id,key:p.key,value:p.is
          })).reverse()});
        return [context,{visit:v.id,actor:v.actor,verb,revision,request:'q'+revision,...extra}];
      }
      function accept([ctx,cmd]){
        const old=JSON.stringify(state);
        const next=trial.send(state,ctx,cmd);
        assert.equal(JSON.stringify(state),old);
        assert.deepEqual(trial.send(next,ctx,cmd),next);
        retried++;
        no(()=>trial.send(next,ctx,{...cmd,actor:'absent'}));
        state=next;
      }
      const [ctx,cmd]=packet('prepare');
      const before=trial.checkpoint(state);
      for(const bad of [{play:'foreign'},{actor:'absent'},{proof:'bad'},{revision:3.5},
        {visit:'unknown'},{present:[]},{witnesses:['absent']},{trigger:'other'},{success:true}])
        no(()=>trial.send(state,{...ctx,...bad},cmd));
      for(const bad of [{verb:'approve'},{actor:'absent'},{revision:state.revision+1},
        {bonus:[]},{outcome:true},{visit:'unknown'}])no(()=>trial.send(state,ctx,{...cmd,...bad}));
      for(let k=0;k<ctx.evidence.length;k++){
        for(const mutate of [
          a=>a.splice(k,1),a=>a[k].value=!a[k].value,a=>a[k].value=Number(a[k].value),
          a=>a[k].id='absent',a=>a[k].subject='invented',a=>a[k].key='unseen'
        ]){
          no(()=>trial.send(state,altered(ctx,c=>mutate(c.evidence)),cmd));
          gateRefusals++;
        }
      }
      if(ctx.evidence.length>1)
        no(()=>trial.send(state,altered(ctx,c=>c.evidence[1]=c.evidence[0]),cmd));
      assert.deepEqual(trial.checkpoint(state),before);
      accept([ctx,cmd]);
      save();
      const stale=packet('confirm',{faces});
      no(()=>trial.send(state,{...stale[0],evidence:[]},stale[1]));
      no(()=>trial.send(state,{...stale[0],present:[]},stale[1]));
      no(()=>trial.send(state,stale[0],{...stale[1],faces:[0]}));
      accept(packet('cancel'));
      assert.equal(state.pending,null);
      assert.deepEqual(state.memories,JSON.parse(before.text).memories);
      no(()=>trial.send(state,...stale));
      accept(packet('prepare'));
      const prepared=trial.checkpoint(state);
      accept(packet('confirm',{faces}));
      no(()=>trial.restore(prepared.text,trial.checkpoint(state).head));
      no(()=>trial.send(state,...packet('prepare')));
      save();
      no(()=>trial.send(state,...packet('report',{source:v.id,to:'absent'})));
      for(const permit of v.reports){
        const [c,report]=packet('report',{actor:permit.from,source:permit.source,to:permit.to});
        no(()=>trial.send(state,c,{...report,actor:'nearby'}));
        no(()=>trial.send(state,c,{...report,to:'absent'}));
        no(()=>trial.send(state,{...c,actor:'nearby'},report));
        no(()=>trial.send(state,{...c,to:'absent'},report));
        no(()=>trial.send(state,{...c,source:v.id},report));
        if(permit.from!==v.actor)no(()=>trial.send(state,{...c,actor:v.actor},report));
        no(()=>trial.send(state,packet('prepare')[0],report));
        no(()=>trial.send(state,{...c,present:[permit.from]},report));
        if(!suite.allowReport)no(()=>trial.send(state,c,report));
        else {
          const n=state.memories.length;
          accept([c,report]);
          assert.equal(state.memories.length,n+1);
          no(()=>trial.send(state,...packet('report',{actor:permit.from,source:permit.source,to:permit.to})));
          save();
        }
      }
    }
    for(const a of actors){
      const view=trial.observations(state,a.id);
      assert.deepEqual(view,state.memories.filter(m=>m.owner===a.id));
      if(['absent','nearby'].includes(a.id))assert.deepEqual(view,[]);
      view.length=0;
      assert.deepEqual(trial.checkpoint(state),snapshots.at(-1));
    }
    no(()=>trial.observations(state,'outsider'));
    if(previous)assert.equal(previous[i].length,snapshots.length);
    traces.push(snapshots);
  }
  return {denied,restored,retried,gateRefusals,traces};
}
try{process.stdout.write(JSON.stringify(run(JSON.parse(fs.readFileSync(0,'utf8')))));}
catch{process.stderr.write('Isolated visit verification failed.\n');process.exitCode=1;}
