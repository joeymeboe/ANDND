// Run from the project root after rendering all four combat screens.
const fs = require('node:fs/promises');
const sharp = require('sharp');

const screens = [
  ['01-wheel', 'Wheel', 'Four spells arranged around a radial menu over the battlefield.'],
  ['02-bar', 'Bar', 'The same four spells side by side along the bottom of the battlefield.'],
  ['03-sheet', 'List', 'The four spell choices in a vertical list rising from the bottom.'],
  ['04-preview', 'Cast preview', 'The shared Fire Bolt preview before committing the spell.'],
];

async function build() {
  const images = [];
  for (const [file, label, description] of screens) {
    const data = await sharp('renders/combat/' + file + '.png')
      .webp({ quality: 96, smartSubsample: true, effort: 5 }).toBuffer();
    images.push(`<button class="screen" aria-label="Open ${label}">
      <img alt="${description}" draggable="false" width="1236" height="2676"
        src="data:image/webp;base64,${data.toString('base64')}">
      <span>${label}</span></button>`);
  }
  const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>ANDND · Spell selection</title>
<style>
* { box-sizing:border-box }
:root { color-scheme:dark; --gold:#f3d29c; --line:#2a3947; --mist:#c5d0d9 }
body {
  margin:0; height:100vh; height:100dvh; display:flex; flex-direction:column;
  background:#09121c; color:var(--mist); font:500 14px/1.25 system-ui,sans-serif;
  padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)
}
header,nav { display:flex; align-items:center; justify-content:space-between; flex:none }
header { border-bottom:1px solid var(--line); padding:0 16px; min-height:48px }
h1 { margin:0; font-size:12px; font-weight:500 }
b { color:var(--gold); font:600 15px Georgia,serif; letter-spacing:.1em; margin-right:10px }
button { cursor:pointer; color:inherit; border:none; background:transparent; padding:0; font:inherit }
button:focus-visible { outline:2px solid var(--gold); outline-offset:-3px }
button:hover { color:#fff }
#zoom { color:var(--gold); font-size:13px; min-height:48px; min-width:64px }
nav { border-top:1px solid var(--line) }
nav button { min-height:52px; flex:1; padding:4px; font-size:13px; border-top:2px solid transparent }
nav button:last-child { flex:1.65 }
[aria-pressed=true] { background:#f1c78b0c; color:var(--gold); border-color:var(--gold) }
main {
  flex:1; min-height:0; overflow:auto; display:flex; container-type:size;
  background:radial-gradient(ellipse at 50% 35%,#162a38,#08101a 77%)
}
.screen { flex:none; margin:auto; cursor:zoom-in; user-select:none; touch-action:pan-y pinch-zoom }
img { display:block; width:100%; height:auto }
.screen { width:min(100%,calc(100cqh * 412 / 892)) }
.screen span,#compare { display:none }
.enlarged .screen { width:1236px; cursor:zoom-out; touch-action:auto }
@media (min-width:800px) {
  header { min-height:56px; padding:0 3vw }
  h1 { font-size:14px }
  #compare { display:block }
  nav { justify-content:center; gap:8px }
  nav button,nav button:last-child { flex:none; padding:0 28px; font-size:14px }
  .overview main { justify-content:center; gap:3vw }
  .overview .screen { margin:auto 0; width:min(29%,calc((100cqh - 66px) * 412 / 892)) }
  .overview img { outline:1px solid #f3d29c4d; box-shadow:0 6px 28px #02080e88 }
  .overview .screen:hover img { outline-color:var(--gold) }
  .overview .screen span { display:block; font:21px/44px Georgia,serif; color:var(--gold) }
}
@media (max-height:480px) {
  header { display:none }
  nav button { min-height:44px }
}
</style>
<header><h1><b>ANDND</b>Static combat renders</h1><button id="zoom">Full size</button></header>
<main aria-label="Spell selection">${images.join('')}</main>
<nav aria-label="View"><button id="compare">Compare</button>
${screens.map(([, label]) => '<button>' + label + '</button>').join('')}</nav>
<script>
const stage = document.querySelector('main');
const screens = [...stage.children];
const controls = [...document.querySelectorAll('nav button')];
const zoom = document.getElementById('zoom');
const desktop = matchMedia('(min-width:800px)');
let index = desktop.matches ? -1 : 0;
let large = false;
function show(next, enlarge = false, x = .5, y = .5) {
  index = next;
  large = enlarge;
  const compare = index === -1;
  document.body.classList.toggle('overview', compare);
  document.body.classList.toggle('enlarged', large);
  zoom.hidden = compare;
  zoom.textContent = large ? 'Fit screen' : 'Full size';
  controls.forEach((el, i) => el.setAttribute('aria-pressed', i === index + 1));
  screens.forEach((el, i) => {
    el.hidden = compare ? i === 3 : i !== index;
    el.setAttribute('aria-label', (compare ? 'Open ' : large ? 'Fit ' : 'Enlarge ') +
      controls[i+1].textContent + '. ' + el.firstElementChild.alt);
  });
  stage.scrollLeft = large ? stage.scrollWidth * x - stage.clientWidth / 2 : 0;
  stage.scrollTop = large ? stage.scrollHeight * y - stage.clientHeight / 2 : 0;
}
controls.forEach((el, i) => el.onclick = () => show(i - 1));
zoom.onclick = () => show(index, !large);
screens.forEach((el, i) => el.onclick = e => {
  if (index === -1 || large) return show(i);
  const rect = el.getBoundingClientRect();
  if (!e.detail) return show(i, true);
  show(i, true, (e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
});
function step(by) {
  show(index < 0 ? (by > 0 ? 0 : 2) : (index + by + screens.length) % screens.length);
}
let start;
stage.addEventListener('touchstart', e => {
  start = !large && index >= 0 && e.touches.length === 1 && !(window.visualViewport?.scale > 1)
    ? e.touches[0] : null;
}, {passive:true});
stage.addEventListener('touchend', e => {
  if (!start) return;
  const dx = e.changedTouches[0].clientX - start.clientX;
  const dy = e.changedTouches[0].clientY - start.clientY;
  start = null;
  if (Math.abs(dx) > Math.max(40, Math.abs(dy)*1.5)) {
    if (e.cancelable) e.preventDefault();
    step(dx < 0 ? 1 : -1);
  }
}, {passive:false});
document.addEventListener('keydown', e => {
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === 'Escape') show(large || !desktop.matches ? index : -1);
  if (!large && ['ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault();
    step(e.key === 'ArrowRight' ? 1 : -1);
  }
});
desktop.addEventListener('change', () => { if (!desktop.matches && index === -1) show(0) });
show(index);
</script>
</html>`;
  await fs.writeFile('Combat-Review.html', html);
}

build().catch(error => { console.error(error); process.exitCode = 1; });
