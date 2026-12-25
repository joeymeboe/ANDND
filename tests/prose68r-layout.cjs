'use strict';
const assert=require('node:assert/strict');
const {segment,hash}=require('../campaign/interpretation68/source.cjs');
function check(input){
  const d=segment(input);
  for(const p of d.passages){
    const originals=p.parts.map(({ref,start,end,offset})=>{
      const s=d.spans.find(x=>x.id===ref);
      const {doc,page,line,region,box,text}=s;
      assert.equal(hash({doc,page,line,region,box,text}),ref);
      assert.equal(s.section,p.section);
      const raw=text.slice(offset,offset+end-start);
      assert.equal(raw,p.text.slice(start,end));
      return raw;
    });
    assert.equal(originals.join(' '),p.text);
  }
  return d;
}
const box=(text,x,y,width=90,block)=>({text,box:[x,y,x+width,y+10],method:'native',block});
const page=(...lines)=>({pages:[{doc:'s1',page:3,lines}]});
const native=check(page(box('Room B: Barn',130,10),box('Room A: Dock',10,10),
  box('cold air',130,24),box('A lantern hangs',10,24),box('above the quay',10,38),
  box('under canvas',10,52,90,'inset'),box('under stone',130,70),
  box('in a corner',150,84,70)));
assert.deepEqual(native.passages.map(p=>[p.area,p.text]),[
  ['a','A lantern hangs above the quay'],['a','under canvas'],['b','cold air'],['b','under stone'],['b','in a corner']]);
assert.equal(native.spans[0].line,1);
assert.deepEqual(check('A quiet\nstreet\n\nunder a bridge\n  separate\fnext').passages.map(p=>p.text),
  ['A quiet street','under a bridge','separate','next']);
console.log('1.1 original ID, offset, column, inset, indent, page, blank and line gap');
const sequence=check(`1. Wolf’s Den: A rope hangs from the wall.
2. Lower Dock: The steps lead to room 3.
Instructions:
1. Turn the latch
2. Roll again
ROOMS BELOW
3. Ferry House: A small boat waits.
4. Salt Store: A barrel blocks the door.
Procedure:
1. Blue Mark: The first option is blue.
2. Red Mark: The second option is red.`);
assert.deepEqual([...sequence.areas.keys()],['1','2','3','4']);
assert.equal(sequence.issues.length,4);
assert.equal(sequence.passages[0].text,'A rope hangs from the wall.');
assert.equal(check('1. Amber\n2. Green\n3. Gold').areas.size,0);
const paragraph='A narrow path crosses the floor beside the wall. Faint footprints lead into a thicket at the far end of this room.';
const article=check([1,2,3].map(i=>i+'. '+paragraph).join('\n'));
assert.equal(article.areas.size,3);
assert.equal(article.passages[0].text,paragraph);
const fragments=check(page(...[1,2,3].flatMap(i=>[box(i+'.',10,i*40,8),box(paragraph,29,i*40,100)])));
assert.equal(fragments.areas.size,3);
assert.equal(fragments.passages[2].area,'3');
assert.equal(check('Steps:\n'+[1,2,3].map(i=>i+'. '+paragraph).join('\n')).areas.size,0);
console.log('1.2 recurring titles, resets, inline text, untitled narrative, split labels, procedure holds');
const table=page(box('d6',10,10,10),box('Weather',60,10),box('1–2',10,23,15),
  box('Gale',60,23),box('3–6',10,36,15),box('Mist',60,36));
const full=check(table);
assert.deepEqual(full.candidates[0].faces,[1,2,3,4,5,6]);
assert.deepEqual(full.candidates[0].rows.map(r=>r.refs.length),[2,2]);
assert.equal(full.issues.length,0);
table.pages[0].lines[4].text='4–6';
assert.match(check(table).issues[0].reason,/missing/);
const guarded=check('Room A: Court\nRead aloud: Pale mist hangs\nover the well. GM: Hidden needle.\nTrap dart: 1d4 fire damage, DC 12 DEX half.');
assert.doesNotMatch(guarded.passages.filter(p=>p.role==='public').map(p=>p.text).join(' '),/needle|dart/);
assert(guarded.passages.some(p=>p.role==='gm'&&/needle/.test(p.text)));
assert.deepEqual(check('Player: Quiet. GM: Hidden needle.').passages.map(p=>p.role),['public','gm']);
console.log('1.3 split table cells, complete and missing ranges, GM and public boundaries');
const variants=['Room A: Gate\nTake brass key.','Room A: Gate. Take brass key.','Room A: Gate\nTake brass\nkey.'];
for(const input of variants){
  const d=check(input);
  assert.deepEqual(d.passages.map(p=>[p.area,p.text]),[['a','Take brass key.']]);
}
console.log('1 matching action and heading across three layouts');
const pump=check('7. Pump room. Two rats attack if the valve is turned. The key under the grate opens the east gate.');
assert.equal(pump.candidates[0].title,'Pump room');
assert.match(pump.passages[0].text,/^Two rats attack/);
assert.equal(check('Procedure:\n7. Pump room. Two rats attack if the valve is turned.').areas.size,0);
assert.equal(check('Room 2 contains a door.').areas.size,0);
assert.equal(guarded.passages[0].text,'Pale mist hangs over the well.');
assert.deepEqual(check('Player: A clock ticks. Hidden: Treasure lies beneath.').passages.map(x=>x.role),['public','gm']);
assert.equal(check('1. Azure: A pale shade of blue.\n2. Indigo: A rich shade of blue.').areas.size,0);
assert.equal(check('Player: A hidden stair. GM: Guarded.').passages.some(p=>p.role==='public'),false);
const tableText=check('Roll 1d6\n1–2   Sudden storm\n3–4   High wind\n5–6   Clearing skies');
assert.deepEqual(tableText.candidates[0].faces,[1,2,3,4,5,6]);
const countText='1d4 skeletal guardians attack unless offered 50 gold pieces.';
assert.equal(check(countText).passages[0].text,countText);
assert.equal(check('Roll 1d4 points of damage.').spans[0].kind,'prose');
assert.deepEqual(check('1d4 Result\n1–4 Wind').candidates[0].faces,[1,2,3,4]);
assert.match(check('d4').issues[0].reason,/missing/);

// A section label only releases a procedure hold. Rows still need evidence.
const descent='1. Lower Quay. A bell hangs beside the door.\n2. Blue Wharf. A skiff rocks in the water.';
for(const banner of ['Contents and descriptions:', 'Contents & Description', 'Area descriptions']){
  assert.deepEqual([...check('Instructions:\n'+banner+'\n'+descent).areas.keys()],['1','2']);
  assert.equal(check(banner+'\n1. Move to the door.\n2. Open the door.').areas.size,0);
}
for(const banner of ['Procedure:', 'Contents:', 'Contents and instructions', 'Roll table:'])
  assert.equal(check(banner+'\n'+descent).areas.size,0);
const isolated=check('Room J: Pier\n9. Choice\nDC 14 to swim.\nRoom L: Pool\nDC 12 to climb.');
assert.deepEqual(isolated.passages.map(p=>p.area),[undefined,'l']);
assert.deepEqual(isolated.issues[0].choices,['area','procedure','table','list']);
assert(!isolated.spans[1].section&&!isolated.spans[2].section);

const folded=page(box('Book',10,5,21),box('Page',190,5,20),box('Grotto',95,26,30),
  box('8.',10,58,8),box('Green Hall: Mist fills the room.',30,58,73),box('DC 11 to dive.',10,72,93),
  box('9.',117,43,8),box('Dry Shelf: Stairs lead up.',136,43,74),box('DC 16 to climb.',117,57,93));
const joined=check(folded);
assert.deepEqual(joined.candidates.map(c=>[c.title,c.refs]),[
  ['Green Hall',joined.spans.slice(3,5).map(s=>s.id)],['Dry Shelf',joined.spans.slice(6,8).map(s=>s.id)]]);
assert.deepEqual(joined.passages.map(p=>p.area),[undefined,undefined,undefined,'8','8','9','9']);
assert.deepEqual(fragments.candidates.map(c=>c.refs.length),[2,2,2]);
assert.equal(fragments.passages[0].text,paragraph);
const disputed=check({...folded,conflicts:[{key:'9'}]});
assert.equal(disputed.passages.at(-1).area,undefined);
assert.deepEqual(disputed.issues[0].refs,joined.candidates[1].refs);
const distant=check(page(box('Room A: Bay',10,5),box('8.',10,20,8),box('Cold Hall. A strong wind blows.',65,20)));
assert.equal(distant.issues[0].refs.length,1);
assert.equal(distant.passages.at(-1).area,undefined);
console.log('1 descriptive section, ambiguous row isolation, centered masthead, split refs and conflicts');
