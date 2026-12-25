'use strict';
// PHB 261. A private approved recollection belongs to the witness alone.
// Preserve the original independently for restoration. No behavior change.
const {mental,charm,stage,approved,H,C,K,check,living,integer,valid}=require('../../dm-spell-minds.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const Focus=require('../../spell-focus.cjs');
const id='modify-memory',seconds=60,windows={5:1,6:7,7:30};
function inspect(s,q,a){
  const [k]=q.targets;
  check(k!==q.actor&&typeof a.fighting==='boolean'&&integer(s.units[k].saves?.wis)&&!s.memoryEdits?.[k]);
  return {fighting:a.fighting};
}
function apply(s,c,d,roll,scene){
  const row=charm(s,c,seconds,d.dc,roll,scene,d.fighting);
  if(!row)return;
  const k=row.target;
  if(s.casters[k])Focus.release(s,k);
  (s.memoryEdits??={})[k]={caster:c.actor,instance:c.instance,until:row.until,phase:'listening'};
}
function restrictions(s,k){
  const r=H.live(s,id,k);
  return r?{incapacitated:true,aware:false,hears:r.caster}:null;
}
function describe(s,e,lookup){
  const {out,row}=H.stage(s,id,e,e.target),edit=out.memoryEdits?.[e.target];
  check(!s.focusSave&&e.kind==='describe'&&e.actor===row.caster&&edit?.phase==='listening'&&
    edit.instance===row.instance&&e.finished===true&&e.heard===true&&valid(e.language)&&
    living(s,e.actor).languages?.includes(e.language)&&C.traits(s,e.actor).canSpeak&&
    C.traits(s,e.actor).canAct&&K.understands(s,e.target,e.language,e.actor));
  const t=approved(s,e,lookup,id);
  check(t.experienced===true&&t.witness===e.target&&t.language===e.language&&
    integer(t.start)&&integer(t.end)&&t.start>=0&&t.end>=t.start&&t.end-t.start<=600&&
    t.end<=row.start&&row.start-t.start<=windows[row.rank]*86400&&
    ['erase','recall','change','create'].includes(t.mode)&&typeof t.plausible==='boolean');
  const words=K.text(t.original),line=s.witnesses?.[e.target]??[],index=line.indexOf(words);
  check(index>=0&&line.lastIndexOf(words)===index);
  const replacement=t.mode==='erase'?null:K.text(t.replacement);
  if(replacement)check(!line.includes(replacement));
  if(t.mode==='recall')check(t.accurate===true);
  edit.phase='described';
  edit.change={words,index,replacement,mode:t.mode,plausible:t.plausible};
  return out;
}
function finishEdit(s,e){
  const out=stage(s,e),edit=out.memoryEdits?.[e.target];
  check(edit&&e.caster===edit.caster&&edit.instance===e.instance&&edit.phase!=='applied');
  const link=r=>r.spell===id&&r.target===e.target&&r.instance===edit.instance&&r.caster===e.caster;
  const forced=['damage','targeted'].includes(e.kind),active=H.live(s,id,e.target);
  if(e.kind==='expire'){
    check(e.uninterrupted===true&&s.clock>=edit.until);
  }else if(e.kind==='ended'){
    check(e.uninterrupted===true&&s.clock<edit.until&&!s.effects.some(link)&&e.lostFocus===true);
  }else{
    check(active&&link(active)&&Focus.current(s,e.caster)?.instance===e.instance&&s.clock<edit.until);
    if(e.kind==='damage')check(e.actor===e.target&&integer(e.amount)&&e.amount>0);
    else if(e.kind==='targeted')check(e.actor===e.target&&e.otherSpell===true);
    else check(e.kind==='release'&&e.actor===e.caster);
  }
  return settle(out,e,forced);
}
function settle(out,e,forced){
  const edit=out.memoryEdits[e.target];
  out.effects=out.effects.filter(r=>!(r.spell===id&&r.target===e.target&&
    r.instance===edit.instance&&r.caster===edit.caster));
  if(forced||!edit.change?.plausible){
    delete out.memoryEdits[e.target];
    return out;
  }
  const {index,words,replacement}=edit.change,line=out.witnesses[e.target];
  check(line[index]===words&&!line.includes(replacement));
  if(replacement===null)line.splice(index,1);else line[index]=replacement;
  edit.phase='applied';
  return out;
}
// Attach settlement to the original host transaction without charging a
// second revision. A Dispel targeting this subject also interrupts the edit,
// even though the shared link may already have been removed.
function reconcile(before,after,e){
  H.reviewed(before,e);
  const r=H.live(before,id,e.target),k=e.target;
  check(after.revision===before.revision+1&&after.clock>=before.clock&&
    before.sceneStamp===after.sceneStamp&&r&&r.instance===e.instance&&r.caster===e.caster&&
    before.memoryEdits?.[k]?.instance===r.instance&&
    equal(before.memoryEdits[k],after.memoryEdits?.[k]));
  const changed=after.last?.choice,dispel=after.lastDispel;
  const targeted=(!equal(changed,before.last?.choice)&&changed?.targets?.includes(k)&&!after.last.countered)||
    (!equal(dispel,before.lastDispel)&&dispel?.target===k);
  const loss=before.units[k].hp+(before.units[k].temp??0)-after.units[k].hp-(after.units[k].temp??0);
  if(e.kind==='targeted')check(targeted);
  else if(e.kind==='damage')check(integer(e.amount)&&e.amount>0&&loss>0);
  else{
    check(!targeted&&loss===0&&e.uninterrupted===true&&
      !after.effects.some(x=>x.spell===id&&x.instance===r.instance&&x.target===k));
    if(e.kind==='expire')check(after.clock>=r.until);
    else check(e.kind==='ended'&&e.lostFocus===true&&after.clock<r.until);
  }
  return settle(structuredClone(after),e,e.kind==='targeted'||e.kind==='damage');
}
function restore(s,e){
  const out=stage(s,e),edit=out.memoryEdits?.[e.target];
  check(['remove-curse','greater-restoration'].includes(e.kind)&&e.paid===true&&e.resolved===true&&
    edit?.phase==='applied'&&edit.instance===e.instance&&e.caster===edit.caster);
  const {index,words,replacement}=edit.change,line=out.witnesses[e.target];
  check(!line.includes(words)&&index<=line.length);
  if(replacement===null)line.splice(index,0,words);
  else {check(line[index]===replacement);line[index]=words}
  delete out.memoryEdits[e.target];
  return out;
}
module.exports=Object.freeze({...mental({id,target:{kind:'creature',range:30,sight:true},components:'VS',
  duration:['timed','minute',1],seconds,focus:true,inspect,apply}),describe,finishEdit,reconcile,restrictions,restore});
