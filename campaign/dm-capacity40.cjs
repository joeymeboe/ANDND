'use strict';
// The reader and the encounter have independent durable receipts. Reserve
// space on both before opening a choice. A reaction or a tie is a fresh
// decision. An existing preview and an approach each have one safe exit.
const {Area:A}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const boardRows=3500,boardSize=225000,forcedLimit=128;
function limits(s,b){
  const story=A.maxHistory-s.history.length;
  const side=A.maxHistory-(b?.commands.length??0);
  check(story>=0&&side>=0);
  const board=b?.board;
  if(s.ending||board?.outcome==='defeat')return {paused:false,canEnter:false};
  if(s.pending)return {paused:story<1,canEnter:false};
  // A single board command can emit both loss and victory. Do not enter
  // without space for both, even if current HP suggests neither is likely.
  const resolving=!!(b?.active&&(b.review||board.walk));
  const reserve=resolving?1:2;
  // Square's writer bounds the command tape and the entire serialized
  // board. Allow a three-step tactic, one approach and the forced turn loop.
  // Keep room for unit snapshots, initiative, rolls, effects and log growth.
  const fits=!board||board.history.length+forcedLimit+(resolving?3:4)<=boardRows&&
    JSON.stringify(board).length+(resolving?61440:65536)<=boardSize;
  const canEnter=story>=2&&side>=reserve&&fits;
  return {paused:story<2||!!b?.active&&!canEnter,canEnter};
}
module.exports={limits,forcedLimit};
