// Public fixture only. The trusted reader checks its own log before deriving a
// reveal from an actual committed decision. No setup policy comes into Node.
'use strict';
const fs=require('node:fs'),{compile}=require('../../game/dm-world.js');
const {sample}=require('../../campaign/production-world.cjs');
const game=compile(sample());
try{
  const {play,checkpoint,action}=JSON.parse(fs.readFileSync(0,'utf8'));
  let s=checkpoint?game.restore(checkpoint.text,checkpoint.head):game.create(play,1);
  if(s.play!==play)throw Error();
  if(action!==null)s=game.step(s,game.request(s,action));
  const events=s.promises.filter(x=>x.id==='word'&&x.person==='mira').map(p=>({
    request:'grant-'+p.revision,slot:'marker',audience:[p.owner],writer:'reader'
  }));
  process.stdout.write(JSON.stringify({basis:game.basis,events,checkpoint:game.save(s),view:game.view(s)}));
}catch{process.exitCode=1}
