// Compare publicly visible estimates even if the actual host knows more.
// Old spell views and private approvals are not copied into evidence.
'use strict';
const assert=require('node:assert/strict');
const {load}=require('./pilot.cjs');
const {hash,cold}=require('./knowledge.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {create}=require('../../campaign/spell-session.cjs');
const {options}=require('../../campaign/spell-options.cjs');
const {describe}=require('../../campaign/spell-preview.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const T=require('../../game/spell-timing.js');
const bolt=require('../../campaign/spell-levels/0/fire-bolt.cjs');
const fire=require('../../campaign/spell-levels/3/fireball.cjs');
const {p}=require('./geometry.cjs');
const no=()=>assert.fail('preview drew dice');
function exercise(actor,hidden,area){
  const {state:s,geometry:g,other}=load(actor==='hero'?'ally':'hero','board',hidden);
  assert.equal(other,actor);
  s.turn=T.start(actor);g.actor=actor;s.sceneStamp=g.stamp='yard';
  g.permitted={[actor]:[bolt.id,fire.id]};
  if(area){
    const profile=derive(library,{actor,cls:'wizard',level:13,mods:{int:4},learned:[fire.id],prepared:[fire.id]});
    profile.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
      items:[{id:'pouch',owner:actor,type:'components',quantity:1}]};
    s.casters[actor]=profile;
    for(const u of Object.values(s.units))u.saves={dex:hidden?12:0};
    const names=new Map(g.observers[actor].cells.map(point=>[[point.q,point.r].join(','),point]));
    g.links=[];
    for(const from of names.values())for(const offset of [[0,1],[0,-1],[1,0],[-1,0]]){
      const to=names.get([from.q+offset[0],from.r+offset[1]].join(','));
      if(to&&from.z===to.z)g.links.push({from,to,feet:5,walk:true,spread:true});
    }
    g.bentCover=()=>0;
  }else if(hidden){
    s.units.guardian.ac=21;s.units.guardian.resist=['fire'];
  }
  const row=area?{id:fire.id,target:'North square',point:p(3,1),targets:[]}:
    {id:bolt.id,target:'Guardian',targets:['guardian']};
  const plans=()=>[row],opts=options({library,plans});
  const session=create({library,handlers:[fire,bolt],geometryFor:()=>g,...opts});
  const view=(state,revision)=>session.menu({state,revision},'test');
  const menu=view(s,0),before=cold(s);
  assert.equal(menu.actions.length,area?5:1);
  const publicView=v=>({actions:v.actions,stamp:v.stamp});
  const traces=[publicView(menu)];
  for(const a of menu.actions){
    assert(!/unseen|resist|hidden|binding|armor class|cover|%/i.test(a.label));
    assert(a.label.includes(area?'Save chance unknown':'Hit chance unknown'));
    const draft=session.execute(s,menu.resolve(menu.stamp,a.id),no);
    const preview=view(cold(draft),1);
    traces.push(publicView(preview));
    assert.equal(preview.actions[0].label,'Confirm · '+a.label);
    const cancel=preview.actions.find(x=>x.verb==='cancel');
    const returned=session.execute(draft,preview.resolve(preview.stamp,cancel.id),no);
    assert.deepEqual(returned,before);
  }
  assert.deepEqual(s,before);return traces;
}
const receipts=[];
for(const actor of ['hero','ally'])for(const area of [false,true]){
  const a=exercise(actor,false,area),b=exercise(actor,true,area);
  assert.deepEqual(a,b);receipts.push({actor,area,previews:a.length-1,publicDigest:hash(a),hiddenTwin:hash(b)});
}
const hit={attack:5,hit:{type:'fire',count:1,sides:10}};
assert.match(describe(hit,{kind:'attack',roll:'normal',ac:14}),/60% to hit/);
assert.match(describe(hit,{kind:'attack',roll:'normal',ac:14,hidden:1}),/unknown/);
console.log(JSON.stringify(receipts));
