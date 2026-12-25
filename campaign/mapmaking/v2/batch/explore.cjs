'use strict';
// Offline V2.2 gameplay verifier. Accept only host paths, a room ID and an
// optional digest of the local test journey. Never import a save or install
// an action, marker, actor or location into a game.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {isDeepStrictEqual:equal} = require('node:util');
const C = require('../release/catalog.cjs');
const M = require('../release/manage.cjs');
const P = require('../review/reconcile/proof.cjs');
const {load,starts,session,fixture} = require('./explore/session.cjs');
const {network,walk,need} = require('./explore/route.cjs');
const {settle}=require('./continue.cjs');

function projection(snapshot,record,game) {
  const {dm,state} = game, {play,actor,revision} = state.play;
  const {project} = load(snapshot,'mapmaking/v2/runtime/projection');
  const {canSee} = load(snapshot,'dm-house-events43');
  return project({...record,dm,state,canSee,stamp:{play,actor,revision,head:dm.head(state)}});
}

function controls(game) {
  const {frame:f,actions} = game.view;
  // A terrain fallback also has an orbit. The room renderer uniquely
  // supplies paired indexed PNGs, even for an unfurnished landing.
  need(f?.orbit?.tri?.length>0 && f.width===game.width && f.views.length===2 &&
    f.views.every(v=>v.points.length===f.orbit.points.length &&
      Buffer.from(v.image.split(',')[1],'base64')[25]===3),'room projection unavailable');
  const ids = new Set();
  for (const p of f.portals) if (p.available) {
    need(!ids.has(p.choice) && actions.some(a=>a.id===p.choice && a.label===p.label),'stale room control');
    ids.add(p.choice);
  }
  return game.scene().actions.filter(a=>ids.has(a.id));
}

function verify(target,{snapshot,previous,root,lookup,nav,seeds}) {
  const metrics = {gates:0,lights:0,switches:0,jumps:0,inspections:0,steps:0,
    returnMarker:false,returnVerified:false,restoreVerified:false,reentryVerified:false};
  let stage='catalog',game,entry,after;
  const dir = fs.mkdtempSync(path.join(root,'trial-'));
  try {
    const record=need(lookup(target),'missing or invalid candidate');
    metrics.placements=record.scene.placements.length;
    metrics.digest=C.describe(record).digest;
    stage='entry';
    const seed=nav.start(target,seeds);
    Object.assign(metrics,{source:seed.pin?'earned':'fresh',pin:seed.pin,seedSteps:seed.n});
    game=session(seed,dir);
    game.resume(previous,320);
    const inspecting=record.registered.actions.some(a=>a.visual && a.op==='inspect');
    const {token,reverse,origin,actor}=nav.enter(game,target,metrics,inspecting);
    const sameRoom=()=>game.scene().place===target && game.scene().actor===actor;
    const contact=record.registered.contacts.find(c=>c.token===reverse && c.origin===target);
    const named=contact?.measure?.kind==='named' && nav.endpoints[reverse]?.status==='named';
    // Some reviewed rooms have incomplete coverage at the first landing.
    // Approach a measured sample through offered steps before comparing
    // readers. Both readers must see the very same earned state.
    let projected=projection(snapshot,record,game);
    metrics.landingProjected=!!projected;
    metrics.approachSteps=0;
    metrics.landingPieces=projected?.visible.pieces.length??0;
    // A traveler can leave the companion who supplied the light. Preserve
    // the actual dark landing and spend only a freshly offered light here.
    if (!projected && !load(previous,'dm-house-events43').canSee(game.state.play,actor)) {
      const {actions,position}=game.scene(),light=actions.find(a=>a.op==='illuminate');
      if (light) {
        game.choose(light); metrics.lights++;
        need(sameRoom() && equal(game.scene().position,position),'illumination changed the landing');
        projected=projection(snapshot,record,game);
        metrics.afterLightPieces=projected?.visible.pieces.length??0;
      }
    }
    if (record.scene.placements.length && (!projected?.visible.pieces.length || record.review.scenic?.length)) {
      const steps=require('./explore/vantage.cjs').approach(game,nav.geo,record,contact);
      if(steps){
        metrics.approachSteps=steps;
        projected=projection(snapshot,record,game);
      }
    }
    if (!projected && !metrics.approachSteps) {
      const samples=record.registered.samples.filter(p=>!p.solid && !equal(p.at,game.scene().position));
      metrics.approachSteps=walk(game,nav.geo,at=>samples.some(p=>equal(p.at,at)));
      projected=projection(snapshot,record,game);
    }
    stage='upgrade';
    const old=game.view, upgraded=game.resume(snapshot,320);
    assert.equal(old.stamp,upgraded.stamp);
    assert.deepEqual(old.actions,upgraded.actions);
    assert.deepEqual(old.chart,upgraded.chart);
    need(sameRoom() && projected,'candidate has no authorized sight at this position');
    const measured=game.scene().position, offered=controls(game);
    entry=upgraded.frame;
    Object.assign(metrics,{triangles:entry.orbit.tri.length,bytes:Buffer.byteLength(JSON.stringify(entry)),
      markers:entry.portals.length,pieces:projected.visible.pieces.length,
      exactFrame:C.hash(old.frame)===C.hash(entry)});
    game.compatibility();
    const inspections=rows=>rows.filter(a=>a.op==='interact' && a.verb==='inspect');
    const inspectKeys=rows=>inspections(rows).map(a=>a.target).sort();
    const initial=inspectKeys(offered);
    metrics.offeredInspections=initial.length;
    metrics.interactionMarkers=offered.filter(c=>c.op==='interact').length;
    function inspect(key) {
      const a=inspections(controls(game)).find(c=>c.target===key);
      game.choose(need(a,'inspection no longer offered'));
      if (game.scene().combat) {
        need(settle(game,metrics,true),'encounter during inspection');
        metrics.interruptedInspections=(metrics.interruptedInspections??0)+1;
      }
      need(sameRoom() && !game.scene().actions.some(b=>b.op==='interact' && b.target===key),
        'inspection did not settle');
      need(!inspectKeys(controls(game)).includes(key),'inspection marker still active');
      metrics.inspections++;
    }
    stage='inspection';
    if (initial.length) inspect(initial[0]);

    stage='restore';
    const before=game.view, restored=game.resume(snapshot,390);
    assert.equal(restored.stamp,before.stamp);
    assert.deepEqual(restored.actions,before.actions);
    need(sameRoom(),'restored wrong room or actor');
    const remaining=controls(game), expected=inspectKeys(remaining);
    after=restored.frame;
    metrics.restoreVerified=true;

    stage='return path';
    function cross(go) {
      const before=game.scene();
      game.choose(go);
      if(!game.scene().combat)return;
      need(settle(game,metrics)&&game.scene().actor===before.actor,'encounter during round trip');
      if(game.scene().place!==before.place)return;
      const fresh=game.scene().actions.find(a=>a.op==='go'&&a.target===go.target&&a.destination===go.destination);
      game.choose(need(fresh,'crossing unavailable after withdrawal'));
    }
    function depart() {
      const go=game.scene().actions.find(c=>c.op==='go' && c.target===reverse && c.destination===origin);
      need(go,'matching reverse not offered');
      const marked=controls(game).some(a=>a.id===go.id);
      need(marked || named,'measured return lacks a visible control');
      metrics.returnMarker=marked;
      metrics.returnControl=marked?'marker':'named-action';
      cross(go);
    }
    const checkReturn=()=>game.scene().actions.some(a=>a.op==='go' && a.target===reverse &&
      controls(game).some(c=>c.id===a.id));
    metrics.returnSteps=0;
    if (!named && !checkReturn() && contact?.at) {
      metrics.returnSteps=walk(game,nav.geo,at=>equal(at,contact.at));
    }
    const prior=game.scene().actions.some(a=>a.op==='dismiss');
    depart();
    // A confirmed departure can first resolve a newly triggered condition.
    // Only continue on a changed situation with a fresh, authorized offer.
    if (sameRoom() && !prior && game.scene().actions.some(a=>a.op==='dismiss')) {
      metrics.interruptedDeparture=true;
      depart();
    }
    need(game.scene().place===origin && game.scene().actor===actor && !game.scene().combat,
      'return did not reach the original side');
    assert(!game.view.frame || C.hash(game.view.frame)!==C.hash(after));
    metrics.returnVerified=true;

    stage='reentry';
    const again=game.scene().actions.find(a=>a.op==='go' && a.target===token && a.destination===target);
    cross(need(again,'original passage no longer offered'));
    need(sameRoom(),'reentry did not reach the candidate');
    if (metrics.approachSteps) {
      need(walk(game,nav.geo,p=>equal(p,measured))!==null,'reentry approach unavailable');
    }
    assert.deepEqual(inspectKeys(controls(game)),expected);
    metrics.reentryVerified=true;

    stage='remaining inspections';
    for (const key of initial.slice(1)) inspect(key);
    return {ok:true,entry,after,metrics};
  } catch (e) {
    const reason=e.reason ?? (e.code==='ERR_ASSERTION'?'reader evidence mismatch':'reader rejected the visit');
    return {ok:false,stage,reason,metrics,partial:{entry,after}};
  } finally {
    if (game) { metrics.steps=game.steps; game.close(); }
    fs.rmSync(dir,{recursive:true,force:true});
  }
}

function open({previous,snapshot,pin}) {
  previous=path.resolve(previous); snapshot=path.resolve(snapshot);
  fs.mkdirSync(P.base,{recursive:true,mode:0o700});
  const root=fs.mkdtempSync(path.join(P.base,'explore-'));
  let closed=false;
  const close=()=>{closed=true;fs.rmSync(root,{recursive:true,force:true});};
  try {
    const seeds=starts(previous,root,pin);
    const context={previous,snapshot,root,seeds,nav:network(previous),lookup:C.lookup(M.catalog(snapshot))};
    return {close,pin:seeds[1]?.pin??null,visit(id){
      if (closed) throw Error('Closed gameplay verifier');
      return verify(id,context);
    }};
  } catch {
    close();
    throw Error('Unable to verify the local gameplay fixture or reader');
  }
}
function visit(target,options) {
  const runner=open(options);
  try { return runner.visit(target); } finally { runner.close(); }
}
module.exports={open,visit,fixture,projection,controls};
