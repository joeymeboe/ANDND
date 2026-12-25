// Standalone edition for new plays. Do not alter the existing Mill Bell
// digest or let a new settlement boundary rewrite an old campaign.
'use strict';
const {Area}=require('./game-runtime.cjs');
const {digest,...adventure}=structuredClone(require('./mill-bell.cjs'));
adventure.campaign='mill-wharf';
adventure.title='The Mill Bell · Wharf Edition';
adventure.journey.settlements=[{
  id:'bellwharf',name:'Bell Wharf',places:['north.start','north.loft','south.porch','south.start'],
  public:['north.start','south.porch','south.start']
}];
const raw=Area.pack(adventure);
module.exports=Area.read(raw);
if(require.main===module)process.stdout.write(raw+'\n');
