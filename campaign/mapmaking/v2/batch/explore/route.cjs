'use strict';
// Geometry only ranks approaches. Every actual move, check and confirmation
// has to be present again on the current turn of the released reader.
const {isDeepStrictEqual:equal} = require('node:util');
const {load} = require('./session.cjs');
const {settle,guard}=require('../continue.cjs');
const modes = ['key','observe','open','show','support','pull','raise','search','pick','force'];

function need(value,reason) {
  if (!value) throw Object.assign(Error(reason),{reason});
  return value;
}

function network(previous) {
  const G = load(previous,'room-geometry43'), geo = G.load(G.full);
  const {canSee} = load(previous,'dm-house-events43');
  const endpoints = geo.endpoints, links = Object.entries(endpoints).filter(([,e])=>e.status!=='held');
  const hazards = Object.values(G.proximity().records).filter(r=>r.trigger);
  const risks = new Set(links.filter(([,e])=>hazards.some(r=>r.places.includes(e.destination) &&
    equal(r.trigger,e.landing))).map(([token])=>token));

  // Prefer ordinary walking routes to hatches or possible interruptions.
  // A higher cost can never turn an unoffered route into a legal one.
  function routes(target,blocked=new Set()) {
    const costs = new Map([[target,0]]), next = new Map();
    for (let changed=true;changed;) {
      changed=false;
      for (const [token,e] of links) {
        if (blocked.has(token) || !costs.has(e.destination)) continue;
        const cost = costs.get(e.destination)+1+(e.mode==='hatch'?16:0)+(risks.has(token)?8:0);
        if (cost >= (costs.get(e.origin)??Infinity)) continue;
        costs.set(e.origin,cost);
        next.set(e.origin,token);
        changed=true;
      }
    }
    return {costs,next};
  }
  function start(target,seeds) {
    const {costs} = routes(target);
    return need(seeds.filter(s=>costs.has(s.place)).sort((a,b)=>costs.get(a.place)-costs.get(b.place))[0],
      'no connected approach');
  }
  function enter(game,target,metrics,inspecting=false) {
    const tried = new Set(), blocked = new Set(), switched = new Set(), reconsidered = new Set();
    let route = routes(target), arrival, lead;
    for (let turns=0;turns<64;turns++) {
      const s = game.scene(), {actor,place,actions} = s;
      need(!s.combat,'encounter interrupted approach');
      need(!s.paused&&!s.concluded&&!s.pending,'journey paused or concluded');
      if (place===target && arrival) return arrival;
      const find = op => actions.find(a=>a.op===op);
      // When the approved fixture already ends in the requested room,
      // leave via its known reverse and earn a new crossing before capture.
      const token = place===target ? game.state.play.members[actor].last : route.next.get(place);
      if (!token && place!==target) {
        // A detour can strand the companion before they reach a search
        // the first traveler failed. Consider their own approach once.
        // No check repeats and every step still requires a fresh offer.
        const alternate=[...blocked].find(t=>!reconsidered.has(actor+'/'+t) &&
          !tried.has(actor+'/'+t+'/search') &&
          tried.has((actor==='hero'?'ally':'hero')+'/'+t+'/search'));
        if (alternate) {
          reconsidered.add(actor+'/'+alternate);
          blocked.delete(alternate);
          route=routes(target,blocked);
          continue;
        }
      }
      const edge = need(endpoints[token],'no offered approach');
      const key = [actor,token].join('/');
      const crossing = actions.find(a=>a.op==='go' && a.target===token && a.destination===edge.destination);
      const gate = modes.map(mode=>actions.find(a=>a.op==='gate' && a.target===token && a.mode===mode))
        .find(a=>a && !tried.has(key+'/'+a.mode));
      if (!canSee(game.state.play,actor) && find('illuminate')) {
        game.choose(find('illuminate')); metrics.lights++; continue;
      }
      if (find('floor') && !tried.has(key+'/floor')) {
        tried.add(key+'/floor'); game.choose(find('floor')); continue;
      }
      if (crossing) {
        game.choose(crossing);
        if (game.scene().combat && !tried.has(key+'/withdraw')) {
          tried.add(key+'/withdraw');
          need(settle(game,metrics,risks.has(token)),'encounter interrupted crossing');
          // A threat can interrupt departure before the crossing is made.
          // Only the next scene can supply a fresh offer for this edge.
          if (game.scene().place===place && game.scene().actor===actor) continue;
        }
        const moved = game.scene();
        need(!moved.combat,'encounter interrupted crossing');
        need(moved.place===edge.destination && moved.actor===actor,'crossing interrupted');
        if (moved.place===target) arrival={token,origin:place,reverse:edge.reverse,actor};
        continue;
      }
      if (gate) {
        tried.add(key+'/'+gate.mode); metrics.gates++; game.choose(gate);
        if (gate.mode==='force' && lead?.token===token && lead.actor!==actor && s.at[lead.actor]===place) {
          const change=game.scene().actions.find(a=>a.op==='switch' && a.target===lead.actor);
          game.choose(need(change,'inspection handoff unavailable'));
          metrics.switches++; lead=null;
        }
        continue;
      }
      const guarded=actions.find(a=>a.op==='gate' && a.target===token && a.mode==='guard');
      if (guarded && s.at.hero===s.at.ally) {
        if (!s.grouped && find('group')) { game.choose(find('group')); continue; }
        need(guard(game,metrics,guarded,edge),'guarded crossing unavailable');
        continue;
      }
      if (find('jump') && !tried.has(key+'/jump')) {
        tried.add(key+'/jump'); game.choose(find('jump')); metrics.jumps++; continue;
      }
      if (s.grouped && find('group')) {
        game.choose(find('group')); continue;
      }
      const change = find('switch');
      if (change && !switched.has(edge.route)) {
        // The companion gets their own legitimate attempt after an exhausted
        // check. Leave them a free arrival cell. Never reroll or rewind.
        // For a single-person inspection, let the healthier traveler
        // wait at the door while the companion tries the jammed gate.
        const hp=id=>game.state.play.sheets[id].hp;
        const wait=inspecting && edge.destination===target && edge.pair==='unavailable' &&
          tried.has(key+'/force') && hp(actor)>hp(change.target) && s.at[change.target]!==place &&
          actions.find(a=>a.op==='step' && equal(a.target,edge.at));
        if (wait) lead={actor,token};
        const step = wait || actions.find(a=>a.op==='step' && !equal(a.target,edge.at)) ||
          (guarded && find('step'));
        if (step && s.at[change.target]!==place) game.choose(step);
        switched.add(edge.route);
        game.choose(game.scene().actions.find(a=>a.op==='switch'));
        metrics.switches++; continue;
      }
      need(!blocked.has(token),'no offered crossing');
      blocked.add(token);
      route=routes(target,blocked);
    }
    need(false,'approach action limit');
  }
  return {start,enter,endpoints,geo};
}

// Plan a short, local walk only through cells in this room. The transport
// must still offer each individual step. No remote location is selectable.
function walk(game,geo,goal) {
  const s=game.scene();
  const cells=geo.places[s.place].cells.filter(c=>!c.solid);
  const seen=new Set([String(s.position)]), queue=[[s.position]];
  for (const path of queue) {
    const point=path.at(-1);
    if (goal(point)) {
      for (const next of path.slice(1)) {
        const action=game.scene().actions.find(a=>a.op==='step' && equal(a.target,next));
        game.choose(need(action,'approach step unavailable'));
        const moved=game.scene();
        need(moved.place===s.place && !moved.combat && equal(moved.position,next),'approach step interrupted');
      }
      return path.length-1;
    }
    const cell=cells.find(c=>equal(c.at,point));
    for (const to of cell?.neighbors??[]) {
      if (seen.has(String(to)) || equal(to,s.positions[s.actor==='hero'?'ally':'hero'])) continue;
      if (path.length===1 && !s.actions.some(a=>a.op==='step' && equal(a.target,to))) continue;
      seen.add(String(to)); queue.push([...path,to]);
    }
  }
  return null;
}
module.exports={network,walk,need};
