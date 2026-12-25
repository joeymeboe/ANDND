// Reconstruct the four reviewed histories in the pinned Android game's
// writer. Send only opaque comparisons and decision types to the local
// verifier over its private child pipe. Never write a slot or page to disk.
'use strict';
const a=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {fixture,branch}=require('./intro-loop36.cjs');
const {memory}=require('../campaign/autoplay-linked.cjs');
const {tag}=require('./production-source/route-matrix.cjs');

function sections(version){
  const html=require('./pinned-android-html.cjs')(version);
  const parts=html.slice(html.indexOf('// D&D 5e (2014) spell choices')).split('\n;\n');
  return ['D&D 5e (2014) spell choices','Spell slots, preparation','2014 checks on a host',
    'Reviewed data, never code','The 2014 Bell Lane subset','Bell Lane combat uses the same flat',
    '2014 encounter transitions','Validated, measured square','The same five-foot cells',
    'One bounded document contract','Local dialogue gets only','Local speech, version 1',
    'The sole writer for story commands','Stage 6 candidate. The host owns','Synchronous dual-generation vault',
    'Shared phone and desktop contract'].map(prefix=>{
      const matches=parts.filter(part=>part.startsWith('// '+prefix));
      a.equal(matches.length,1);
      return matches[0];
    });
}
function signed(version){
  const scripts=sections(version);
  return vm.runInThisContext('(()=>{const module=undefined;'+scripts.join('\n;\n')+
    '\n;return {Area,AreaPlay,Square,AreaStore}})()');
}

// Between each two cold app observations, rebuild every intermediate step
// from the input command history. Never inject the observed result.
async function replay(runtime,start,snapshots){
  const {Area:A,AreaPlay:P,Square:S,AreaStore:V}=runtime;
  const area=A.read(JSON.stringify(snapshots[0].area)),map=area.encounter.map;
  const disk=memory(),rows=[];
  let vault=V.open(disk);
  vault.commit(V.add(vault.data,{area,play:start.play,board:null,draft:''}));
  function stamp(kind){
    const slot=vault.current,p=slot.play;
    a.equal(p.writer,'app');a.equal(p.play,start.play.play);
    const view=P.view(area,p);
    a.deepEqual(view.journal.map(j=>j.turn),p.history.filter(h=>h.audience.includes(p.actor)).map(h=>h.turn));
    const previous=rows.at(-1)?.stamp??tag(start);
    rows.push({kind,actor:p.actor,stamp:tag([previous,kind,tag(slot),view,vault.data.mode])});
  }
  stamp('entry');
  for(const target of snapshots){
    if(target.board&&!vault.current.board){
      const p=vault.current.play,v=P.view(area,p);
      a(v.encounter&&v.together&&!p.pending);
      const board=S.create(map,p.seed,'wizard');
      vault.commit(V.update(vault.data,{...vault.current,board},'board'));
      stamp('board');
    }
    if(target.board){
      for(const cmd of target.board.history.slice(vault.current.board.revision)){
        const slot=vault.current,board=S.replayStep(map,slot.board,cmd);
        vault.commit(V.update(vault.data,V.advanceBoard(slot,board),'board'));
        stamp(board.battle?.pending?'reaction':board.battle?'initiative':board.walk?'walking':'board');
      }
      // The original play exits after the return to the first floor.
      if(target.board.outcome==='victory'&&!V.readerLocked(vault.current)&&vault.data.mode==='board'){
        vault.commit({...vault.data,mode:'read'});stamp('return');
      }
    }
    for(const h of target.play.history.slice(vault.current.play.revision)){
      a.equal(vault.data.mode,'read');
      const p=vault.current.play;
      a.equal(h.actor,p.actor);a.notEqual(h.action.verb,'victory');
      const request=P.request(area,p,h.action,h.id);
      vault.send(request);
      const revision=vault.revision;
      vault.send(request);a.equal(vault.revision,revision);
      const q=vault.current.play;
      stamp(q.ending?'finished':q.pending?'review':h.action.verb==='cancel'?'cancel':'story');
    }
    a.deepEqual(vault.current,target);
    const exported=await V.backup(vault.current);
    a.deepEqual(await V.restore(exported,undefined,[area]),target);
    vault=V.open(disk);a(!vault.recovered);a.deepEqual(vault.current,target);
  }
  a.equal(rows.at(-1).kind,'finished');
  a.deepEqual(rows.slice(-4).map(r=>r.kind),['review','cancel','review','finished']);
  return rows;
}

async function compare(current,previous){
  const f=fixture();
  const openings=[];
  for(const start of f.starts){
    const traces=[];
    for(const fight of [true,false]){
      const snapshots=[];
      const {result,reopens}=branch(f,start,fight,slot=>snapshots.push(slot));
      a.equal(snapshots.length,fight?8:4);a.equal(reopens,snapshots.length);
      const rows=await replay(current,start,snapshots);
      a.deepEqual(rows,await replay(previous,start,snapshots));
      traces.push({rows,result});
    }
    a.deepEqual(traces[0].rows[0],traces[1].rows[0]);
    openings.push({leg:start.leg,entry:tag(start),movement:tag(start.proof),traces});
  }
  return openings;
}
module.exports={sections,signed,compare};
async function main(){
  const fd=Number(process.argv[2]);
  a(Number.isInteger(fd)&&fd>=3&&fs.fstatSync(fd).isFIFO());
  const openings=await compare(signed('0.37'),signed('0.36'));
  fs.writeFileSync(fd,JSON.stringify(openings));
}
if(require.main===module)main().catch(e=>{
  const lines=e.stack.split('\n').flatMap(s=>s.match(/production-intro37\.cjs:\d+/g)||[]);
  console.error('HOLD',e.name,lines.slice(0,4).join(' '));process.exitCode=1;
});
