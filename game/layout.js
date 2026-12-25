/* Independent HUD editor. Position is a fraction of the visible playfield.
   Only the selected controls get overrides, so untouched buttons follow CSS. */
(() => {
  'use strict';
  const storageKey = 'briarwick.hud.v1';
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const clean = (v, fallback) => Number.isFinite(v) ? v : fallback;
  const original = new WeakMap();
  const saved = { portrait: {}, landscape: {} };
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    for (const orientation of Object.keys(saved)) {
      for (const [name, data] of Object.entries(stored?.[orientation] || {})) {
        if (!data || typeof data !== 'object' || name in Object.prototype) continue;
        const control = {
          scale: clamp(clean(data.scale, 1), .6, 1.8),
          opacity: clamp(clean(data.opacity, 1), .2, 1)
        };
        if (Number.isFinite(data.x) && Number.isFinite(data.y)) {
          control.x = clamp(data.x, 0, 1);
          control.y = clamp(data.y, 0, 1);
        }
        saved[orientation][name] = control;
      }
    }
  } catch { /* A blocked storage API still permits session edits. */ }

  let editor = null;
  const intersects = (a, b, gap = 1) =>
    a.x < b.x + b.w + gap && b.x < a.x + a.w + gap &&
    a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
  const fit = (rect, bounds) => ({
    ...rect,
    x: clamp(rect.x, bounds.x, bounds.x + bounds.w - rect.w),
    y: clamp(rect.y, bounds.y, bounds.y + bounds.h - rect.h)
  });

  // A closest clear position lies at the requested coordinate, an obstacle
  // edge or a viewport edge. Only check the combinations when obstructed.
  function freeSpace(rect, occupied, bounds) {
    const clear = r => !occupied.some(o => intersects(r, o));
    if (clear(rect)) return rect;
    const xs = [rect.x, bounds.x, bounds.x + bounds.w - rect.w];
    const ys = [rect.y, bounds.y, bounds.y + bounds.h - rect.h];
    for (const o of occupied) {
      xs.push(o.x - rect.w - 3, o.x + o.w + 3);
      ys.push(o.y - rect.h - 3, o.y + o.h + 3);
    }
    let best, dist = Infinity;
    for (const x of xs) for (const y of ys) {
      const p = fit({ ...rect, x, y }, bounds);
      const d = (p.x - rect.x) ** 2 + (p.y - rect.y) ** 2;
      if (d < dist && clear(p)) { dist = d; best = p; }
    }
    return best;
  }

  function refresh() {
    const hud = document.getElementById('hud');
    if (!hud || !hud.clientWidth || !hud.clientHeight) return;
    const { x, y, width, height } = hud.getBoundingClientRect();
    const direction = width > height ? 'landscape' : 'portrait';
    const values = (editor?.draft || saved)[direction];
    const css = getComputedStyle(hud);
    const inset = side => Math.max(4, parseFloat(css.getPropertyValue('--layout-' + side)) || 0);
    const bounds = {
      x: x + inset('left'), y: y + inset('top'),
      w: width - inset('left') - inset('right'),
      h: height - inset('top') - inset('bottom')
    };
    const buttons = [];
    for (const el of hud.querySelectorAll(':scope > [data-layout]')) {
      if (!el.offsetWidth || !el.offsetHeight || getComputedStyle(el).visibility === 'hidden') continue;
      if (!original.has(el)) original.set(el, {
        transform: el.style.transform, opacity: el.style.opacity, origin: el.style.transformOrigin
      });
      const name = el.dataset.layout;
      const label = el.getAttribute('aria-label') || el.title ||
        name.replace(/[_-]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase());
      buttons.push({
        name, label, el, base: {
          x: x + el.offsetLeft, y: y + el.offsetTop, w: el.offsetWidth, h: el.offsetHeight
        }
      });
    }
    if (editor) {
      if (editor.direction !== direction || editor.width !== width || editor.height !== height) {
        endDrag();
        editor.opposite = false;
      }
      Object.assign(editor, { bounds, buttons, values, direction, width, height });
      if (!buttons.some(b => b.name === editor.selected)) editor.selected = buttons[0]?.name;
      syncTools();
    }
    position(buttons, values, bounds);
  }

  function position(buttons, values, bounds) {
    const occupied = Array.from(document.querySelectorAll('#hud > #travelPlan, #hud > #combat, #hud > #pause, #hud > #camera, #hud > .plan, #hud > .order, #hud > .life, #hud > .loc'),el=>{
      const {x,y,width:w,height:h}=el.getBoundingClientRect();
      return {x,y,w,h};
    }).filter(o=>o.w&&o.h);
    // Preserve CSS's own hit areas. Solve overrides after the untouched
    // controls, and put the control being adjusted last.
    const priority = b => editor?.selected === b.name ? 2 : values[b.name] ? 1 : 0;
    const ordered = buttons.slice().sort((a,b) => priority(a) - priority(b));
    for (const b of ordered) {
      const { name, el, base } = b;
      const entry = values[name];
      const scale = Math.min(entry?.scale || 1, bounds.w / base.w, bounds.h / base.h);
      const cx = base.x + base.w / 2, cy = base.y + base.h / 2;
      const w = base.w * scale, h = base.h * scale;
      const wanted = fit({
        x: (entry?.x == null ? cx : bounds.x + entry.x * bounds.w) - w / 2,
        y: (entry?.y == null ? cy : bounds.y + entry.y * bounds.h) - h / 2,
        w, h
      }, bounds);
      const active = editor?.selected === name;
      const place = entry && !(active && editor?.drag) ? freeSpace(wanted, occupied, bounds) : wanted;
      const p = b.rect = place || wanted;
      const dx = p.x + w / 2 - cx, dy = p.y + h / 2 - cy;
      const old = original.get(el);
      el.style.transformOrigin = (dx || dy || scale !== 1) ? 'center' : old.origin;
      el.style.transform = (dx || dy || scale !== 1) ? 'translate(' + dx + 'px,' + dy + 'px) scale(' + scale + ')' : old.transform;
      el.style.opacity = entry?.opacity == null ? old.opacity : String(entry.opacity);
      if (editor) {
        const handle = editor.handles.get(name);
        Object.assign(handle.style, {
          left: p.x + 'px', top: p.y + 'px', width: w + 'px', height: h + 'px'
        });
        handle.setAttribute('aria-pressed', String(active));
        handle.classList.toggle('bw-blocked', !!entry && (!place || (active && !!editor.drag && occupied.some(o => intersects(p, o)))));
      }
      occupied.push(p);
    }
  }

  function current() { return editor.buttons.find(b => b.name === editor.selected); }
  function syncTools() {
    const e = editor, b = current();
    const key = JSON.stringify(e.buttons.map(o => [o.name, o.label]));
    if (e.listKey !== key) {
      e.listKey = key;
      for (const h of e.handles.values()) h.remove();
      e.handles.clear();
      e.select.replaceChildren();
      for (const item of e.buttons) {
        e.select.add(new Option(item.label, item.name));
        const handle = document.createElement('button');
        handle.type = 'button';
        handle.className = 'bw-handle';
        handle.dataset.name = item.name;
        handle.setAttribute('aria-label', 'Move ' + item.label);
        e.root.append(handle);
        e.handles.set(item.name, handle);
      }
    }
    e.heading.textContent = e.direction === 'portrait' ? 'Portrait controls' : 'Landscape controls';
    e.select.disabled = !b;
    e.select.value = e.selected || '';
    for (const input of e.sliders) {
      input.disabled = !b;
      input.value = Math.round((e.values[e.selected]?.[input.name] ?? 1) * 100);
      input.nextElementSibling.value = input.value + '%';
    }
    e.root.classList.toggle('bw-opposite', e.opposite);
  }
  function paint() {
    const e = editor;
    position(e.buttons, e.values, e.bounds);
  }
  // Persist the clear landing point rather than the part of the drop
  // under another control. Future selection changes cannot swap their order.
  function settle() {
    const e = editor, b = current();
    if (!b || e.drag) return;
    const p = b.rect, a = e.bounds, entry = e.values[b.name];
    if (entry) {
      entry.x = (p.x + p.w / 2 - a.x) / a.w;
      entry.y = (p.y + p.h / 2 - a.y) / a.h;
    }
  }
  function move(cx, cy) {
    const e = editor, b = current(), a = e.bounds;
    if (!b) return;
    const p = fit({ ...b.rect, x: cx - b.rect.w / 2, y: cy - b.rect.h / 2 }, a);
    const entry = e.values[e.selected] ||= {};
    entry.x = (p.x + p.w / 2 - a.x) / a.w;
    entry.y = (p.y + p.h / 2 - a.y) / a.h;
    paint();
    if (!e.drag) settle();
  }
  function endDrag() {
    const e = editor;
    if (!e?.drag) return;
    e.drag = null;
    e.root.classList.remove('bw-dragging');
    paint();
    settle();
  }
  function pick(name) {
    endDrag();
    editor.selected = name;
    syncTools();
    paint();
  }

  function open() {
    if (editor) return;
    const root = document.createElement('dialog');
    root.id = 'bw-layout';
    root.setAttribute('aria-label', 'Edit control layout');
    root.innerHTML = `
      <section class="bw-tools">
        <div class="bw-tools-title">
          <strong></strong>
          <button type="button" data-action="flip" aria-label="Move panel to the opposite edge">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2v12m-3-3 3 3 3-3m3 3V2m-3 3 3-3 3 3" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
            Move panel
          </button>
        </div>
        <div class="bw-pick"><span>Drag to place</span><select aria-label="Selected control"></select></div>
        <label>Size<input type="range" name="scale" aria-label="Size" min="60" max="180" step="5"><output></output></label>
        <label>Opacity<input type="range" name="opacity" aria-label="Opacity" min="20" max="100" step="5"><output></output></label>
        <div class="bw-tools-actions">
          <button type="button" data-action="reset">Defaults</button>
          <button type="button" data-action="cancel">Cancel</button>
          <button type="button" data-action="save">Save</button>
        </div>
      </section>`;
    const e = editor = {
      root, handles: new Map(), draft: JSON.parse(JSON.stringify(saved)),
      heading: root.querySelector('strong'), select: root.querySelector('select'),
      sliders: root.querySelectorAll('input'), buttons: [], values: {}
    };
    document.body.append(root);
    root.showModal();
    refresh();

    // Native modal keeps focus in the editor and leaves the game inert.
    for (const type of ['pointerdown','pointerup','pointermove','pointercancel','mousedown','mouseup',
      'touchstart','touchmove','touchend','wheel','contextmenu','click','keydown','keyup']) {
      root.addEventListener(type, ev => ev.stopPropagation());
    }
    root.addEventListener('contextmenu', ev => ev.preventDefault());
    root.addEventListener('cancel', ev => { ev.preventDefault(); close(); });
    root.addEventListener('pointerdown', ev => {
      const handle = ev.target.closest('.bw-handle');
      if (!handle || e.drag || ev.button !== 0) return;
      pick(handle.dataset.name);
      const p = current().rect;
      e.drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, cx: p.x + p.w/2, cy: p.y + p.h/2 };
      handle.setPointerCapture(ev.pointerId);
    });
    root.addEventListener('pointermove', ev => {
      const drag = e.drag;
      if (drag?.id !== ev.pointerId) return;
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!drag.moved && dx * dx + dy * dy < 9) return;
      drag.moved = true;
      root.classList.add('bw-dragging');
      move(drag.cx + dx, drag.cy + dy);
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      root.addEventListener(type, ev => { if (e.drag?.id === ev.pointerId) endDrag(); });
    }
    root.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); close(); return; }
      if (!ev.target.matches('.bw-handle')) return;
      const delta = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[ev.key];
      if (!delta) return;
      ev.preventDefault();
      pick(ev.target.dataset.name);
      const p = current().rect, step = ev.shiftKey ? 10 : 2;
      move(p.x + p.w / 2 + delta[0] * step, p.y + p.h / 2 + delta[1] * step);
    });
    e.select.addEventListener('change', () => pick(e.select.value));
    for (const input of e.sliders) input.addEventListener('input', () => {
      const entry = e.values[e.selected] ||= {};
      entry[input.name] = Number(input.value) / 100;
      input.nextElementSibling.value = input.value + '%';
      paint();
    });
    e.sliders[0].addEventListener('change', settle);
    root.addEventListener('click', ev => {
      const button = ev.target.closest('button');
      if (!button) return;
      if (button.dataset.name && !ev.detail) pick(button.dataset.name);
      switch (button.dataset.action) {
        case 'flip':
          e.opposite = !e.opposite;
          syncTools();
          break;
        case 'reset':
          for (const b of e.buttons) delete e.values[b.name];
          syncTools();
          paint();
          break;
        case 'cancel': close(); break;
        case 'save':
          Object.assign(saved, e.draft);
          try { localStorage.setItem(storageKey, JSON.stringify(saved)); }
          catch { console.warn('Control layout is saved for this session only.'); }
          close();
          break;
      }
    });
    window.addEventListener('resize', refresh);
    e.select.focus({ preventScroll: true });
  }

  function close() {
    if (!editor) return;
    window.removeEventListener('resize', refresh);
    editor.root.close();
    editor.root.remove();
    editor = null;
    refresh();
    window.onLayoutExit?.();
  }

  window.Layout = { open, refresh, close, isOpen: () => !!editor };
})();
