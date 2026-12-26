'use strict';
// The historical authoring schema still validates. Its action names confer no
// authority in the registered reader, even if a campaign happens to share an ID.
const {isDeepStrictEqual:equal}=require('node:util');
const {compile}=require('../../game/dm-world.js');
const {sample}=require('../production-world.cjs');
const {model,begin,checked,checkpoint}=require('../playtesting70/model.cjs');

function lantern(){
  return {scenario:sample(),seeds:[1,2],
    ids:'ask promise decline install borrow abandon discover pilot lose salvage negotiate out back up down ring sail retire'.split(' '),
    changes:['ferry.active.completed','ferry.active.failed','ferry.unknown.active','watch.active.completed',
      'watch.active.failed','watch.offered.active','watch.offered.declined','watch.unknown.offered'],
    results:['aboard','ashore','both','dawn']};
}

function authored({scenario,seeds,ids,changes=[],results},add){
  const {basis}=compile(scenario),id=scenario.id;
  const actions=[...scenario.links,...scenario.actions].map(a=>a.id);
  const endings=scenario.outcomes.filter(o=>o.type==='terminal').map(o=>o.id);
  const scoped=results??endings;
  add(id,'scope','untimed',{layer:'authoring',basis,seeds,ids,
    excludedActions:actions.filter(a=>!ids.includes(a)),excludedEndings:endings.filter(e=>!scoped.includes(e))});
  for(const [group,keys] of [['action',ids],['transition',changes],['ending',scoped]]){
    for(const key of new Set(keys)){
      const defined=group==='action'?actions.includes(key):group==='ending'?endings.includes(key):
        scenario.quests.some(q=>q.id===key.split('.')[0]);
      add(id,group,key,{layer:'authoring',basis,defined,witness:null},'held',defined?
        {code:'unregistered-story',action:'Supply a reviewed binding to the shared reader before checking these goals.'}:
        {code:'missing-definition',action:'Reconcile this goal with the source inventory.'});
    }
  }
}

// These expectations are independent of the generated observations. The
// command IDs are issued by the current session, never copied from a draft.
const goals=[
  [13,'standard','sneak','combat',false],
  [13,'standard','charge','combat',false],
  [37,'reverse','sneak','exploration',true],
  [37,'reverse','charge','combat',false]
];
function observe(m,s){
  const v=m.reader.view(s);
  return {area:v.areaId,mode:v.mode,clock:v.clock,sneak:s.cp.snapshot.state.play.journey.flags.sneak===true};
}
function patrol(add){
  const m=model('mine'),r=m.reader;
  for(const seed of new Set(goals.map(g=>g[0]))){
    const paths=goals.filter(g=>g[0]===seed),party=paths[0][1];
    const s=checked(m,begin(m,seed,party)),start=observe(m,s);
    const choices=new Map();
    for(const action of r.view(s).actions.filter(a=>a.kind==='subject')){
      const pending=checked(m,r.act(s,action.id)),menu=r.view(pending).actions;
      const confirms=menu.filter(a=>a.kind==='confirm'),cancels=menu.filter(a=>a.kind==='cancel');
      if(confirms.length!==1||cancels.length!==1)continue;
      const [confirm]=confirms,[cancel]=cancels;
      const id=confirm.coverageId;
      choices.set(id,choices.has(id)?null:{pending,confirm,cancel});
    }
    for(const [,,op,mode,sneak] of paths){
      const id='mine-den-patrol-'+op,key=id+'/'+seed,choice=choices.get(id);
      const expected={area:'mine-den',mode,clock:6,sneak};
      const base={layer:'session',revision:m.p.revision,seed,party,expected};
      if(!choice){
        add('mine','goal',key,{...base,witness:null},'review',
          {code:'missing-offer',action:'Check the registered patrol confirmation and cancellation offers.'});
        continue;
      }
      const {pending,confirm,cancel}=choice;
      const cancelled=checked(m,r.act(pending,cancel.id)),after=checked(m,r.act(pending,confirm.id));
      const observed=observe(m,after),back=observe(m,cancelled);
      const stale=[cancelled,after].every(state=>!r.view(state).actions.some(a=>a.id===confirm.id));
      const restored=equal(back,start)&&equal(observe(m,pending),start)&&start.clock===0&&start.mode==='exploration'&&!start.sneak;
      const witness={commands:after.commands,cancel:cancelled.commands,last:checkpoint(m,after),restores:4};
      const good=equal(expected,observed)&&restored&&stale;
      add('mine','goal',key,{...base,witness,observed,back,stale},good?'ready':'review',
        good?null:{code:'patrol-outcome',action:'Inspect confirmation, cancellation and restored patrol state.'});
    }
  }
}

function build(options){
  const rows=[],summary={ready:0,review:0,held:0,authoring:0,observed:0,cancellations:0};
  function add(id,group,key,data,state='ready',issue){
    rows.push({id:[id,group,key].join('/'),group,data,state,issues:issue?[issue]:[]});
    summary[state]++;
    if(data.layer==='authoring')summary.authoring++;
    else if(data.witness){summary.observed++;summary.cancellations++}
  }
  authored(options??lantern(),add);
  if(options===undefined)patrol(add);
  return {rows,summary};
}
module.exports={build};
