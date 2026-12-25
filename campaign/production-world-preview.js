// Public example only. Keep world state, typed remarks and recovery on device.
(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const story=lanternStory(),game=DMWorld.compile(story);
  const slotName='andnd.lantern.preview.current',who=id=>story.actors.find(p=>p.id===id).name;
  const camp=['part','join','swap','lead','wait','season'];
  const voices=makeDMVoice(Area,DMNarrator,DMObjectives);
  let speech=null,turn=null;
  function interrupt(){
    if(turn){turn.controller.abort();turn=null;}
    $('ask').disabled=false;
  }
  function conversations(){
    const list=$('answers');list.replaceChildren();
    for(const entry of speech.entries().slice(-20).reverse()){
      const row=document.createElement('li');
      row.textContent=(entry.question?entry.question+' — ':'')+entry.line;
      list.append(row);
    }
    $('talk-log').hidden=!list.children.length;
  }
  
  let slot,writer,target='',busy=false,draft=null;
  const warning='The last change could not be verified. Reopen this page to read the latest saved turn.';
  
  function tone(){
    const person=$('who').value;
    if(person){
      const p=game.packet(writer.state,person);
      $('tone').textContent=[p.tone,...p.traits].join(' · ');
    }
  }
  
  
  
})();
