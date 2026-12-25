'use strict';
// Desktop-only transport policy. All sizes count serialized UTF-8 bytes.
// File delivery is paginated and decoded into a fixed 192000-byte buffer.
const file=Object.freeze({frame:134999,house:155000,session:192000});

// ZeroLink.readLine counts the full JSON object up to (excluding) the LF.
// The host accepts only 32 hex characters for id. Use the same serializer
// for sizing and sending, so the full view can use all remaining space.
const gameReply=(id,view)=>JSON.stringify({id,status:'ok',view});
const overhead=Buffer.byteLength(gameReply('0'.repeat(32),null))-4; // subtract null
const maxView=8*1024*1024-overhead;
const zeroTier=Object.freeze({frame:maxView,house:maxView,session:maxView});
module.exports=Object.freeze({file,zeroTier,gameReply});
