'use strict';
const engine=require('./engine.cjs');
const {check,plain}=require('./validate.cjs');
const classes=require('./classes/index.cjs');
const races=require('./races/index.cjs');
const feats=require('./feats/index.cjs');
const mystic=require('./mystic/index.cjs');
const roster=require('./roster.json');
const reviewed=require('./reviewed.json');

// Additional reviewed templates enter by data only. They cannot replace
// another reader, register an adapter or override an existing rules pin.
function authored(inventory,definitions){
  plain(inventory);plain(definitions);
  check(Array.isArray(inventory)&&Array.isArray(definitions),'expected authored arrays');
  return {inventory:()=>inventory,compile(){
    check(definitions.every(r=>r.route==='template'||r.route==='held'),'cannot import executable handlers');
    return definitions;
  },bindings:{}};
}
const branches=[classes,races,feats,mystic];
if(roster.length||reviewed.length||!Array.isArray(roster)||!Array.isArray(reviewed))
  branches.push(authored(roster,reviewed));
function open(){return engine.create(branches)}
// Keep progression and field simulation out of ordinary catalog loads.
function classEngine(){return require('./class-engine/index.cjs').open()}
module.exports={open,classEngine,authored,branches:Object.freeze(branches)};
