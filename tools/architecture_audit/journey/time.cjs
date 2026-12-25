'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),hash=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const {launch,open,read,tap,after,wait,resume,prefix}=require('../../../tests/world74-play-helper.cjs');
const html=fs.readFileSync('ANDND-Play.html'),out='private/architecture-audit/3.3/';
assert.equal(hash(html),JSON.parse(fs.readFileSync('evidence/production/world75/release.json')).assets.client);
const Area=require('../../../game/area.js');
const pk=require('../../../campaign/catalog66/index.cjs').catalog().find(c=>c.id==='pool-road-preview').pack;
const g=require('../../../game/pack-adventure66.js').create(pk);
const s=g.act(g.act(g.start(),'arrival'),'enter-e2');
const world=g.save(s),looks=null;
const initial={[prefix+'a'.repeat(32)]:JSON.stringify({world,looks,digest:Area.hash(JSON.stringify({world,looks}))})};
async function run(b,width){
 const p=await open(b,html,width,initial);
 try{
  await resume(p);
  const report=[];
  async function observe(id,point){
   const previous=g.restore(JSON.parse(await read(p)).world);
   const a=g.view(previous).actions.find(x=>x.id===id);
   const steps=a.path.length-1;
   if(!point)await tap(p,'[data-oh=all]:visible');
   const xy=point&&await p.evaluate(loc=>roomJourney.project(loc),point);
   await p.evaluate(()=>{
    window.stepClock={samples:[],board:document.querySelector('.rv-board')};
    addEventListener('pointerup',()=>{stepClock.t=performance.now();stepClock.samples.length=0},{once:true,capture:true});
   });
   await after(p,id,()=>point?p.touchscreen.tap(...xy):tap(p,'[data-command="'+id+'"]:visible'));
   await wait(p);
   const result=await p.evaluate(()=>{
    const a=stepClock.samples.map(s=>[+(s.t-stepClock.t).toFixed(2),...s.p]);
    return {blits:a,boardRetained:stepClock.board.isConnected};
   });
   assert(result.blits.length);
   const last=result.blits.at(-1)[0];
   console.log(width,id,steps,result.blits.length,last,result.boardRetained);
   report.push({id,steps,...result});
  }
  await observe('walk:4:7',[4.5,7.5,0]);
  await observe('leave-e2');
  await observe('enter-e2');
  return {width,report};
 }finally{await p.close()}
}
(async()=>{const b=await launch();try{
 const data={client:hash(html),runs:[]};
 for(const w of [390,320])data.runs.push(await run(b,w));
 fs.writeFileSync(out+'time.json',JSON.stringify(data),{mode:0o600});
}finally{await b.close()}})();
