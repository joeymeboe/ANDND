// Static inspection for the pure #74 boundary. No require from the input
// graph, no evaluation, no source extraction from a bundler or a dictionary.
'use strict';
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {parse} = require('internal/deps/acorn/acorn/dist/acorn');

// Conservative screening, in addition to byte pins and independent review.
// Treat a whole-module match or a substantial shared body as a review hold.
const ignore = new Set(['start', 'end', 'loc', 'raw']);
function structure(n, size) {
  if (n?.type) size.nodes++;
  if (n && n.type === 'Identifier') return ['id'];
  if (Array.isArray(n)) return n.map(v => structure(v, size));
  if (n && typeof n === 'object') {
    return Object.entries(n).filter(([k]) => !ignore.has(k)).map(([k, v]) => [k, structure(v, size)]);
  }
  return typeof n === 'bigint' ? String(n) + 'n' : n;
}
function signature(n, minNodes = 0) {
  const size = {nodes:0}, value = structure(n, size);
  if (size.nodes >= minNodes) return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
const blocked = new Set([
  'module', 'require', 'exports', 'arguments', 'constructor', '__proto__', 'prototype',
  'globalThis', 'global', 'self', 'window', 'document', 'process', 'Buffer',
  'Function', 'eval', 'Reflect', 'Proxy', 'WebAssembly', 'fetch', 'Worker',
  'importScripts', 'Date', 'performance', 'random', 'crypto', 'setTimeout',
  'setInterval', 'queueMicrotask', '__dirname', '__filename'
]);
const intrinsics = new Set([
  'undefined', 'Array', 'Boolean', 'Error', 'JSON', 'Map', 'Math', 'Number',
  'Object', 'RangeError', 'RegExp', 'Set', 'String', 'TypeError'
]);

// Close lexical references as well as imports. Deliberately use a subset of
// JS with block-scoped declarations. Binding names never come from other
// scopes' declarations, property names, labels or the CommonJS wrapper.
function bindings(ast, permitted, reject) {
  function declare(scope, pattern) {
    if (!pattern) return;
    switch (pattern.type) {
      case 'Identifier': scope.add(pattern.name); return;
      case 'RestElement': return declare(scope, pattern.argument);
      case 'AssignmentPattern': return declare(scope, pattern.left);
      case 'ArrayPattern': return pattern.elements.forEach(p => declare(scope, p));
      case 'ObjectPattern':
        return pattern.properties.forEach(p => declare(scope, p.type === 'RestElement' ? p : p.value));
      default: reject(pattern, 'unknown binding');
    }
  }
  function definitions(scope, statement) {
    if (statement?.type === 'FunctionDeclaration') declare(scope, statement.id);
    if (statement?.type === 'VariableDeclaration') {
      if (statement.kind === 'var') reject(statement, 'use a lexical declaration');
      for (const d of statement.declarations) declare(scope, d.id);
    }
  }
  function walk(n, scope) {
    if (!n?.type || permitted.has(n)) return;
    switch (n.type) {
      case 'Identifier':
        if (!scope.has(n.name)) reject(n, 'unbound name ' + n.name);
        return;
      case 'ClassDeclaration': case 'ClassExpression':
      case 'SwitchStatement': case 'LabeledStatement':
        reject(n, 'unsupported lexical scope ' + n.type);
        return;
      case 'MemberExpression':
        walk(n.object, scope);
        if (n.computed) walk(n.property, scope);
        return;
      case 'Property':
        if (blocked.has(n.key.name ?? n.key.value)) reject(n, 'unavailable property');
        walk(n.value, scope);
        return;
      case 'Program': case 'BlockStatement':
        scope = new Set(scope);
        n.body.forEach(child => definitions(scope, child));
        break;
      case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression':
        scope = new Set(scope);
        declare(scope, n.id);
        n.params.forEach(param => declare(scope, param));
        break;
      case 'ForOfStatement': case 'ForInStatement': case 'ForStatement':
        scope = new Set(scope);
        definitions(scope, n.init ?? n.left);
        break;
      case 'CatchClause':
        scope = new Set(scope);
        declare(scope, n.param);
        break;
    }
    for (const child of Object.values(n)) {
      if (Array.isArray(child)) child.forEach(x => walk(x, scope));
      else if (child?.type) walk(child, scope);
    }
  }
  walk(ast, intrinsics);
}
function inspect(file, text, reference) {
  const ast = parse(text, {ecmaVersion:'latest', locations:true, allowHashBang:reference,
    sourceType:file.endsWith('.mjs') ? 'module' : 'script', allowReturnOutsideFunction:reference});
  const dependencies = new Set(), fingerprints = new Set([signature(ast)]);
  const permitted = new Set();
  function reject(node, reason) {
    throw Error(file + ':' + node.loc.start.line + ' ' + reason);
  }
  if (!reference && ast.body[0]?.directive !== 'use strict') reject(ast, 'expected strict module');
  let exports = 0;
  for (const statement of reference ? [] : ast.body) {
    const expr = statement.expression;
    if (expr?.type === 'AssignmentExpression' && expr.operator === '=' &&
        expr.left?.object?.name === 'module' && !expr.left.computed &&
        expr.left.property?.name === 'exports') {
      permitted.add(expr.left);
      exports++;
    }
    if (statement.kind !== 'const') continue;
    for (const {init} of statement.declarations) {
      if (init?.type !== 'CallExpression' || init.callee?.name !== 'require') continue;
      const [arg] = init.arguments;
      if (init.optional || init.arguments.length !== 1 || arg.type !== 'Literal' ||
          typeof arg.value !== 'string') reject(init, 'computed import');
      dependencies.add(arg.value);
      permitted.add(init);
    }
  }
  function visit(n) {
    if (!n?.type || permitted.has(n)) return;
    if (!reference && (n.type === 'ImportExpression' || n.type === 'MetaProperty' ||
        n.type === 'ThisExpression' || n.type === 'WithStatement')) reject(n, n.type);
    if (!reference && n.type === 'Identifier' && blocked.has(n.name)) reject(n, 'unavailable host reference');
    if (!reference && n.type === 'MemberExpression' && n.computed &&
        !(n.property.type === 'Literal' && Number.isSafeInteger(n.property.value))) {
      reject(n, 'computed member, use a typed collection');
    }
    if (!reference && n.type === 'Property' && n.computed) reject(n, 'computed field');
    if (/Function/.test(n.type) && n.body) {
      const id = signature(n.body, 24);
      if (id) fingerprints.add(id);
    }
    for (const child of Object.values(n)) {
      if (Array.isArray(child)) child.forEach(visit);
      else if (child?.type) visit(child);
    }
  }
  visit(ast);
  if (!reference && exports !== 1) reject(ast, 'expected one export');
  if (!reference) bindings(ast, permitted, reject);
  return {dependencies:[...dependencies].sort(), fingerprints:[...fingerprints].sort()};
}
try {
  const sources = JSON.parse(fs.readFileSync(0, 'utf8'));
  const result = Object.entries(sources).map(([name, source]) => [name, inspect(name, source, process.argv[1] === 'reference')]);
  process.stdout.write(JSON.stringify(Object.fromEntries(result)));
} catch (e) {
  process.stderr.write(e.message + '\n');
  process.exitCode = 1;
}
