'use strict';
// Only the desktop has a cast register. No synthesis, lookup service or
// arbitrary path is reachable from an actor, command, bookmark or saved line.
const {digest:sha,check,integer}=require('./rules-expansion/record.cjs');
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const opaque=items=>sha(JSON.stringify(items));
const locale='en-US';
function wav(bytes){
  // One uncompressed mono stream with no tags, playlist or other chunks.
  const str=i=>bytes.toString('ascii',i,i+4);
  return Buffer.isBuffer(bytes)&&bytes.length>=4454&&bytes.length<=441044&&bytes.length%2===0&&
    str(0)==='RIFF'&&bytes.readUInt32LE(4)===bytes.length-8&&str(8)==='WAVE'&&str(12)==='fmt '&&
    bytes.readUInt32LE(16)===16&&bytes.readUInt16LE(20)===1&&bytes.readUInt16LE(22)===1&&
    bytes.readUInt32LE(24)===22050&&bytes.readUInt32LE(28)===44100&&bytes.readUInt16LE(32)===2&&
    bytes.readUInt16LE(34)===16&&str(36)==='data'&&bytes.readUInt32LE(40)===bytes.length-44;
}
function prepare(entries){
  const cast=new Map(),lines=new Map();
  for(const e of entries){
    const {edition,speaker,role,voice,revision,location,textDigest,clip,bytes}=e;
    check(e.approved===true&&e.locale===locale&&hex(edition)&&hex(voice)&&integer(revision,1,65535)&&
      typeof speaker==='string'&&speaker.length>0&&typeof location==='string'&&location.length>0&&
      (role==='npc'&&speaker!=='narrator'||role==='narrator'&&speaker==='narrator')&&
      hex(textDigest)&&hex(clip)&&wav(bytes)&&sha(bytes)===clip);
    const actor=opaque([edition,role,speaker]),profile=opaque([voice,revision,locale]);
    check(!cast.has(actor)||cast.get(actor)===profile);
    cast.set(actor,profile);
    const key=opaque([actor,location,textDigest]);
    check(!lines.has(key));
    lines.set(key,{voice:profile,clip,bytes:bytes.toString('base64')});
  }
  return function project(edition,x,before,after,rows,view){
    if(!lines.size)return;
    const {actor,stamp,revision}=view;
    if(!['hero','ally'].includes(actor)||after.actor!==actor||before.actor!==actor||
       after.play!==before.play||!hex(stamp)||revision!==after.revision||before.revision+1!==revision||
       view.pending||view.paused||view.encounter||view.stepReceipt||after.pending||after.fight||
       after.ending||after.withdrawn||before.fight)return;
    const member=after.members[actor];
    function issue(role,speaker,location,slot,line){
      if(typeof line!=='string'||!line.trim()||line.length>450||/[<>\x00-\x1f]/.test(line))return;
      const textDigest=sha(line),identity=opaque([edition,role,speaker]);
      const hit=lines.get(opaque([identity,location,textDigest]));
      if(!hit)return;
      const {voice,clip,bytes}=hit;
      const occurrence=opaque([after.play,actor,revision,stamp,slot,role,voice,textDigest,clip]);
      return {cue:{v:1,actor,revision,stamp,slot,role,voice,textDigest,clip,occurrence},bytes};
    }
    // A fresh visible room passage must be exactly the authored variant.
    // Modified room text and system notices never become narrator scripts.
    if(before.members[actor].place!==member.place){
      if(x.rules.rooms[member.place]?.line===view.text)
        return issue('narrator','narrator',member.place,'text',view.text);
      return;
    }
    // Only the last audience-authorized effect is captioned in live play.
    // The conversation log's speaker is the player, never the NPC identity.
    const event=rows.filter(r=>r.audience.includes(actor)).at(-1);
    if(!event?.cause.startsWith('action.')||event.line!==view.journal.at(-1)||
       event.line!==member.lines.at(-1))return;
    const ids=Object.keys(x.rules.actions).filter(id=>'action.'+id.toLowerCase()===event.cause);
    if(ids.length!==1)return;
    const id=ids[0],action=x.rules.actions[id],speaker=action.person;
    if(!speaker||action.line!==event.line)return;
    const history=after.npc[speaker],turn=history?.at(-1);
    if(!turn||turn.declined||turn.choice!==id||turn.speaker!==actor||
       !turn.witnesses.includes(actor)||history.length!==(before.npc[speaker]?.length??0)+1)return;
    return issue('npc',speaker,id,'last',event.line);
  };
}
// Intentionally empty until privately reviewed campaign performances exist.
// Test media and its issuer never enter the release path.
module.exports=Object.freeze({prepare,project:prepare([])});
