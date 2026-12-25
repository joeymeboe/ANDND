'use strict';
// Offline disposable journeys only. Withdraw leaves the threat in play.
// The route must re-read the actor and location after settlement. A fight
// during departure can leave the traveler on the original side.
function settle(game,metrics={},recover=false) {
  const before=game.scene();
  if (!before.combat || before.paused || before.pending || before.concluded) return false;
  const offer=name=>game.scene().actions.find(a=>a.op==='battle' && a.target?.action===name);
  // An exposed approach can require an offered Second Wind before
  // leaving. The same encounter may be active on the return trip.
  const wind=recover && offer('wind');
  if (wind) {
    game.choose(wind);
    metrics.secondWinds=(metrics.secondWinds??0)+1;
  }
  const withdraw=offer('withdraw');
  if (!withdraw) return false;
  game.choose(withdraw); // The journal session confirms and replays this choice.
  metrics.withdrawals=(metrics.withdrawals??0)+1;
  const after=game.scene();
  return !after.combat && !after.paused && !after.pending && !after.concluded &&
    after.place===before.place;
}

// Some doors require a completed encounter. Use the reader's offered
// tactics for the earned two-person fixture. Never withdraw and call the
// door open, retry a lost fight or infer success from the combat flag.
function guard(game,metrics,gate,edge) {
  const {actor,place}=game.scene();
  game.choose(gate);
  metrics.gates++;
  const priorities=['missile','strike','surge','fire-bolt','shield','decline','end'];
  for (let n=0;n<64;n++) {
    const s=game.scene();
    if (s.place!==place || s.pending || s.concluded || s.paused) return false;
    if (!s.combat) return s.actor===actor && s.actions.some(a=>
      a.op==='go' && a.target===gate.target && a.destination===edge.destination);
    const choice=priorities.map(name=>s.actions.find(a=>a.op==='battle' && a.target?.action===name)).find(Boolean);
    if (!choice) return false;
    game.choose(choice);
    metrics.battleChoices=(metrics.battleChoices??0)+1;
  }
  return false;
}
module.exports={settle,guard};
