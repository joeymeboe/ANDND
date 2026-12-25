// In combat the encounter owns the spell resources and the final cast.
// The drawer can change sorting and filters, and hand a preview to the grid.
function openSpells(container, onExit, duel) {
  const {order,groups,fields,clean,slotsFor,results}=SpellPractice;
  const get=id=>SpellPractice.get(id,duel.profile);
  const scaled=(spell,text)=>spell.level===0&&duel.profile?.level<5?text.replace('2d','1d'):text;
  const maximum=duel.profile?.maxSlots??SpellPractice.maximum;
  const prepared=duel.profile?.prepared;
  const known=prepared?.length??SpellData.filter(s=>!s.optional).length;
  const paths={
    close:'M6 6l12 12M18 6L6 18', down:'M5 9l7 7 7-7', right:'M9 5l7 7-7 7',
    filter:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    sort:'M7 4v16l-4-4M7 20l4-4M14 5h7M14 10h5M14 15h3',
    check:'M4 12l5 5L20 6'
  };
  const glyph=p=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(paths[p]||p)+'"/></svg>';
  const btn=(id,content,extras='')=>'<button type="button" data-do="'+id+'" '+extras+'>'+content+'</button>';
  const label=(id,ico,name)=>btn(id,glyph(ico),'aria-label="'+name+'"');
  const slotText=n=>n?['','1st','2nd','3rd'][n]+' level':'Cantrip';
  const times=n=>n===1?'1 cast':n+' casts';
  const state=duel.state;
  const host=document.createElement('div');
  host.style.cssText='display:block;width:100%;height:100%;';
  host.classList.toggle('still',!!container.closest('.ar-still'));
  host.classList.toggle('large',!!container.closest('.ar-large'));
  container.replaceChildren(host);
  const root=host.attachShadow({mode:'open'});
  root.innerHTML='<style>'+spellCSS+'</style><div class="book combat"><main></main><div class="pop" hidden></div></div>';
  const main=root.querySelector('main'), pop=root.querySelector('.pop');
  let page='', draft, selection, slot, trigger;
  const choice=(value,selected,disabled)=>btn('choice',value,'aria-pressed="'+selected+'" '+(disabled?'disabled':''));
  const token=s=>'<span class="sigil '+s.id+'">'+glyph(s.icon)+'</span>';
  const total=f=>fields.reduce((n,k)=>n+f[k].length,Number(f.available));
  const focus=el=>{
    if(!el)return;
    el.focus({preventScroll:true});
    el.scrollIntoView({block:'nearest',inline:'nearest'});
  };
  const escapeName=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const reason=(s,n)=>n===undefined?'No slots left':duel.reason(s,n);
  function defaultSlot(s){
    const slots=slotsFor(state,s);
    return slots.find(n=>!reason(s,n))??slots[0];
  }
  function matches(filters){
    const rows=results(state,filters,prepared,duel.profile);
    return filters.available?rows.filter(s=>!reason(s,defaultSlot(s))):rows;
  }
  function draw(reset=false,slide=false) {
    const y=reset?0:(main.querySelector('.scroll')?.scrollTop||0);
    const f=state.filters, rows=matches(f), num=total(f);
    const active=fields.flatMap(k=>f[k]).concat(f.available?['Available now']:[]);
    const pips=state.slots.map((n,i)=>!maximum[i]?'':'<span class="slot"><b>'+slotText(i+1).split(' ')[0]+'</b> '+
      '<span aria-label="'+n+' of '+maximum[i]+' slots">'+
      Array.from({length:maximum[i]},(_,j)=>'<i class="'+(j<n?'full':'')+'"></i>').join('')+'</span></span>').join('');
    const history=['often','recent'].includes(state.sort);
    const hint=history&&!state.uses.length?'Cast a spell to start your combat history.':'';
    main.innerHTML='<header><div class="resources"><span>Slots</span>'+pips+label('exit','close','Back to grid')+'</div></header>'+
      '<section class="drawer'+(slide?' rise':'')+'">'+
      btn('toggle','<span>Spells</span><small>'+rows.length+(num?' of '+known:'')+'</small>'+glyph('down'),'aria-label="Close spells" class="handle"')+
      '<div class="tools">'+btn('sort',glyph('sort')+order[state.sort]+glyph('down'),'aria-label="Sort by '+order[state.sort]+'"')+
      btn('filter',glyph('filter')+'Filters'+(num?' · '+num:''),'class="'+(num?'applied':'')+'"')+'</div>'+
      (num?'<div class="summary"><span>'+active.join(' · ')+'</span>'+btn('clear','Clear')+'</div>':'')+
      '<div role="status" class="note">'+hint+'</div>'+
      '<div class="scroll">'+rows.map(s=>{
        const blocked=reason(s,defaultSlot(s)), count=state.counts[s.id]||0;
        const meta=state.sort==='often'?times(count):state.sort==='recent'?
          (count?(s.id===state.uses[0]?'Last used':times(count)):'Unused'):scaled(s,s.summary);
        return btn('spell',''+token(s)+'<span class="desc"><strong>'+escapeName(s.name)+'</strong><small>'+(blocked?'':escapeName(meta))+'</small></span>'+
          '<span class="price"><b>'+slotText(s.level)+'</b><small>'+s.action+'</small></span>'+glyph('right'),
          'class="entry '+(blocked?'spent':'')+'" data-id="'+s.id+'"');
      }).join('')+(rows.length?'':'<div class="empty"><strong>No matching spells</strong>'+btn('clear','Clear filters')+'</div>')+'</div></section>';
    main.querySelectorAll('.spent').forEach(row=>{
      const s=get(row.dataset.id);
      row.querySelector('.desc small').textContent=reason(s,defaultSlot(s));
    });
    const scroll=main.querySelector('.scroll');
    main.setAttribute('role','dialog');main.setAttribute('aria-label','Spells');main.setAttribute('aria-modal','true');
    if(scroll)scroll.scrollTop=y;
    const handle=main.querySelector('.handle');
    let start;
    handle.onpointerdown=e=>{start=e.clientY;handle.setPointerCapture(e.pointerId)};
    handle.onpointerup=e=>{
      if(e.clientY-start>28)onExit();
    };
  }
  function dismiss() {
    pop.hidden=true;pop.replaceChildren();page='';main.inert=false;
    main.setAttribute('role','dialog');main.setAttribute('aria-modal','true');
    focus(main.querySelector(trigger));
  }
  function dialog(name,body,footer='') {
    main.inert=true;
    main.removeAttribute('role');main.removeAttribute('aria-modal');
    pop.hidden=false;
    pop.innerHTML='<section role="dialog" aria-modal="true" aria-label="'+escapeName(name)+'"><div class="dialog-head"><h2>'+escapeName(name)+'</h2>'+
      label('back','close','Close')+'</div><div class="panel">'+body+'</div>'+footer+'</section>';
    focus(pop.querySelector('[data-do="back"]'));
  }
  function showFilters(){
    draft=JSON.parse(JSON.stringify(state.filters));
    const names={level:'Spell level',action:'Casting time',cost:'Spell slot cost'};
    dialog('Filters',fields.map(k=>'<fieldset data-kind="'+k+'"><legend>'+names[k]+'</legend>'+
      groups[k].map(x=>choice(x,draft[k].includes(x))).join('')+'</fieldset>').join('')+
      '<label><input type="checkbox" '+(draft.available?'checked':'')+'>Only spells available now</label>',
      '<footer>'+btn('reset','Reset')+btn('apply','','class="primary"')+'</footer>');
    refresh();
  }
  function refresh(){
    pop.querySelectorAll('[data-kind] button').forEach(b=>{
      b.setAttribute('aria-pressed',draft[b.parentElement.dataset.kind].includes(b.textContent));
    });
    pop.querySelector('input').checked=draft.available;
    const n=matches(draft).length;
    pop.querySelector('[data-do=apply]').textContent='Show '+n+(n===1?' spell':' spells');
  }
  function effect(s){
    if(s.id==='scorching-ray'&&slot===3)return s.detail.replace('three','four');
    if(s.id==='magic-missile'&&slot>1)return s.detail.replace('three',slot===2?'four':'five');
    if(s.id==='invisibility'&&slot===3)return s.detail.replace('Touch a creature','Touch up to two creatures').replace('hide it and its gear','hide them and their gear');
    return scaled(s,s.detail);
  }
  function updatePreview(){
    pop.querySelector('.effect').textContent=effect(selection);
    const error=reason(selection,slot);
    const status=pop.querySelector('.next');
    status.classList.toggle('blocked',!!error);
    status.textContent=error||duel.target(selection,slot);
    pop.querySelector('[data-do=cast]').disabled=!!error;
  }
  function showSpell(s){
    selection=s;slot=defaultSlot(s);
    dialog(s.name,'<div class="detail">'+token(s)+'<div><b>'+s.action+' · '+slotText(s.level)+'</b><small>'+s.range+'</small></div></div>'+
      '<p class="effect"></p>'+(s.level?'<fieldset><legend>'+(slot?'Spend one slot':'No slots left')+'</legend>'+
      maximum.map((_,i)=>i+1<s.level?'':choice(slotText(i+1),i+1===slot,!state.slots[i])).join('')+'</fieldset>':'<p>Uses no spell slot.</p>'),
      '<div role="status" class="next"></div>'+
      '<footer>'+btn('back','Cancel')+btn('cast','Preview on grid','class="primary"')+'</footer>');
    updatePreview();
  }
  function back(){
    if(page)dismiss();
    else onExit();
  }
  root.addEventListener('change',e=>{if(page==='filter'&&e.target.type==='checkbox'){draft.available=e.target.checked;refresh();}});
  root.addEventListener('click',e=>{
    if(e.target===pop)return dismiss();
    if(e.target===main.parentElement)return onExit();
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    const doIt=b.dataset.do;
    if(!page){
      trigger=b.dataset.id?'[data-id="'+b.dataset.id+'"]':'[data-do="'+doIt+'"]';
    }
    switch(doIt){
      case 'exit':return onExit();
      case 'toggle':return onExit();
      case 'back':return dismiss();
      case 'sort':
        page='sort';
        return dialog('Sort by',Object.entries(order).map(([id,short],i)=>btn('order',
          (['Level · low to high','Level · high to low'][i]||short)+(id===state.sort?glyph('check'):''),
          'data-order="'+id+'" aria-pressed="'+(id===state.sort)+'"')).join(''));
      case 'filter':page='filter';return showFilters();
      case 'spell':page='spell';return showSpell(get(b.dataset.id));
      case 'choice':
        if(page==='spell'){
          slot=maximum.findIndex((_,i)=>slotText(i+1)===b.textContent)+1;
          updatePreview();
          for(const other of b.parentElement.querySelectorAll('button'))other.setAttribute('aria-pressed',b===other);
          return;
        }
        {
          const k=b.parentElement.dataset.kind, v=b.textContent;
          if(k==='cost')draft.cost=draft.cost.includes(v)?[]:[v];
          else if(draft[k].includes(v))draft[k]=draft[k].filter(x=>x!==v);
          else draft[k].push(v);
          return refresh();
        }
      case 'reset':draft=clean();return refresh();
      case 'apply':state.filters=draft;break;
      case 'clear':state.filters=clean();trigger='[data-do=filter]';break;
      case 'order':state.sort=b.dataset.order;break;
      case 'cast':
        if(page!=='spell')return;
        if(!slotsFor(state,selection).includes(slot)||reason(selection,slot))return updatePreview();
        return duel.choose(selection,slot);
      default:return;
    }
    draw(true);dismiss();
  });
  draw(false,true);
  focus(main.querySelector('.handle'));
  return {back};
}
