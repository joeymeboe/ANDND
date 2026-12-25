'use strict';
const assert=require('node:assert/strict');
const {one}=require('../spell-levels.cjs');
const library=require('../spell-source-join.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const T=require('../../game/spell-timing.js'),{grid,p,rail}=require('./geometry.cjs');
const {step}=require('../../campaign/spell-world/movement.cjs');
const W=require('../../campaign/spell-world/targets.cjs');
const never=()=>assert.fail('unexpected roll');
function run(spell){
  const earth=spell.id==='erupting-earth',results=[];
  for(const rank of one(spell.id).scope.castRanks)for(const actor of ['hero','ally']){
    const reach=earth?24:30,edge=earth?2:12,point=p(0,0);
    const g=grid([rail(reach+edge+2,0,0,-reach)]);
    const positions={[actor]:-reach,near:edge,veiled:0,wall:-1,far:edge+1};
    const units={};
    for(const [id,x] of Object.entries(positions))units[id]={position:p(x,0),hp:100,maxHp:100,
      conditions:[],saves:{dex:2,con:2},remaining:10,kind:'creature',team:id===actor?'ally':'enemy'};
    const scene=s=>({id:'rail',revision:s.revision,cells:g.cells,known:(_,k)=>k!=='veiled',knownPoint:()=>true,
      entities:Object.entries(s.units).map(([id,u])=>({id,...u})),isGround:x=>x.z===0,
      ray:(from,to)=>from.q===0&&to.q===-1?{clear:false,visible:false,cover:Infinity}:{clear:true,visible:true,cover:0}});
    const caster=derive(library,{actor,cls:'wizard',level:13,mods:{int:4},learned:[spell.id],prepared:[spell.id]});
    caster.components={freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],items:[{owner:actor,quantity:1,id:'material',
      type:earth?'components':'black-pearl-powder',...(earth?{}:{copper:50000})}]};
    const s={clock:0,revision:1,context:'field',areas:{},turnNo:1,turn:T.start(actor),units,casters:{[actor]:caster},effects:[]};
    const q={schema:1,actor,id:spell.id,mode:'slot',provider:'class',trigger:null,rank,targets:[],revision:1,point};
    const target=spell.spec({rank}).target;
    assert.deepEqual(W.preview(scene(s),actor,target,[],point).ids,['near']);
    const engine=create(library,scene,[spell]),quote=engine.quote(s,q);
    if(earth){
      assert.throws(()=>spell.bind({...scene(s),isGround:()=>false},actor,target,[],point));
      assert.throws(()=>spell.bind({...scene(s),ray:()=>({visible:false,clear:true,cover:0})},actor,target,[],point));
    }
    else{
      const cheap=structuredClone(s);cheap.casters[actor].components.items[0].copper--;
      assert.throws(()=>engine.commit(cheap,q,quote,null,never));
    }
    const session={execute(state,input,draw){
      const next=engine.commit(state,input.choice,input.quote,null,draw);
      return earth?spell.debris(state,next,scene(state)):next;
    }};
    const journal=segment(library,scene,s,[spell],session),cmd={kind:'confirm',choice:q,quote,replace:null};
    const count=earth?rank:rank===6?8:10,raw=count*3;
    const tape=Array.from({length:count},()=>[earth?12:6,3]).concat([[20,15],[20,14]]);
    const next=journal.append(journal.begin(),cmd,(s,i)=>{assert.equal(s,tape[i][0]);return tape[i][1]});
    const end=journal.restore(JSON.parse(JSON.stringify(next)));
    assert.deepEqual(end,next.state);assert.throws(()=>journal.append(next,cmd,never));
    assert.equal(end.units.near.hp,100-Math.floor(raw/2));assert.equal(end.units.veiled.hp,100-raw);
    assert.equal(end.units.far.hp,100);assert.equal(end.units.wall.hp,100);
    assert.deepEqual(end.casters[actor].components,caster.components);
    assert.equal(end.casters[actor].pools[quote.pool].remaining,caster.pools[quote.pool].remaining-1);
    if(earth){
      const field='debris-2';
      assert.deepEqual(end.areas[field].cells.map(p=>p.q),[0,1,2]);
      const walk={kind:'walk',subject:'near',revision:2,path:[p(1,0)]};
      assert.equal(step(end,g,walk).world.units.near.remaining,0);
      const work={actor:'near',revision:2,field,point:p(1,0),started:0,finished:60,uninterrupted:true,manual:true,scene:'rail'};
      assert.throws(()=>spell.clear(end,work));
      const cleared=spell.clear({...end,clock:60},work);
      assert.throws(()=>spell.clear(cleared,{...work,revision:3,point:p(2,0)}));
      assert.equal(step(cleared,g,{...walk,revision:3}).world.units.near.remaining,5);
      const overlap=structuredClone(cleared);overlap.areas.mud={...end.areas[field],spell:'mud'};
      assert.equal(step(overlap,g,{...walk,revision:3}).world.units.near.remaining,0);
      assert.throws(()=>spell.clear({...end,clock:59},{...work,finished:59}));
      assert.deepEqual(spell.debris(s,{...end,last:{...end.last,countered:true},areas:{}},scene(s)).areas,{});
    }
    results.push({actor,rank,count,raw,spent:1,retained:true,restored:true,selected:1,affected:2});
  }
  console.log(JSON.stringify(results));
}
module.exports={run};
