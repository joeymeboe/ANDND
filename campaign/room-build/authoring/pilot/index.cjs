'use strict';
// Private, offline authoring input. Only pass the filtered scene to a client.
// A named binding here cannot replace the observer's current legal choices.
const {isDeepStrictEqual:equal} = require('node:util');
const {reference} = require('../../placement/coordinates.cjs');
const {review} = require('../workflow/review.cjs');
const {overlay} = require('../workflow/overlay.cjs');
const {expand} = require('../groups/groups.cjs');

function requireMatch(ok,code) {
  if (!ok) throw Object.assign(new Error('Pilot review '+code),{code});
}

function inspect(packet,brief,registered) {
  const {file,context,recipe} = packet;
  requireMatch(packet.version===1 && file.room===registered.room &&
    context.room===file.room && file.units===registered.units, 'room');
  const {width,depth} = reference(registered.frame,registered.registration.bounds);
  requireMatch(equal(context.reference,{width,depth}) &&
    equal(context.outline,registered.outline),'registration');
  const sides = new Set(registered.anchors.map(a=>a.side));
  requireMatch(sides.size===registered.anchors.length && context.actions.length===sides.size &&
    registered.anchors.every(a=>a.condition==='current-reader-offer' && a.op==='interact' &&
      context.actions.some(m=>m.action===a.key && m.wall===a.side && m.kind===a.kind)), 'anchors');
  requireMatch(registered.door.measure.kind==='cardinal' && registered.door.reverse &&
    brief.contacts?.length===1 && equal(brief.contacts[0].edge,registered.door.measure.edge), 'return');
  const assembly=expand(file,context,recipe);
  const report=review(assembly.file,context,brief);
  const svg=overlay(report,context.outline);
  // A held report remains inspectable. Never offer its assembly to a solver.
  return {report,svg,assembly:report.status==='candidate' ? assembly : null};
}
module.exports=Object.freeze({inspect});
