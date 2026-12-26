'use strict';

// A heap of causally available occurrences. Ties must be decided by the
// supplied order, never by insertion order or lexical comparison of IDs.
function frontier() {
  const heap = new Map();
  const ranks = new Set();
  function earlier(a, b) {
    if (a.later !== b.later) return !a.later;
    if (a.phase !== b.phase) return a.phase < b.phase;
    if (a.event.priority !== b.event.priority) return a.event.priority > b.event.priority;
    return a.event.order < b.event.order;
  }
  function add(row) {
    if (ranks.has(row.rank)) throw new TypeError('events: ambiguous order');
    ranks.add(row.rank);
    let i = heap.size + 1;
    while (i > 1) {
      const parent = Math.floor(i / 2);
      if (!earlier(row, heap.get(parent))) break;
      heap.set(i, heap.get(parent));
      i = parent;
    }
    heap.set(i, row);
  }
  function take() {
    const first = heap.get(1);
    if (!first) return undefined;
    ranks.delete(first.rank);
    const last = heap.get(heap.size);
    heap.delete(heap.size);
    if (heap.size) {
      let i = 1;
      while (heap.has(i * 2)) {
        let child = i * 2;
        if (heap.has(child + 1) && earlier(heap.get(child + 1), heap.get(child))) child++;
        if (!earlier(heap.get(child), last)) break;
        heap.set(i, heap.get(child));
        i = child;
      }
      heap.set(i, last);
    }
    return first;
  }
  return {add, take};
}

function identifiers(list) {
  const index = new Map();
  for (const id of list) {
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/.test(id) || index.has(id)) {
      throw new TypeError('events: invalid or duplicate identifier');
    }
    index.set(id, index.size);
  }
  return index;
}

module.exports = function(records, input) {
  if (!input || Object.keys(input).length !== 5 ||
      ![input.cancel, input.events, input.future, input.phases, input.roots].every(Array.isArray)) {
    throw new TypeError('events: expected five lists');
  }
  const phases = identifiers(input.phases);
  const roots = identifiers(input.roots);
  const cancel = identifiers(input.cancel);
  const rows = new Map();
  function collect(batch, later) {
    for (const body of batch) {
      let event;
      try {
        event = records.decode(records.encode({v:1, type:'Event', body})).body;
        records.encode({v:1, type:'Value', body:{kind:'ref', id:event.subject}});
      } catch {
        throw new TypeError('events: invalid or unavailable event');
      }
      if (rows.has(event.id) || roots.has(event.id)) throw new TypeError('events: duplicate identity');
      if (!phases.has(event.phase)) throw new TypeError('events: undeclared phase');
      if (later && event.status !== 'proposed') throw new TypeError('events: settled future');
      const phase = phases.get(event.phase);
      const rank = [later, phase, event.priority, event.order].join('/');
      rows.set(event.id, {event, later, phase, rank, children:[]});
    }
  }
  collect(input.events, false);
  collect(input.future, true);
  for (const id of cancel.keys()) {
    const row = rows.get(id);
    if (!row || row.event.status !== 'proposed') throw new TypeError('events: cancellation requires proposal');
  }
  const ready = frontier();
  for (const row of rows.values()) {
    const cause = row.event.cause;
    if (roots.has(cause)) ready.add(row);
    else {
      const parent = rows.get(cause);
      if (!parent) throw new TypeError('events: missing cause');
      if (parent.later && !row.later) throw new TypeError('events: future cause');
      parent.children.push(row);
    }
  }

  // One cause per occurrence. Each removal can admit each child just once.
  // No handler runs here, even if a valid prefix precedes a cycle.
  const now = [], future = [], queue = [], held = [];
  const stopped = new Set();
  for (let row = ready.take(); row; row = ready.take()) {
    const event = row.event;
    const id = event.id;
    const status = cancel.has(id) ? 'cancelled' : event.status;
    (row.later ? future : now).push({id, status});
    if (status === 'cancelled' || status === 'prevented') stopped.add(id);
    else if (status === 'proposed') {
      if (stopped.has(event.cause)) {
        stopped.add(id);
        held.push(id);
      } else if (!row.later) queue.push(id);
    }
    for (const child of row.children) ready.add(child);
  }
  if (now.length + future.length !== rows.size) throw new TypeError('events: causal cycle');
  return {now, future, queue, held};
};
