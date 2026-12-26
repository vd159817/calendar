/* extras.js — Bulk edit y deshacer para Minimalist Calendar.
   Se carga DESPUÉS de calendario.js (y de nube.js). Trabaja directamente sobre
   los mismos datos del navegador (localStorage, bloques "cal.v3.events.AAAA-MM")
   y recarga la página después de cada cambio para que la vista quede al día. */
(() => {
  'use strict';

  const BASE = 'cal.v3.';
  const EV_PREFIX = BASE + 'events.';
  const DIRTY_KEY = 'minimal_calendar_dirty_v1';   // marcas de "cambios sin enviar" de nube.js
  const UNDO_KEY = 'cal_undo_snapshot_v1';         // un único punto de restauración
  const SYNC_COLS = ['events', 'tasks', 'goals', 'lists', 'cats', 'diary', 'log'];
  const HEX = /^#[0-9a-f]{6}$/i;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00'));
  const monthOf = (r) => (/^\d{4}-\d{2}/.test(r.date) ? r.date.slice(0, 7) : 'otros');
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
  const fmtWhen = (iso) => { try { return new Date(iso).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return ''; } };

  // ---------- utilidades ----------
  function toast(msg) {
    const el = $('toast'), m = $('toastMessage');
    if (!el || !m) return;
    m.textContent = msg;
    el.classList.remove('opacity-0', 'translate-y-2');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.add('opacity-0', 'translate-y-2'), 2800);
  }

  function readDirty() { try { return JSON.parse(localStorage.getItem(DIRTY_KEY)) || {}; } catch (e) { return {}; } }
  // Marca columnas como "cambios locales sin enviar": al recargar, nube.js sube lo de este navegador
  // en time de bajar la copia de la nube y pisar el cambio.
  function markDirty(cols) {
    const d = readDirty();
    cols.forEach((c) => { d[c] = true; });
    try { localStorage.setItem(DIRTY_KEY, JSON.stringify(d)); } catch (e) { /* sin espacio */ }
  }

  // ---------- events ----------
  function eventKeys() { return Object.keys(localStorage).filter((k) => k.startsWith(EV_PREFIX)); }
  function readEvents() {
    return eventKeys().flatMap((k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } });
  }
  function writeEvents(list) {
    const groups = new Map();
    for (const r of list) {
      const m = monthOf(r);
      if (!groups.has(m)) groups.set(m, []);
      groups.get(m).push(r);
    }
    // primero escribe los bloques nuevos, luego quita los que sobran
    for (const [m, items] of groups) localStorage.setItem(EV_PREFIX + m, JSON.stringify(items));
    for (const k of eventKeys()) if (!groups.has(k.slice(EV_PREFIX.length))) localStorage.removeItem(k);
    markDirty(['events']);
  }

  // ---------- deshacer ----------
  function takeSnapshot(label) {
    const data = {};
    for (const k of Object.keys(localStorage)) if (k !== UNDO_KEY) data[k] = localStorage.getItem(k);
    try {
      localStorage.setItem(UNDO_KEY, JSON.stringify({ label, at: new Date().toISOString(), data }));
      return true;
    } catch (e) {
      try { localStorage.removeItem(UNDO_KEY); } catch (_) { /* nada */ }
      return false;
    }
  }
  function getSnapshot() { try { return JSON.parse(localStorage.getItem(UNDO_KEY)); } catch (e) { return null; } }
  function restoreData(data) {
    for (const k of Object.keys(localStorage)) if (k !== UNDO_KEY && !(k in data)) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
  }
  function undoLast() {
    const snap = getSnapshot();
    if (!snap) { toast('Nothing to undo'); return; }
    if (!confirm(`Undo "${snap.label}" (${fmtWhen(snap.at)})?\n\nThis restores the calendar to that point. Later changes to completion status, tasks and notes will be lost.`)) return;
    restoreData(snap.data);
    markDirty(SYNC_COLS);
    try { localStorage.removeItem(UNDO_KEY); } catch (e) { /* nada */ }
    location.reload();
  }
  // Guarda un punto de restauración y luego escribe. Si la escritura falla, vuelve al punto guardado.
  function safeWrite(label, fn) {
    const saved = takeSnapshot(label);
    if (!saved && !confirm('The browser has no space for a restore point.\nContinue without the option to undo?')) return false;
    const before = saved ? getSnapshot().data : null;
    try { fn(); return true; } catch (e) {
      if (before) restoreData(before);
      toast('Could not save. Check storage space. Nothing changed.');
      return false;
    }
  }

  // ---------- validación de JSON ----------
  function normalize(item) {
    if (!item || typeof item !== 'object') return null;
    const title = String(item.title ?? '').trim();
    const date = String(item.date ?? '');
    if (!title || !isDate(date)) return null;
    const ev = {
      id: item.id != null && item.id !== '' ? String(item.id) : newId(),
      title,
      date,
      allDay: Boolean(item.allDay),
      done: Boolean(item.done),
      startTime: String(item.startTime || ''),
      endTime: String(item.endTime || ''),
      color: typeof item.color === 'string' && HEX.test(item.color) ? item.color.toUpperCase() : '#2563EB',
      notes: item.notes ? String(item.notes) : ''
    };
    if (item.missed) ev.missed = true;
    if (['high', 'mid', 'low'].includes(item.priority)) ev.priority = item.priority;
    return ev;
  }
  function parseBulk(text) {
    let parsed;
    try { parsed = JSON.parse(text); } catch (e) { return { error: 'Invalid JSON: ' + e.message }; }
    const arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.events) ? parsed.events : null);
    if (!arr) return { error: 'Use an array [ ... ] or an object with an "events" property.' };
    const existing = new Set(readEvents().map((e) => String(e.id)));
    const seen = new Set();
    const ok = [];
    let skipped = 0, invalid = 0;
    for (const item of arr) {
      const ev = normalize(item);
      if (!ev) { invalid++; continue; }
      if (existing.has(ev.id) || seen.has(ev.id)) { skipped++; continue; }
      seen.add(ev.id);
      ok.push(ev);
    }
    return { ok, skipped, invalid, total: arr.length };
  }

  // ---------- importación: guardar punto antes de importar ----------
  window.addEventListener('change', (e) => {
    const t = e.target;
    if (!t || t.id !== 'importJsonInput' || !t.files || !t.files[0]) return;
    if (takeSnapshot('Import from ' + t.files[0].name)) {
      setTimeout(() => showUndoBar('Backup saved before import.'), 1500);
    }
  }, true);

  // ---------- barra flotante "Undo" ----------
  function showUndoBar(text) {
    let bar = $('xbUndoBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'xbUndoBar';
      bar.className = 'hidden';
      bar.innerHTML = '<span id="xbUndoBarText"></span><button type="button" id="xbUndoBarBtn">Undo</button>';
      document.body.appendChild(bar);
      $('xbUndoBarBtn').addEventListener('click', undoLast);
    }
    $('xbUndoBarText').textContent = text;
    bar.classList.remove('hidden');
    clearTimeout(showUndoBar.t);
    showUndoBar.t = setTimeout(() => bar.classList.add('hidden'), 20000);
  }

  // ---------- estilos y ventana ----------
  const CSS = `
    #xbModal.hidden{display:none}
    #xbModal{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.4)}
    #xbModal .xb-card{width:min(680px,100%);max-height:92dvh;overflow:auto;border-radius:16px;background:#fff;color:#171717;border:1px solid #e5e5e5;box-shadow:0 20px 40px rgba(0,0,0,.2);padding:18px;font-size:12px}
    html.dark #xbModal .xb-card,html.petalo #xbModal .xb-card{background:#141414;color:#f5f5f5;border-color:#262626}
    html.petalo #xbModal .xb-card{background:#fff7fa;color:#4a3340}
    #xbModal .xb-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
    #xbModal h2{font-size:14px;font-weight:600}
    #xbModal button{padding:6px 10px;border:1px solid #d4d4d4;border-radius:10px;background:transparent;color:inherit;font-size:12px;cursor:pointer}
    #xbModal button:disabled{opacity:.4;cursor:default}
    #xbModal button.on{background:#171717;color:#fff;border-color:#171717}
    html.dark #xbModal button.on{background:#f5f5f5;color:#111;border-color:#f5f5f5}
    #xbModal button.danger{color:#dc2626;border-color:#fecaca}
    #xbModal textarea,#xbModal input[type=text],#xbModal input[type=date]{width:100%;padding:8px 10px;border:1px solid #d4d4d4;border-radius:10px;background:transparent;color:inherit;font:inherit}
    #xbModal textarea{font-family:ui-monospace,Menlo,monospace}
    #xbModal .xb-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
    #xbModal .xb-row input{width:auto;flex:1;min-width:120px}
    #xbModal .xb-tabs{display:flex;gap:6px;margin-bottom:12px}
    #xbModal .xb-list{max-height:320px;overflow:auto;border:1px solid #e5e5e5;border-radius:10px;margin-top:8px}
    #xbModal .xb-item{display:flex;gap:8px;align-items:center;padding:6px 10px;border-bottom:1px solid #f0f0f0;cursor:pointer}
    #xbModal .xb-item:last-child{border-bottom:0}
    #xbModal .xb-item input{width:auto}
    #xbModal .xb-dot{width:9px;height:9px;border-radius:50%;flex:none}
    #xbModal .xb-meta{color:#737373;margin-left:auto;white-space:nowrap;font-variant-numeric:tabular-nums}
    #xbModal .xb-help{color:#737373;line-height:1.5}
    #xbModal .xb-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px;padding-top:12px;border-top:1px solid #e5e5e5;color:#737373}
    #xbModal .xb-ok{color:#059669}
    #xbModal .xb-err{color:#dc2626}
    #xbUndoBar.hidden{display:none}
    #xbUndoBar{position:fixed;left:50%;transform:translateX(-50%);bottom:max(1.25rem,env(safe-area-inset-bottom));z-index:61;display:flex;gap:14px;align-items:center;padding:10px 14px;border-radius:12px;background:#171717;color:#fff;font-size:12px;font-weight:500;box-shadow:0 10px 20px rgba(0,0,0,.2);white-space:nowrap}
    #xbUndoBar button{background:none;border:0;color:inherit;text-decoration:underline;font-weight:600;cursor:pointer;font-size:12px}
  `;

  const HTML = `
    <div class="xb-card" role="dialog" aria-labelledby="xbTitle">
      <div class="xb-head">
        <h2 id="xbTitle">Bulk edit</h2>
        <button type="button" id="xbClose" aria-label="Close">✕</button>
      </div>
      <div class="xb-tabs">
        <button type="button" data-tab="add" class="on">Add (JSON)</button>
        <button type="button" data-tab="del">Delete</button>
      </div>

      <section data-pane="add">
        <p class="xb-help">Paste a list of events. Each event requires <code>title</code> and <code>date</code> (YYYY-MM-DD). Optional fields: <code>id</code>, <code>allDay</code>, <code>startTime</code>, <code>endTime</code>, <code>color</code> (#RRGGBB), <code>notes</code>, <code>done</code>, <code>priority</code>. If an <code>id</code> already exists in the calendar, that event is skipped.</p>
        <textarea id="xbJson" rows="10" spellcheck="false" placeholder='[{"title":"30.5 · Task 1 (week 3)","date":"2027-01-06","allDay":true,"color":"#8B5CF6"}]'></textarea>
        <div class="xb-row">
          <button type="button" id="xbPreview">Preview</button>
          <button type="button" id="xbApply" disabled>Add to calendar</button>
          <span id="xbAddResult"></span>
        </div>
      </section>

      <section data-pane="del" hidden>
        <div class="xb-row">
          <input type="text" id="xbq" placeholder="Search titles">
          <input type="date" id="xbFrom" title="From">
          <input type="date" id="xbTo" title="To">
        </div>
        <div class="xb-row">
          <button type="button" id="xbSelVis">Select all visible</button>
          <button type="button" id="xbSelNone">Clear selection</button>
          <span id="xbCount" class="xb-help"></span>
        </div>
        <div id="xbList" class="xb-list"></div>
        <div class="xb-row">
          <button type="button" id="xbDelete" class="danger" disabled>Delete selected (0)</button>
        </div>
      </section>

      <div class="xb-foot">
        <button type="button" id="xbUndo">Undo last bulk edit</button>
        <span id="xbUndoInfo"></span>
      </div>
    </div>`;

  let selected = new Set();
  let shownRows = [];
  let pendingAdd = null;

  function ensureModal() {
    if ($('xbModal')) return;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    const wrap = document.createElement('div');
    wrap.id = 'xbModal';
    wrap.className = 'fixed inset-0 hidden';
    wrap.innerHTML = HTML;
    document.body.appendChild(wrap);
    wire();
  }

  function selectTab(name) {
    document.querySelectorAll('#xbModal [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('#xbModal [data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== name; });
    if (name === 'del') renderDelete();
  }
  function openModal(tab) {
    ensureModal();
    $('xbModal').classList.remove('hidden');
    selectTab(tab || 'add');
    refreshUndoInfo();
  }
  function closeModal() { const m = $('xbModal'); if (m) m.classList.add('hidden'); }
  function refreshUndoInfo() {
    const s = getSnapshot();
    if ($('xbUndo')) $('xbUndo').disabled = !s;
    if ($('xbUndo')) $('xbUndoInfo').textContent = s ? `Last: ${s.label} · ${fmtWhen(s.at)}` : 'Nothing to undo';
    const menu = $('xbUndoMenuBtn');
    if (menu) menu.title = s ? `Last: ${s.label}` : 'Nothing to undo';
  }

  // --- agregar en bloque ---
  function showAddResult(p) {
    const out = $('xbAddResult');
    if (p.error) { out.className = 'xb-err'; out.textContent = p.error; return; }
    out.className = p.ok.length ? 'xb-ok' : 'xb-err';
    out.textContent = `${p.ok.length} ready to add · ${p.skipped} duplicates · ${p.invalid} invalid (out of ${p.total})`;
  }

  // --- borrar en bloque ---
  function visibleRows() {
    const q = $('xbq').value.trim().toLowerCase(), from = $('xbFrom').value, to = $('xbTo').value;
    return readEvents()
      .filter((e) => (!q || String(e.title).toLowerCase().includes(q)) && (!from || e.date >= from) && (!to || e.date <= to))
      .sort((a, b) => (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || '')) || String(a.title).localeCompare(String(b.title)));
  }
  function renderDelete() {
    shownRows = visibleRows();
    const list = $('xbList');
    list.innerHTML = shownRows.slice(0, 500).map((e) => `
      <label class="xb-item">
        <input type="checkbox" data-id="${esc(e.id)}" ${selected.has(String(e.id)) ? 'checked' : ''}>
        <span class="xb-dot" style="background:${esc(e.color || '#2563EB')}"></span>
        <span>${esc(e.title)}</span>
        <span class="xb-meta">${esc(e.date)}${e.allDay ? '' : ' ' + esc(e.startTime || '')}</span>
      </label>`).join('') || '<p class="xb-help" style="padding:10px">No results.</p>';
    updateDeleteCount();
  }
  function updateDeleteCount() {
    const extra = shownRows.length > 500 ? ' · showing 500, narrow your search' : '';
    $('xbCount').textContent = `${shownRows.length} found · ${selected.size} selected${extra}`;
    $('xbDelete').disabled = !selected.size;
    $('xbDelete').textContent = `Delete selected (${selected.size})`;
  }

  function wire() {
    $('xbClose').addEventListener('click', closeModal);
    $('xbModal').addEventListener('click', (e) => { if (e.target === $('xbModal')) closeModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('xbModal') && !$('xbModal').classList.contains('hidden')) closeModal(); });
    document.querySelectorAll('#xbModal [data-tab]').forEach((b) => b.addEventListener('click', () => selectTab(b.dataset.tab)));

    $('xbPreview').addEventListener('click', () => {
      const p = parseBulk($('xbJson').value);
      pendingAdd = p.error ? null : p;
      $('xbApply').disabled = !(p.ok && p.ok.length);
      showAddResult(p);
    });
    $('xbApply').addEventListener('click', () => {
      const p = parseBulk($('xbJson').value);
      if (!p.ok || !p.ok.length) return showAddResult(p);
      if (safeWrite(`Add ${p.ok.length} event(s) in bulk`, () => writeEvents(readEvents().concat(p.ok)))) location.reload();
    });

    ['xbq', 'xbFrom', 'xbTo'].forEach((id) => $(id).addEventListener('input', renderDelete));
    $('xbSelVis').addEventListener('click', () => { shownRows.forEach((e) => selected.add(String(e.id))); renderDelete(); });
    $('xbSelNone').addEventListener('click', () => { selected.clear(); renderDelete(); });
    $('xbList').addEventListener('change', (e) => {
      const id = e.target.dataset && e.target.dataset.id;
      if (!id) return;
      if (e.target.checked) selected.add(id); else selected.delete(id);
      updateDeleteCount();
    });
    $('xbDelete').addEventListener('click', () => {
      const ids = new Set(selected);
      if (!ids.size) return;
      if (!confirm(`Delete ${ids.size} event(s)?\n\nTo reverse this, use "Undo last bulk edit".`)) return;
      const remaining = readEvents().filter((e) => !ids.has(String(e.id)));
      if (safeWrite(`Delete ${ids.size} event(s) in bulk`, () => writeEvents(remaining))) location.reload();
    });
    $('xbUndo').addEventListener('click', undoLast);
  }

  // ---------- entradas en el menú Data ----------
  function addMenuItems() {
    const dd = $('dataDropdown');
    if (!dd) return;
    const sep = dd.querySelector('.my-1');
    const mk = (id, text, dot) => {
      const b = document.createElement('button');
      b.id = id;
      b.type = 'button';
      b.className = 'w-full text-left px-3.5 py-2 hover:bg-neutral-100 dark:hover:bg-darkHover flex items-center gap-2 transition';
      b.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${dot}"></span>${text}`;
      return b;
    };
    const edit = mk('xbOpenBtn', 'Bulk edit…', 'bg-emerald-500');
    const undo = mk('xbUndoMenuBtn', 'Undo last bulk edit', 'bg-neutral-400');
    dd.insertBefore(edit, sep);
    dd.insertBefore(undo, sep);
    edit.addEventListener('click', () => { dd.classList.add('hidden'); openModal('add'); });
    undo.addEventListener('click', () => { dd.classList.add('hidden'); undoLast(); });
    refreshUndoInfo();
  }

  addMenuItems();
  window.xbExtras = { undoLast, openModal, readEvents }; // acceso desde la consola si hace falta
})();
