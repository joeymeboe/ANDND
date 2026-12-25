// Run from the project root after generating both sets of renders.
const fs = require('node:fs/promises');
const sharp = require('sharp');

const scenes = [
  { file: '01-walk', title: 'Tap to walk', pair: 5,
    note: 'Tap a spot on the street to walk there.' },
  { file: '02-talk', title: 'Conversation',
    note: 'Talk to the baker by choosing a reply, typing your own, or speaking.' },
  { file: '03-squares', title: 'Square grid', pair: 3,
    note: 'Tap a square to preview the route. Choose Move to commit.' },
  { file: '04-hexes', title: 'Hex grid', pair: 2,
    note: 'Tap a hex to preview the route. Choose Move to commit.' },
  { file: '05-journal', title: 'Journal',
    note: 'Revisit the people you’ve met and the leads you’re following.' },
  { file: '06-stick', title: 'Thumbstick', pair: 0,
    note: 'Steer through the same street with a virtual thumbstick.' },
];

async function build() {
  for (const scene of scenes) {
    for (const format of ['portrait', 'landscape']) {
      const file = 'renders/' + format + '/' + scene.file + '.png';
      const bytes = await sharp(file).webp({ quality: 94, smartSubsample: true, effort: 5 }).toBuffer();
      scene[format] = 'data:image/webp;base64,' + bytes.toString('base64');
    }
  }
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Briarwick · Interface study</title>
<style>
:root { color-scheme: dark; --gold:#e7c78b; --ink:#09131e; --teal:#8ed4c8; --muted:#a4b5bf; --rule:#273742 }
* { box-sizing:border-box }
body {
  margin:0; background:var(--ink); color:#f4e9d4; font:15px/1.45 system-ui,sans-serif;
  display:flex; height:100vh; height:100dvh; overflow:hidden;
  padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
}
button { appearance:none; cursor:pointer; background:none; border:0; padding:0; color:inherit; font:inherit; touch-action:manipulation }
button:focus-visible { outline:2px solid var(--teal); outline-offset:-2px }
button:active { color:white }
aside {
  flex:none; width:clamp(266px,23vw,332px); overflow:auto; padding:clamp(20px,3.5vh,46px) 22px;
  display:flex; flex-direction:column; gap:clamp(15px,3vh,32px); border-right:1px solid var(--rule);
  background:linear-gradient(170deg,#112535 0%,#0a1622 50%,#09131e 100%);
}
header { padding:0 8px }
h1 { font:normal 36px/1.1 Georgia,serif; margin:0; letter-spacing:.015em }
.label { font-size:10px; font-weight:600; text-transform:uppercase; letter-spacing:.2em; color:var(--gold); margin-bottom:7px }
.format { display:flex; padding:3px; border:1px solid var(--rule); border-radius:9px; background:#07121c }
.format button { border-radius:6px; flex:1; font-size:13px; line-height:36px; color:var(--muted) }
.format [aria-pressed=true] { color:var(--teal); background:#143138 }
nav { display:grid; gap:4px }
nav button {
  border:1px solid transparent; border-radius:7px; text-align:left;
  font:normal 19px/1.15 Georgia,serif; color:#ced6db; display:flex;
  align-items:center; gap:15px; min-height:clamp(42px,5.8vh,58px); padding:0 12px;
}
nav span { color:#94a8b4; font:12px/1 system-ui,sans-serif; font-variant-numeric:tabular-nums }
nav [aria-current=true] { background:#d7ac6112; border-color:#c7a66a66; color:var(--gold) }
nav [aria-current=true] span { color:inherit }
nav [aria-current=true]::after { content:''; background:currentColor; width:6px; height:6px; transform:rotate(45deg); margin-left:auto }
section { margin:0 8px; border-top:1px solid var(--rule); padding-top:18px; color:#bdcdd3; font-size:14px }
p { margin:0 }
#compare { text-align:left; font-weight:600; color:var(--teal); min-height:42px }
.hint { color:var(--muted); font-size:13px; margin:auto 8px 0 }
.touch { display:none }
main {
  min-height:0; min-width:0; flex:1; padding:clamp(10px,2.4vh,32px);
  background:radial-gradient(ellipse at center,#1c3842,#0b1824 65%,#060e17);
}
#picture { display:block; width:100%; height:100%; cursor:zoom-in; touch-action:pan-y pinch-zoom; user-select:none; -webkit-touch-callout:none; -webkit-tap-highlight-color:transparent }
img { width:100%; height:100%; object-fit:contain; display:block; pointer-events:none; filter:drop-shadow(0 12px 20px #0007) }
@media (hover:hover) {
  nav button:hover, .format button:hover { background-color:#ffffff12; color:white }
  #compare:hover { text-decoration:underline }
}
@media (max-height:735px) {
  aside { gap:14px; padding-block:16px }
  nav button { min-height:40px }
  section { padding-top:10px }
}
@media (pointer:coarse), (max-width:680px), (max-height:540px) {
  .format, section, .hint, .label, nav span, nav [aria-current=true]::after { display:none }
  .touch { display:block; font:12px/1.4 system-ui,sans-serif; color:var(--muted) }
  aside { padding:10px; gap:8px; width:140px }
  header { padding:0; text-align:center }
  h1 { font-size:23px }
  nav { flex:1; grid-template-rows:repeat(6,1fr); gap:2px }
  nav button { justify-content:center; padding:0; font-size:16px; min-height:34px }
  .touch { text-align:center }
  main { padding:0 }
}
@media (orientation:portrait) and (pointer:coarse), (orientation:portrait) and (max-width:680px), (orientation:portrait) and (max-height:540px) {
  body { flex-direction:column-reverse }
  aside { width:100%; border:0; border-top:1px solid var(--rule); padding:9px 8px 7px; gap:7px }
  header { display:flex; align-items:center; justify-content:space-between; padding:0 6px }
  h1 { font-size:20px }
  .touch { font-size:11px }
  nav { grid-template-columns:repeat(3,1fr); grid-template-rows:repeat(2,1fr); flex:none }
  nav button { min-height:42px; font-size:clamp(14px,4vw,18px) }
}
body.expanded { background:#030609 }
.expanded aside { display:none }
.expanded main { padding:0; background:none }
.expanded #picture { cursor:zoom-out }
.expanded img { filter:none }
</style>
</head>
<body>
<aside>
  <header>
    <div class="label">Interface study</div>
    <h1>Briarwick</h1>
    <p class="touch">Swipe to browse<br>Tap image to expand</p>
  </header>
  <div class="format" role="group" aria-label="Screen orientation">
    <button data-format="portrait">Portrait</button>
    <button data-format="landscape">Landscape</button>
  </div>
  <nav aria-label="Concepts">
    ${scenes.map((scene,i) => '<button><span>0' + (i + 1) + '</span>' + scene.title + '</button>').join('\n    ')}
  </nav>
  <section aria-label="Interaction concept">
    <p id="note"></p>
    <button id="compare"></button>
  </section>
  <p class="hint">Use ← and → to browse.<br>Click the image to hide controls.</p>
</aside>
<main>
  <button id="picture" aria-label="Toggle gallery controls" aria-pressed="false">
    <img alt="" draggable="false">
  </button>
</main>
<script>
const scenes = ${JSON.stringify(scenes)};
const picture = document.querySelector('#picture');
const image = picture.querySelector('img');
const nav = document.querySelectorAll('nav button');
const formats = document.querySelectorAll('[data-format]');
const compare = document.querySelector('#compare');
const note = document.querySelector('#note');
const compact = matchMedia('(pointer:coarse), (max-width:680px), (max-height:540px)');
const upright = matchMedia('(orientation:portrait)');
let index = 0;
let selected = 'portrait';

function show(next = index) {
  index = (next + scenes.length) % scenes.length;
  const scene = scenes[index];
  const format = compact.matches ? (upright.matches ? 'portrait' : 'landscape') : selected;
  image.alt = 'Briarwick · ' + scene.title + ', ' + format + '. ' + scene.note;
  picture.setAttribute('aria-label',image.alt + ' Toggle gallery controls.');
  image.src = scene[format];
  nav.forEach((button,i) => button.setAttribute('aria-current',i === index));
  formats.forEach(button => button.setAttribute('aria-pressed',button.dataset.format === format));
  note.textContent = scene.note;
  compare.hidden = scene.pair == null;
  if (!compare.hidden) compare.textContent = '↔  Compare with ' + scenes[scene.pair].title.toLowerCase();
}
function expand(value) {
  document.body.classList.toggle('expanded', value);
  picture.setAttribute('aria-pressed', value);
}

nav.forEach((button,i) => button.onclick = () => show(i));
formats.forEach(button => button.onclick = () => { selected = button.dataset.format; show(); });
compare.onclick = () => show(scenes[index].pair);
for (const query of [compact, upright]) query.addEventListener('change', () => show());
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowLeft') show(index - 1);
  if (event.key === 'ArrowRight') show(index + 1);
  if (event.key === 'Escape') expand(false);
});

let start;
let lastSwipe = -Infinity;
picture.addEventListener('touchstart', event => {
  start = event.touches.length === 1 ? event.touches[0] : null;
}, { passive:true });
picture.addEventListener('touchend', event => {
  if (!start || window.visualViewport?.scale > 1) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - start.clientX;
  const dy = end.clientY - start.clientY;
  start = null;
  if (Math.abs(dx) > Math.max(40,Math.abs(dy) * 1.4)) {
    lastSwipe = performance.now();
    show(index + (dx < 0 ? 1 : -1));
  }
}, { passive:true });
picture.onclick = () => {
  if (performance.now() - lastSwipe > 320) expand(!document.body.classList.contains('expanded'));
};
show();
</script>
</body>
</html>
`;
  await fs.writeFile('Briarwick.html', html);
}

build().catch(error => { console.error(error); process.exitCode = 1; });
