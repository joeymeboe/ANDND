'use strict';
// Offline preference previews only. A ready row proves a normalized round trip.
const rules = require('../../game/optional-rules.js');
const {createHash} = require('node:crypto');

function build() {
  const rows = [];
  const domains = rules.catalog.map(item => {
    const choices = item.choices ? item.choices.map(c => c.value) : [false, true];
    if (!choices.includes(item.default)) throw Error('Missing catalog default');
    return [item.default, ...choices.filter(v => v !== item.default)];
  });
  const missing = new Map();
  function pair(i, a, j, b) {
    return i < j ? [i,a,j,b].join('/') : [j,b,i,a].join('/');
  }
  for (const [i,left] of domains.entries()) {
    for (let j = i+1; j < domains.length; j++) {
      for (const a of left.keys()) for (const b of domains[j].keys()) {
        missing.set(pair(i,a,j,b), [i,a,j,b]);
      }
    }
  }
  const totalPairs = missing.size;

  function add(group, indexes) {
    const values = Object.fromEntries(rules.catalog.map(({key},i) => [key,domains[i][indexes[i]]]));
    const input = {...rules.defaults(), values};
    const selection = rules.normalize(input);
    const replay = rules.normalize(JSON.parse(JSON.stringify(selection)));
    if (!rules.equal(input,replay)) throw Error('Preference replay mismatch');
    // Credit only values actually recoverable from the sparse, normalized selection.
    const actual = rules.catalog.map(({key,default:d},i) => {
      const value = Object.hasOwn(replay.values,key) ? replay.values[key] : d;
      if (value !== values[key]) throw Error('Preference value lost on replay');
      return domains[i].indexOf(value);
    });
    for (let i = 0; i < actual.length; i++) for (let j = i+1; j < actual.length; j++) {
      missing.delete(pair(i,actual[i],j,actual[j]));
    }
    const digest = createHash('sha256').update(JSON.stringify(selection)).digest('hex').slice(0,16);
    rows.push({id:'preferences-'+group+'-'+digest, group, state:'ready', issues:[],
      data:{values,selection}});
  }

  const defaults = domains.map(() => 0);
  add('default',defaults);
  for (const [i,domain] of domains.entries()) {
    for (let a = 1; a < domain.length; a++) {
      const single = defaults.slice();
      single[i] = a;
      add('single',single);
    }
  }
  const singles = rows.length-1;
  // Anchor each additional case on an uncovered pair, then greedily fill
  // remaining columns. Catalog order resolves ties without random seeds.
  while (missing.size) {
    const [i,a,j,b] = missing.values().next().value;
    const picks = new Map([[i,a],[j,b]]);
    for (const [k,domain] of domains.entries()) {
      if (picks.has(k)) continue;
      let best = 0, score = -1;
      for (const v of domain.keys()) {
        let hits = 0;
        for (const [other,value] of picks) if (missing.has(pair(k,v,other,value))) hits++;
        if (hits > score) { best = v; score = hits; }
      }
      picks.set(k,best);
    }
    add('pairwise',domains.map((_,k) => picks.get(k)));
  }
  return {rows,summary:{rules:domains.length,disabledEffects:rules.catalog.filter(r => !r.enabled).length,
    singles,pairwise:rows.length-1-singles,totalPairs,coveredPairs:totalPairs-missing.size,
    ready:rows.length,review:0,held:0}};
}
module.exports = {build};
