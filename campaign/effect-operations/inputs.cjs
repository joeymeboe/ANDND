'use strict';

// Inputs to this boundary are decoded JSON from a trusted session. Choose the
// codec for its observer and head before passing any record to an operation.
function requireValue(ok, reason) {
  if (!ok) throw new TypeError(reason);
}

function fields(row, keys, path, optional = []) {
  requireValue(row && typeof row === 'object' && !Array.isArray(row), path + '.object');
  for (const key of keys) requireValue(Object.hasOwn(row, key), path + '.' + key + '.missing');
  requireValue(Object.keys(row).every(key => keys.includes(key) || optional.includes(key)), path + '.extra');
  return row;
}

function identity(value, path) {
  requireValue(typeof value === 'string' && /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/.test(value), path + '.id');
  return value;
}

function integer(n, path, min = Number.MIN_SAFE_INTEGER) {
  requireValue(Number.isSafeInteger(n) && n >= min && !Object.is(n, -0), path + '.integer');
  return n;
}

function list(rows, path) {
  requireValue(Array.isArray(rows), path + '.list');
  return rows;
}

function index(rows, path, keyOf = row => row.id) {
  const byId = new Map();
  for (const row of list(rows, path)) {
    const key = identity(keyOf(row), path);
    requireValue(!byId.has(key), path + '.duplicate');
    byId.set(key, row);
  }
  return byId;
}

function typed(records, type, body) {
  return records.decode(records.encode({v:1, type, body})).body;
}

// Compare full data, including order of arrays. Do not treat a digest, key
// order or the caller's equivalence flag as proof of a matching offer.
function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  if (!value || typeof value !== 'object') return value;
  const pairs = Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return Object.fromEntries(pairs.map(([key, child]) => [key, ordered(child)]));
}

function attest(records, row, subject, capability, fact, authority, at, observer) {
  fields(row, ['query','witness','fact'], 'evidence');
  const q = row.query;
  const answer = records.answer(q, row.witness, row.fact);
  requireValue(q.subject === subject && q.capability === capability && q.fact === fact &&
    q.at === at && q.observer === observer && row.witness.authority === authority, 'evidence.binding');
  return answer;
}

module.exports = {requireValue, fields, identity, integer, list, index, typed, ordered, attest};
