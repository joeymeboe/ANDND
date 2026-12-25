// Offline synthetic adapter. An injected selector can only choose a style.
'use strict';
const {Area,DMNarrator}=require('./game-runtime.cjs');
module.exports=require('./dm-voice-runtime.js')(Area,DMNarrator,require('./dm-objectives.js'));
