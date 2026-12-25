'use strict';
// Exercise a complete new furnishing through the real wire reader. Only
// disposable campaigns created by starts() may be passed to this module.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {isDeepStrictEqual:equal}=require('node:util');
const C=require('../release/catalog.cjs'),M=require('../release/manage.cjs');
const {presentation}=require('../release/compare.cjs');
const S=require('./explore/session.cjs'),{network,walk}=require('./explore/route.cjs');
const {projection,controls}=require('./explore.cjs');
const P=require('../review/reconcile/proof.cjs');

function exercise({previous,snapshot,id,out}){
  const start=performance.now(),wire=[],actions=[],views=[],frames={};
  const record=C.lookup(M.catalog(snapshot))(id);
  assert(record&&record.review&&!record.review.preview);
  const {registered:r,review,scene}=record;
  const visual=r.actions.filter(a=>a.visual);
  assert.deepEqual(review.bindings.map(b=>b.action).sort(),visual.map(a=>a.key).sort());
  const tmp=fs.mkdtempSync(path.join(P.base,'furnished-'));
  let game,phase='arrive';
  try{
    const nav=network(previous),seed=S.starts(previous,tmp,null)[0];
    game=S.session(seed,tmp,x=>wire.push({phase,...x}));
    game.resume(previous,320);
    const route={lights:0,gates:0,switches:0,jumps:0};
    const arrival=nav.enter(game,id,route);
    const inside=()=>assert(game.scene().place===id&&game.scene().actor===arrival.actor&&!game.scene().combat);
    const ids=()=>projection(snapshot,record,game)?.pieceIds;
    function capture(key,save=false){
      inside();
      const f=game.view.frame,c=controls(game),seen=ids();
      assert(Array.isArray(seen));
      assert.equal(new Set(seen).size,seen.length);
      if(save)frames[key]=f;
      const row={key,width:game.width,triangles:f.orbit.tri.length,points:f.orbit.points.length,
        frameBytes:Buffer.byteLength(JSON.stringify(f)),pieces:seen.length,portals:f.portals.length,
        interactionKeys:c.filter(a=>a.op==='interact').map(a=>a.target),presentation:C.hash(presentation(f))};
      views.push(row);
      return row;
    }
    function resume(width){
      const v=game.view,restored=game.resume(snapshot,width);
      assert.equal(restored.stamp,v.stamp);
      assert.deepEqual(restored.actions,v.actions);
      assert.deepEqual(restored.chart,v.chart);
      return restored;
    }
    const original=game.view;
    phase='upgrade';
    resume(320);
    const landing=capture('landing',true);
    const before={triangles:original.frame?.orbit?.tri.length,frameBytes:Buffer.byteLength(JSON.stringify(original.frame))};
    let approach=0;
    if(landing.pieces<scene.placements.length){
      phase='approach';
      const step=controls(game).find(a=>a.op==='step');
      assert(step,'Threshold needs an offered step into the interior');
      game.choose(step);
      assert.deepEqual(game.scene().position,step.target);
      approach++;
    }
    const at=game.scene().position;
    const entry=capture('entry',true);
    assert.equal(entry.pieces,scene.placements.length,'Some pieces are missing from the furnished view');
    const available=()=>game.scene().actions.filter(a=>a.op==='interact'&&visual.some(b=>a.target===b.key));
    assert.deepEqual(entry.interactionKeys.slice().sort(),available().map(a=>a.target).sort());
    phase='compatibility';game.compatibility();
    phase='resume';resume(390);
    const restored=capture('restored',true);
    assert.deepEqual(restored.interactionKeys,entry.interactionKeys);
    assert.equal(restored.pieces,entry.pieces);
    const originalPieces=ids(),removed=new Set();
    // Resolve inspections before collecting items, using only current,
    // authenticated choices. A failed check remains a valid game outcome.
    const order=['inspect','check','take'];
    for(const a of visual.slice().sort((a,b)=>order.indexOf(a.op)-order.indexOf(b.op))){
      phase=a.op;
      const action=available().find(b=>b.target===a.key);
      assert(action&&controls(game).some(b=>b.id===action.id),'Missing offered action '+a.key);
      const before=ids(),n=game.steps;
      game.choose(action);
      inside();
      const after=ids();
      assert(after);
      const lost=before.filter(x=>!after.includes(x));
      const spent=!available().some(b=>b.target===a.key);
      if(a.op==='take'){
        const family=scene.placements.filter(p=>p.action===a.key||
          review.conditions?.some(b=>b.id===p.id&&b.until===a.key));
        assert(family.length&&spent&&game.state.play.completed.includes(a.key));
        assert.deepEqual(lost.slice().sort(),family.map(p=>p.id).sort());
        lost.forEach(x=>removed.add(x));
      }else{
        assert(!lost.length);
        if(a.op==='inspect')assert(spent);
      }
      const v=capture('action-'+actions.length);
      assert.deepEqual(v.interactionKeys.slice().sort(),available().map(b=>b.target).sort());
      assert.deepEqual(after,originalPieces.filter(x=>!removed.has(x)));
      actions.push({key:a.key,kind:a.op,commits:game.steps-n,spent,lost:lost.length,remaining:after.length});
    }
    phase='persistence';
    const settled=capture('settled',true),expected=ids();
    resume(390);
    assert.deepEqual(ids(),expected);
    assert.equal(capture('resume-after-actions').presentation,settled.presentation);
    phase='return';
    const exit=game.scene().actions.find(a=>a.op==='go'&&a.target===arrival.reverse&&a.destination===arrival.origin);
    assert(exit&&controls(game).some(a=>a.id===exit.id),'Missing matching return marker');
    game.choose(exit);
    assert.equal(game.scene().place,arrival.origin);
    phase='reentry';
    const back=game.scene().actions.find(a=>a.op==='go'&&a.target===arrival.token&&a.destination===id);
    assert(back);game.choose(back);inside();
    if(approach)assert.equal(walk(game,nav.geo,p=>equal(p,at)),approach);
    assert.deepEqual(ids(),expected);
    const last=capture('reentry');
    assert.deepEqual(last.interactionKeys,settled.interactionKeys);
    const metrics={id,digest:C.describe(record).digest,host:P.host(snapshot),route,approach,steps:game.steps,
      actions,removed:removed.size,wire,views,before,ms:performance.now()-start,
      compatibility:true,upgrade:true,restore:true,return:true,reentry:true,unchangedOffers:true};
    C.atomic(path.join(out,'frames.json'),frames);
    metrics.frames=C.hash(frames);
    C.atomic(path.join(out,'visit.json'),metrics);
    return {id,placements:entry.pieces,actions:actions.length,removed:removed.size,steps:game.steps};
  }catch(e){
    C.atomic(path.join(out,'diagnosis.json'),{id,phase,views,actions,wire,
      offers:game?.scene()?.actions.filter(a=>a.op==='interact').map(a=>a.target),message:e.message.slice(0,240)});
    throw e;
  }finally{
    game?.close();fs.rmSync(tmp,{force:true,recursive:true});
  }
}
module.exports={exercise};
