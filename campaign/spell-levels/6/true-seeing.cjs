'use strict';
// PHB 2014 p. 284. Consumed ointment, sight only for the recipient.
module.exports=require('../../spell-rulings/senses.cjs').touch('true-seeing',6,
  {id:'eye-ointment',minCopper:2500,consume:true},true);
