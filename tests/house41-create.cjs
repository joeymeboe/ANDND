'use strict';
// #41.1.2. Exercise the normal profile controls. The caller supplies its
// browser or WebView touch driver and independently checks the sent draft.
const verify=ok=>{if(!ok)throw Error('Creator review mismatch')};
async function create(page,draft,tap,pick=(field,value)=>field.selectOption(value)){
  const control=id=>page.locator('#session-'+id);
  const press=async id=>{const button=control(id);await button.waitFor();await tap(button)};
  const checkSlot=async(role,edit=false)=>{
    await page.locator('#session-switch-'+role+'[aria-pressed=true]').waitFor();
    const target=role==='hero'?draft:draft.ally;
    for(const key of ['name','class','origin','background']){
      const field=control(key),value=key==='class'?target.cls:target[key];
      if(edit&&key==='background'&&await field.inputValue()!==value){
        await field.scrollIntoViewIfNeeded();
        await pick(field,value);
      }
      verify(await field.inputValue()===value);
    }
  };
  const review=async()=>{
    await control('start').waitFor();
    const sheets=[];
    for(const role of ['hero','ally']){
      const card=control('sheet-'+role);
      verify(await card.locator('h2').innerText()===(role==='hero'?draft:draft.ally).name);
      sheets.push(await card.innerText());
    }
    return sheets;
  };
  await press('new');
  await press(draft.cls);
  await checkSlot('hero',true);
  await press('switch-ally');
  await checkSlot('ally',true);
  await press('switch-hero');
  await checkSlot('hero');
  await press('preview');
  const initial=await review();
  await press('edit-ally');
  await checkSlot('ally');
  await tap('#areaBack');
  const reopened=await review();
  verify(initial.every((sheet,i)=>sheet===reopened[i]));
  await press('start');
}
module.exports={create};
