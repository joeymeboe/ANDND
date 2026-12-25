'use strict';
const {number,countPattern} = require('../../interpretation68/vocabulary.cjs');
const {isDeepStrictEqual:equal} = require('node:util');
const text = s => typeof s === 'string' && !!s.trim() && s === s.trim();
const positive = n => Number.isSafeInteger(n) && n > 0;
const strings = a => Array.isArray(a) && a.every(text);
function shape(v, fields) {
  return !!v && typeof v === 'object' && !Array.isArray(v) &&
    equal(Object.keys(v).sort(),Object.keys(fields).sort()) &&
    Object.entries(fields).every(([k,fn]) => fn(v[k]));
}
const count = n => positive(n) || shape(n,{interval:a => Array.isArray(a) &&
  a.length === 2 && a.every(Number.isSafeInteger) && a[0] >= 0 && a[0] < a[1]});
const outcome = {lo:positive,hi:positive,outcome:text};
const schemas = {
  area:{key:text,title:text}, entity:{name:text,count},
  encounter:{name:text,count}, connection:{from:text,to:text},
  condition:{trigger:text,effect:text}, outcome,
  table:{faces:a => Array.isArray(a) && a.length > 0 && a.every(positive),
    rows:a => Array.isArray(a) && a.length > 0 && a.every(r => shape(r,outcome))},
  action:{id:s => text(s) && /^[a-z0-9][a-z0-9_-]{0,95}$/i.test(s),
    prerequisites:strings,effects:a => strings(a) && a.length > 0},
  unsupported:{text}, requirement:{text}
};
function validate(answer,job) {
  const {children,revision} = job.payload;
  return shape(answer,{id:s => s === job.id,revision:s => s === revision,
    claims:a => Array.isArray(a) && a.every(c => shape(c,{
      child:s => children.some(child => child.id === s),
      kind:s => typeof s === 'string' && Object.hasOwn(schemas,s),
      value:v => shape(v,schemas[c.kind]),
      citations:rs => Array.isArray(rs) && rs.length > 0 && rs.every(r =>
        shape(r,{ref:text,start:n => Number.isSafeInteger(n) && n >= 0,end:positive}) &&
        r.end > r.start && children.find(child => child.id === c.child).ranges.some(
          w => w.ref === r.ref && w.start <= r.start && w.end >= r.end))
    }))});
}
const norm = s => s.trim().replace(/\s+/g,' ').toLowerCase();
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const token = (s,w) => new RegExp('(?<![\\p{L}\\p{N}_-])'+escape(norm(w))+'(?![\\p{L}\\p{N}_-])','u').test(norm(s));
function rowMatches(s,v) {
  const m = s.trim().match(/^(\d+)(?:\s*[-–—]\s*(\d+))?(?:[.):]\s*|\s+)(\S.*)$/);
  return !!m && v.lo === +m[1] && v.hi === +(m[2] || m[1]) && v.hi >= v.lo && norm(v.outcome) === norm(m[3]);
}
function tableMatches(parts,v) {
  // Keep rows in source order and bind wrapped outcomes to their start row.
  const rows = [];
  let sides;
  for (const part of parts) {
    if (/^\d+(?:\s*[-–—]\s*\d+)?(?:[.):]|\s|$)/.test(part)) rows.push(part);
    else if (rows.length) rows[rows.length-1] += ' '+part;
    else {
      const die = part.match(/\b1?d(\d+|%)(?!\w)/i);
      if (die) sides = die[1] === '%' ? 100 : +die[1];
    }
  }
  if (rows.length !== v.rows.length || rows.some((s,i) => !rowMatches(s,v.rows[i]))) return false;
  let face = 1;
  for (const r of v.rows) {
    if (r.lo !== face || r.hi > 1000) return false;
    face = r.hi+1;
  }
  return (sides === undefined || sides === face-1) && v.faces.length === face-1 &&
    v.faces.every((n,i) => n === i+1);
}
function quantity(s,v) {
  const name = escape(norm(v.name))+'(?:s|es)?';
  const source = norm(s);
  if (/\b(?:no|none|not|never|without|unless|either|if|may|might|could|up to|at least|at most|between|each|per|instead|except|capacity|seats?|fits?|room for|space for|more than|less than|about|approximately)\b/.test(source) ||
      /\b(?:depict\w*|portray\w*|represent\w*|shows?|showing|resembles?|painted|carved|dead|illusory|murals?|statues?|images?|portraits?|paintings?|pictures?|figurines?|carvings?|reliefs?|frescoes?|tapestr(?:y|ies)|drawings?|illusions?|sculptures?|mosaics?|corpses?|remains|bones|skulls?)\b/.test(source)) return false;
  const range = String.raw`(${countPattern})(?:\s*[-–—]\s*|\s+to\s+)(${countPattern})`;
  const amount = positive(v.count) ? '('+countPattern+')' : range;
  const pattern = new RegExp(String.raw`(?<![\w–—-])${amount}\s+${name}(?![\w-])`,'gi');
  const hits = [...source.matchAll(pattern)];
  if (hits.length !== 1) return false;
  const [hit] = hits;
  const before = source.slice(0,hit.index);
  if (/\b(?:or|to)\s*$|[-–—]\s*$/.test(before) || /\bor\b/.test(source.split('(')[0])) return false;
  if (positive(v.count)) return number(hit[1]) === v.count && !/\d\s*[-–—]\s*\d/.test(source);
  return (v.count.interval[0] !== 0 || /^0+$/.test(hit[1])) && number(hit[1]) === v.count.interval[0] && number(hit[2]) === v.count.interval[1];
}

// Cut a source child at a sentence boundary. Offsets are absolute UTF-16
// indices within the original span. Only whitespace may separate cuts.
function verifyGroup(selected,child,window) {
  const full = selected.filter(c => equal(c.citations,child.ranges));
  if (!full.every(c => semantics(c,child,window))) return false;
  const partial = selected.filter(c => !full.includes(c));
  if (!partial.length) return true;
  if (child.reason !== 'Source claim' || !partial.every(c => ['action','table'].includes(c.kind))) return false;
  const order = r => child.ranges.findIndex(w => w.ref === r.ref);
  const line = r => window.find(s => s.ref === r.ref).text;
  const excerpt = r => line(r).slice(r.start,r.end).trim();
  partial.sort((a,b) => order(a.citations[0])-order(b.citations[0]) || a.citations[0].start-b.citations[0].start);
  let index = 0, cursor = child.ranges[0].start;
  for (const [i,c] of partial.entries()) {
    if (i && /^(?:otherwise|else|on failure|on success|but|and|unless|except|then|instead)\b/i.test(excerpt(c.citations[0]))) return false;
    for (const [k,r] of c.citations.entries()) {
      const w = child.ranges[index];
      if (!w || w.ref !== r.ref || r.start < cursor || line(r).slice(cursor,r.start).trim()) return false;
      if (r.end === w.end || !line(r).slice(r.end,w.end).trim()) {
        index++;
        cursor = child.ranges[index]?.start;
      } else {
        if (k !== c.citations.length-1 || c.kind !== 'action') return false;
        cursor = r.end;
      }
    }
    if (i < partial.length-1 && c.kind === 'action' && !/[.!?]$/.test(excerpt(c.citations.at(-1)))) return false;
    if (!semantics(c,{...child,ranges:c.citations},window)) return false;
  }
  return index === child.ranges.length;
}
function semantics(c,child,window) {
  const v = c.value;
  const span = ref => window.find(s => s.ref === ref);
  const cite = ({ref,start,end}) => span(ref).text.slice(start,end).trim();
  const parts = c.citations.map(cite);
  const s = parts.join(' ');
  // Do not let a candidate edit out negation, qualifiers or the failure branch.
  if (child.protected || c.kind === 'unsupported' || !equal(c.citations,child.ranges) || parts.some(p => !p)) return false;
  switch (c.kind) {
    case 'requirement': return child.reason === 'Source claim' && v.text === s;
    case 'area': return token(s,v.key) && norm(s).includes(norm(v.title)) &&
      new RegExp('^(?:#+\\s*|(?:room|area)\\s+)?'+escape(norm(v.key))+'(?:[.): -]+)'+escape(norm(v.title))+'(?:$|[.,:; ])','i').test(norm(s));
    case 'entity': return quantity(s,v);
    case 'encounter': return quantity(s,v) && /\b(?:encounters?|monsters?|attacks?|fight|guard[s]?|watch|ambush|patrol|lurks?|wait[s]?|sleeps?|rests?|hostile|defend[s]?)\b/i.test(s);
    case 'connection': {
      const area = span(c.citations[0].ref).area;
      const match = norm(s).match(/\b(?:leads? to|connects? to|door to|passage to|exit to|to) (?:room |area )?([\w-]+)\b/);
      return !!match && match[1] === norm(v.to) && !/\b(?:no|not|never|or|unless|if|may|might|could|requires?)\b/i.test(s) &&
        (area ? norm(area) === norm(v.from) : token(s.slice(0,match.index),v.from)) &&
        /\b(?:door|passage|exit|leads?|connects?|stairs?|tunnel|corridor|path|route|road)\b/i.test(s);
    }
    case 'condition': return /^(?:if|when|unless|after|before|once|upon|while)\b/i.test(v.trigger) &&
      [', ',' ',': ',' then '].some(join => s === v.trigger+join+v.effect);
    case 'outcome': return rowMatches(s,v);
    case 'table': return tableMatches(parts,v);
    case 'action': {
      const front = [...v.prerequisites,...v.effects].join(' ');
      const back = [...v.effects,...v.prerequisites].join(' ');
      // A cited partition for review. Never accept operational effect objects.
      const cue = /\b(?:if|when|unless|after|before|once|upon|while|requires?|successful|dc|check|save|provided|only with|as long as)\b/i;
      if ((front !== s && (back !== s || !cue.test(v.prerequisites.join(' ')))) || !/\p{L}/u.test(v.effects.join(' '))) return false;
      if (cue.test(s) && !cue.test(v.prerequisites.join(' '))) return false;
      // Unconditional instructions may use arbitrary verbs. They are still
      // literal evidence, and never confer permission to execute the text.
      return /\p{L}+.*\s+\S+/u.test(s) && !/^roll\s+\d*d\d+/i.test(s) &&
        (!/^\d+[.):]/.test(s) || cue.test(s));
    }
    default: return false;
  }
}
module.exports = {validate,verifyGroup};
