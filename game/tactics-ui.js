// Keep keyboard focus inside the current sheet, including the spell book's
// shadow tree. The calling screen is inert until Back closes the sheet.
function cyclePanelFocus(panel,e){
 if(e.key!=='Tab'||e.defaultPrevented)return;
 const root=panel.querySelector(':scope > div')?.shadowRoot||panel;
 const stops=[...root.querySelectorAll('button,input,select,textarea,summary,[tabindex="0"]')]
   .filter(n=>!n.disabled&&!n.closest('[inert],[hidden]')&&n.getClientRects().length);
 if(!stops.length)return;
 const pos=stops.indexOf(e.composedPath()[0]);
 if(pos<0||pos===(e.shiftKey?0:stops.length-1)){
   e.preventDefault();stops[e.shiftKey?stops.length-1:0].focus();
 }
}

