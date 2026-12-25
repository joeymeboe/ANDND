// Advice for the active traveler only. This module gets a player projection,
// never a definition, raw journal, other actor's packet, roll or game command.
'use strict';
const DMObjectives=(()=>{
  const match=text=>{
    const q=text.normalize('NFKC').toLowerCase().trim().replace(/[?.!]+$/u,'').replace(/\s+/g,' ');
    if(/^(?:what (?:should|can|do) i do (?:next|now)|what(?:'s| is) next|where (?:can|should) i go(?: next)?|what are my (?:options|choices))$/.test(q))return 'next';
    if(/^(?:what (?:is|are) my (?:active |current )?(?:quests?|goals?|tasks?|objectives?)|what am i working on|what(?:'s| is) my (?:quest|objective|task|goal)|remind me of my (?:objectives|goals))$/.test(q))return 'goals';
    if(/^(?:what do i (?:have|carry)|what am i carrying|what(?:'s| is) in my (?:bag|pack|inventory))$/.test(q))return 'gear';
    return null;
  };
  function read(view,subject){
    if(!['next','goals','gear'].includes(subject))throw Error('Choose a journal topic.');
    const rows=view.actions.filter(o=>o.id!=='cancel'&&o.id!=='confirm');
    const terms=new Set(view.goals.join(' ').toLowerCase().split(/[^a-z]+/).filter(t=>t.length>3));
    const score=o=>o.label.toLowerCase().split(/[^a-z]+/).filter(w=>terms.has(w)).length;
    const ranked=rows.map(o=>({id:o.id,label:o.label,cost:o.cost})).sort((a,b)=>score(b)-score(a));
    const goal=view.goals.length?view.goals.join(' '):'You have no active quest.';
    const choices=subject==='next'&&!view.pending&&!view.ending?ranked.slice(0,3):[];
    const gear=(view.inventory.length?'You carry '+view.inventory.join(', ')+'.':'You carry no items.')+
      ' You have '+view.money+(view.money===1?' coin.':' coins.');
    const line=subject==='gear'?gear:view.ending?view.ending:view.pending?
      'Review the pending choice before continuing.':goal+(choices.length?' Available here at '+view.place+' · '+
        choices.map(o=>o.label+(o.cost?' ('+o.cost+(o.cost===1?' watch)':' watches)'):'')).join(' · '):'');
    return {line:'Journal · '+line,choices};
  }
  return Object.freeze({match,read});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=DMObjectives;
