'use strict';
const {createHash}=require('node:crypto');
const {setup,cold,assert}=require('./dm-spell-instant.cjs');
const O=require('../campaign/dm-spell-oracle.cjs'),K=require('../campaign/spell-rulings/knowledge.cjs');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const best=n=>n===20?20:1;
function fixture(h,actor='hero',rank=h.level,mode='slot',context='field'){
  const f=setup(h,actor,rank,context),{q,s}=f;
  q.mode=mode;q.targets=[];q.decision='opaque';
  const a=s.localChoice;a.place='room';
  function stock(type,quantity,copper){
    s.casters[actor].components.items.push({id:'own-'+type,type,quantity,owner:actor,copper});
  }
  stock('book',1,0);
  const fact={key:'clue',permitted:true,witness:actor,accurate:true,words:'Quiet water'};
  switch(h.id){
    case 'divination':
      stock('incense-and-offering',2,2500);
      Object.assign(a,{question:{key:'plan',kind:'activity',specific:true,seconds:604800},
        suitable:true,reply:{...fact,question:'plan'}});break;
    case 'commune': Object.assign(a,{source:'guide',kind:'proxy',access:true});break;
    case 'contact-other-plane': Object.assign(a,{source:'guide',access:true,extraplanar:true});break;
    case 'commune-with-nature':
      Object.assign(a,{measured:true,environment:'outdoors',
        facts:[{...fact,topic:'land',selected:true,feet:15840}]});break;
    case 'legend-lore':
      stock('incense',1,25000);stock('ivory-strip',4,5000);
      Object.assign(a,{legendary:true,kind:'object',subject:'bell',described:true,
        known:[],reply:{...fact,subject:'bell'}});break;
    default:assert.fail();
  }
  return f;
}
function start({s,q,engine},draw=best){
  const quote=engine.quote(s,q);
  for(const x of ['Quiet water','guide','clue','secret-answer'])assert(!JSON.stringify(quote).includes(x));
  const result=engine.commit(s,q,quote,null,draw);
  if(result.pending){
    assert.deepEqual(result.casters,s.casters);
    assert.deepEqual(result.witnesses,s.witnesses);
  }
  return result;
}
function cast(f,draw=best){
  const next=start(f,draw);
  if(!next.pending)return next;
  const {engine}=f;
  const seconds=next.pending.remaining,mid=engine.progress(next,next.revision,seconds-1,false,draw);
  assert.deepEqual(mid.casters,f.s.casters);assert(!mid.last?.local);
  const out=engine.progress(cold(mid),mid.revision,1,false,draw);
  assert.deepEqual(out,engine.progress(mid,mid.revision,1,false,draw));
  assert.throws(()=>engine.progress(out,mid.revision,1,false,draw));
  assert.equal(out.clock,f.s.clock+seconds);
  return out;
}
function ask(s,f,index=1){
  const {actor,q}=f,question='prompt-'+index;
  return {revision:s.revision,stamp:s.sceneStamp,kind:'ask',actor,instance:s.last.local.instance,
    spell:q.id,question,reviewed:true,binary:true,source:'guide',
    answer:{permitted:true,question,witness:actor,key:'clue',accurate:true,words:'Yes'}};
}
function run(h,test){
  const outputs=[];
  for(const actor of ['hero','ally']){
    const cases=[];
    for(let rank=h.level;rank<=7;rank++)
      for(const context of h.id==='divination'?['board','field','room']:['field'])
        cases.push({context,rank,mode:'slot'});
    if(h.id!=='legend-lore')cases.push({context:'field',rank:h.level,mode:'ritual'});
    for(const {context,mode,rank} of cases){
      const f=fixture(h,actor,rank,mode,context),before=cold(f.s),out=cast(f);
      assert.deepEqual(f.s,before);
      assert.equal(out.last.local.id,h.id);
      assert(!out.localChoice);
      assert.deepEqual(out.casters[f.other],before.casters[f.other]);
      const key='slot-'+rank;
      assert.equal(before.casters[actor].pools[key].remaining-out.casters[actor].pools[key].remaining,Number(mode==='slot'));
      assert.equal(out.clock,(mode==='ritual'?600:0)+(h.id==='divination'?(mode==='ritual'?6:0):h.id==='legend-lore'?600:60));
      if(['commune','contact-other-plane'].includes(h.id)){
        const e=ask(out,f),t=O.ask(out,e);
        assert.throws(()=>O.ask(t,e));
        assert.deepEqual(K.view(t,actor).memories,['Yes']);assert.deepEqual(K.view(t,f.other).memories,[]);
      }else assert.deepEqual(K.view(out,actor).memories,['Quiet water']);
      assert.deepEqual(K.view(out,f.other).memories,[]);
      outputs.push({actor,mode,context,rank,seconds:out.clock,digest:hash(out)});
    }
    const f=fixture(h,actor,h.level,h.id==='legend-lore'?'slot':'ritual'),{engine,q,s}=f;
    const bad=start(f),stopped=engine.progress(bad,bad.revision,1,true,best);
    assert.deepEqual(stopped.casters,s.casters);assert(!stopped.oracles&&!stopped.witnesses);
    bad.localChoice.token='replacement';bad.pending.choice.decision='replacement';
    assert.throws(()=>engine.progress(bad,bad.revision,bad.pending.remaining,false,best));
    for(const field of ['stamp','actor','reviewed']){
      const bad=cold(s);bad.localChoice[field]=false;
      assert.throws(()=>engine.quote(bad,q));
    }
    s.context='room';assert.throws(()=>engine.quote(s,q));
  }
  test(()=>fixture(h));
  console.log(JSON.stringify({id:h.id,outputs}));
}
module.exports={run,assert,cast,ask,start,O,K,best,cold};
