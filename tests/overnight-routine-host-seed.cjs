'use strict';
// Only call with a new disposable directory. No provider or real bookmark.
const fs=require('node:fs');
const play='e'.repeat(32),id='a'.repeat(32),label='Take wine glasses';
const token=n=>n.toString(16).padStart(32,'0');
function seed(dir,house=require('../campaign/dm-house43.cjs')){
  if(fs.readdirSync(dir).length)throw Error('Empty fixture directory required.');
  const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
  const x=require('../campaign/dm-house-sources43.cjs').sources();
  const pickup=Object.values(x.rules.actions).find(a=>a.label===label);
  const draft=K.party(K.adjust({...K.defaults('fighter'),origin:'Elf'}),K.defaults('wizard'));
  const wire=require('../campaign/session-zero44.cjs').playReply;
  const dm=house.open(),session=require('../campaign/session-desktop40.cjs').openCampaigns(dir,dm);
  const journal=require('../campaign/session-journal40.cjs').open(dir);
  let view,n=0;
  function send(q){view=JSON.parse(wire(session,id,{play,width:320,...q})).view}
  function find(fn){
    const {state,head}=journal.read(play).snapshot;
    return dm.scene(dm.restore(state,head)).actions.find(fn);
  }
  function choose(a){
    if(!a)throw Error('No route from synthetic setup');
    send({op:'choose',stamp:view.stamp,choice:a.id,operation:token(++n)});
    if(view.pending)choose(view.actions.find(a=>a.verb==='confirm'));
  }
  try{
    send({op:'new',draft});
    const path=()=>find(a=>a.op==='go'&&a.destination===pickup.at);
    for(let i=0;i<4&&!path();i++)choose(view.actions.find(a=>a.verb==='go'&&a.label.startsWith('Go')));
    choose(path());
    if(!view.actions.some(a=>a.label===label))
      choose(find(a=>a.op==='interact'&&a.target===pickup.needs));
    if(!view.actions.some(a=>a.label===label))throw Error('No named pickup');
    return view;
  }finally{session.close();journal.close()}
}
module.exports={play,id,label,token,seed};
