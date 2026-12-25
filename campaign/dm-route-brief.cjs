// The desktop author uses one trusted connected Post Road checkpoint. The
// narrator sees only the filtered view. There is no request or write channel.
'use strict';
const {Area:A,DMNarrator:N}=require('./game-runtime.cjs');
const {connect}=require('./production-world-post.cjs');
const {match}=require('./dm-objectives.js');
const {fields,plain,check}=require('./rules-expansion/record.cjs');

function topic(words){
  check(typeof words==='string'&&words.trim()&&words.length<=360);
  const intent=N.intent(words);
  if(intent!=='question')return 'clarify';
  const q=match(words);
  if(q)return q;
  const line=words.trim().toLowerCase().replace(/[?.!]+$/u,'').replace(/\s+/gu,' ');
  if(/^(what (happened|just happened|was the last result)|what changed)$/.test(line))return 'last';
  if(/^(how (much time has passed|long have we traveled)|what time is it)$/.test(line))return 'elapsed';
  if(/^(where am i|where are we)$/.test(line))return 'place';
  return 'clarify';
}

function answer(view,key){
  if(key==='clarify')return 'Ask about your current objective, next choices, last result, location, inventory or elapsed time.';
  if(key==='place')return 'You are at '+view.place+'.';
  if(key==='elapsed')return 'Elapsed travel time is '+view.elapsed+' seconds.';
  if(key==='gear')return view.bag.length?'You carry '+view.bag.join(', ')+'.':'You are carrying nothing.';
  if(view.ending)return view.ending;
  if(view.pending)return 'Still awaiting your decision. '+view.pending;
  if(key==='last')return view.journey.at(-1)?.line??'You have no recorded journey yet.';
  // The objective can be settled before the return. Losing the active goal
  // must not erase its recorded result or prematurely narrate an ending.
  const status=view.goals.join(' ')||view.journal.at(-1)?.text;
  check(status);
  if(key==='goals'||!view.choices.length)return status;
  return [status,'Available here',...view.choices].join('\n');
}

function desk(document){
  const engine=connect(document);
  function render(current,viewer,key){
    fields(current,['text','head']);
    const state=engine.restore(current.text,current.head);
    check(state.reader.actor===viewer&&state.world.actor===viewer);
    const line=answer(engine.view(state),key);
    check(typeof line==='string'&&line.length>0&&line.length<=1024);
    return A.freeze({version:1,source:current.head,viewer,key,line});
  }
  function begin(current,viewer,words){
    const key=topic(words),planned=render(current,viewer,key);
    return Object.freeze({accept(latest){
      const checked=render(latest,viewer,key);
      check(A.canonical(checked)===A.canonical(planned));
      return checked;
    }});
  }
  // Retain A.hash(A.canonical(row)) separately at acceptance. The source
  // alone would permit substituting another valid topic at the same turn.
  function reopen(current,viewer,row,retained){
    plain(row);
    fields(row,['version','source','viewer','key','line']);
    check(retained===A.hash(A.canonical(row)));
    check(['place','elapsed','gear','goals','next','last','clarify'].includes(row.key));
    check(A.canonical(row)===A.canonical(render(current,viewer,row.key)));
    return row.line;
  }
  return Object.freeze({begin,reopen});
}
module.exports={desk};
