'use strict';
// Tie both the visible menu and the evidence snapshot to the same committed
// preferences. Revision zero preserves the stamps used by older readers.
const {DMLink:L}=require('./game-runtime.cjs');
module.exports=(stamp,revision)=>revision?L.digest([stamp,'rules',revision]):stamp;
