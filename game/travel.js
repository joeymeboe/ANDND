// Free walking uses the same collision checks as a single tap. A leg is
// everything from one player-selected waypoint to the next, including bends.
(() => {
  'use strict';
  let legs = null;
  const isPlanning = () => legs !== null;

  function instructions() {
    const count = legs?.length || 0;
    if (!count) return 'Tap the street to add waypoints';
    return count + (count === 1 ? ' waypoint' : ' waypoints') + ' · Tap to add more';
  }

  function controls() {
    return button('route', 'Route', 'chip', 'route', 'route') +
      '<section id="travelPlan" role="group" aria-label="Plan a walking route"' +
      (isPlanning() ? '' : ' hidden') + '>' +
        '<div class="travelHint">' + icon('route') +
          '<span id="routeHint" role="status">' + instructions() + '</span></div>' +
        button('routeCancel', 'Cancel', 'plain') +
        button('routeUndo', 'Undo', 'sub', 'undo') +
        button('routeMove', 'Move', 'gilt', 'check') +
      '</section>';
  }

  function update(message = '') {
    dirty = true;
    if (!el('travelPlan')) return;
    el('routeHint').textContent = message || instructions();
    el('routeUndo').disabled = el('routeMove').disabled = !legs.length;
  }

  function toggle(active) {
    document.body.classList.toggle('isRouting', active);
    const panel = el('travelPlan');
    if (panel) panel.hidden = !active;
    // Keep the stick element alive. It may already own the pointer that
    // interrupted the plan, and replacing it would break the gesture.
    Layout.refresh();
    dirty = true;
  }





})();
