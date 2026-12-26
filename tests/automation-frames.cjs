'use strict';
// Unit coverage for --frame-index. Does not run a campaign or export a frame.
const A=require('node:assert/strict'),{sample,compare}=require('../tools/automation_checks/frames.cjs');
const base={ordinal:1,width:320,combat:false,frame:{floor:{},walk:{}},actions:[{label:'private straw man'}],destinations:1};
const get=overrides=>sample({...base,...overrides});
const before={schema:1,samples:[get({}),get({ordinal:2}),get({ordinal:3})]};
const after={schema:1,samples:[get({destinations:0}),get({ordinal:2,frame:{},canLight:true}),
 get({combat:true,frame:{floor:{},orbit:{}},actors:[{}]})]};
A(!JSON.stringify(before).includes('straw man'));
A.deepEqual(compare(before,before).changed,[]);
const {added,changed,absent,dark,noRoute}=compare(before,after);
A.deepEqual([added,changed,absent,dark,noRoute],[
 ['1/combat/320'],['1/room/320','2/room/320'],['3/room/320'],['2/room/320'],['1/room/320']]);
A.throws(()=>get({frame:{}}),/light recovery/);
A.throws(()=>compare(before,{schema:1,samples:[...before.samples,...before.samples]}),/Duplicate/);
A.throws(()=>compare(before,{counts:{room:65}}),/frame index/);
console.log('PASS scene changes, absent and new frames, darkness, route loss, malformed index and redaction');
