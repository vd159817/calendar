
    (() => {
      // =========================================================
      // DATOS DEL MES (diciembre 2026): se editan aquí o en el calendario
      // Categorías: psi = Psicología · der = Derecho · lec = Lecturas personales
      //             eje = Ejercicio · ing = Inglés · plan = Planificación
      // Si cambias SEED_VERSION, los eventos "seed-" se reemplazan por esta lista;
      // los eventos que crees tú a mano se conservan.
      // =========================================================
      const SEED_VERSION = '2026-12-v3-plantilla';
      const STORAGE_SEED_KEY = 'minimal_calendar_seed_version_v1';
      const CATS = {
        psi:  { color: '#8B5CF6', label: 'Psicología' },
        der:  { color: '#2563EB', label: 'Derecho' },
        lec:  { color: '#10B981', label: 'Lecturas personales' },
        eje:  { color: '#F97316', label: 'Ejercicio' },
        ing:  { color: '#EAB308', label: 'Inglés' },
        plan: { color: '#64748B', label: 'Planificación' },
        prod: { color: '#EC4899', label: 'Producción' },
        uas:  { color: '#0EA5E9', label: 'Calendario UAS' },
        unrc: { color: '#14B8A6', label: 'Calendario UNRC' },
        fest: { color: '#EF4444', label: 'Festivos y cumpleaños' }
      };
      const BASE_KEYS = new Set(Object.keys(CATS));
      const STORAGE_CATS_KEY = 'minimal_calendar_cats_v1';
      let customCats = []; // categorías creadas a mano: { key, label, color }
      const ev = (n, date, cat, title, notes = '') => ({
        id: 'seed-' + String(n).padStart(3, '0'), title, date,
        allDay: true, startTime: '', endTime: '', color: CATS[cat].color, notes
      });
      const SEED_EVENTS = [];

      // --- CONSTANTES Y ESTADO ---
      const STORAGE_EVENTS_KEY = 'minimal_calendar_events_v1';
      const STORAGE_THEME_KEY = 'minimal_calendar_theme_v1';
      const STORAGE_VIEW_KEY = 'minimal_calendar_view_v1';

      const MONTHS_ES = [
        'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
        'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
      ];
      const DAYS_SHORT_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
      const DAYS_FULL_ES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

      let state = {
        currentDate: new Date(),
        weekMode: 0, // la semana horizontal ya no existe
        yearMode: Number(localStorage.getItem('cal_year_mode')) === 2 ? 2 : 1, // 1 = calendario, 2 = Gantt
        planMode: Number(localStorage.getItem('cal_plan_mode')) || 0, // 0 = lustro, 1 = década
        planStart: new Date().getFullYear(),
        // En el celular siempre se abre en Semana; en el computador se recuerda la última vista
        view: !window.matchMedia('(min-width: 1024px)').matches ? 'week' : (['month', 'week', 'year', 'plan', 'tasks', 'notes'].includes(localStorage.getItem(STORAGE_VIEW_KEY)) ? localStorage.getItem(STORAGE_VIEW_KEY) : 'month'),
        events: [],
        selectedAgendaDateStr: null,
        filter: null // null = todas; si no, lista de claves visibles ('_none' = sin categoría)
      };

      // Computador (pantalla ancha) y móvil tienen vistas distintas
      const desktopMQ = window.matchMedia('(min-width: 1024px)');
      const isDesktop = () => desktopMQ.matches;

      // --- ELEMENTOS DEL DOM ---
      const htmlEl = document.documentElement;
      const calendarContainer = document.getElementById('calendarContainer');
      const currentRangeLabel = document.getElementById('currentRangeLabel');
      const eventCounterLabel = document.getElementById('eventCounterLabel');

      // Botones navegación y vistas
      const prevBtn = document.getElementById('prevBtn');
      const nextBtn = document.getElementById('nextBtn');
      const todayBtn = document.getElementById('todayBtn');
      const themeToggleBtn = document.getElementById('themeToggleBtn');
      const newEventBtn = document.getElementById('newEventBtn');

      // Menú Datos (Exportar / Importar)
      const dataMenuBtn = document.getElementById('dataMenuBtn');
      const dataDropdown = document.getElementById('dataDropdown');
      const exportJsonBtn = document.getElementById('exportJsonBtn');
      const exportCsvBtn = document.getElementById('exportCsvBtn');
      const importJsonInput = document.getElementById('importJsonInput');

      // Modal Evento
      const eventModal = document.getElementById('eventModal');
      const eventModalTitle = document.getElementById('eventModalTitle');
      const eventForm = document.getElementById('eventForm');
      const eventIdInput = document.getElementById('eventIdInput');
      const eventTitleInput = document.getElementById('eventTitleInput');
      const eventDateInput = document.getElementById('eventDateInput');
      const eventAllDayInput = document.getElementById('eventAllDayInput');
      const timeFieldsWrapper = document.getElementById('timeFieldsWrapper');
      const eventStartInput = document.getElementById('eventStartInput');
      const eventEndInput = document.getElementById('eventEndInput');
      const eventColorPicker = document.getElementById('eventColorPicker');
      const eventHexInput = document.getElementById('eventHexInput');
      const eventNotesInput = document.getElementById('eventNotesInput');
      const deleteEventBtn = document.getElementById('deleteEventBtn');
      const closeEventModalBtn = document.getElementById('closeEventModalBtn');
      const cancelEventBtn = document.getElementById('cancelEventBtn');

      // Modal Agenda del Día (Alt + Clic)
      const dayAgendaTitle = document.getElementById('dayAgendaTitle');
      const dayAgendaList = document.getElementById('dayAgendaList');
      const dayRemindersList = document.getElementById('dayRemindersList');
      const dayAgendaAddBtn = document.getElementById('dayAgendaAddBtn');

      // Toast
      const toastEl = document.getElementById('toast');
      const toastMessageEl = document.getElementById('toastMessage');
      let toastTimer = null;

      // --- UTILIDADES DE FECHA Y FORMATO ---
      function toDateStr(date) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
      }

      function parseDateStr(str) {
        const [y, m, d] = str.split('-').map(Number);
        return new Date(y, m - 1, d);
      }

      function isSameDay(d1, d2) {
        return d1.getFullYear() === d2.getFullYear() &&
               d1.getMonth() === d2.getMonth() &&
               d1.getDate() === d2.getDate();
      }

      function getMondayOfWeek(date) {
        const d = new Date(date);
        const day = d.getDay();
        const diff = (day === 0 ? -6 : 1) - day;
        d.setDate(d.getDate() + diff);
        d.setHours(0, 0, 0, 0);
        return d;
      }

      function formatLongDateEs(dateStr) {
        const d = parseDateStr(dateStr);
        const dayName = DAYS_FULL_ES[d.getDay()];
        return `${dayName}, ${d.getDate()} de ${MONTHS_ES[d.getMonth()]} de ${d.getFullYear()}`;
      }

      function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
      }

      function normalizeHex(val) {
        let hex = val.trim().toUpperCase();
        if (!hex.startsWith('#')) hex = '#' + hex;
        if (/^#[0-9A-F]{6}$/.test(hex)) return hex;
        return null;
      }

      function showToast(msg) {
        toastMessageEl.textContent = msg;
        toastEl.classList.remove('opacity-0', 'translate-y-2');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          toastEl.classList.add('opacity-0', 'translate-y-2');
        }, 2600);
      }

      // --- PERSISTENCIA (localStorage) ---
      // Cada bloque pertenece a un mes. La vista mantiene únicamente los bloques visibles.
      const baseKey='cal.v3.';
      const monthsOf=col=>Object.keys(localStorage).filter(k=>k.startsWith(baseKey+col+'.')).map(k=>k.split('.').pop()).sort();
      const monthKey=r=>/^\d{4}-\d\d/.test(r.date)?r.date.slice(0,7):'otros';
      const readBlock=(col,m)=>JSON.parse(localStorage.getItem(baseKey+col+'.'+m)||'[]');
      const readMany=(col,ms)=>[...new Set(ms)].flatMap(m=>readBlock(col,m));
      const readAll=col=>readMany(col,monthsOf(col));
      const sameId=(a,b)=>String(a)===String(b);
      const active={events:[],diary:[],log:[]};
      function storeBlocks(col,rows,months=active[col]){
        const groups=new Map(months.map(m=>[m,[]]));
        for(const r of rows){
          const m=monthKey(r);
          if(!groups.has(m))groups.set(m,readBlock(col,m));
          groups.get(m).push(r);
        }
        const changes=[];
        for(const [m,items] of groups){
          const key=baseKey+col+'.'+m, old=localStorage.getItem(key);
          const next=items.length?JSON.stringify(items):null;
          if(old!==next) changes.push({key,old,next});
        }
        const put=(k,v)=>v===null?localStorage.removeItem(k):localStorage.setItem(k,v);
        const written=[];
        try{
          for(const change of changes){
            put(change.key,change.next);
            written.push(change);
          }
        }catch(err){
          for(const c of written.reverse())put(c.key,c.old);
          throw err;
        }
        active[col]=[...groups.keys()].sort();
      }
      function selectBlocks(col,ms){
        const keys=[...new Set(ms)].sort();
        if(active[col]?.join(',')===keys.join(','))return;
        const rows=readMany(col,keys);
        if(col==='events')state.events=rows;
        else if(col==='diary')diary=rows;
        else log=rows;
        active[col]=keys;
      }
      function selectPeriod(){
        const d=state.currentDate,v=state.view,m=toDateStr(d).slice(0,7);
        let ms=[];
        if(v==='month'){
          const first=new Date(d.getFullYear(),d.getMonth(),1);
          const start=getMondayOfWeek(first);
          const last=new Date(start);last.setDate(last.getDate()+7*Math.ceil(((first.getDay()+6)%7+new Date(d.getFullYear(),d.getMonth()+1,0).getDate())/7)-1);
          ms=[toDateStr(start).slice(0,7),m,toDateStr(last).slice(0,7)];
          if(!state.selectedAgendaDateStr || state.selectedAgendaDateStr<toDateStr(start) || state.selectedAgendaDateStr>toDateStr(last))
            state.selectedAgendaDateStr=toDateStr(d);
        }else if(v==='week')ms=weekDays().map(day=>toDateStr(day).slice(0,7));
        else if(v==='day')ms=[m];
        selectBlocks('events',ms);
        selectBlocks('diary',v==='notes'?[m]:ms);
        selectBlocks('log',[]);
      }
      function migrate(){
        for(const [col,key] of [['events',STORAGE_EVENTS_KEY],['diary',STORAGE_DIARY_KEY],['log',STORAGE_LOG_KEY]]){
          const raw=localStorage.getItem(key);
          if(!raw)continue;
          const merged=new Map([...JSON.parse(raw),...readAll(col)].map(x=>[x.id,x]));
          storeBlocks(col,[...merged.values()],monthsOf(col));
          localStorage.removeItem(key);active[col]=null;
        }
      }
      function ratings(){
        return Object.fromEntries(Object.keys(localStorage).filter(k=>/^cal_load_\d{4}$/.test(k)).map(k=>[k.slice(-4),Number(localStorage.getItem(k))]));
      }
      function saveEvents() {
        indexedEvents = null;
        try {
          storeBlocks('events',state.events);active.events=null;
          notifySync('events');
          updateEventCounter();
        } catch (e) {
          showToast('Error al guardar en almacenamiento local');
        }
      }

      function updateEventCounter() {
        if (state.view === 'tasks') {
          const c = visibleTasks().length;
          eventCounterLabel.textContent = `${c} ${c === 1 ? 'tarea' : 'tareas'}`;
          return;
        }
        if (state.view === 'notes') {
          const c = diary.filter(r => (r.note || '').trim()).length;
          eventCounterLabel.textContent = `${c} ${c === 1 ? 'nota' : 'notas'}`;
          return;
        }
        if (state.view === 'year') {
          const s = yearGoalStats(state.currentDate.getFullYear());
          eventCounterLabel.textContent = `${s.done} de ${s.total} metas`;
          return;
        }
        if(state.view==='plan'){ eventCounterLabel.textContent='Planes'; return; }
        const count = visibleEvents().length;
        const total = state.events.length;
        if(!state.filter){
          const d=state.currentDate,days=state.view==='week'?weekDays().map(toDateStr):null;
          const prefix=toDateStr(d).slice(0,state.view==='month'?7:10);
          const n=state.events.filter(x=>days?days.includes(x.date):x.date.startsWith(prefix)).length;
          eventCounterLabel.textContent=n+(n===1?' evento':' eventos');return;
        }
        eventCounterLabel.textContent = state.filter
          ? `${count} de ${total} eventos`
          : `${count} ${count === 1 ? 'evento' : 'eventos'}`;
      }

      // --- TEMA CLARO / OSCURO ---
      const THEMES = ['light', 'dark', 'petalo'];
      const THEME_NAMES = { light: 'Claro', dark: 'Oscuro', petalo: 'Pétalo' };
      // Pétalo: la barra de vistas (Día, Semana, Mes…) sube a la primera fila; otros temas la dejan como estaba
      function placeViewsNav(petalo) {
        const header = document.querySelector('header');
        const nav = header && header.querySelector('nav[aria-label="Vistas"]');
        if (!header || !nav) return;
        const row = header.firstElementChild;
        if (petalo && row) {
          const areas = document.getElementById('areas');
          const areasNav = areas && (areas.closest('nav') || areas);
          if (areasNav && areasNav.parentElement === row) row.insertBefore(nav, areasNav.nextSibling);
          else row.appendChild(nav);
        } else if (nav.parentElement !== header) {
          header.appendChild(nav);
        }
      }
      function setTheme(t) {
        const isPetalo = t === 'petalo';
        htmlEl.classList.toggle('dark', t === 'dark');
        htmlEl.classList.toggle('petalo', isPetalo);
        placeViewsNav(isPetalo);
      }
      function initTheme() {
        const saved = localStorage.getItem(STORAGE_THEME_KEY);
        setTheme(THEMES.includes(saved) ? saved : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
      }

      function toggleTheme() {
        const current = htmlEl.classList.contains('petalo') ? 'petalo' : htmlEl.classList.contains('dark') ? 'dark' : 'light';
        const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
        setTheme(next);
        localStorage.setItem(STORAGE_THEME_KEY, next);
        showToast('Tema: ' + THEME_NAMES[next]);
      }

      // --- ORDENAMIENTO CRONOLÓGICO DE EVENTOS ---
      function categoryOf(ev) {
        const c = String(ev.color || '').toUpperCase();
        return Object.keys(CATS).find(k => CATS[k].color.toUpperCase() === c) || null;
      }

      const NO_CAT = '_none';

      // --- TIPO DE CATEGORÍA: "tarea" (cosas por hacer) o "recordatorio" ---
      const KINDS_KEY = 'cal_cat_kinds_v1';
      const DEFAULT_TASK_CATS = new Set(['psi', 'der', 'lec', 'eje', 'ing', 'plan']);
      let catKinds = {};
      try { catKinds = JSON.parse(localStorage.getItem(KINDS_KEY)) || {}; } catch (e) { catKinds = {}; }
      if (!catKinds || typeof catKinds !== 'object' || Array.isArray(catKinds)) catKinds = {};
      function kindOfCat(k) {
        if (!k || k === NO_CAT) return 'task'; // sin categoría cuenta como cosa por hacer
        return catKinds[k] === 'rem' || catKinds[k] === 'task' ? catKinds[k] : (DEFAULT_TASK_CATS.has(k) ? 'task' : 'rem');
      }
      const isReminder = (ev) => kindOfCat(categoryOf(ev)) === 'rem';
      function saveKinds() { indexedEvents=null; try { localStorage.setItem(KINDS_KEY, JSON.stringify(catKinds)); } catch (e) { showToast('Error al guardar'); } }
      const passesFilter = (k) => !state.filter || state.filter.includes(k || NO_CAT);
      // primera categoría elegida, para preseleccionarla al crear algo nuevo
      const filterCat = () => (state.filter && state.filter.find(k => CATS[k])) || '';

      function visibleEvents() {
        return state.filter ? state.events.filter(ev => passesFilter(categoryOf(ev))) : state.events;
      }

      // opciones de la lista: las categorías y, solo si hace falta, "Sin categoría"
      function filterKeys() {
        const loose = state.events.some(ev => !categoryOf(ev)) || Object.values(goals).some(l => (l || []).some(g => !goalCat(g)));
        return Object.keys(CATS).concat(loose ? [NO_CAT] : []);
      }

      function updateFilterUI() {
        document.querySelectorAll('.filter-chip').forEach(btn => {
          const active = !!state.filter && state.filter.includes(btn.dataset.filter);
          btn.classList.toggle('is-active', active);
          btn.classList.toggle('is-dim', !!state.filter && !active);
        });
        document.getElementById('clearFilterBtn').classList.toggle('hidden', !state.filter);
        renderCatPick();
      }

      function renderListPick() {
        const all = lists.map(l => l.key), chosen = chosenListKeys();
        const subset = chosen.length !== all.length;
        document.getElementById('catPickAllBtn').classList.toggle('hidden', !isDesktop());
        document.getElementById('catPickLabel').textContent = subset && isDesktop() ? `Elegir (${chosen.length}/${all.length})` : 'Elegir';
        document.getElementById('catPickAllBtn').innerHTML = `<span>${subset ? 'Seleccionar todas' : 'Deseleccionar todas'}</span><kbd class="text-[10px] font-normal opacity-50 border border-current rounded px-1 leading-4">W</kbd>`;
        document.getElementById('catPickKindRow').classList.add('hidden');
        document.getElementById('catManageBtn').firstElementChild.textContent = '+ Nueva lista';
        const list = document.getElementById('catPickList');
        const scroll = list.scrollTop;
        list.innerHTML = lists.map(l => {
          const on = chosen.includes(l.key);
          const n = tasks.filter(t => t.status === l.key && !t.done).length;
          return `<button type="button" role="${isDesktop() ? 'checkbox' : 'radio'}" aria-checked="${on}" data-pick="${l.key}" class="w-full flex items-center gap-2.5 text-left px-3.5 py-2.5 hover:bg-neutral-100 dark:hover:bg-darkHover transition ${on ? 'font-medium' : 'opacity-45'}">
            <span class="flex-1 truncate">${escapeHtml(l.label)}</span>
            <span class="text-[10px] text-neutral-400">${n}</span>
            <span class="text-sm leading-none ${on ? '' : 'invisible'}">✓</span>
          </button>`;
        }).join('');
        list.scrollTop = scroll;
      }

      function renderCatPick() {
        if (state.view === 'tasks') return renderListPick();
        document.getElementById('catPickAllBtn').classList.remove('hidden');
        document.getElementById('catPickKindRow').classList.remove('hidden');
        document.getElementById('catManageBtn').firstElementChild.textContent = '+ Crear o editar categorías';
        const keys = filterKeys();
        const chosen = keys.filter(passesFilter).length;
        document.getElementById('catPickLabel').textContent = state.filter ? `Elegir (${chosen}/${keys.length})` : 'Elegir';
        const sameSet = (kind) => !!state.filter && keys.filter(k => kindOfCat(k) === kind).length > 0 && keys.every(k => state.filter.includes(k) === (kindOfCat(k) === kind));
        document.getElementById('catPickTasksBtn').classList.toggle('font-semibold', sameSet('task'));
        document.getElementById('catPickRemBtn').classList.toggle('font-semibold', sameSet('rem'));
        document.getElementById('catPickAllBtn').innerHTML = `<span>${state.filter ? 'Seleccionar todas' : 'Deseleccionar todas'}</span><kbd class="text-[10px] font-normal opacity-50 border border-current rounded px-1 leading-4">W</kbd>`;
        const list = document.getElementById('catPickList');
        const scroll = list.scrollTop;
        list.innerHTML = keys.map(k => {
          const on = passesFilter(k);
          const color = k === NO_CAT ? '#A3A3A3' : CATS[k].color;
          const label = k === NO_CAT ? 'Sin categoría' : CATS[k].label;
          return `<button type="button" role="checkbox" aria-checked="${on}" data-pick="${k}" class="w-full flex items-center gap-2.5 text-left px-3.5 py-2.5 hover:bg-neutral-100 dark:hover:bg-darkHover transition ${on ? 'font-medium' : 'opacity-45'}">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${color}"></span>
            <span class="flex-1 truncate">${escapeHtml(label)}</span>
            <span data-kind-toggle="${k}" title="Clic para cambiar entre tarea y recordatorio" class="shrink-0 text-[10px] leading-4 px-1.5 rounded-full border border-neutral-300 dark:border-neutral-600 ${kindOfCat(k) === 'task' ? 'text-neutral-700 dark:text-neutral-200' : 'text-neutral-400 dark:text-neutral-500'}">${kindOfCat(k) === 'task' ? 'tarea' : 'recordatorio'}</span>
            <span class="text-sm leading-none ${on ? '' : 'invisible'}">✓</span>
          </button>`;
        }).join('');
        list.scrollTop = scroll;
      }

      function applyFilter(next) {
        // si quedan todas marcadas, es lo mismo que no filtrar
        state.filter = next && filterKeys().every(k => next.includes(k)) ? null : next;
        render();
        if (state.selectedAgendaDateStr) renderDayAgendaList();
      }

      const catPickWrapper = document.getElementById('catPickWrapper');
      const catPickMenu = document.getElementById('catPickMenu');
      const catPickBtn = document.getElementById('catPickBtn');
      function setCatPickOpen(open) {
        catPickMenu.classList.toggle('hidden', !open);
        catPickBtn.setAttribute('aria-expanded', String(open));
      }
      catPickBtn.addEventListener('click', () => setCatPickOpen(catPickMenu.classList.contains('hidden')));
      document.addEventListener('pointerdown', (e) => { if (!catPickWrapper.contains(e.target)) setCatPickOpen(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setCatPickOpen(false); });
      // Q abre/cierra "Elegir" · W selecciona/deselecciona todas las categorías
      document.addEventListener('keydown', (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
        const k = (e.key || '').toLowerCase();
        if (k !== 'q' && k !== 'w') return;
        const ae = document.activeElement;
        if (ae && (['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName) || ae.isContentEditable)) return;
        if (document.querySelector('.fixed.inset-0:not(.hidden)')) return; // hay un modal abierto
        e.preventDefault();
        if (k === 'q') setCatPickOpen(catPickMenu.classList.contains('hidden'));
        else document.getElementById('catPickAllBtn').click();
      });
      document.getElementById('catPickAllBtn').addEventListener('click', () => {
        if (state.view === 'tasks') {
          taskLists = chosenListKeys().length === lists.length ? [] : null;
          saveTaskLists(); render();
          return;
        }
        applyFilter(state.filter ? null : []);
      });
      // "Solo tareas" / "Solo recordatorios": filtra por tipo; otro clic vuelve a mostrar todo
      function pickKind(kind) {
        const keys = filterKeys();
        const wanted = keys.filter(k => kindOfCat(k) === kind);
        if (!wanted.length) { showToast(kind === 'task' ? 'No hay categorías de tareas' : 'No hay categorías de recordatorios'); return; }
        const already = !!state.filter && keys.every(k => state.filter.includes(k) === (kindOfCat(k) === kind));
        applyFilter(already ? null : wanted);
      }
      document.getElementById('catPickTasksBtn').addEventListener('click', () => pickKind('task'));
      document.getElementById('catPickRemBtn').addEventListener('click', () => pickKind('rem'));
      document.getElementById('catPickList').addEventListener('click', (e) => {
        const kt = e.target.closest('[data-kind-toggle]');
        if (kt) {
          e.stopPropagation();
          const k = kt.dataset.kindToggle;
          catKinds[k] = kindOfCat(k) === 'task' ? 'rem' : 'task';
          saveKinds();
          render();
          if (state.selectedAgendaDateStr) renderDayAgendaList();
          return;
        }
        const row = e.target.closest('[data-pick]');
        if (!row) return;
        const k = row.dataset.pick;
        if (state.view === 'tasks') {
          if (!isDesktop()) { setActiveList(k); catPickMenu.classList.add('hidden'); return; }
          toggleTaskList(k);
          const again = document.querySelector(`[data-pick="${k}"]`);
          if (again) again.focus({ preventScroll: true });
          return;
        }
        const now = state.filter || filterKeys();
        applyFilter(now.includes(k) ? now.filter(x => x !== k) : now.concat(k));
        const again = document.querySelector(`[data-pick="${k}"]`);
        if (again) again.focus({ preventScroll: true });
      });

      // --- CATEGORÍAS PERSONALIZADAS ---
      function loadCats() {
        try { customCats = JSON.parse(localStorage.getItem(STORAGE_CATS_KEY)) || []; } catch (e) { customCats = []; }
        if (!Array.isArray(customCats)) customCats = [];
        applyCats();
      }
      function applyCats() { planCache = null;
        Object.keys(CATS).forEach(k => { if (!BASE_KEYS.has(k)) delete CATS[k]; });
        const used = new Set(Object.values(CATS).map(c => c.color.toUpperCase()));
        customCats = customCats.filter(c => c && c.key && c.label && normalizeHex(String(c.color || '')) && !BASE_KEYS.has(c.key));
        customCats.forEach(c => {
          const hex = normalizeHex(c.color);
          if (used.has(hex)) return; // un color solo puede pertenecer a una categoría
          used.add(hex);
          CATS[c.key] = { color: hex, label: String(c.label) };
        });
      }
      function saveCats() { indexedEvents=null;
        try { localStorage.setItem(STORAGE_CATS_KEY, JSON.stringify(customCats)); notifySync('cats'); } catch (e) { showToast('Error al guardar categorías'); }
        applyCats();
        renderCategoryUI();
        render();
      }
      function renderCategoryUI() {
        // Barra de filtros
        const bar = document.getElementById('filterBar');
        bar.querySelectorAll('.filter-chip, #manageCatsBtn').forEach(n => n.remove());
        const clearBtn = document.getElementById('clearFilterBtn');
        Object.keys(CATS).forEach(k => {
          const b = document.createElement('button');
          b.type = 'button';
          b.dataset.filter = k;
          b.className = 'filter-chip inline-flex items-center gap-1.5 px-2 py-1 rounded-full border border-transparent hover:bg-neutral-100 dark:hover:bg-darkHover transition';
          b.innerHTML = `<span class="w-2.5 h-2.5 rounded-full" style="background:${CATS[k].color}"></span>${escapeHtml(k === 'lec' ? 'Lecturas' : CATS[k].label)}`;
          bar.insertBefore(b, clearBtn);
        });
        const m = document.createElement('button');
        m.type = 'button'; m.id = 'manageCatsBtn'; m.title = 'Crear o editar categorías';
        m.className = 'inline-flex items-center gap-1 px-2 py-1 rounded-full border border-dashed border-neutral-300 dark:border-darkBorder hover:bg-neutral-100 dark:hover:bg-darkHover transition shrink-0 whitespace-nowrap';
        m.innerHTML = '<svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>Categoría';
        bar.insertBefore(m, clearBtn);
        if (state.filter) state.filter = state.filter.filter(k => k === NO_CAT || CATS[k]);

        // Muestras de color del formulario de evento
        document.getElementById('colorSwatches').innerHTML = Object.keys(CATS).map(k =>
          `<button type="button" data-hex="${CATS[k].color}" class="w-6 h-6 sm:w-5 sm:h-5 rounded-full hover:scale-110 transition" style="background:${CATS[k].color}" title="${escapeHtml(CATS[k].label)} (${CATS[k].color})"></button>`).join('');

        fillTaskCatOptions();
        renderCatList();
      }

      const catModal = document.getElementById('catModal');
      const catList = document.getElementById('catList');
      const catKeyInput = document.getElementById('catKeyInput');
      const catNameInput = document.getElementById('catNameInput');
      const catColorPicker = document.getElementById('catColorPicker');
      const catHexInput = document.getElementById('catHexInput');
      const catError = document.getElementById('catError');

      function renderCatList() {
        catList.innerHTML = Object.keys(CATS).map(k => {
          const custom = !BASE_KEYS.has(k);
          return `<div class="flex items-center gap-2 px-2 py-1.5 rounded-lg ${custom ? 'hover:bg-neutral-100 dark:hover:bg-darkHover' : ''}">
            <span class="w-3 h-3 rounded-full shrink-0" style="background:${CATS[k].color}"></span>
            <span class="flex-1 truncate">${escapeHtml(CATS[k].label)}</span>
            <span class="font-mono text-[10px] text-neutral-400">${CATS[k].color}</span>
            ${custom ? `<button type="button" data-cat-edit="${k}" class="px-1.5 text-neutral-500 hover:text-neutral-900 dark:hover:text-white">Editar</button>
            <button type="button" data-cat-del="${k}" class="px-1.5 text-red-500 hover:text-red-700">Borrar</button>` : '<span class="text-[10px] text-neutral-400">base</span>'}
          </div>`;
        }).join('');
      }
      function resetCatForm() {
        catKeyInput.value = ''; catNameInput.value = ''; catError.textContent = '';
        catColorPicker.value = '#6366F1'; catHexInput.value = '#6366F1';
        document.getElementById('catFormTitle').textContent = 'Nueva categoría';
        document.getElementById('catSaveBtn').textContent = 'Guardar categoría';
        document.getElementById('catCancelBtn').classList.add('hidden');
      }
      function openCatModal() { resetCatForm(); renderCatList(); catModal.classList.remove('hidden'); setTimeout(() => catNameInput.focus(), 50); }
      function closeCatModal() { catModal.classList.add('hidden'); }

      document.getElementById('filterBar').addEventListener('click', (e) => {
        if (e.target.closest('#manageCatsBtn')) openCatModal();
      });
      document.getElementById('catManageBtn').addEventListener('click', () => {
        setCatPickOpen(false);
        if (state.view === 'tasks') { const b = calendarContainer.querySelector('[data-list-new]'); if (b) b.click(); else showToast('Abre la vista Tareas para crear una lista'); return; }
        openCatModal();
      });
      document.getElementById('closeCatModalBtn').addEventListener('click', closeCatModal);
      catModal.addEventListener('click', (e) => { if (e.target === catModal) closeCatModal(); });
      document.getElementById('catCancelBtn').addEventListener('click', resetCatForm);
      catColorPicker.addEventListener('input', (e) => { catHexInput.value = e.target.value.toUpperCase(); });
      catHexInput.addEventListener('input', (e) => { const v = normalizeHex(e.target.value); if (v) catColorPicker.value = v; });

      catList.addEventListener('click', (e) => {
        const ed = e.target.closest('[data-cat-edit]');
        const del = e.target.closest('[data-cat-del]');
        if (ed) {
          const c = customCats.find(x => x.key === ed.dataset.catEdit);
          if (!c) return;
          catKeyInput.value = c.key; catNameInput.value = c.label;
          catColorPicker.value = normalizeHex(c.color); catHexInput.value = normalizeHex(c.color);
          document.getElementById('catFormTitle').textContent = 'Editar categoría';
          document.getElementById('catSaveBtn').textContent = 'Guardar cambios';
          document.getElementById('catCancelBtn').classList.remove('hidden');
          catNameInput.focus();
        } else if (del) {
          const c = customCats.find(x => x.key === del.dataset.catDel);
          if (!c) return;
          if (!window.confirm(`¿Borrar la categoría "${c.label}"? Sus eventos se conservan, pero quedarán sin categoría.`)) return;
          customCats = customCats.filter(x => x.key !== c.key);
          tasks.forEach(t => { if (t.cat === c.key) t.cat = ''; });
          saveTasks();
          saveCats();
          resetCatForm();
          showToast('Categoría borrada');
        }
      });

      document.getElementById('catForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = catNameInput.value.trim();
        const hex = normalizeHex(catHexInput.value);
        const editKey = catKeyInput.value;
        if (!name) { catError.textContent = 'Escribe un nombre.'; return; }
        if (!hex) { catError.textContent = 'El color debe ser HEX (#RRGGBB).'; return; }
        const clash = Object.keys(CATS).find(k => k !== editKey && CATS[k].color.toUpperCase() === hex);
        if (clash) { catError.textContent = `Ese color ya lo usa "${CATS[clash].label}". Elige otro.`; return; }
        const dupName = Object.keys(CATS).find(k => k !== editKey && CATS[k].label.toLowerCase() === name.toLowerCase());
        if (dupName) { catError.textContent = 'Ya existe una categoría con ese nombre.'; return; }
        if (editKey) {
          const c = customCats.find(x => x.key === editKey);
          if (!c) return;
          const oldHex = normalizeHex(c.color);
          c.label = name; c.color = hex;
          if (oldHex !== hex) {
            // los eventos de esta categoría cambian al nuevo color para seguir en ella
            selectBlocks('events',monthsOf('events'));
            state.events.forEach(ev => { if (String(ev.color || '').toUpperCase() === oldHex) ev.color = hex; });
            saveEvents();
          }
        } else {
          const key = 'c_' + Date.now().toString(36);
          customCats.push({ key, label: name, color: hex });
          if (state.filter) state.filter.push(key); // la nueva se ve desde el inicio
        }
        saveCats();
        resetCatForm();
        showToast('Categoría guardada');
      });

      function setFilter(key) {
        const solo = !!state.filter && state.filter.length === 1 && state.filter[0] === key;
        state.filter = solo ? null : [key];
        render();
        if (state.selectedAgendaDateStr) renderDayAgendaList();
      }

      document.getElementById('filterBar').addEventListener('click', (e) => {
        if (e.target.closest('#clearFilterBtn')) { state.filter = null; render(); if (state.selectedAgendaDateStr) renderDayAgendaList(); return; }
        const btn = e.target.closest('[data-filter]');
        if (btn) setFilter(btn.dataset.filter);
      });

      // Prioridad: automática por categoría, o la elegida a mano en el evento
      const PRIOS = {
        high: { color: '#ef4444', label: 'Importante' },
        mid:  { color: '#facc15', label: 'Estaría bien hacerlo' },
        low:  { color: '#9ca3af', label: 'Si no lo haces está bien' }
      };
      const CAT_PRIO = { psi: 'high', der: 'high', ing: 'mid', lec: 'mid' };
      const important=ev=>(ev.priority||CAT_PRIO[categoryOf(ev)])==='high';
      function prioDot(ev, extra = '') {
        const p = PRIOS[ev.priority] || PRIOS[CAT_PRIO[categoryOf(ev)] || 'low'];
        return `<span class="prio ${extra}" style="background:${p.color}" title="${p.label}"></span>`;
      }

      function isDeadline(ev) { return /fecha l[ií]mite|\btermina/i.test(ev.title || ''); }
      const hasDeadline = (list) => list.some(ev => isDeadline(ev) && !ev.done);
      const deadlineClass = (ev) => isDeadline(ev) && !ev.done ? 'is-deadline' : '';

      const liteBtn=document.getElementById('liteBtn');
      function setLite(enabled){
        document.documentElement.classList.toggle('lite',enabled);
        liteBtn.textContent='Modo ligero · '+(enabled?'Activado':'Desactivado');
        liteBtn.setAttribute('aria-pressed',String(enabled));
      }
      setLite(localStorage.getItem('cal_lite')!=='0');
      liteBtn.onclick=()=>{
        const enabled=!document.documentElement.classList.contains('lite');
        setLite(enabled);
        localStorage.setItem('cal_lite',enabled?'1':'0');
      };
      let indexedEvents = null, dateIndex;
      function getEventsForDate(dateStr) {
        if (indexedEvents !== state.events) {
          dateIndex = new Map();
          for (const ev of state.events) {
            if (!dateIndex.has(ev.date)) dateIndex.set(ev.date, []);
            dateIndex.get(ev.date).push(ev);
          }
          indexedEvents = state.events;
        }
        const bucket=dateIndex.get(dateStr);
        if (!bucket) return [];
        if (!bucket.ordered) {
          bucket.ordered=bucket.slice().sort((a, b) => {
            if (isDeadline(a) !== isDeadline(b)) return isDeadline(a) ? -1 : 1;
            if (isReminder(a) !== isReminder(b)) return isReminder(a) ? 1 : -1;
            if (a.allDay && !b.allDay) return -1;
            if (!a.allDay && b.allDay) return 1;
            if (a.allDay && b.allDay) return a.title.localeCompare(b.title);
            return (a.startTime || '00:00').localeCompare(b.startTime || '00:00');
          });
        }
        return state.filter ? bucket.ordered.filter(ev=>passesFilter(categoryOf(ev))) : bucket.ordered.slice();
      }

      // --- RENDERIZADO PRINCIPAL ---
      function render() {
        if(!updateAreas())return;
        selectPeriod();
        if (planSel.size && !isGantt()) planSel.clear(); // la selección solo vive en Lustro / Década / Año Gantt
        document.querySelector('main').classList.toggle('max-w-[1600px]', !(isDesktop() && state.view === 'tasks'));
        syncReading();
        updateViewButtons();
        updateHeaderLabel();
        updateEventCounter();
        updateFilterUI();

        const view = state.view;
        document.body.classList.toggle('fit-month', isDesktop() && view === 'month');
        document.body.dataset.screen=view;
        const isDay = view === 'day';
        document.getElementById('dayNoteInput').parentElement.hidden=!isDay;
        document.getElementById('dayFinBox').hidden=!isDay;
        if (isDay) state.selectedAgendaDateStr = toDateStr(state.currentDate);
        const panel = document.getElementById('dayPanel');
        panel.classList.toggle('hidden', !(view === 'month' || isDay));
        ['max-w-3xl', 'mx-auto'].forEach(c => panel.classList.toggle(c, isDay));
        ['lg:w-80', 'xl:w-96', 'lg:sticky', 'lg:top-20', 'lg:self-start', 'max-h-[calc(100vh-6rem)]'].forEach(c => panel.classList.toggle(c, !isDay));
        calendarContainer.classList.toggle('hidden', isDay);
        document.getElementById('navGroup').classList.toggle('hidden', view === 'tasks');
        document.getElementById('filterBar').classList.toggle('hidden', view === 'tasks' || view === 'plan');
        if (view === 'month' || isDay) updateDayPanel();
        if (view === 'week')state.selectedAgendaDateStr=toDateStr(state.currentDate);

        if(isDay && isDesktop())pageDay();
        if (view === 'month') renderMonthView();
        else if (view === 'week') renderWeekView();
        else if (view === 'year') {
          if (state.yearMode === 2) renderPlanView(true);
          else renderPlainYear();
        }
        else if (view === 'plan') renderPlanView();
        else if (view === 'tasks') renderTasksView();
        else if (view === 'notes') renderNotesView();
        else calendarContainer.innerHTML = '';
      }

      function updateViewButtons() {
        const titles = isDesktop()
          ? { day: 'Día (1)', week: 'Semana (2)', month: 'Mes (3)', year: 'Año (4) · otra vez para cambiar', plan: 'Lustro / Década (5) · otra vez para cambiar', tasks: 'Tareas (6)', notes: 'Notas (7)' }
          : { week: 'Semana', month: 'Mes', year: 'Año', tasks: 'Tareas', notes: 'Notas' };
        Object.keys(titles).forEach(v => { document.querySelector(`[data-view="${v}"]`).title = titles[v]; });
        const activeClasses = ['bg-white', 'dark:bg-darkHover', 'text-neutral-900', 'dark:text-white', 'shadow-2xs'];
        document.querySelector('[data-view="plan"]').textContent = state.planMode ? 'Década' : 'Lustro';
        const inactiveClasses = ['text-neutral-500', 'dark:text-neutral-400', 'hover:text-neutral-900', 'dark:hover:text-white'];
        document.querySelectorAll('[data-view]').forEach(btn => {
          const on = btn.dataset.view === state.view;
          btn.classList.add(...(on ? activeClasses : inactiveClasses));
          btn.classList.remove(...(on ? inactiveClasses : activeClasses));
        });
      }

      function updateHeaderLabel() {
        const d = state.currentDate;
        if (state.view === 'plan') { currentRangeLabel.textContent = `${state.planStart} – ${state.planStart + (state.planMode ? 9 : 4)}`; return; }
        if (state.view === 'year') { currentRangeLabel.textContent = String(d.getFullYear()); return; }
        if (state.view === 'tasks') { currentRangeLabel.textContent = 'Tareas'; return; }
        if (state.view === 'notes') { currentRangeLabel.textContent = `Notas · ${MONTHS_ES[d.getMonth()]} ${d.getFullYear()}`; return; }
        if (state.view === 'day') { currentRangeLabel.textContent = `${d.getDate()} de ${MONTHS_ES[d.getMonth()]} ${d.getFullYear()}`; return; }
        if (state.view === 'month') {
          currentRangeLabel.textContent = `${MONTHS_ES[d.getMonth()]} ${d.getFullYear()}`;
        } else {
          const monday = getMondayOfWeek(d);
          const sunday = new Date(monday);
          sunday.setDate(monday.getDate() + 6);

          if (monday.getMonth() === sunday.getMonth()) {
            currentRangeLabel.textContent = `${monday.getDate()} – ${sunday.getDate()} de ${MONTHS_ES[monday.getMonth()]} ${monday.getFullYear()}`;
          } else {
            currentRangeLabel.textContent = `${monday.getDate()} ${MONTHS_ES[monday.getMonth()].slice(0, 3)} – ${sunday.getDate()} ${MONTHS_ES[sunday.getMonth()].slice(0, 3)} ${sunday.getFullYear()}`;
          }
        }
      }

      // --- VISTA MENSUAL ---
      function renderMonthView() {
        const year = state.currentDate.getFullYear();
        const month = state.currentDate.getMonth();
        const firstDayOfMonth = new Date(year, month, 1);
        const startOffset = (firstDayOfMonth.getDay() + 6) % 7; // Lunes = 0
        const gridStart = new Date(year, month, 1 - startOffset);
        const rows=Math.ceil((startOffset+new Date(year,month+1,0).getDate())/7);
        const today = new Date();
        const fit = document.body.classList.contains('fit-month');

        let html = `
          <!-- Cabecera días de la semana -->
          <div class="grid grid-cols-7 border-b border-neutral-200/80 dark:border-darkBorder bg-neutral-50/60 dark:bg-darkBg/40">
            ${DAYS_SHORT_ES.map((day, idx) => {
              const isWeekendHeader = idx === 5 || idx === 6; // Sáb o Dom
              return `
              <div class="py-2.5 text-center text-[11px] font-medium uppercase tracking-wider ${
                isWeekendHeader
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-neutral-500 dark:text-neutral-400'
              }">
                ${day}
              </div>
            `;
            }).join('')}
          </div>
          <!-- Cuadrícula 42 días (6 semanas) -->
          <div class="grid grid-cols-7 flex-1 divide-x divide-y divide-neutral-100 dark:divide-darkBorder" style="grid-template-rows:repeat(${rows},minmax(0,1fr))">
        `;

        for (let i = 0; i < rows*7; i++) {
          const cellDate = new Date(gridStart);
          cellDate.setDate(gridStart.getDate() + i);
          const dateStr = toDateStr(cellDate);
          const isCurrentMonth = cellDate.getMonth() === month;
          const isToday = isSameDay(cellDate, today);
          const dayOfWeek = cellDate.getDay();
          const isWeekend = dayOfWeek === 0 || dayOfWeek === 6; // Domingo (0) o Sábado (6)
          const dayEvents = getEventsForDate(dateStr).sort((a,b)=>Number(important(b))-Number(important(a)));
          const reds=dayEvents.filter(important).length;

          // Color y estilo del número del día
          let numberColorClass = '';
          if (isToday) {
            numberColorClass = isWeekend
              ? 'bg-red-600 text-white dark:bg-red-500 dark:text-white font-semibold'
              : 'bg-neutral-800 text-white dark:bg-neutral-200 dark:text-black font-semibold';
          } else if (isWeekend) {
            numberColorClass = 'text-red-600 dark:text-red-400 font-normal';
          } else {
            numberColorClass = 'text-[#737373] dark:text-[#999999] font-normal';
          }

          html += `
            <div data-date="${dateStr}"
              tabindex="0" class="day-cell ${dateStr===state.selectedAgendaDateStr?'chosen-date':''} ${hasDeadline(dayEvents) ? 'has-deadline' : ''} group min-h-[58px] sm:min-h-[124px] p-1 sm:p-2.5 flex flex-col cursor-pointer transition-colors hover:bg-neutral-50/90 dark:hover:bg-darkHover/60 ${!isCurrentMonth ? 'opacity-40' : ''} ${dateStr === state.selectedAgendaDateStr ? 'bg-neutral-100/80 dark:bg-darkHover/70' : ''}">
              
              <div class="flex flex-col items-center sm:flex-row sm:flex-wrap sm:justify-between mb-0.5 sm:mb-1.5">
                <span class="w-7 h-7 sm:w-9 sm:h-9 flex items-center justify-center rounded-full text-[1rem] sm:text-[1.4rem] leading-none tracking-tight ${numberColorClass}">
                  ${cellDate.getDate()}
                </span>
                <span class="amount"></span>
              </div>

              <div class="cell-events hidden sm:block space-y-1 overflow-y-auto max-h-[76px] pr-0.5" data-reds="${reds}" data-total="${dayEvents.length}">
                ${dayEvents.slice(0, Math.max(reds,fit?14:3)).map(ev => `
                  <div data-event-id="${ev.id}" style="--tone:${tone(evColor(ev))}"
                    class="event-chip month-chip ${deadlineClass(ev)} ${stateClass(ev)} pl-1.5 pr-3 py-0.5 rounded-md text-[11px] leading-tight truncate flex items-center gap-1.5 bg-neutral-100/90 dark:bg-darkBg border border-neutral-200/50 dark:border-darkBorder hover:border-neutral-400 dark:hover:border-neutral-600 transition"
                    title="${escapeAttr(ev.title)}">
                    <span class="w-2 h-2 rounded-full shrink-0" style="background-color: ${evColor(ev)}"></span>
                    <span class="truncate font-medium text-neutral-800 dark:text-neutral-200">
                      ${!ev.allDay && ev.startTime ? `<span class="text-neutral-400 dark:text-neutral-500 font-normal mr-0.5">${ev.startTime}</span>` : ''}${markHtml(ev)}${escapeHtml(ev.title)}
                    </span>
                    ${prioDot(ev, 'prio-sm')}
                  </div>
                `).join('')}
                ${!fit && dayEvents.length>Math.max(reds,3)?`<small>+${dayEvents.length-Math.max(reds,3)} más</small>`:''}
              </div>
              <div class="sm:hidden flex flex-wrap justify-center content-start gap-0.5 px-0.5">
                ${dayEvents.slice(0, 6).map(ev => `<span class="w-1.5 h-1.5 rounded-full" style="background-color: ${evColor(ev)}"></span>`).join('')}
              </div>
            </div>
          `;
        }

        html += `</div>`;
        calendarContainer.innerHTML = html;
        if (fit) fitMonthChips();
      }

      function fitMonthChips(){
        const boxes=Array.from(calendarContainer.querySelectorAll('.cell-events'),box=>({box,h:box.clientHeight}));
        for(const {box,h} of boxes){
          const n=+box.dataset.total,urgent=+box.dataset.reds;
          const lines=Math.max(1,Math.floor((h+1)/17));
          const total=Math.min(n,Math.max(urgent,lines),box.children.length);
          Array.from(box.children).forEach((chip,i)=>chip.hidden=i>=total);
          box.style.overflowY=urgent>lines?'auto':'hidden';
          const label=box.parentElement.querySelector('.amount');
          label.textContent=[urgent>lines?'● '+urgent:'',n>total?'+'+(n-total)+' más':''].filter(Boolean).join('  ');
          label.classList.toggle('urgent',urgent>lines);
        }
      }
      let fitTimer = 0;
      window.addEventListener('resize', () => {
        if (!['week','month','day'].includes(state.view)) return;
        clearTimeout(fitTimer);
        fitTimer = setTimeout(render,100);
      });

      // --- VISTA NOTAS: el diario del mes (nota y estrellas de cada día) ---
      function renderNotesView() {
        const y = state.currentDate.getFullYear(), m = state.currentDate.getMonth();
        const prefix = `${y}-${String(m + 1).padStart(2, '0')}-`;
        const rows = diary.filter(r => r.date.startsWith(prefix) && ((r.note || '').trim() || r.stars > 0))
          .sort((a, b) => a.date.localeCompare(b.date));
        const rated = rows.filter(r => r.stars > 0);
        const avg = rated.length ? (rated.reduce((t, r) => t + r.stars, 0) / rated.length).toFixed(1) : null;
        const days = new Date(y, m + 1, 0).getDate();
        const starsRow = (n) => `<span class="stars">` + [1, 2, 3, 4, 5].map(i => `<span class="star ${i <= n ? 'is-on' : ''}">★</span>`).join('') + '</span>';
        const cards = rows.map(r => {
          const d = parseDateStr(r.date);
          const wd = DAYS_SHORT_ES[(d.getDay() + 6) % 7];
          const weekend = d.getDay() === 0 || d.getDay() === 6;
          const note = (r.note || '').trim();
          return `<button type="button" data-note-date="${r.date}" class="note-card flex flex-col gap-2 p-4 rounded-xl bg-neutral-50 dark:bg-darkBg border border-neutral-200/80 dark:border-darkBorder hover:border-neutral-400 dark:hover:border-neutral-600 transition">
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-baseline gap-2">
                <span class="text-2xl leading-none tracking-tight ${weekend ? 'text-red-600 dark:text-red-400' : ''}">${d.getDate()}</span>
                <span class="text-[11px] uppercase tracking-wider ${weekend ? 'text-red-600 dark:text-red-400' : 'text-neutral-400 dark:text-neutral-500'}">${wd}</span>
              </div>
              ${starsRow(r.stars || 0)}
            </div>
            ${note ? `<p class="text-xs leading-relaxed whitespace-pre-wrap text-neutral-700 dark:text-neutral-300">${escapeHtml(note)}</p>` : `<p class="text-xs text-neutral-400 dark:text-neutral-500">Sin nota</p>`}
          </button>`;
        }).join('');
        calendarContainer.innerHTML = `
          <div class="px-5 py-3 border-b border-neutral-100 dark:border-darkBorder text-xs text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>${rows.length} de ${days} días con registro</span>
            ${avg ? `<span>Promedio <span class="font-medium text-neutral-800 dark:text-neutral-200">${avg}</span> <span style="color:#f59e0b">★</span></span>` : ''}
            <span class="ml-auto hidden sm:inline">Toca una nota para abrir ese día</span>
          </div>
          <div class="p-4 sm:p-5 overflow-y-auto">
            ${rows.length ? `<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">${cards}</div>`
              : `<p class="py-16 text-center text-sm text-neutral-400 dark:text-neutral-500">No hay notas ni estrellas en este mes.</p>`}
          </div>`;
      }
      calendarContainer.addEventListener('click', (e) => {
        const card = e.target.closest('[data-note-date]');
        if (!card) return;
        state.selectedAgendaDateStr = card.dataset.noteDate;
        state.currentDate = parseDateStr(card.dataset.noteDate);
        state.view = isDesktop() ? 'month' : 'day';
        localStorage.setItem(STORAGE_VIEW_KEY, state.view);
        render();
      });

      // --- VISTA SEMANAL ---
      function renderWeekView() {
        if (isDesktop()) return renderDetailedWeek(); // computador: solo columnas
        renderBriefWeek(); // móvil: lista reducida
      }

      function briefEventHtml(ev) {
        return `<div data-event-id="${ev.id}" style="--tone:${tone(evColor(ev))}" class="event-chip brief-ev ${deadlineClass(ev)} flex items-center gap-1.5 pl-1.5 pr-3 py-0.5 rounded-md text-xs min-w-0">
          <span class="w-2 h-2 rounded-full shrink-0" style="background-color:${evColor(ev)}"></span><span class="flex-1 truncate ${stateClass(ev)}">${markHtml(ev)}${escapeHtml(ev.title)}</span>${actsHtml(ev, 'event', 'acts-sm')}${prioDot(ev, 'prio-sm')}</div>`;
      }
      function weekDays() {
        const monday = getMondayOfWeek(state.currentDate);
        return [0, 1, 2, 3, 4, 5, 6].map(i => { const d = new Date(monday); d.setDate(monday.getDate() + i); return d; });
      }
      function dayHeadHtml(d, i) {
        const today = isSameDay(d, new Date());
        return `<span class="text-[11px] uppercase font-medium ${i > 4 ? 'text-red-600 dark:text-red-400' : 'text-neutral-500'}">${DAYS_SHORT_ES[i]}</span>
          <span class="w-8 h-8 flex items-center justify-center rounded-full text-lg leading-none ${today ? 'bg-red-600 text-white font-semibold' : ''}">${d.getDate()}</span>`;
      }
      function renderBriefWeek() {
        calendarContainer.innerHTML = `<div class="divide-y divide-neutral-100 dark:divide-darkBorder">` + weekDays().map((d, i) => {
          const list = getEventsForDate(toDateStr(d));
          return `<div data-date="${toDateStr(d)}" class="day-cell flex gap-3 p-2.5 cursor-pointer min-h-[64px]">
            <div class="w-10 shrink-0 flex flex-col items-center">${dayHeadHtml(d, i)}</div>
            <div class="flex-1 min-w-0 space-y-0.5">${list.map(briefEventHtml).join('') || '<p class="text-[11px] text-neutral-400 py-2">Sin eventos</p>'}</div>
          </div>`;
        }).join('') + '</div>';
      }
      function goToDay(dateStr) {
        state.currentDate = parseDateStr(dateStr);
        state.selectedAgendaDateStr = dateStr;
        state.view = isDesktop() ? 'month' : 'day';
        localStorage.setItem(STORAGE_VIEW_KEY, state.view);
        render();
      }

      function renderPlainYear() {
        const year = state.currentDate.getFullYear();
        const now = new Date();
        // Celular: 3 columnas × 4 filas, de enero a diciembre sin scroll. Pantallas grandes: como antes.
        let html = '<div class="grid grid-cols-3 gap-x-1.5 gap-y-2 p-1.5 md:gap-4 md:p-3 xl:grid-cols-4">';
        for (let m = 0; m < 12; m++) {
          const offset = (new Date(year, m, 1).getDay() + 6) % 7;
          const total = new Date(year, m + 1, 0).getDate();
          html += `<div class="min-w-0"><button type="button" data-year-month="${m}" class="text-[11px] md:text-sm font-semibold capitalize mb-0.5 md:mb-1 pl-0.5">${MONTHS_ES[m]}</button>
            <div class="grid grid-cols-7 text-center text-[8px] leading-[14px] md:text-[11px] md:leading-6">
              ${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<span class="text-neutral-400">${x}</span>`).join('')}
              ${'<span></span>'.repeat(offset)}`;
          for (let n = 1; n <= total; n++) {
            const d = new Date(year, m, n);
            html += `<button type="button" data-plain-day="${toDateStr(d)}" class="mx-auto w-[15px] h-[15px] text-[9px] leading-[15px] md:w-6 md:h-6 md:text-[11px] md:leading-6 rounded-full ${isSameDay(d, now) ? 'bg-red-600 text-white font-semibold' : ''}">${n}</button>`;
          }
          html += '</div></div>';
        }
        calendarContainer.innerHTML = html + '</div>';
      }

      const pages=new Map();
      function paginate(box,key,height){
        box.querySelector('.miniPager')?.remove();
        const cards=Array.from(box.children);
        for(const el of cards)el.hidden=false;
        const available=box.clientHeight-parseFloat(getComputedStyle(box).paddingTop)-parseFloat(getComputedStyle(box).paddingBottom);
        if(cards.length*height<=available+1)return;
        const size=Math.max(1,Math.floor((available-29)/height)),count=Math.ceil(cards.length/size);
        let current=Math.min(pages.get(key)||0,count-1);
        const nav=document.createElement('div');nav.className='miniPager';
        nav.innerHTML='<button type="button" data-page-step="-1" aria-label="Página anterior">‹</button><span></span><button type="button" data-page-step="1" aria-label="Página siguiente">›</button>';
        box.prepend(nav);
        function draw(){
          pages.set(key,current);
          cards.forEach((el,i)=>el.hidden=Math.floor(i/size)!==current);
          nav.firstElementChild.disabled=current===0;
          nav.lastElementChild.disabled=current===count-1;
          nav.querySelector('span').textContent=(current+1)+' / '+count;
        }
        nav.onclick=e=>{e.stopPropagation();const b=e.target.closest('button');if(b){current+=+b.dataset.pageStep;draw()}};
        draw();
      }
      function pageDay(){
        
        if(dayRemindersList.querySelector('[data-agenda-card]'))paginate(dayRemindersList,'rem'+state.selectedAgendaDateStr,41);
      }
      function renderDetailedWeek() {
        const monday = getMondayOfWeek(state.currentDate);
        const today = new Date();

        let html = `
          <div class="grid grid-cols-7 flex-1 divide-x divide-neutral-100 dark:divide-darkBorder">
        `;

        for (let i = 0; i < 7; i++) {
          const dayDate = new Date(monday);
          dayDate.setDate(monday.getDate() + i);
          const dateStr = toDateStr(dayDate);
          const isToday = isSameDay(dayDate, today);
          const isWeekend = i === 5 || i === 6; // Sábado (5) o Domingo (6)
          const dayEvents = getEventsForDate(dateStr);

          // Estilo del número grande en vista semanal
          let weekNumberClass = '';
          if (isToday) {
            weekNumberClass = isWeekend
              ? 'bg-red-600 text-white dark:bg-red-500 dark:text-white font-semibold'
              : 'bg-neutral-800 text-white dark:bg-neutral-200 dark:text-black font-semibold';
          } else if (isWeekend) {
            weekNumberClass = 'text-red-600 dark:text-red-400 font-normal';
          } else {
            weekNumberClass = 'text-[#737373] dark:text-[#999999] font-normal';
          }

          html += `
            <div data-date="${dateStr}"
              class="day-cell group flex flex-col min-w-0 break-words min-h-[480px] p-2 xl:p-3 cursor-pointer hover:bg-neutral-50/70 dark:hover:bg-darkHover/40 transition-colors ${dateStr === state.selectedAgendaDateStr ? 'bg-neutral-100/80 dark:bg-darkHover/70' : ''}">
              
              <!-- Encabezado del día -->
              <div class="flex items-center justify-between pb-3 mb-3 border-b border-neutral-100 dark:border-darkBorder">
                <div class="flex items-center gap-2.5">
                  <span class="text-xs font-medium uppercase tracking-wider ${
                    isWeekend
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }">
                    ${DAYS_SHORT_ES[i]}
                  </span>
                  <span class="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full text-[1.5rem] sm:text-[1.65rem] leading-none tracking-tight ${weekNumberClass}">
                    ${dayDate.getDate()}
                  </span>
                </div>
                
              </div>

              <div class="weekItems">
                ${dayEvents.length ? dayEvents.map(ev=>`
                  <div class="event-chip weekRow ${deadlineClass(ev)}" data-event-id="${escapeAttr(ev.id)}" style="--tone:${tone(evColor(ev))}" title="${escapeAttr(ev.title)}">
                    <span class="weekTitle ${stateClass(ev)}">${markHtml(ev)}${escapeHtml(ev.title)}</span>
                    <div><time>${ev.allDay?'Todo el día':escapeHtml(ev.startTime||'')}</time>${actsHtml(ev,'event','acts-sm')}</div>
                    ${prioDot(ev)}
                  </div>`).join('') : '<small>Sin eventos</small>'}
              </div>
            </div>
          `;
        }

        html += `</div>`;
        calendarContainer.innerHTML = html;
        for(const box of calendarContainer.querySelectorAll('.weekItems'))paginate(box,'week'+box.parentElement.dataset.date,46);
      }

      // La fecha se elige antes de que una actualización remota pueda sustituir la celda.
      calendarContainer.addEventListener('pointerdown',e=>{
        if(state.view!=='month'||e.pointerType!=='mouse'||e.button!==0)return;
        const cell=e.target.closest('.day-cell[data-date]');
        if(cell)openDayAgendaModal(cell.dataset.date);
      },true);
      // --- INTERACCIÓN CON CELDAS Y EVENTOS (Incluyendo Alt + Clic) ---
      calendarContainer.addEventListener('click', (e) => {
        const dayCell = e.target.closest('.day-cell');
        if (!dayCell || e.target.closest('[data-page-step],[data-act]')) return;
        if(state.view==='month'){
          if(state.selectedAgendaDateStr!==dayCell.dataset.date || !e.detail)openDayAgendaModal(dayCell.dataset.date);
          return;
        }

        const dateStr = dayCell.dataset.date;

        // Alt + Clic: agregar evento en ese día
        if (e.altKey && state.view !== 'month') {
          e.preventDefault();
          e.stopPropagation();
          openEventModal(null, dateStr);
          return;
        }

        // Si hizo clic normal directamente sobre una tarjeta de evento, editarlo
        const eventChip = e.target.closest('.event-chip');
        if (eventChip) {
          e.stopPropagation();
          const evId = eventChip.dataset.eventId;
          const ev = state.events.find(item => sameId(item.id,evId));
          if (ev) openEventModal(ev);
          return;
        }

        // Mes: cambia el panel lateral. Semana: abre la vista de día
        if (state.view === 'week') goToDay(dateStr);
        else openDayAgendaModal(dateStr);
      });

      // --- MODAL DE AGENDA DEL DÍA (ALT + CLIC) ---
      // El panel derecho está siempre visible: solo cambia el día seleccionado
      function openDayAgendaModal(dateStr) {
        state.selectedAgendaDateStr = dateStr;
        const clicked=parseDateStr(dateStr);
        if(clicked.getFullYear()===state.currentDate.getFullYear() && clicked.getMonth()===state.currentDate.getMonth())state.currentDate=clicked;
        for(const cell of calendarContainer.querySelectorAll('.day-cell')){
          const chosen=cell.dataset.date===dateStr;
          cell.classList.toggle('bg-neutral-100/80',chosen);
          cell.classList.toggle('dark:bg-darkHover/70',chosen);
          cell.classList.toggle('chosen-date',chosen);
        }
        updateDayPanel();
        dayAgendaList.scrollTop=dayRemindersList.scrollTop=0;
        dismissPreview();
      }

      function closeDayAgendaModal() { /* el panel no se cierra */ }

      // --- NOTA DEL DÍA Y ESTRELLAS (un registro por fecha) ---
      const STORAGE_DIARY_KEY = 'minimal_calendar_diary_v1';
      let diary = [];

      let diarySource, diaryIndex;
      function diaryOf(date) {
        if (diarySource !== diary) {
          diaryIndex = new Map();
          for (const entry of diary) if (!diaryIndex.has(entry.date)) diaryIndex.set(entry.date,entry);
          diarySource = diary;
        }
        return diaryIndex.get(date) || { note: '', stars: 0 };
      }
      function writeDiary(date, change) {
        const old = diaryOf(date);
        const rec = { id: date, date, note: old.note, stars: old.stars, ...(old.fin ? { fin: old.fin } : {}), ...change, at: new Date().toISOString() };
        diary = diary.filter(r => r.date !== date).concat(rec);
        try { storeBlocks('diary',diary); notifySync('diary'); } catch (e) { showToast('Error al guardar la nota'); }
      }
      // --- FINANZAS DEL DÍA: una línea por movimiento, "-10 coca" (gasto) o "+500 venta" (ingreso) ---
      function parseFin(text) {
        const out = { gain: 0, spent: 0, items: [] };
        String(text || '').split('\n').forEach(line => {
          const m = line.match(/^\s*([+\-−–])\s*\$?\s*(\d+(?:[.,]\d+)?)\s*(.*)$/);
          if (!m) return;
          const amount = parseFloat(m[2].replace(',', '.'));
          if (!isFinite(amount)) return;
          const income = m[1] === '+';
          if (income) out.gain += amount; else out.spent += amount;
          out.items.push({ type: income ? 'ingreso' : 'gasto', amount, concept: m[3].trim() });
        });
        return out;
      }
      const fmtMoney = (n) => (Math.round(n * 100) / 100).toLocaleString('es-MX', { maximumFractionDigits: 2 });
      function finHtml(date) {
        const f = parseFin(diaryOf(date).fin);
        if (!f.items.length) return '';
        return `<span class="fin-pos">+${fmtMoney(f.gain)}</span><span class="fin-sep">/</span><span class="fin-neg">-${fmtMoney(f.spent)}</span>`;
      }
      const finCellHtml = finHtml;
      function starsHtml(date, cls) {
        const n = diaryOf(date).stars;
        // en la cuadrícula del mes son solo de vista: se editan desde la nota del día
        if (cls.includes('stars-cell')) {
          return `<span class="stars ${cls}" aria-label="${n} de 5 estrellas">` + [1, 2, 3, 4, 5].map(i =>
            `<span class="star ${i <= n ? 'is-on' : ''}" aria-hidden="true">★</span>`).join('') + '</span>';
        }
        return `<span class="stars ${cls}">` + [1, 2, 3, 4, 5].map(i =>
          `<button type="button" class="star ${i <= n ? 'is-on' : ''}" data-star="${i}" data-star-date="${date}" aria-label="${i} de 5" aria-pressed="${i <= n}">★</button>`).join('') + '</span>';
      }
      const dayNoteInput = document.getElementById('dayNoteInput');
      dayNoteInput.addEventListener('input', () => writeDiary(dayNoteInput.dataset.date, { note: dayNoteInput.value }));
      const dayFinInput = document.getElementById('dayFinInput');
      dayFinInput.addEventListener('input', () => {
        const date = dayFinInput.dataset.date;
        writeDiary(date, { fin: dayFinInput.value });
        document.getElementById('dayFinBalance').innerHTML = finHtml(date);
        const cell = document.querySelector(`[data-fin-cell="${date}"]`);
        if (cell) cell.innerHTML = finHtml(date);
      });
      // Tocar la misma estrella otra vez las borra
      document.addEventListener('click', (e) => {
        const b = e.target.closest('[data-star]');
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        const date = b.dataset.starDate, n = Number(b.dataset.star);
        writeDiary(date, { stars: diaryOf(date).stars === n ? 0 : n });
        render();
      }, true);

      function updateDayPanel() {
        if (!state.selectedAgendaDateStr) state.selectedAgendaDateStr = toDateStr(new Date());
        dayAgendaTitle.textContent = formatLongDateEs(state.selectedAgendaDateStr);
        renderDayAgendaList();
        const date = state.selectedAgendaDateStr;
        if(state.view!=='day')return;
        // no pisar lo que se está escribiendo
        if (dayNoteInput.dataset.date !== date || document.activeElement !== dayNoteInput) {
          dayNoteInput.dataset.date = date;
          dayNoteInput.value = diaryOf(date).note;
        }
        document.getElementById('dayStars').innerHTML = starsHtml(date, 'stars-lg');

        if (dayFinInput.dataset.date !== date || document.activeElement !== dayFinInput) {
          dayFinInput.dataset.date = date;
          dayFinInput.value = diaryOf(date).fin || '';
        }
        document.getElementById('dayFinBalance').innerHTML = finHtml(date);
      }

      function agendaCardHtml(ev) {
        return `
          <div data-agenda-card="${ev.id}" style="--tone:${tone(evColor(ev))}" title="${escapeAttr([ev.title,ev.notes].filter(Boolean).join(String.fromCharCode(10)))}" class="agendaRow select-none p-3.5 rounded-xl bg-neutral-50 dark:bg-darkBg border border-neutral-200/80 dark:border-darkBorder transition-opacity ${ev.done || ev.missed ? 'opacity-60' : ''}">
            ${prioDot(ev)}
            <div class="flex items-start gap-3 min-w-0">
              <span class="w-3 h-3 rounded-full mt-1 shrink-0" style="background-color: ${evColor(ev)}"></span>
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-xs font-semibold text-neutral-900 dark:text-white ${ev.done ? 'line-through' : ''}">${markHtml(ev)}${escapeHtml(ev.title)}</span>
                  <span class="text-[11px] font-mono px-1.5 py-0.5 rounded bg-neutral-200/70 dark:bg-darkCard text-neutral-600 dark:text-neutral-400">
                    ${ev.allDay ? 'Todo el día' : `${ev.startTime || '--:--'}${ev.endTime ? ' - ' + ev.endTime : ''}`}
                  </span>
                </div>
                ${ev.notes ? `<p class="text-xs text-neutral-500 dark:text-neutral-400 mt-1.5 whitespace-pre-line">${escapeHtml(ev.notes)}</p>` : ''}
              </div>
            </div>

            <div class="mt-2 flex items-center justify-between gap-2">
              ${actsHtml(ev, 'event')}
              <div class="flex items-center gap-0.5">
              <button type="button" data-agenda-edit="${ev.id}" title="Editar" class="p-2 sm:p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200/60 dark:hover:text-white dark:hover:bg-darkHover transition">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
              </button>
              <button type="button" data-agenda-delete="${ev.id}" title="Eliminar" class="p-2 sm:p-1.5 rounded-lg text-neutral-500 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/30 transition">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
              </button>
              </div>
            </div>
          </div>
        `;
      }

      // Recordatorio: fila compacta (título, hora y botones pequeños)
      function reminderCardHtml(ev) {
        return `
          <div data-agenda-card="${ev.id}" style="--tone:${tone(evColor(ev))}" class="select-none relative flex items-center gap-2 pl-2.5 pr-1 py-1.5 rounded-lg bg-white dark:bg-darkCard border border-neutral-200/80 dark:border-darkBorder transition-opacity ${isDeadline(ev) && !ev.done ? 'ring-1 ring-red-300 dark:ring-red-900' : ''} ${ev.done || ev.missed ? 'opacity-60' : ''}" ${ev.notes ? `title="${escapeAttr(ev.notes)}"` : ''}>
            <span class="w-2 h-2 rounded-full shrink-0" style="background-color: ${evColor(ev)}"></span>
            <div class="min-w-0 flex-1">
              <p class="text-[11px] leading-snug font-medium truncate ${ev.done ? 'line-through text-neutral-400' : 'text-neutral-800 dark:text-neutral-200'}">${markHtml(ev)}${escapeHtml(ev.title)}</p>
              <p class="text-[10px] font-mono text-neutral-400 dark:text-neutral-500">${ev.allDay ? 'Todo el día' : `${ev.startTime || '--:--'}${ev.endTime ? ' - ' + ev.endTime : ''}`}</p>
            </div>
            ${actsHtml(ev, 'event', 'acts-sm')}
            <button type="button" data-agenda-edit="${ev.id}" title="Editar" class="p-1 rounded-md text-neutral-400 hover:text-neutral-900 hover:bg-neutral-200/60 dark:hover:text-white dark:hover:bg-darkHover transition">
              <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
            </button>
            <button type="button" data-agenda-delete="${ev.id}" title="Eliminar" class="p-1 rounded-md text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/30 transition">
              <svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          </div>
        `;
      }

      function renderDayAgendaList() {
        if (!state.selectedAgendaDateStr) return;
        const events = getEventsForDate(state.selectedAgendaDateStr);
        const todo = events.filter(ev => !isReminder(ev));
        const rems = events.filter(isReminder);
        dayAgendaList.classList.remove('two-col');
        const remBox = document.getElementById('dayRemindersBox');
        document.getElementById('dayTasksCount').textContent = todo.length ? `${todo.filter(ev => ev.done).length}/${todo.length}` : '';
        document.getElementById('dayRemCount').textContent = rems.length ? String(rems.length) : '';
        remBox.classList.toggle('hidden', !rems.length && state.view!=='day');
        dayRemindersList.innerHTML = rems.map(reminderCardHtml).join('')||'<p class="text-xs text-neutral-400">Sin recordatorios</p>';

        if (events.length === 0) {
          dayAgendaList.innerHTML = `
            <div class="py-10 text-center">
              <p class="text-sm text-neutral-400 dark:text-neutral-500">No hay actividades agendadas para este día.</p>
              <button type="button" id="emptyAgendaAddBtn" class="mt-3 px-3.5 py-1.5 rounded-lg border border-neutral-200 dark:border-darkBorder text-xs font-medium hover:bg-neutral-100 dark:hover:bg-darkHover transition">
                + Agendar primer evento
              </button>
            </div>
          `;
          const emptyBtn = document.getElementById('emptyAgendaAddBtn');
          if (emptyBtn) {
            emptyBtn.addEventListener('click', () => {
              const targetDate = state.selectedAgendaDateStr;
              closeDayAgendaModal();
              openEventModal(null, targetDate);
            });
          }
          return;
        }
        if (todo.length === 0) {
          dayAgendaList.innerHTML = `<p class="py-6 text-center text-sm text-neutral-400 dark:text-neutral-500">Nada por hacer este día.</p>`;
          return;
        }
        dayAgendaList.innerHTML = todo.map(agendaCardHtml).join('');
        dayAgendaList.classList.toggle('two-col', todo.length > 7);
      }

      // Acciones dentro del modal de agenda del día
      const onAgendaClick = (e) => {
        const editBtn = e.target.closest('[data-agenda-edit]');
        if (editBtn) {
          const ev = state.events.find(item => sameId(item.id,editBtn.dataset.agendaEdit));
          if (ev) {
            closeDayAgendaModal();
            openEventModal(ev);
          }
          return;
        }

        const delBtn = e.target.closest('[data-agenda-delete]');
        if (delBtn) {
          const id = delBtn.dataset.agendaDelete;
          state.events = state.events.filter(item => !sameId(item.id,id));
          saveEvents();
          renderDayAgendaList();
          render();
          showToast('Evento eliminado');
        }
      };
      dayAgendaList.addEventListener('click', onAgendaClick);
      dayRemindersList.addEventListener('click', onAgendaClick);

      dayAgendaAddBtn.addEventListener('click', () => {
        const targetDate = state.selectedAgendaDateStr;
        closeDayAgendaModal();
        openEventModal(null, targetDate);
      });


      // --- MODAL CREAR / EDITAR EVENTO ---
      function openEventModal(eventObj = null, defaultDateStr = null) {
        if (eventObj) {
          eventModalTitle.textContent = 'Editar evento';
          eventIdInput.value = eventObj.id;
          eventTitleInput.value = eventObj.title;
          eventDateInput.value = eventObj.date;
          eventAllDayInput.checked = !!eventObj.allDay;
          eventStartInput.value = eventObj.startTime || '09:00';
          eventEndInput.value = eventObj.endTime || '10:00';
          setHexColor(eventObj.color || '#2563EB');
          eventNotesInput.value = eventObj.notes || '';
          document.getElementById('eventPrioInput').value = eventObj.priority || '';
          deleteEventBtn.classList.remove('hidden');
        } else {
          eventModalTitle.textContent = 'Nuevo evento';
          eventIdInput.value = '';
          eventTitleInput.value = '';
          eventDateInput.value = defaultDateStr || toDateStr(state.currentDate);
          eventAllDayInput.checked = false;
          eventStartInput.value = '09:00';
          eventEndInput.value = '10:00';
          setHexColor(filterCat() && (state.filter.length === 1 || !passesFilter('der')) ? CATS[filterCat()].color : '#2563EB');
          eventNotesInput.value = '';
          document.getElementById('eventPrioInput').value = '';
          deleteEventBtn.classList.add('hidden');
        }

        toggleTimeFields();
        eventModal.classList.remove('hidden');
        setTimeout(() => eventTitleInput.focus(), 50);
      }

      function closeEventModal() {
        eventModal.classList.add('hidden');
      }

      function toggleTimeFields() {
        if (eventAllDayInput.checked) {
          timeFieldsWrapper.classList.add('opacity-40', 'pointer-events-none');
        } else {
          timeFieldsWrapper.classList.remove('opacity-40', 'pointer-events-none');
        }
      }

      // Sincronización de color HEX
      function setHexColor(hex) {
        const valid = normalizeHex(hex) || '#2563EB';
        eventColorPicker.value = valid;
        eventHexInput.value = valid;
        updateCatHint();
      }
      function updateCatHint() {
        const hint = document.getElementById('eventCatHint');
        if (!hint) return;
        const k = categoryOf({ color: eventHexInput.value });
        hint.textContent = k ? 'Categoría: ' + CATS[k].label : 'Sin categoría (color libre)';
      }

      eventColorPicker.addEventListener('input', (e) => {
        eventHexInput.value = e.target.value.toUpperCase();
        updateCatHint();
      });

      eventHexInput.addEventListener('input', (e) => {
        const valid = normalizeHex(e.target.value);
        if (valid) {
          eventColorPicker.value = valid;
        }
        updateCatHint();
      });

      eventHexInput.addEventListener('blur', (e) => {
        const valid = normalizeHex(e.target.value);
        setHexColor(valid || eventColorPicker.value);
      });

      document.getElementById('colorSwatches').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-hex]');
        if (btn) setHexColor(btn.dataset.hex);
      });

      eventAllDayInput.addEventListener('change', toggleTimeFields);

      // Guardar evento
      eventForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = eventTitleInput.value.trim();
        if (!title) return;

        const validHex = normalizeHex(eventHexInput.value) || eventColorPicker.value || '#2563EB';
        const id = eventIdInput.value;

        const payload = {
          ...(state.events.find(i => sameId(i.id,id)) || {}),
          id: state.events.find(i=>sameId(i.id,id))?.id ?? (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
          title,
          date: eventDateInput.value,
          allDay: eventAllDayInput.checked,
          startTime: eventAllDayInput.checked ? '' : eventStartInput.value,
          endTime: eventAllDayInput.checked ? '' : eventEndInput.value,
          color: validHex,
          notes: eventNotesInput.value.trim(),
          done: id ? !!(state.events.find(i => sameId(i.id,id)) || {}).done : false,
          priority: document.getElementById('eventPrioInput').value
        };
        if (!payload.priority) delete payload.priority;

        if (id) {
          const idx = state.events.findIndex(item => sameId(item.id,id));
          if (idx !== -1) state.events[idx] = payload;
          showToast('Evento actualizado');
        } else {
          state.events.push(payload);
          showToast('Evento guardado');
        }

        saveEvents();
        closeEventModal();
        render();
      });

      // Eliminar evento desde modal de edición
      deleteEventBtn.addEventListener('click', () => {
        const id = eventIdInput.value;
        if (!id) return;
        state.events = state.events.filter(item => !sameId(item.id,id));
        saveEvents();
        closeEventModal();
        render();
        showToast('Evento eliminado');
      });

      closeEventModalBtn.addEventListener('click', closeEventModal);
      cancelEventBtn.addEventListener('click', closeEventModal);

      // --- EXPORTAR E IMPORTAR DATOS ---
      dataMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dataDropdown.classList.toggle('hidden');
      });

      document.addEventListener('click', (e) => {
        if (!document.getElementById('dataMenuWrapper').contains(e.target)) {
          dataDropdown.classList.add('hidden');
        }
      });

      function triggerDownload(content, filename, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }

      function buildBackup() {
        return {
          app: 'Calendario Minimalista',
          exportedAt: new Date().toISOString(),
          events:readAll('events'),yearRatings:ratings(),
          tasks,
          goals,
          lists,
          cats: customCats,
          log:readAll('log'),
          diary:readAll('diary'),
          catKinds
        };
      }

      // --- RESPALDO AUTOMÁTICO: una descarga JSON los domingos desde las 8 p.m. (con la app abierta, o al abrirla después de esa hora) ---
      const AUTO_ON_KEY = 'cal_autobackup_on', AUTO_LAST_KEY = 'cal_autobackup_last';
      const autoBackupOn = () => { try { return localStorage.getItem(AUTO_ON_KEY) !== '0'; } catch (e) { return true; } };
      function updateAutoBackupLabel() {
        const el = document.getElementById('autoBackupState');
        if (el) el.textContent = autoBackupOn() ? 'Activado' : 'Apagado';
      }
      function runAutoBackup() {
        if (!autoBackupOn()) return;
        const now = new Date();
        if (now.getDay() !== 0 || now.getHours() < 20) return; // solo domingos, desde las 8 p.m.
        const today = toDateStr(now);
        let last = '';
        try { last = localStorage.getItem(AUTO_LAST_KEY) || ''; } catch (e) { return; }
        if (last === today) return;
        if (!monthsOf('events').length && !tasks.length && !monthsOf('diary').length && !Object.keys(goals).length) return; // nada que respaldar todavía
        try {
          triggerDownload(JSON.stringify(buildBackup(), null, 2), `calendario-respaldo-auto-${today}.json`, 'application/json');
          localStorage.setItem(AUTO_LAST_KEY, today);
          showToast('Respaldo automático descargado');
        } catch (e) { /* si el navegador lo bloquea, se reintenta en el siguiente aviso */ }
      }
      document.getElementById('autoBackupBtn').addEventListener('click', () => {
        try { localStorage.setItem(AUTO_ON_KEY, autoBackupOn() ? '0' : '1'); } catch (e) { /* sin almacenamiento */ }
        updateAutoBackupLabel();
        dataDropdown.classList.add('hidden');
        showToast(autoBackupOn() ? 'Respaldo automático activado' : 'Respaldo automático apagado');
        if (autoBackupOn()) runAutoBackup();
      });
      updateAutoBackupLabel();
      setInterval(runAutoBackup, 60 * 1000);

      exportJsonBtn.addEventListener('click', () => {
        const exportData = buildBackup();
        const filename = `calendario-respaldo-${toDateStr(new Date())}.json`;
        triggerDownload(JSON.stringify(exportData, null, 2), filename, 'application/json');
        dataDropdown.classList.add('hidden');
        showToast('Respaldo JSON descargado');
      });

      // Solo lo que abarca la vista actual (y respeta las categorías elegidas)
      function buildViewExport() {
        const v = state.view, d = state.currentDate, y = d.getFullYear(), pad = (n) => String(n).padStart(2, '0');
        const month = `${y}-${pad(d.getMonth() + 1)}`;
        const out = { app: 'Calendario Minimalista', partial: true, view: v, exportedAt: new Date().toISOString(), events: [], cats: customCats, catKinds };
        let from = '', to = '', name = v;
        if (v === 'day') { from = to = toDateStr(d); name = `dia-${from}`; }
        if (v === 'week') {
          const a = getMondayOfWeek(d), b = new Date(a);
          b.setDate(a.getDate() + 6);
          from = toDateStr(a); to = toDateStr(b); name = `semana-${from}`;
        }
        if (v === 'month' || v === 'notes') { from = `${month}-01`; to = `${month}-31`; name = `${v === 'month' ? 'mes' : 'notas'}-${month}`; }
        if (v === 'year') { from = `${y}-01-01`; to = `${y}-12-31`; name = `anio-${y}`; }
        const inRange = (x) => from && x.date >= from && x.date <= to;
        const pickGoals = (keep) => {
          const res = {};
          Object.keys(goals).forEach(k => { const l = (goals[k] || []).filter(g => keep(k, g)); if (l.length) res[k] = l; });
          return res;
        };
        const planIds = (a, b) => new Set(planItems().filter(it => it.stop > a && it.start < b).map(it => `${it.key}|${it.x.id}`));

        // Qué muestra cada vista: eventos, diario y/o metas
        const gantt = v === 'year' && state.yearMode === 2;
        const yearGoals = gantt;
        if (['day', 'week', 'month'].includes(v) || (v === 'year' && !yearGoals)) {
          const ms = v==='year'?Array.from({length:12},(_,i)=>y+'-'+pad(i+1)):active.events;
          out.events = readMany('events',ms).filter(x=>inRange(x)&&(!state.filter||passesFilter(categoryOf(x))));
          out.log = readMany('log',ms).filter(inRange);
        }
        if (['day', 'week', 'month', 'notes'].includes(v)) out.diary = diary.filter(inRange);
        if (v === 'month') out.goals = pickGoals((k, g) => k === month && passesFilter(goalCat(g)));
        if (yearGoals) {
          const ids = gantt ? planIds(y * 12, y * 12 + 12) : new Set();
          out.goals = pickGoals((k, g) => passesFilter(goalCat(g)) && (gantt ? ids.has(`${k}|${g.id}`) : k.startsWith(`${y}-`) && !k.endsWith('-00')));
        }
        if (v === 'plan') {
          const last = state.planStart + (state.planMode ? 9 : 4);
          out.yearRatings=Object.fromEntries(Object.entries(ratings()).filter(([y])=>+y>=state.planStart&&+y<=last));
          const ids = planIds(state.planStart * 12, (last + 1) * 12);
          out.goals = pickGoals((k, g) => ids.has(`${k}|${g.id}`));
          name = `${state.planMode ? 'decada' : 'lustro'}-${state.planStart}-${last}`;
        }
        if (v === 'tasks') {
          out.tasks = visibleTasks();
          const keys = chosenListKeys();
          out.lists = lists.filter(l => keys.includes(l.key));
          name = 'tareas';
        }
        return { data: out, name };
      }
      function exportCurrentView() {
        const { data, name } = buildViewExport();
        triggerDownload(JSON.stringify(data, null, 2), `calendario-${name}.json`, 'application/json');
        dataDropdown.classList.add('hidden');
        showToast('Vista actual descargada');
      }
      document.getElementById('exportViewBtn').addEventListener('click', exportCurrentView);

      exportCsvBtn.addEventListener('click', () => {
        const headers = ['ID', 'Fecha', 'Todo el dia', 'Hecho', 'No hecho', 'Veces pasado', 'Fecha original', 'Hora Inicio', 'Hora Fin', 'Titulo', 'Color HEX', 'Notas'];
        const rows = readAll('events').map(ev => [
          ev.id,
          ev.date,
          ev.allDay ? 'Sí' : 'No',
          ev.done ? 'Sí' : 'No',
          ev.missed ? 'Sí' : 'No',
          ev.moves || 0,
          ev.origDate || '',
          ev.startTime || '',
          ev.endTime || '',
          `"${(ev.title || '').replace(/"/g, '""')}"`,
          ev.color || '',
          `"${(ev.notes || '').replace(/"/g, '""')}"`
        ].join(','));

        const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
        const filename = `calendario-eventos-${toDateStr(new Date())}.csv`;
        triggerDownload(csvContent, filename, 'text/csv;charset=utf-8;');
        dataDropdown.classList.add('hidden');
        showToast('Archivo CSV descargado');
      });

      importJsonInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
          try {
            const parsed = JSON.parse(event.target.result);
            const importedEvents = Array.isArray(parsed) ? parsed : parsed.events;

            if (!Array.isArray(importedEvents)) {
              throw new Error('Formato inválido');
            }

            // Validar y fusionar evitando duplicados por ID
            for(const [year,n] of Object.entries(parsed.yearRatings||{}))if(/^\d{4}$/.test(year)&&Number.isInteger(n)&&n>0&&n<=5)localStorage.setItem('cal_load_'+year,n);
            if(!importedEvents.length && parsed.yearRatings && !parsed.goals && !parsed.tasks && !parsed.diary && !parsed.log && !parsed.cats && !parsed.lists && !parsed.catKinds){
              render();showToast('Estrellas de carga importadas');return;
            }
            selectBlocks('events',monthsOf('events'));
            const existingMap = new Map(state.events.map(ev => [ev.id, ev]));
            let addedCount = 0;

            importedEvents.forEach(item => {
              if (item && item.title && item.date) {
                const id = item.id || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
                existingMap.set(id, {
                  id,
                  title: String(item.title),
                  date: String(item.date),
                  allDay: Boolean(item.allDay),
                  done: Boolean(item.done),
                  startTime: item.startTime || '',
                  endTime: item.endTime || '',
                  color: normalizeHex(item.color || '') || '#2563EB',
                  notes: item.notes ? String(item.notes) : '',
                  ...(item.missed ? { missed: true } : {}),
                  ...(['high', 'mid', 'low'].includes(item.priority) ? { priority: item.priority } : {}),
                  ...(item.moves ? { moves: Number(item.moves) || 0 } : {}),
                  ...(item.origDate ? { origDate: String(item.origDate) } : {})
                });
                addedCount++;
              }
            });

            state.events = Array.from(existingMap.values());
            let tasksAdded = 0, goalsAdded = 0;
            if (parsed && !Array.isArray(parsed)) {
              if (Array.isArray(parsed.tasks)) {
                const tm = new Map(tasks.map(t => [t.id, t]));
                parsed.tasks.forEach(t => { if (t && t.id && t.title) tm.set(t.id, t); });
                tasks = Array.from(tm.values());
                tasksAdded = parsed.tasks.filter(t => t && t.id && t.title).length;
                saveTasks();
              }
              if (Array.isArray(parsed.lists) && parsed.lists.length >= 1) {
                lists = parsed.partial ? lists.concat(parsed.lists.filter(n => !lists.some(l => l.key === n.key))) : parsed.lists;
                saveLists();
              }
              if (Array.isArray(parsed.diary)) {
                selectBlocks('diary',monthsOf('diary'));
                diary = mergeLog(diary, parsed.diary);
                storeBlocks('diary',diary);
                notifySync('diary');
              }
              if (Array.isArray(parsed.log)) {
                selectBlocks('log',monthsOf('log'));
                log = mergeLog(log, parsed.log);
                saveLog();
              }
              if (Array.isArray(parsed.cats)) {
                const cm = new Map(customCats.map(c => [c.key, c]));
                parsed.cats.forEach(c => { if (c && c.key && c.label && normalizeHex(String(c.color || ''))) cm.set(c.key, { key: String(c.key), label: String(c.label), color: normalizeHex(String(c.color)) }); });
                customCats = Array.from(cm.values());
                saveCats();
              }
              if (parsed.catKinds && typeof parsed.catKinds === 'object' && !Array.isArray(parsed.catKinds)) {
                Object.keys(parsed.catKinds).forEach(k => { if (parsed.catKinds[k] === 'task' || parsed.catKinds[k] === 'rem') catKinds[k] = parsed.catKinds[k]; });
                saveKinds();
              }
              if (parsed.goals && typeof parsed.goals === 'object') {
                if (parsed.partial) {
                  Object.keys(parsed.goals).forEach(k => {
                    const byId = new Map((goals[k] || []).map(g => [g.id, g]));
                    (parsed.goals[k] || []).forEach(g => byId.set(g.id, g));
                    goals[k] = Array.from(byId.values());
                  });
                } else goals = Object.assign({}, goals, parsed.goals);
                goalsAdded = Object.values(parsed.goals).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
                saveGoals();
              }
            }
            // Tareas con "listName": se colocan en la lista con ese nombre (se crea si no existe)
            const plain = x => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
            let movedByName = false;
            tasks.forEach(t => {
              if (!t.listName) return;
              const want = plain(t.listName);
              let l = lists.find(x => plain(x.label) === want) || lists.find(x => plain(x.label).split(' ')[0] === want.split(' ')[0]);
              if (!l) { l = { key: 'l' + Date.now().toString(36) + lists.length, label: String(t.listName).slice(0, 40) }; lists.push(l); saveLists(); }
              t.status = l.key;
              delete t.listName;
              movedByName = true;
            });
            if (movedByName) saveTasks();
            saveEvents();
            active.events=active.diary=active.log=null;render();
            const parts = [];
            if (addedCount) parts.push(`${addedCount} ${addedCount === 1 ? 'evento' : 'eventos'}`);
            if (tasksAdded) parts.push(`${tasksAdded} ${tasksAdded === 1 ? 'tarea' : 'tareas'}`);
            if (goalsAdded) parts.push(`${goalsAdded} ${goalsAdded === 1 ? 'meta' : 'metas'}`);
            showToast(parts.length ? `Importado: ${parts.join(', ')}` : 'El archivo no tenía nada para importar');
          } catch (err) {
            showToast(err.name==='QuotaExceededError'?'Sin espacio. Conserva el respaldo.':'No se completó la importación');
          } finally {
            selectPeriod();
            importJsonInput.value = '';
            dataDropdown.classList.add('hidden');
          }
        };
        reader.readAsText(file);
      });

      // --- NAVEGACIÓN Y CONTROLES GENERALES ---
      prevBtn.addEventListener('click', () => {
        if (state.view === 'plan') {
          state.planStart -= 1;
        } else if (state.view === 'year') {
          state.currentDate.setFullYear(state.currentDate.getFullYear() - 1);
        } else if (state.view === 'month' || state.view === 'notes') {
          state.currentDate.setDate(1);state.currentDate.setMonth(state.currentDate.getMonth() - 1);
        } else {
          state.currentDate.setDate(state.currentDate.getDate() - (state.view === 'day' ? 1 : 7));
        }
        render();
      });

      nextBtn.addEventListener('click', () => {
        if (state.view === 'plan') {
          state.planStart += 1;
        } else if (state.view === 'year') {
          state.currentDate.setFullYear(state.currentDate.getFullYear() + 1);
        } else if (state.view === 'month' || state.view === 'notes') {
          state.currentDate.setDate(1);state.currentDate.setMonth(state.currentDate.getMonth() + 1);
        } else {
          state.currentDate.setDate(state.currentDate.getDate() + (state.view === 'day' ? 1 : 7));
        }
        render();
      });

      todayBtn.addEventListener('click', () => {
        state.currentDate = new Date();
        state.planStart = new Date().getFullYear();
        state.selectedAgendaDateStr = toDateStr(new Date());
        render();
      });

      let lastCycle = 0;
      document.querySelectorAll('[data-view]').forEach(btn => {
        btn.addEventListener('click', () => {
          const v = btn.dataset.view;
          if (v !== state.view) {
            if ((v === 'day' || v === 'week') && state.view==='month') state.currentDate = parseDateStr(state.selectedAgendaDateStr || toDateStr(new Date()));
            state.view = v;
            localStorage.setItem(STORAGE_VIEW_KEY, v);
          } else if (Date.now() - lastCycle > 450) {
            // tocar otra vez la vista activa (o doble clic) alterna sus presentaciones
            lastCycle = Date.now();
            if (v === 'week') return;
            if (v === 'plan') { state.planMode = 1 - state.planMode; localStorage.setItem('cal_plan_mode', state.planMode); }
            if (v === 'year') { state.yearMode = state.yearMode === 2 ? 1 : 2; localStorage.setItem('cal_year_mode', state.yearMode); }
          }
          render();
        });
      });

      newEventBtn.addEventListener('click', () => {
        if (isGantt()) openPlan();
        else if (state.view === 'tasks') openTaskModal(null);
        else openEventModal(null, state.selectedAgendaDateStr || toDateStr(new Date()));
      });
      themeToggleBtn.addEventListener('click', toggleTheme);

      // Cerrar modales con Escape o clic fuera
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          closeEventModal();
          closeDayAgendaModal();
          dataDropdown.classList.add('hidden');
        }
      });

      eventModal.addEventListener('click', (e) => {
        if (e.target === eventModal) closeEventModal();
      });


      // =========================================================
      // TAREAS (kanban) Y METAS MENSUALES
      // =========================================================
      const STORAGE_TASKS_KEY = 'minimal_calendar_tasks_v1';
      const STORAGE_GOALS_KEY = 'minimal_calendar_goals_v1';
      const STORAGE_LISTS_KEY = 'minimal_calendar_lists_v1';
      const DEFAULT_LISTS = [
        { key: 'todo', label: 'Por hacer' },
        { key: 'doing', label: 'En curso' },
        { key: 'done', label: 'Hecho' }
      ];
      let lists = DEFAULT_LISTS.slice(0, 2).map(l => ({ ...l }));
      let activeList = localStorage.getItem('cal_active_list') || '';
      let tasks = [];
      let goals = {}; // { 'YYYY-MM': [{ id, text, done }] }
      const STORAGE_LOG_KEY = 'minimal_calendar_log_v1';
      let log = []; // seguimiento: [{ id, item, kind, title, date, status, to, at }]

      function newId() { return crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()); }
      const softPalette = {'#84CC16':'#32bb98','#8B5CF6':'#ac70fa','#2563EB':'#559cff','#A16207':'#ff9b50','#6366F1':'#d862ad','#64748B':'#7395ad','#92400E':'#f26c7a','#D4D4D4':'#32b4cc'};
      function tone(color) {
        const c=String(color).toUpperCase();
        return softPalette[c] || (/^#[0-9A-F]{6}$/.test(c) ? c : '#9991c9');
      }
      function evColor(ev) { return ev.done ? '#9CA3AF' : (ev.color || '#2563EB'); }

      function loadTasksAndGoals() {
        try { tasks = JSON.parse(localStorage.getItem(STORAGE_TASKS_KEY)) || []; } catch (e) { tasks = []; }
        try { goals = JSON.parse(localStorage.getItem(STORAGE_GOALS_KEY)) || {}; } catch (e) { goals = {}; }
        try {
          const l = JSON.parse(localStorage.getItem(STORAGE_LISTS_KEY));
          if (Array.isArray(l) && l.length >= 1) lists = l;
        } catch (e) { /* se usan las listas por defecto */ }
      }
      function saveTasks() { try { localStorage.setItem(STORAGE_TASKS_KEY, JSON.stringify(tasks)); notifySync('tasks'); } catch (e) { showToast('Error al guardar'); } }
      function saveLists() { try { localStorage.setItem(STORAGE_LISTS_KEY, JSON.stringify(lists)); notifySync('lists'); } catch (e) { showToast('Error al guardar'); } }
      function escapeAttr(s) { return escapeHtml(String(s)).replace(/"/g, '&quot;'); }
      function saveGoals() { planCache = null; try { localStorage.setItem(STORAGE_GOALS_KEY, JSON.stringify(goals)); notifySync('goals'); } catch (e) { showToast('Error al guardar'); } }

      // Convierte la antigua lista "Completadas" en tareas tachadas (se guarda con tu siguiente cambio)
      function normalizeTasks() {
        lists = lists.filter(l => l.key !== 'done');
        if (!lists.length) lists = [{ key: 'todo', label: 'Por hacer' }];
        tasks.forEach(t => {
          if (t.status === 'done') t.done = true;
          if (!lists.some(l => l.key === t.status)) t.status = lists[0].key;
        });
        if (!lists.some(l => l.key === activeList)) activeList = lists[0].key;
      }
      // Listas elegidas con el botón "Elegir" (solo en la vista Tareas).
      // undefined = sin elegir aún (celular: la lista activa; computador: todas) · null = todas · arreglo = esas listas
      const TASK_LISTS_KEY = 'cal_task_lists_v1';
      let taskLists;
      try {
        const raw = JSON.parse(localStorage.getItem(TASK_LISTS_KEY));
        taskLists = raw === 'all' ? null : (Array.isArray(raw) ? raw : undefined);
      } catch (e) { taskLists = undefined; }
      function saveTaskLists() { try { localStorage.setItem(TASK_LISTS_KEY, JSON.stringify(taskLists === null ? 'all' : taskLists)); } catch (e) { /* sin almacenamiento */ } }
      function chosenListKeys() {
        const all = lists.map(l => l.key);
        if (!isDesktop()) return [all.includes(activeList) ? activeList : all[0]];
        if (taskLists === undefined) return all;
        if (taskLists === null) return all;
        return all.filter(k => taskLists.includes(k));
      }
      function visibleTasks() { const keys = chosenListKeys(); return tasks.filter(t => keys.includes(t.status)); }
      function toggleTaskList(key) {
        const all = lists.map(l => l.key);
        const now = chosenListKeys();
        taskLists = now.includes(key) ? now.filter(k => k !== key) : now.concat(key);
        if (all.every(k => taskLists.includes(k))) taskLists = null;
        saveTaskLists(); render();
      }

      function yearGoalStats(year) {
        let total = 0, done = 0;
        Object.keys(goals).forEach(k => {
          if (k.startsWith(year + '-') && !k.endsWith('-00')) goals[k].forEach(g => { total++; if (g.done) done++; });
        });
        return { total, done };
      }

      // --- Vista Tareas: móvil, una lista a la vez; computador, todas en columnas ---
      function taskCardHtml(t) {
        const done = !!t.done;
        const overdue = t.due && !done && t.due < toDateStr(new Date());
        const due = t.due ? parseDateStr(t.due) : null;
        return `
          <div data-task-id="${t.id}" title="${escapeAttr([t.title,t.notes].filter(Boolean).join(String.fromCharCode(10)))}" class="task-card p-3 rounded-xl bg-neutral-50 dark:bg-darkBg border border-neutral-200/80 dark:border-darkBorder ${done || t.missed ? 'opacity-60' : ''}">
            <div class="flex items-start gap-3">
              <div class="min-w-0 flex-1">
                <p class="text-sm leading-snug ${done ? 'line-through text-neutral-400' : ''}">${markHtml(t)}${escapeHtml(t.title)}</p>
                ${due ? `<p class="mt-1 text-[11px] ${overdue ? 'text-red-600 font-medium' : 'text-neutral-500'}">${due.getDate()} ${MONTHS_ES[due.getMonth()].slice(0, 3)}</p>` : ''}

                <div class="mt-1.5">${actsHtml(t, 'task')}</div>
              </div>
              <button type="button" data-task-edit="${t.id}" title="Editar" class="px-1.5 text-neutral-400">✎</button>
            </div>
          </div>`;
      }

      function pendingFirst(items) { return items.filter(t => !t.done).concat(items.filter(t => t.done)); }

      function renderTasksBoard() {
        // se conserva la posición del scroll al volver a dibujar
        const old = calendarContainer.querySelector('[data-board]');
        const left = old ? old.scrollLeft : 0;
        const tops = {};
        if (old) old.querySelectorAll('[data-col]').forEach(c => { tops[c.dataset.col] = c.scrollTop; });
        calendarContainer.innerHTML = `
          <div data-board class="flex items-start gap-3 p-3 overflow-x-auto">
            ${lists.filter(l => chosenListKeys().includes(l.key)).map(l => `
              <section data-drop="${l.key}" class="flex-1 min-w-[260px] max-w-[420px] flex flex-col rounded-xl border border-neutral-200/80 dark:border-darkBorder">
                <div class="flex items-center gap-2 px-3 pt-3">
                  <h3 class="flex-1 min-w-0 truncate text-sm font-semibold">${escapeHtml(l.label)}</h3>
                  <button type="button" data-list-rename="${l.key}" title="Renombrar lista" class="text-neutral-400 hover:text-neutral-900 dark:hover:text-white">✎</button>
                  ${lists.length > 1 ? `<button type="button" data-list-del="${l.key}" title="Borrar lista" class="text-neutral-400 hover:text-red-600">×</button>` : ''}
                </div>
                <div class="px-3 pt-2">
                  <input type="text" data-task-add="${l.key}" placeholder="+ Nueva tarea" class="w-full px-3 py-2 rounded-xl text-sm bg-neutral-50 dark:bg-darkBg border border-neutral-200 dark:border-darkBorder focus:outline-none" />
                </div>
                <div data-col="${l.key}" class="flex flex-col gap-2 p-3 overflow-y-auto min-h-[360px] max-h-[calc(100vh-17rem)]">
                  ${pendingFirst(tasks.filter(t => t.status === l.key)).map(t => taskCardHtml(t).replace('data-task-id=', 'draggable="true" data-task-id=')).join('')}
                </div>
              </section>`).join('')}
            <button type="button" data-list-new class="shrink-0 px-4 py-3 rounded-xl border border-dashed border-neutral-300 dark:border-darkBorder text-xs text-neutral-500">+ Nueva lista</button>
          </div>`;
        const board = calendarContainer.querySelector('[data-board]');
        board.scrollLeft = left;
        board.querySelectorAll('[data-col]').forEach(c => { c.scrollTop = tops[c.dataset.col] || 0; });
      }

      function renderTasksView() {
        normalizeTasks();
        if (isDesktop()) { updateEventCounter(); return renderTasksBoard(); }
        updateEventCounter();
        const chosen = lists.filter(l => chosenListKeys().includes(l.key));
        calendarContainer.innerHTML = `
          <div class="w-full max-w-2xl mx-auto p-3 flex flex-col gap-6 min-h-[420px]">
            ${chosen.length ? chosen.map(l => `
              <section class="flex flex-col gap-2">
                <h3 class="flex items-baseline gap-2 px-1 text-sm font-semibold"><span class="truncate">${escapeHtml(l.label)}</span><span class="text-[11px] font-normal text-neutral-400">${tasks.filter(t => t.status === l.key && !t.done).length}</span></h3>
                <input type="text" data-task-add="${l.key}" placeholder="+ Nueva tarea" class="w-full px-3 py-2 rounded-xl text-sm bg-neutral-50 dark:bg-darkBg border border-neutral-200 dark:border-darkBorder focus:outline-none" />
                ${pendingFirst(tasks.filter(t => t.status === l.key)).map(taskCardHtml).join('')}
                <div class="flex items-center justify-end gap-5 pt-3 mt-1 border-t border-neutral-100 dark:border-darkBorder text-[11px] text-neutral-400 dark:text-neutral-500">
                  <button type="button" data-list-rename="${l.key}">Renombrar lista</button>
                  ${lists.length > 1 ? `<button type="button" data-list-del="${l.key}" class="text-red-400">Borrar lista</button>` : ''}
                </div>
              </section>`).join('') : '<p class="py-16 text-center text-sm text-neutral-400 dark:text-neutral-500">No hay listas elegidas. Usa "Elegir" para mostrarlas.</p>'}
            <button type="button" data-list-new class="self-center px-4 py-2 rounded-xl border border-dashed border-neutral-300 dark:border-darkBorder text-xs text-neutral-500">+ Nueva lista</button>
          </div>`;
      }

      // Arrastrar una tarea a otra lista
      let dragId = null;
      calendarContainer.addEventListener('dragstart', (e) => {
        if(e.target.closest('[data-plan-grid]'))return; // las barras de Lustro/Década/Año son botones: las maneja su propio arrastre
        if(e.target.closest('button,.acts')){e.preventDefault();return}
        const card = e.target.closest && e.target.closest('[data-task-id]');
        if (!card) return;
        dragId = card.dataset.taskId;
        e.dataTransfer.setData('text/plain', dragId);
        e.dataTransfer.effectAllowed = 'move';
      });
      calendarContainer.addEventListener('dragend', () => { dragId = null; });
      calendarContainer.addEventListener('dragover', (e) => {
        if (dragId && e.target.closest('[data-drop]')) e.preventDefault();
      });
      calendarContainer.addEventListener('drop', (e) => {
        const col = e.target.closest('[data-drop]');
        if (!dragId || !col) return;
        e.preventDefault();
        const t = tasks.find(x => sameId(x.id,dragId));
        dragId = null;
        if (!t || t.status === col.dataset.drop) return;
        t.status = col.dataset.drop;
        tasks = tasks.filter(x => x.id !== t.id).concat(t);
        saveTasks(); render();
      });

      let undoAction = null, undoTimer = null;
      function showUndo(message, action) {
        undoAction = action;
        document.getElementById('undoText').textContent = message;
        const bar = document.getElementById('undoBar');
        bar.classList.remove('hidden'); bar.classList.add('flex');
        clearTimeout(undoTimer);
        undoTimer = setTimeout(hideUndo, 5000);
      }
      function deleteTaskWithUndo(id) {
        const index = tasks.findIndex(t => sameId(t.id,id));
        if (index === -1) return;
        const task = tasks[index];
        tasks.splice(index, 1);
        saveTasks(); render();
        showUndo('Tarea borrada', () => { tasks.splice(index, 0, task); saveTasks(); render(); });
      }
      function hideUndo() { const bar = document.getElementById('undoBar'); bar.classList.add('hidden'); bar.classList.remove('flex'); undoAction = null; }
      document.getElementById('undoBtn').addEventListener('click', () => {
        if (undoAction) undoAction();
        hideUndo();
      });
      calendarContainer.addEventListener('dblclick', (e) => {
        if (e.target.closest('button')) return;
        const card = e.target.closest('[data-task-id]');
        if (card) deleteTaskWithUndo(card.dataset.taskId);
      });

      function goalCat(g) {
        if (g.cat && CATS[g.cat]) return g.cat;
        const t = String(g.text || '').toLowerCase().replace(/^meta del año\s*·\s*/, '');
        if (t.startsWith('psicolog')) return 'psi';
        if (t.startsWith('derecho')) return 'der';
        if (t.startsWith('inglés') || t.startsWith('ingles')) return 'ing';
        if (t.startsWith('lista ')) return 'lec';
        if (t.startsWith('producci')) return 'prod';
        return '';
      }

      function goalTextStyle(g) {
        const cat = CATS[goalCat(g)];
        if (!cat) return g.done ? 'text-decoration-line:line-through;' : '';
        return `text-decoration-line:${g.done ? 'underline line-through' : 'underline'};text-decoration-color:${g.done ? '#9CA3AF' : cat.color};text-decoration-thickness:2px;text-underline-offset:3px;`;
      }

      // --- Vista Lustro / Década: línea de tiempo por año (se guarda en goals['AAAA-00']) ---
      const PLAN_LANES = ['psi', 'der', 'plan'];
      function seedPlan() {
        if (localStorage.getItem('cal_plan_seed') || Object.keys(goals).some(k=>k.endsWith('-00'))) return;
        const list = goals['2027-00'] || [];
        [6, 7].forEach(n => { if (!list.some(g => g.id === 'plan-psi-' + n)) list.push({ id: 'plan-psi-' + n, text: 'Semestre ' + n, cat: 'psi' }); });
        goals['2027-00'] = list;
        saveGoals();
        localStorage.setItem('cal_plan_seed', '1');
      }
      // Todos los planes con su mes de inicio (absoluto) y duración en meses
      var planCache;
      function planItems() {
        const annual = isYearGantt();
        if (planCache && planCache.source === goals && planCache.annual === annual && planCache.cats === CATS) return planCache.items;
        const items = buildPlanItems();
        planCache = {source: goals, annual, cats: CATS, items};
        return items;
      }
      function buildPlanItems() {
        const out = [];
        if (isYearGantt()) {
          Object.keys(goals).filter(key => /-(0[1-9]|1[0-2])$/.test(key)).forEach(key => {
            const y = Number(key.slice(0, 4)), start = y * 12 + Number(key.slice(5)) - 1;
            goals[key].forEach(g => out.push({ x: { ...g, cat: goalCat(g) }, y, key, start, stop: start + (g.d || 1) }));
          });
          return out.sort((a, b) => a.start - b.start);
        }
        Object.keys(goals).filter(key => key.endsWith('-00')).forEach(key => {
          const y = Number(key.slice(0, 4)), seen = {};
          goals[key].forEach(x => {
            const i = seen[x.cat] = (seen[x.cat] ?? -1) + 1, h = x.h ?? i % 2;
            const start = y * 12 + (x.m ?? (h === 1 ? 6 : 0));
            out.push({ x, y, key, start, stop: start + (x.d ?? (h === 2 ? 12 : 6)) });
          });
        });
        return out.sort((a, b) => a.start - b.start);
      }
      const isYearGantt = () => state.view === 'year' && state.yearMode === 2;
      const planKey = (n) => `${Math.floor(n / 12)}-${isYearGantt() ? String(n % 12 + 1).padStart(2, '0') : '00'}`;
      const planCat = (k) => CATS[k] || { color: '#64748B', label: 'Otros' };
      const planDate = (n) => `${MONTHS_ES[n % 12]} ${Math.floor(n / 12)}`;
      function planStatus(it) {
        const now = new Date(), pos = now.getFullYear() * 12 + now.getMonth();
        return pos >= it.stop ? 'Completado' : pos >= it.start ? 'En curso' : 'Pendiente';
      }

      const planUndoStack = [];
      function pushPlanUndo() {
        planUndoStack.push(JSON.stringify(goals));
        if (planUndoStack.length > 50) planUndoStack.shift();
      }
      function undoPlan() {
        if (!planUndoStack.length) { showToast('Nada que deshacer'); return; }
        goals = JSON.parse(planUndoStack.pop());
        saveGoals();
        render();
        showToast('Cambio deshecho');
      }

      function monthlyLoads(items, first, end) {
        const delta=new Int32Array(end-first+1);
        for(const it of items){
          const a=Math.max(first,it.start), b=Math.min(end,it.stop);
          if(a<b){ delta[a-first]++; delta[b-first]--; }
        }
        for(let i=1;i<end-first;i++) delta[i]+=delta[i-1];
        return delta;
      }
      function loadStars(year, items, counts=monthlyLoads(items,year*12,year*12+12).subarray(0,12)) {
        const avg = counts.reduce((a,b)=>a+b,0)/12;
        const peak = Math.max(...counts);
        const manual = Number(localStorage.getItem('cal_load_'+year));
        const level = manual || Math.min(5, Math.ceil((2*avg + peak)/3));
        const label = ['Sin planes','Ligera','Baja','Moderada','Alta','Muy alta'][level];
        const tip = label + ' (' + level + '/5) · Planes simultáneos por mes · Promedio ' + avg.toFixed(1) + ' · Máximo ' + peak + ' · Estimación por cantidad, sin considerar horas';
        return `<span data-load-year="${year}" style="display:inline-flex;margin-left:3px">${Array.from({length:5},(_,i)=>{
          const action = manual===i+1 ? 'Volver al cálculo automático' : 'Asignar '+(i+1)+' de 5 estrellas';
          return `<button type="button" data-rating="${i+1}" aria-pressed="${manual===i+1}" aria-label="${year} · ${action}" title="${action} · ${manual?'Manual':'Automático'} · ${tip}" style="display:grid;place-items:center;width:13px;height:28px;color:inherit;background:transparent;padding:0;border:0;cursor:pointer"><svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" style="opacity:${i<level?1:.45}" fill="${i<level?'currentColor':'none'}" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 2l3 6.5 7 .9-5.1 5 1.3 7L12 18l-6.2 3.4 1.3-7L2 9.4l7-.9Z"/></svg></button>`;
        }).join('')}</span>`;
      }

      calendarContainer.addEventListener('click', e=>{
        const btn=e.target.closest('[data-rating]');
        if(!btn || reading()) return;
        const box=btn.closest('[data-load-year]');
        const year=Number(box.dataset.loadYear), key='cal_load_'+year;
        const reset=localStorage.getItem(key)===btn.dataset.rating;
        if(reset) localStorage.removeItem(key);
        else localStorage.setItem(key,btn.dataset.rating);
        const focus=btn.matches(':focus-visible'), index=Number(btn.dataset.rating)-1;
        const cap=box.parentElement;
        box.outerHTML=loadStars(year,planItems());
        if(focus) cap.querySelectorAll('[data-rating]')[index].focus();
        showToast(year+' · '+(reset?'Carga automática':'Carga manual · '+(index+1)+'/5 · Repite para volver a automático'));
      });

      function renderPlanView(annual = false) {
        seedPlan();
        let allItems = planItems();
        const ten = !annual && state.planMode === 1;
        const startYear = annual ? state.currentDate.getFullYear() : state.planStart;
        const years = Array.from({ length: annual ? 1 : ten ? 10 : 5 }, (_, i) => startYear + i);
        const bands = ['#cd93ef','#ff89b5','#ffb17e','#62c9c1'];
        const tint = (c, n) => `color-mix(in srgb, ${c} ${n}%, transparent)`;
        const first = startYear * 12, end = first + years.length * 12;
        const loads=annual?null:monthlyLoads(allItems,first,end);
        const labelColW = ten ? 110 : 126;
        let html = `<div class="overflow-x-auto p-3 flex-1"><div data-plan-grid data-cols="${years.length * 12}" data-lw="${labelColW}" class="grid text-xs relative" style="grid-template-columns:${labelColW}px repeat(${years.length * 12},minmax(${annual ? 52 : ten ? 9 : 17}px,1fr));grid-auto-rows:32px">`;
        // Esquina superior izquierda fija (Categoría)
        html += `<div class="sticky left-0 z-20 flex items-center justify-center font-bold uppercase tracking-wider text-[10px] text-neutral-500 dark:text-neutral-400 bg-white dark:bg-darkBg border-b border-r border-neutral-300 dark:border-neutral-700" style="grid-column:1;grid-row:1/span 2">Categoría</div>`;
        years.forEach((y, i) => {
          const c = bands[y % 4], col = i * 12 + 2;
          html += `<div class="year-cap flex items-center justify-center font-bold text-neutral-900" style="grid-column:${col}/span 12;grid-row:1;--tone:${c}">${y}${annual ? "" : loadStars(y, allItems, loads.subarray(i*12,i*12+12))}</div>`;
          MONTHS_ES.forEach((name, m) => { html += `<div class="flex items-center justify-center" title="${name} ${y}" style="grid-column:${col + m};grid-row:2;background:${tint(c, 17)};font-size:${ten ? 7 : 10}px">${annual ? name.slice(0, 3) : name[0].toUpperCase()}</div>`; });
        });
        if (annual) allItems = allItems.filter(it => it.stop > first && it.start < end && passesFilter(it.x.cat));
        // Un renglón fijo por categoría (existan o no eventos), separado por una línea horizontal
        const order = ['', 'trab', 'psi', 'der', 'metafor', 'metatec', 'metaidi', 'metapry', 'metacor'].filter(k => k === '' || CATS[k]);
        const extra = [...new Set(allItems.map(it => it.x.cat || ''))].filter(k => !order.includes(k));
        const lanes = order.concat(extra);
        const grouped = new Map();
        for (const item of allItems) {
          const cat = item.x.cat || '';
          if (!grouped.has(cat)) grouped.set(cat, []);
          grouped.get(cat).push(item);
        }
        let row = 3, bars = '', rules = '', slots = '';
        lanes.forEach(k => {
          // 1) Acomodar TODOS los eventos de la categoría (aunque no se vean): así el alto no cambia al avanzar o retroceder
          const laneItems = grouped.get(k) || [];
          const manual = (it) => Number.isInteger(it.x.r) && it.x.r >= 0;
          const taken = [], rowOf = new Map();
          laneItems.filter(manual).concat(laneItems.filter(it => !manual(it)).sort((a, b) => a.start - b.start)).forEach(it => {
            let n = manual(it) ? it.x.r : 0;
            while ((taken[n] || []).some(o => it.start < o.stop && o.start < it.stop)) n++;
            (taken[n] = taken[n] || []).push(it);
            rowOf.set(it, n);
          });
          const span = Math.max(1, taken.length);

          // 2) Sub-filas invisibles que actúan como zona de destino (tipo Excel) para arrastrar libremente
          for (let s = 0; s < span; s++) {
            slots += `<div data-plan-slot data-slot-cat="${escapeAttr(k)}" data-slot-r="${s}" class="pointer-events-none" style="grid-column:2/-1;grid-row:${row + s}"></div>`;
          }

          // 3) Dibujar solo las barras visibles, cada una en su renglón ya asignado
          laneItems.filter(it => it.stop > first && it.start < end).forEach(it => {
            const n = rowOf.get(it);
            const from = Math.max(it.start, first);
            const text = ten ? cleanTitle(it.x.text).replace(/^Semestre /, 'S') : cleanTitle(it.x.text);
            bars += `<button type="button" draggable="${!reading()}" data-plan-open="${escapeAttr(it.x.id)}" data-plan-year="${it.y}" data-plan-r="${n}" data-plan-cat="${escapeAttr(k)}" aria-label="${escapeAttr(cleanTitle(it.x.text))}" title="${reading()?'':escapeAttr(cleanTitle(it.x.text))}" class="z-10 self-center h-7 min-w-0 px-1 rounded truncate text-white font-semibold cursor-grab active:cursor-grabbing ${it.x.done ? 'line-through opacity-50' : ''}${planSel.has(it.x.id) ? ' plan-sel' : ''}" style="grid-column:${from - first + 2}/span ${Math.min(it.stop, end) - from};grid-row:${row + n};--tone:${tone(planCat(k).color)}">${escapeHtml(text)}</button>`;
          });
          rules += `<div class="pointer-events-none border-t border-neutral-300 dark:border-neutral-700" style="grid-column:1/-1;grid-row:${row}/span ${span}"></div>`
            + `<div class="lane-name sticky left-0 z-10 pointer-events-none flex items-center pl-2 pr-1 truncate font-bold uppercase tracking-wider bg-white dark:bg-darkBg border-t border-r border-neutral-300 dark:border-neutral-700" style="grid-column:1;grid-row:${row}/span ${span};font-size:10px;--tone:${tone(planCat(k).color)}">${escapeHtml(k === '' ? 'Vida' : planCat(k).label)}</div>`;
          row += span;
        });
        years.forEach((y, i) => { html += `<div class="pointer-events-none border-l border-neutral-300 dark:border-neutral-700" style="grid-column:${i * 12 + 2}/span 12;grid-row:3/${row}"></div>`; });
        calendarContainer.innerHTML = html + slots + rules + bars + '</div></div>';
      }

      // Ventana emergente: ver, editar, crear o borrar un plan
      const planDialog = document.createElement('dialog');
      planDialog.className = 'rounded-2xl p-5 w-80 max-w-[90vw] bg-white text-neutral-900 dark:bg-darkCard dark:text-white shadow-xl backdrop:bg-black/40';
      document.body.appendChild(planDialog);
      function openPlan(id, year) {
        if (reading()) return;
        const it = planItems().find(p => p.x.id === id && p.y === Number(year));
        const x = it && it.x;
        const cat = x ? x.cat : 'plan';
        const start = it ? it.start : (state.view === 'year' ? state.currentDate.getFullYear() : state.planStart) * 12 + new Date().getMonth();
        const stop = it ? it.stop : start + 1;
        const iso = (n) => `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`;
        const field = 'w-full mt-1 rounded-lg px-3 py-2 text-sm bg-neutral-50 dark:bg-darkBg border border-neutral-200 dark:border-darkBorder';
        planDialog.innerHTML = `<form method="dialog" class="flex flex-col gap-3 text-xs">
          <h3 class="text-base font-semibold">${x ? 'Editar plan' : 'Nuevo plan'}</h3>
          <label>Nombre<input name="text" required value="${x ? escapeAttr(cleanTitle(x.text)) : ''}" class="${field}" /></label>
          <label>Categoría<select name="cat" class="${field}">${CATS[''] ? '' : `<option value=""${!cat ? ' selected' : ''}>Vida</option>`}${Object.keys(CATS).map(k => `<option value="${escapeAttr(k)}"${k === cat ? ' selected' : ''}>${escapeHtml(CATS[k].label)}</option>`).join('')}</select></label>
          <label>Empieza<input type="month" name="from" required value="${iso(start)}" class="${field}" /></label>
          <label>Termina<input type="month" name="to" required value="${iso(stop - 1)}" class="${field}" /></label>
          <label>Información<textarea name="info" rows="3" class="${field}">${x ? escapeHtml(x.info || '') : ''}</textarea></label>
          <div class="flex gap-2 pt-1">
            ${x ? '<button value="del" formnovalidate class="mr-auto text-red-600">Borrar</button>' : ''}
            ${x ? '<button value="dup" class="py-2 text-blue-600">Duplicar</button>' : ''}
            <button value="no" formnovalidate class="ml-auto px-3 py-2">Cancelar</button>
            <button value="ok" class="px-3 py-2 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-900">Guardar</button>
          </div></form>`;
        const form = planDialog.querySelector('form');
        form.addEventListener('submit', (e) => {
          const action = e.submitter ? e.submitter.value : 'ok';
          if (action === 'no') return;
          const f = form.elements, v = f.text.value.trim();
          const num = (t) => { const [y, m] = t.split('-').map(Number); return y * 12 + m - 1; };
          const a = num(f.from.value), z = num(f.to.value);
          if (action !== 'del' && (!v || !(z >= a))) { e.preventDefault(); showToast('Revisa el nombre y las fechas'); return; }
          pushPlanUndo();
          if (x && action !== 'dup') goals[it.key] = goals[it.key].filter(g => g.id !== id);
          if (action !== 'del') {
            // la copia queda justo después del original
            const at = action === 'dup' ? z + 1 : a, key = planKey(at);
            const keepR = x && action === 'ok' && (x.cat || '') === f.cat.value && Number.isInteger(x.r) ? { r: x.r } : {};
            goals[key] = (goals[key] || []).concat({ ...(x && x.done && action === 'ok' ? { done: true } : {}), id: x && action === 'ok' ? x.id : newId(), text: v, cat: f.cat.value, m: at % 12, d: z - a + 1, info: f.info.value.trim(), ...keepR });
          }
          saveGoals(); render();
        });
        planDialog.showModal();
      }

      // Arrastrar libremente para mover entre meses, sub-filas y categorías (tipo Excel); con Ctrl (⌘ u Option) se copia
      let planDrag = null, planDropHighlight = null;
      const planSel = new Set(); // ids de los planes seleccionados (Lustro / Década / Año Gantt)
      const isGantt = () => state.view === 'plan' || (state.view === 'year' && state.yearMode === 2);
      const monthAt = (grid, x) => {
        const lw = Number(grid.dataset.lw);
        const timelineW = Math.max(1, grid.scrollWidth - lw);
        const cols = Number(grid.dataset.cols);
        return Math.floor((x - grid.getBoundingClientRect().left - lw) / (timelineW / cols));
      };
      const slotAt = (grid, y) => {
        const slots = grid.querySelectorAll('[data-plan-slot]');
        for (const el of slots) {
          const r = el.getBoundingClientRect();
          if (y >= r.top && y <= r.bottom) return el;
        }
        return null;
      };
      const clearDropHighlight = () => {
        if (planDropHighlight) {
          planDropHighlight.style.background = '';
          planDropHighlight = null;
        }
      };
      calendarContainer.addEventListener('dragstart', (e) => {
        const bar = e.target.closest && e.target.closest('[data-plan-open]');
        if (!bar) return;
        planDrag = {
          id: bar.dataset.planOpen,
          year: Number(bar.dataset.planYear),
          month: monthAt(bar.parentElement, e.clientX),
          r: bar.dataset.planR !== undefined ? Number(bar.dataset.planR) : null,
          cat: bar.dataset.planCat ?? '',
          group: planSel.has(bar.dataset.planOpen) && planSel.size > 1 // arrastrar una barra seleccionada mueve todo el grupo
        };
        e.dataTransfer.setData('text/plain', planDrag.id);
        e.dataTransfer.effectAllowed = 'copyMove';
        planTip.classList.add('hidden');
      });
      calendarContainer.addEventListener('dragend', () => { planDrag = null; clearDropHighlight(); });
      calendarContainer.addEventListener('dragover', (e) => {
        const grid = e.target.closest('[data-plan-grid]');
        if (!planDrag || !grid) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = e.ctrlKey || e.metaKey || e.altKey ? 'copy' : 'move';
        const slot = slotAt(grid, e.clientY);
        if (slot !== planDropHighlight) {
          clearDropHighlight();
          if (slot) {
            slot.style.background = 'rgba(59,130,246,0.12)';
            planDropHighlight = slot;
          }
        }
      });
      calendarContainer.addEventListener('dragleave', (e) => {
        if (e.relatedTarget && e.target.closest('[data-plan-grid]')?.contains(e.relatedTarget)) return;
        clearDropHighlight();
      });
      calendarContainer.addEventListener('drop', (e) => {
        const grid = e.target.closest('[data-plan-grid]');
        if (!planDrag || !grid) return;
        e.preventDefault();
        const slot = slotAt(grid, e.clientY);
        clearDropHighlight();
        if (planDrag.group) {
          // Grupo: todos se desplazan los mismos meses y conservan su categoría y renglón
          const groupDelta = monthAt(grid, e.clientX) - planDrag.month;
          const groupCopy = e.ctrlKey || e.metaKey || e.altKey;
          planDrag = null;
          moveSelection(groupDelta, groupCopy);
          return;
        }
        const it = planItems().find(p => p.x.id === planDrag.id && p.y === planDrag.year);
        const delta = monthAt(grid, e.clientX) - planDrag.month;
        const copy = e.ctrlKey || e.metaKey || e.altKey;
        const targetCat = slot ? slot.dataset.slotCat : (it ? (it.x.cat || '') : '');
        const targetR = slot ? Number(slot.dataset.slotR) : (it && Number.isInteger(it.x.r) ? it.x.r : null);
        const prevCat = planDrag.cat;
        const prevR = planDrag.r;
        planDrag = null;
        if (!it) return;
        const changedPos = delta !== 0 || targetCat !== prevCat || targetR !== prevR;
        if (!changedPos && !copy) return;
        pushPlanUndo();
        const at = it.start + delta, key = planKey(at), old = it.key;
        if (!copy) goals[old] = goals[old].filter(g => g.id !== it.x.id);
        const updated = { ...it.x, id: copy ? newId() : it.x.id, cat: targetCat, m: ((at % 12) + 12) % 12, d: it.stop - it.start };
        if (targetR !== null) updated.r = targetR;
        goals[key] = (goals[key] || []).concat(updated);
        saveGoals(); render();
      });

      // --- Selección múltiple y movimiento en grupo (Lustro / Década) ---
      // Shift/Ctrl/⌘ + clic: agrega o quita · arrastrar un recuadro: selecciona lo que toca (con Shift/Ctrl suma)
      // Arrastrar una barra seleccionada o ←/→ (Shift = 1 año): mueve el grupo · Ctrl al soltar: copia · Ctrl+A: todo lo visible · Esc: soltar
      let marquee = null, marqueeJustEnded = false;
      const selItems = () => planItems().filter(p => planSel.has(p.x.id));
      const selToast = () => showToast(planSel.size
        ? `${planSel.size} seleccionado${planSel.size === 1 ? '' : 's'} · arrastra o usa ←/→ (Shift = 1 año) · Esc para soltar`
        : 'Selección vacía');
      function togglePlanSel(id) {
        if (planSel.has(id)) planSel.delete(id); else planSel.add(id);
        render(); selToast();
      }
      // Desplaza (o copia) los planes dados `delta` meses; conservan categoría, renglón y duración
      function movePlanItems(items, delta, copy) {
        const ids = [];
        items.forEach(s => {
          const at = s.start + delta, key = planKey(at);
          if (!copy) goals[s.key] = (goals[s.key] || []).filter(g => g.id !== s.x.id);
          const id = copy ? newId() : s.x.id;
          ids.push(id);
          goals[key] = (goals[key] || []).concat({ ...s.x, id, m: ((at % 12) + 12) % 12, d: s.stop - s.start });
        });
        return ids;
      }
      function moveSelection(delta, copy) {
        const items = selItems();
        if (!items.length || (!delta && !copy)) return;
        pushPlanUndo();
        const ids = movePlanItems(items, delta, copy);
        if (copy) { planSel.clear(); ids.forEach(id => planSel.add(id)); }
        saveGoals(); render();
        showToast(copy ? `${ids.length} copiados` : `${ids.length} movidos ${delta > 0 ? '+' : ''}${delta} ${Math.abs(delta) === 1 ? 'mes' : 'meses'}`);
      }

      calendarContainer.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || !isGantt()) return;
        if (!e.target.closest('[data-plan-grid]') || e.target.closest('[data-plan-open],[data-load-year]')) return;
        const box = document.createElement('div');
        box.className = 'fixed z-40 pointer-events-none border border-blue-500 bg-blue-500/10 rounded-sm';
        box.style.display = 'none';
        document.body.appendChild(box);
        marquee = { x0: e.clientX, y0: e.clientY, box, add: e.shiftKey || e.ctrlKey || e.metaKey, moved: false };
        e.preventDefault(); // evita seleccionar texto mientras se dibuja el recuadro
      });
      document.addEventListener('mousemove', (e) => {
        if (!marquee) return;
        if (!marquee.moved && Math.hypot(e.clientX - marquee.x0, e.clientY - marquee.y0) < 5) return;
        marquee.moved = true;
        const b = marquee.box.style;
        b.display = 'block';
        b.left = Math.min(e.clientX, marquee.x0) + 'px';
        b.top = Math.min(e.clientY, marquee.y0) + 'px';
        b.width = Math.abs(e.clientX - marquee.x0) + 'px';
        b.height = Math.abs(e.clientY - marquee.y0) + 'px';
      });
      document.addEventListener('mouseup', (e) => {
        if (!marquee) return;
        const m = marquee;
        marquee = null;
        m.box.remove();
        if (!m.moved) return;
        const left = Math.min(e.clientX, m.x0), right = Math.max(e.clientX, m.x0);
        const top = Math.min(e.clientY, m.y0), bottom = Math.max(e.clientY, m.y0);
        if (!m.add) planSel.clear();
        calendarContainer.querySelectorAll('[data-plan-open]').forEach(b => {
          const r = b.getBoundingClientRect();
          if (r.left < right && r.right > left && r.top < bottom && r.bottom > top) planSel.add(b.dataset.planOpen);
        });
        marqueeJustEnded = true;
        setTimeout(() => { marqueeJustEnded = false; }, 0); // el clic que sigue al recuadro no debe soltar la selección
        render(); selToast();
      });

      window.addEventListener('keydown', (e) => {
        if (reading() || !isGantt() || planDialog.open) return;
        const ae = document.activeElement;
        if (ae && (['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName) || ae.isContentEditable)) return;
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key || '').toLowerCase() === 'a') {
          e.preventDefault();
          calendarContainer.querySelectorAll('[data-plan-open]').forEach(b => planSel.add(b.dataset.planOpen));
          render(); selToast();
          return;
        }
        if (!planSel.size) return;
        if (e.key === 'Escape') { planSel.clear(); render(); return; }
        if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          e.stopImmediatePropagation(); // en vez de cambiar de periodo, mueve la selección
          moveSelection((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 12 : 1), false);
        }
      }, true);

      // Mini ventana con la información (Alt + clic)
      const planTip = document.createElement('div');
      planTip.className = 'hidden fixed z-50 w-56 rounded-xl p-3 text-xs bg-white text-neutral-900 dark:bg-darkCard dark:text-white border border-neutral-200 dark:border-darkBorder shadow-lg';
      document.body.appendChild(planTip);
      planTip.id='planPreview';
      const cleanTitle = t => String(t||'').replace(/^tesis\s*(?:[·:–—-]\s*)?fase\s*[12]\s*[·:–—-]\s*(?=\S)/i,'');
      const reader = document.getElementById('readMode');
      let readOn=false, prefixTime=-Infinity, closeTimer, lastBar;
      const eligible=()=>state.view==='month'||state.view==='year'||(state.view==='plan' && state.planMode!==1);
      const reading=()=>eligible()&&readOn;
      function dismissPreview(){clearTimeout(closeTimer);planTip.classList.add('hidden');planTip.style.width='';planTip.style.maxHeight='';lastBar=null}
      function syncReading(){
        dismissPreview();
        reader.hidden=!eligible();
        reader.textContent=reading()?'Lectura · T0':'Edición · T0';
        reader.setAttribute('aria-pressed',String(reading()));
        document.body.classList.toggle('reading',reading());
      }
      reader.onclick=()=>{
        readOn=!readOn;planSel.clear();hidePlanCtx();render();
      };
      document.addEventListener('keydown',e=>{
        const prev=prefixTime;prefixTime=-Infinity;
        if(!eligible()||e.altKey||e.metaKey||e.ctrlKey||e.repeat||e.target.closest('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open],.fixed.inset-0:not(.hidden)'))return;
        if(e.key.toLowerCase()==='t')prefixTime=performance.now();
        if(e.key==='0'&&performance.now()-prev<1600){e.preventDefault();reader.click()}
      },true);
      function monthPreview(e){
        if(state.view!=='month'||!reading())return;
        const cell=e.target.closest('.day-cell');
        if(!cell)return;
        clearTimeout(closeTimer);
        if(cell===lastBar)return;
        lastBar=cell;planTip.style.width='';planTip.style.maxHeight='';
        const day=cell.dataset.date,items=getEventsForDate(day);
        planTip.innerHTML='<strong>'+escapeHtml(formatLongDateEs(day))+'</strong>'+
          (items.map(ev=>`<div class="previewItem ${stateClass(ev)}" style="border-left:3px solid ${tone(evColor(ev))}"><time>${ev.allDay?'Todo el día':escapeHtml([ev.startTime,ev.endTime].filter(Boolean).join(' – '))}</time>${important(ev)?'<b style="color:#dc2626"> ●</b>':''}<br>${markHtml(ev)}${escapeHtml(ev.title)}</div>`).join('')||'<div>Sin actividades</div>');
        planTip.classList.remove('hidden');
        planTip.scrollTop=0;
        planTip.classList.toggle('passThrough',planTip.scrollHeight<=planTip.clientHeight);
        const r=cell.getBoundingClientRect(),w=planTip.offsetWidth,h=planTip.offsetHeight;
        const side=document.getElementById('dayPanel').getBoundingClientRect();
        if(isDesktop() && side.width>200 && !planTip.classList.contains('passThrough')){
          planTip.style.width=(side.width-8)+'px';
          planTip.style.left=(side.left+4)+'px';
          planTip.style.top=(side.top+2)+'px';
          planTip.style.maxHeight=(side.height-4)+'px';
          return;
        }
        planTip.style.left=Math.max(6,r.right+w<innerWidth-6?r.right-2:r.left-w+2)+'px';
        planTip.style.top=Math.max(6,Math.min(r.top,innerHeight-h-8))+'px';
      }
      calendarContainer.addEventListener('mouseover',monthPreview);
      calendarContainer.addEventListener('focusin',monthPreview);
      calendarContainer.addEventListener('mouseout',e=>{
        if(state.view==='month'&&reading()&&lastBar&&!lastBar.contains(e.relatedTarget))
          closeTimer=setTimeout(dismissPreview,160);
      });
      calendarContainer.addEventListener('keydown',e=>{
        if(state.view==='month'&&e.target.matches('.day-cell')&&['Enter',' '].includes(e.key)){
          e.preventDefault();openDayAgendaModal(e.target.dataset.date)
        }
      });
      document.addEventListener('keydown',e=>{if(e.key==='Escape')dismissPreview()});

      function preview(bar){
        clearTimeout(closeTimer);
        if(lastBar===bar&&!planTip.classList.contains('hidden'))return;
        lastBar=bar;
        const r=bar.getBoundingClientRect();
        showPlanTip(bar,{clientX:r.left,clientY:r.bottom});
        planTip.scrollTop=0;
        const h=planTip.offsetHeight;
        planTip.style.top=(r.bottom+h+16<innerHeight?r.bottom+6:Math.max(6,r.top-h-6))+'px';
      }
      function leave(){clearTimeout(closeTimer);closeTimer=setTimeout(dismissPreview,210)}
      for(const type of ['mouseover','focusin','mouseout','focusout']){
        calendarContainer.addEventListener(type,e=>{
          const bar=e.target.closest('[data-plan-open]');
          if(!reading()||!bar)return;
          if(type.endsWith('out'))leave();else preview(bar);
        });
      }
      planTip.onmouseenter=()=>clearTimeout(closeTimer);
      planTip.onmouseleave=()=>{if(reading())leave()};
      for(const type of ['mousedown','click','dblclick','contextmenu','dragstart','drop']){
        document.addEventListener(type,e=>{
          if(!reading()||!e.target.closest('[data-plan-grid]'))return;
          e.preventDefault();e.stopImmediatePropagation();
          const bar=e.target.closest('[data-plan-open]');
          if(type==='click' && e.target.closest('[data-load-year]')){showToast('Activa el modo edición para ajustar las estrellas');return;}
          if(type==='click'){if(bar)preview(bar);else dismissPreview()}
        },true);
      }
      function showPlanTip(bar, e) {
        const it = planItems().find(p => p.x.id === bar.dataset.planOpen && p.y === Number(bar.dataset.planYear));
        if (!it) return;
        const c = planCat(it.x.cat);
        planTip.innerHTML = `<p class="text-sm font-semibold">${escapeHtml(cleanTitle(it.x.text))}</p>
          <p class="font-medium" style="border-left:3px solid ${c.color};padding-left:6px">${escapeHtml(c.label)}</p>
          <p class="mt-1 capitalize">${it.stop===it.start+1?planDate(it.start):planDate(it.start)+" – "+planDate(it.stop-1)}</p>
          <p class="text-neutral-500">${planStatus(it)}</p>
          ${it.x.info ? `<p class="mt-2 whitespace-pre-wrap break-words">${escapeHtml(it.x.info)}</p>` : ''}`;
        planTip.classList.remove('hidden');
        planTip.style.left = Math.max(8, Math.min(e.clientX, innerWidth - planTip.offsetWidth - 8)) + 'px';
        planTip.style.top = Math.max(8, Math.min(e.clientY + 8, innerHeight - planTip.offsetHeight - 8)) + 'px';
      }
      document.addEventListener('click', (e) => {
        const bar = e.target.closest('[data-plan-open]');
        if (!planTip.contains(e.target)) planTip.classList.add('hidden');
        if (!bar) {
          // clic en un espacio vacío: suelta la selección
          if (isGantt() && planSel.size && !marqueeJustEnded && !(e.shiftKey || e.ctrlKey || e.metaKey) && calendarContainer.contains(e.target)) { planSel.clear(); render(); }
          return;
        }
        if (e.altKey) { e.preventDefault(); showPlanTip(bar, e); }
        else if (e.shiftKey || e.ctrlKey || e.metaKey) { e.preventDefault(); togglePlanSel(bar.dataset.planOpen); }
        else openPlan(bar.dataset.planOpen, bar.dataset.planYear);
      });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') planTip.classList.add('hidden'); });
      window.addEventListener('scroll', e => {if(e.target!==planTip)dismissPreview()}, true);

      // Deshacer (Ctrl+Z / Cmd+Z) solo en vista Lustro / Década
      document.addEventListener('keydown', (e) => {
        if (reading() || !isGantt()) return;
        if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
        if ((e.key || '').toLowerCase() !== 'z') return;
        const ae = document.activeElement;
        if (ae && (['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName) || ae.isContentEditable)) return;
        e.preventDefault();
        undoPlan();
      });

      // Menú de clic derecho para barras de Lustro / Década (Duplicar / Borrar)
      const planCtx = document.createElement('div');
      planCtx.className = 'hidden fixed z-50 w-36 rounded-xl py-1 text-xs bg-white text-neutral-900 dark:bg-darkCard dark:text-white border border-neutral-200 dark:border-darkBorder shadow-lg';
      planCtx.innerHTML = `
        <button type="button" data-plan-ctx="done" class="w-full text-left px-3 py-2 hover:bg-neutral-100 dark:hover:bg-darkHover transition">Hecha / pendiente</button>
        <button type="button" data-plan-ctx="dup" class="w-full text-left px-3 py-2 hover:bg-neutral-100 dark:hover:bg-darkHover transition">Duplicar</button>
        <button type="button" data-plan-ctx="del" class="w-full text-left px-3 py-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition">Borrar</button>
      `;
      document.body.appendChild(planCtx);
      let planCtxTarget = null;

      function hidePlanCtx() {
        planCtx.classList.add('hidden');
        planCtxTarget = null;
      }

      calendarContainer.addEventListener('contextmenu', (e) => {
        if (reading() || !isGantt()) return;
        const bar = e.target.closest('[data-plan-open]');
        if (!bar) { hidePlanCtx(); return; }
        e.preventDefault();
        planTip.classList.add('hidden');
        planCtxTarget = { id: bar.dataset.planOpen, year: Number(bar.dataset.planYear) };
        planCtx.querySelector('[data-plan-ctx="done"]').classList.toggle('hidden', !isYearGantt());
        planCtx.classList.remove('hidden');
        planCtx.style.left = Math.max(8, Math.min(e.clientX, innerWidth - planCtx.offsetWidth - 8)) + 'px';
        planCtx.style.top = Math.max(8, Math.min(e.clientY, innerHeight - planCtx.offsetHeight - 8)) + 'px';
      });

      planCtx.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-plan-ctx]');
        if (!btn || !planCtxTarget) return;
        const it = planItems().find(p => p.x.id === planCtxTarget.id && p.y === planCtxTarget.year);
        const action = btn.dataset.planCtx;
        hidePlanCtx();
        if (!it) return;

        pushPlanUndo();
        if (action === 'done') {
          const g = goals[it.key].find(g => g.id === it.x.id);
          g.done = !g.done;
          saveGoals(); render();
        } else if (action === 'del') {
          goals[it.key] = (goals[it.key] || []).filter(g => g.id !== it.x.id);
          saveGoals(); render();
          showToast('Plan borrado');
        } else if (action === 'dup') {
          const at = it.stop;
          const key = planKey(at);
          goals[key] = (goals[key] || []).concat({
            ...it.x, id: newId(), m: at % 12, d: it.stop - it.start
          });
          saveGoals(); render();
          showToast('Plan duplicado');
        }
      });

      document.addEventListener('click', (e) => { if (!planCtx.contains(e.target)) hidePlanCtx(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hidePlanCtx(); });
      window.addEventListener('scroll', hidePlanCtx, true);

      // --- Interacciones de Tareas y Año ---
      calendarContainer.addEventListener('click', (e) => {
        const edit = e.target.closest('[data-task-edit]');
        if (edit) {
          const t = tasks.find(x => sameId(x.id,edit.dataset.taskEdit));
          if (t) openTaskModal(t);
          return;
        }
        const tab = e.target.closest('[data-list-tab]');
        if (tab) { setActiveList(tab.dataset.listTab); return; }
        if (e.target.closest('[data-list-new]')) {
          const label = (window.prompt('Nombre de la nueva lista') || '').trim().slice(0, 40);
          if (!label) return;
          const key = 'l' + Date.now().toString(36);
          lists.push({ key, label });
          if (Array.isArray(taskLists)) { taskLists.push(key); saveTaskLists(); }
          if (!isDesktop()) setActiveList(key);
          saveLists(); setActiveList(key);
          return;
        }
        const ren = e.target.closest('[data-list-rename]');
        if (ren) {
          const l = lists.find(x => x.key === (ren.getAttribute('data-list-rename') || activeList));
          const label = (window.prompt('Nuevo nombre', l.label) || '').trim().slice(0, 40);
          if (label) { l.label = label; saveLists(); render(); }
          return;
        }
        const delList = e.target.closest('[data-list-del]');
        if (delList) {
          if (lists.length <= 1) return;
          const gone = lists.find(x => x.key === (delList.getAttribute('data-list-del') || activeList));
          const rest = lists.filter(l => l.key !== gone.key);
          if (!window.confirm(`¿Borrar la lista "${gone.label}"? Sus tareas pasan a "${rest[0].label}".`)) return;
          tasks.forEach(t => { if (t.status === gone.key) t.status = rest[0].key; });
          lists = rest;
          if (Array.isArray(taskLists)) { taskLists = taskLists.filter(k => k !== gone.key); saveTaskLists(); }
          saveLists(); saveTasks(); setActiveList(gone.key === activeList ? rest[0].key : activeList);
          showToast('Lista eliminada');
          return;
        }
        const plain = e.target.closest('[data-plain-day]');
        if (plain) { goToDay(plain.dataset.plainDay); return; }
        const monthBtn = e.target.closest('[data-year-month]');
        if (monthBtn) {
          const d = new Date(state.currentDate.getFullYear(), Number(monthBtn.dataset.yearMonth), 1);
          state.currentDate = d;
          state.selectedAgendaDateStr = toDateStr(d);
          state.view = 'month';
          localStorage.setItem(STORAGE_VIEW_KEY, 'month');
          render();
          return;
        }
        const gToggle = e.target.closest('[data-goal-toggle]');
        if (gToggle) {
          const g = (goals[gToggle.dataset.goalMonth] || []).find(x => x.id === gToggle.dataset.goalToggle);
          if (g) { g.done = !g.done; saveGoals(); render(); }
          return;
        }
        const gDel = e.target.closest('[data-goal-del]');
        if (gDel) {
          const k = gDel.dataset.goalMonth;
          goals[k] = (goals[k] || []).filter(x => x.id !== gDel.dataset.goalDel);
          if (!goals[k].length) delete goals[k];
          saveGoals(); render();
        }
      });

      function setActiveList(key) { activeList = key; localStorage.setItem('cal_active_list', key); render(); }

      calendarContainer.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        const ti = e.target.closest('[data-task-add]');
        if (ti) {
          const title = ti.value.trim();
          if (!title) return;
          const status = ti.dataset.taskAdd;
          tasks.push({ id: newId(), title, status, cat: '', due: '', notes: '' });
          saveTasks(); render();
          const again = calendarContainer.querySelector(`[data-task-add="${status}"]`);
          if (again) again.focus();
          return;
        }
        const gi = e.target.closest('[data-goal-add]');
        if (gi) {
          const text = gi.value.trim();
          if (!text) return;
          const key = gi.dataset.goalAdd;
          (goals[key] = goals[key] || []).push({ id: newId(), text, done: false, cat: filterCat() });
          saveGoals(); render();
          const again = calendarContainer.querySelector(`[data-goal-add="${key}"]`);
          if (again) again.focus();
        }
      });

      // --- Modal de tarea ---
      const taskModal = document.getElementById('taskModal');
      const taskModalTitle = document.getElementById('taskModalTitle');
      const taskForm = document.getElementById('taskForm');
      const taskIdInput = document.getElementById('taskIdInput');
      const taskTitleInput = document.getElementById('taskTitleInput');
      const taskStatusInput = document.getElementById('taskStatusInput');
      const taskCatInput = document.getElementById('taskCatInput');
      const taskDueInput = document.getElementById('taskDueInput');
      const taskNotesInput = document.getElementById('taskNotesInput');
      const deleteTaskBtn = document.getElementById('deleteTaskBtn');

      function fillTaskCatOptions() {
        const prev = taskCatInput.value;
        taskCatInput.innerHTML = '<option value="">Sin categoría</option>' +
          Object.keys(CATS).map(k => `<option value="${k}">${escapeHtml(CATS[k].label)}</option>`).join('');
        if (prev && CATS[prev]) taskCatInput.value = prev;
      }
      fillTaskCatOptions();

      function openTaskModal(t = null) {
        taskModalTitle.textContent = t ? 'Editar tarea' : 'Nueva tarea';
        taskIdInput.value = t ? t.id : '';
        taskTitleInput.value = t ? t.title : '';
        taskStatusInput.innerHTML = lists.map(c => `<option value="${c.key}">${escapeHtml(c.label)}</option>`).join('');
        taskStatusInput.value = t ? t.status : (activeList || lists[0].key);
        taskCatInput.value = t ? (t.cat || '') : '';
        taskDueInput.value = t ? (t.due || '') : '';
        taskNotesInput.value = t ? (t.notes || '') : '';
        deleteTaskBtn.classList.toggle('hidden', !t);
        taskModal.classList.remove('hidden');
        setTimeout(() => taskTitleInput.focus(), 50);
      }
      function closeTaskModal() { taskModal.classList.add('hidden'); }

      taskForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = taskTitleInput.value.trim();
        if (!title) return;
        const id = taskIdInput.value;
        const payload = {
          ...(tasks.find(x => sameId(x.id,id)) || {}),
          id: tasks.find(i=>sameId(i.id,id))?.id ?? newId(), title,
          status: taskStatusInput.value, cat: taskCatInput.value,
          due: taskDueInput.value, notes: taskNotesInput.value.trim(),
          done: !!(tasks.find(x => sameId(x.id,id)) || {}).done
        };
        const idx = tasks.findIndex(x => sameId(x.id,id));
        if (idx !== -1) tasks[idx] = payload; else tasks.push(payload);
        saveTasks(); closeTaskModal(); render();
        showToast(id ? 'Tarea actualizada' : 'Tarea guardada');
      });
      deleteTaskBtn.addEventListener('click', () => {
        const id = taskIdInput.value;
        if (!id) return;
        tasks = tasks.filter(x => !sameId(x.id,id));
        saveTasks(); closeTaskModal(); render();
        showToast('Tarea eliminada');
      });
      document.getElementById('closeTaskModalBtn').addEventListener('click', closeTaskModal);
      document.getElementById('cancelTaskBtn').addEventListener('click', closeTaskModal);
      taskModal.addEventListener('click', (e) => { if (e.target === taskModal) closeTaskModal(); });

      // --- Doble clic en un evento del panel: marcar como hecho ---
      const onAgendaDblClick = (e) => {
        if (e.target.closest('button')) return;
        const card = e.target.closest('[data-agenda-card]');
        if (!card) return;
        setStatus('event', card.dataset.agendaCard, 'done');
      };
      dayAgendaList.addEventListener('dblclick', onAgendaDblClick);
      dayRemindersList.addEventListener('dblclick', onAgendaDblClick);

      // --- Teclado: 1 semana · 2 mes · 3 año · 4 tareas · flechas entre días ---
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { closeTaskModal(); return; }
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        const ae = document.activeElement;
        const typing = ae && (['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName) || ae.isContentEditable);
        const modalOpen = planDialog.open || !eventModal.classList.contains('hidden') || !taskModal.classList.contains('hidden') || !statsModal.classList.contains('hidden');
        if (typing || modalOpen) return;

        if (e.key === 'Escape') return;
        const viewKeys = { '1': 'day', '2': 'week', '3': 'month', '4': 'year', '5': 'plan', '6': 'tasks', '7': 'notes' };
        if (viewKeys[e.key]) {
          e.preventDefault();
          // otra vez 4 o 5: cambia de presentación sin moverse de año
          if (viewKeys[e.key] === state.view && (state.view === 'year' || state.view === 'plan')) {
            if (!e.repeat) {
              if (state.view === 'year') { state.yearMode = state.yearMode === 2 ? 1 : 2; localStorage.setItem('cal_year_mode', state.yearMode); }
              else { state.planMode = 1 - state.planMode; localStorage.setItem('cal_plan_mode', state.planMode); }
              render();
            }
            return;
          }
          if (state.selectedAgendaDateStr) state.currentDate = parseDateStr(state.selectedAgendaDateStr);
          state.view = viewKeys[e.key];
          localStorage.setItem(STORAGE_VIEW_KEY, state.view);
          render();
          return;
        }

        if (state.view === 'plan' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); (e.key === 'ArrowLeft' ? prevBtn : nextBtn).click(); return; }
        if (e.key === '-') { e.preventDefault(); todayBtn.click(); return; }
        const deltas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
        if (!(e.key in deltas)) return;
        if (!['day', 'month', 'week'].includes(state.view)) return;
        e.preventDefault();
        const base = parseDateStr(state.selectedAgendaDateStr || toDateStr(new Date()));
        base.setDate(base.getDate() + deltas[e.key]);
        state.selectedAgendaDateStr = toDateStr(base);
        state.currentDate = new Date(base);
        render();
      });

      desktopMQ.addEventListener('change', () => render());

      // Ctrl+Shift+F exporta la vista actual · Ctrl+Shift+S exporta el respaldo JSON · Ctrl+Shift+D lo importa (⌘ en Mac)
      window.addEventListener('keydown', (e) => {
        if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.altKey) return;
        const k = e.key.toLowerCase();
        if (k !== 's' && k !== 'd' && k !== 'f') return;
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        if (k === 's') exportJsonBtn.click();
        else if (k === 'f') exportCurrentView();
        else importJsonInput.click();
      }, true);

      document.getElementById('statsMenuBtn').addEventListener('click', () => {
        dataDropdown.classList.add('hidden');
        document.getElementById('statsBtn').click();
      });

      // --- PANTALLA COMPLETA ---
      document.getElementById('fullscreenBtn').addEventListener('click', () => {
        dataDropdown.classList.add('hidden');
        const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        if (p) p.catch(() => showToast('Este navegador no permite pantalla completa'));
        else showToast('Este navegador no permite pantalla completa');
      });

      // --- AVISOS (mientras la app está abierta) ---
      const canNotify = () => 'Notification' in window && Notification.permission === 'granted';
      function sendNotice(title, body, tag) {
        const options = { body, tag, icon: 'icon-192.png', vibrate: [200, 100, 200] };
        const fallback = () => { try { new Notification(title, options); } catch (e) { showToast(title); } };
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
          navigator.serviceWorker.ready.then(r => r.showNotification(title, options)).catch(fallback);
        } else fallback();
      }
      // Un aviso por cada evento con horario: 10 min antes, y si abres la app tarde, hasta 30 min después de la hora.
      function checkNotices() {
        if (!canNotify()) return;
        const now = new Date(), today = toDateStr(now);
        let sent = {};
        try { sent = JSON.parse(localStorage.getItem('cal_notified')) || {}; } catch (e) {}
        if (sent.day !== today) sent = { day: today, ids: [] };
        const minutes = now.getHours() * 60 + now.getMinutes();
        let changed = false;
        readBlock('events',today.slice(0,7)).filter(ev => ev.date === today && !ev.done && !ev.missed && !ev.allDay && /^\d{1,2}:\d{2}$/.test(ev.startTime || '')).forEach(ev => {
          const [h, m] = ev.startTime.split(':').map(Number);
          const left = h * 60 + m - minutes; // minutos que faltan (negativo = ya empezó)
          if (left <= 10 && left >= -30 && !sent.ids.includes(ev.id)) {
            const when = left > 1 ? `En ${left} min · ${ev.startTime}` : left >= -1 ? `Ahora · ${ev.startTime}` : `Empezó hace ${-left} min · ${ev.startTime}`;
            sendNotice(ev.title, when, ev.id + '-' + today);
            sent.ids.push(ev.id);
            changed = true;
          }
        });
        if (changed || sent.day !== today) { try { localStorage.setItem('cal_notified', JSON.stringify(sent)); } catch (e) { /* sin almacenamiento */ } }
      }
      document.getElementById('notifyBtn').addEventListener('click', () => {
        dataDropdown.classList.add('hidden');
        if (!('Notification' in window)) { showToast('Este navegador no admite avisos'); return; }
        Notification.requestPermission().then(p => {
          showToast(p === 'granted' ? 'Avisos activados' : 'Permiso de avisos no concedido');
          checkNotices();
        });
      });
      setInterval(checkNotices, 30000);
      setTimeout(checkNotices, 3000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNotices(); });

      // =========================================================
      // SEGUIMIENTO: hecho · no hecho · pasado al día siguiente
      // Un registro por actividad y por día; si cambias de opinión se actualiza.
      // status: 'done' | 'missed' | 'moved' | '' (anulado)
      // =========================================================
      const ICONS = {
        done: '<svg fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>',
        missed: '<svg fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>',
        move: '<svg fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 12h14m-6-6l6 6-6 6"/></svg>'
      };
      function actsHtml(item, kind, extra = '') {
        const btn = (act, on, title) => `<button type="button" data-act="${act}" data-kind="${kind}" data-id="${escapeAttr(item.id)}" title="${title}" aria-label="${title}" class="act act-${act} ${on ? 'is-on' : ''}">${ICONS[act]}</button>`;
        return `<span class="acts ${extra}">${btn('done', item.done, 'Hecho')}${btn('missed', item.missed, 'No hecho')}${btn('move', false, 'Pasar al día siguiente')}</span>`;
      }
      function stateClass(item) { return item.done ? 'opacity-50 line-through' : item.missed ? 'opacity-50' : ''; }
      function markHtml(item) {
        return (item.missed ? '<span class="mr-1">✕</span>' : '') +
          (item.moves ? `<span class="mr-1 font-normal" title="Veces que se ha pasado de día">↷${Number(item.moves) || 0}</span>` : '');
      }

      function saveLog() { try { storeBlocks('log',log); notifySync('log'); } catch (e) { showToast('Error al guardar el registro'); } }
      // Une dos registros: por cada actividad y día gana el cambio más reciente
      function mergeLog(a, b) {
        const m = new Map();
        a.concat(b).forEach(r => {
          if (!r || !r.id || !r.date) return;
          const old = m.get(r.id);
          if (!old || String(r.at) >= String(old.at)) m.set(r.id, r);
        });
        return Array.from(m.values()).sort((x, y) => String(x.id).localeCompare(String(y.id)));
      }
      function writeRecord(item, kind, date, status, to) {
        const rec = { id: `${item.id}@${date}`, item: item.id, kind, title: item.title, date, status, at: new Date().toISOString() };
        const color = kind === 'event' ? item.color : (CATS[item.cat] || {}).color;
        if (color) rec.color = color;
        if (to) rec.to = to;
        log = mergeLog(log, [rec]);
      }
      function nextDay(dateStr) { const d = parseDateStr(dateStr); d.setDate(d.getDate() + 1); return toDateStr(d); }

      function setStatus(kind, id, act) {
        const find = () => (kind === 'event' ? state.events : tasks).find(x => sameId(x.id,id));
        const item = find();
        if (!item) return;
        const today = toDateStr(new Date());
        const date = kind === 'event' ? item.date : (item.due && item.due <= today ? item.due : today);
        selectBlocks('log',[date.slice(0,7)]);
        const persist = () => { if (kind === 'event') saveEvents(); else saveTasks(); saveLog(); render(); };

        if (act === 'move') {
          const before = { ...item };
          const previous = log.find(r => r.id === `${id}@${date}`);
          const from = kind === 'event' ? item.date : (item.due && item.due >= today ? item.due : today);
          const to = nextDay(from);
          writeRecord(item, kind, date, 'moved', to);
          if (!item.origDate) item.origDate = date;
          item.moves = (item.moves || 0) + 1;
          item.done = false;
          delete item.missed;
          if (kind === 'event') item.date = to; else item.due = to;
          persist();
          const d = parseDateStr(to);
          showUndo(`Pasada al ${DAYS_FULL_ES[d.getDay()]} ${d.getDate()}`, () => {
            selectBlocks('log',[date.slice(0,7)]);
            if(kind==='event')selectBlocks('events',[date.slice(0,7),to.slice(0,7)]);
            const list = kind === 'event' ? state.events : tasks;
            const i = list.findIndex(x => sameId(x.id,id));
            if (i === -1) return;
            list[i] = before;
            writeRecord(before, kind, date, previous ? previous.status : '', previous && previous.to);
            persist();
          });
          return;
        }

        const on = !item[act];
        item.done = act === 'done' && on;
        if (act === 'missed' && on) item.missed = true; else delete item.missed;
        writeRecord(item, kind, date, on ? act : '');
        if (kind === 'task' && act === 'done') tasks = tasks.filter(x => !sameId(x.id,id)).concat(item);
        persist();
      }

      // Fase de captura: tocar un botón no abre el evento ni cambia de día
      document.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        setStatus(b.dataset.kind, b.dataset.id, b.dataset.act);
      }, true);

      // --- RESUMEN SEMANAL ---
      const statsModal = document.getElementById('statsModal');
      let statsMonday = null;
      function dayStats(dateStr,events,history) {
        const items = new Map();
        history.forEach(r => { if (r.date === dateStr && r.status) items.set(r.item, r.status); });
        events.forEach(ev => {
          if (ev.date !== dateStr) return;
          if (ev.done) items.set(ev.id, 'done');
          else if (ev.missed) items.set(ev.id, 'missed');
          else if (categoryOf(ev) === 'fest') items.delete(ev.id); // cumpleaños y festivos no cuentan como pendientes
          else items.set(ev.id, 'pending');
        });
        const c = { done: 0, moved: 0, missed: 0, pending: 0 };
        items.forEach(v => { if (v in c) c[v]++; });
        c.total = c.done + c.moved + c.missed + c.pending;
        return c;
      }
      function renderStats() {
        const today = toDateStr(new Date());
        const days = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = new Date(statsMonday); d.setDate(statsMonday.getDate() + i); return d; });
        const ms=days.map(d=>toDateStr(d).slice(0,7));
        const events=readMany('events',ms),history=readMany('log',ms);
        const rows = days.map((d, i) => ({ label: `${DAYS_SHORT_ES[i]} ${d.getDate()}`, date: toDateStr(d), ...dayStats(toDateStr(d),events,history) }));
        const first = days[0], last = days[6];
        document.getElementById('statsTitle').textContent = `${first.getDate()} ${MONTHS_ES[first.getMonth()].slice(0, 3)} – ${last.getDate()} ${MONTHS_ES[last.getMonth()].slice(0, 3)} ${last.getFullYear()}`;
        const sum = { done: 0, moved: 0, missed: 0, pending: 0, total: 0 };
        let full = 0;
        rows.filter(r => r.date <= today).forEach(r => {
          Object.keys(sum).forEach(k => { sum[k] += r[k]; });
          if (r.total && r.done === r.total) full++;
        });
        const colors = { done: '#10b981', moved: '#f59e0b', missed: '#ef4444', pending: '#a3a3a3' };
        const card = (value, label) => `<div class="rounded-xl border border-neutral-200 dark:border-darkBorder p-2 text-center"><p class="text-lg font-semibold">${value}</p><p class="text-[10px] text-neutral-500">${label}</p></div>`;
        const late = new Map();
        history.forEach(r => {
          if (r.status !== 'moved' || r.date < rows[0].date || r.date > rows[6].date) return;
          const x = late.get(r.item) || { title: r.title, n: 0 };
          x.n++;
          late.set(r.item, x);
        });
        const lateList = Array.from(late.values()).sort((a, b) => b.n - a.n).slice(0, 5);
        document.getElementById('statsBody').innerHTML = `
          <div class="grid grid-cols-4 gap-2">
            ${card(sum.total ? Math.round(sum.done / sum.total * 100) + '%' : '—', 'completado')}
            ${card(full, full === 1 ? 'día completo' : 'días completos')}
            ${card(sum.moved, sum.moved === 1 ? 'atraso' : 'atrasos')}
            ${card(sum.missed, 'sin hacer')}
          </div>
          <div class="space-y-2">
            ${rows.map(r => `
              <div class="flex items-center gap-2 ${r.date > today ? 'opacity-40' : ''}">
                <span class="w-12 shrink-0 ${r.date === today ? 'font-semibold' : 'text-neutral-500'}">${r.label}</span>
                <div class="flex-1 h-3 rounded-full overflow-hidden flex bg-neutral-100 dark:bg-darkBg">
                  ${Object.keys(colors).map(k => r[k] ? `<span style="width:${r[k] / r.total * 100}%;background:${colors[k]}"></span>` : '').join('')}
                </div>
                <span class="w-16 shrink-0 text-right text-neutral-500">${r.total ? `${r.done} de ${r.total}` : '—'}</span>
              </div>`).join('')}
          </div>
          <div class="flex flex-wrap gap-3 text-[11px] text-neutral-500">
            ${[['done', 'Hecho'], ['moved', 'Pasado'], ['missed', 'No hecho'], ['pending', 'Sin marcar']].map(([k, t]) => `<span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full" style="background:${colors[k]}"></span>${t}</span>`).join('')}
          </div>
          ${lateList.length ? `<div><p class="font-medium mb-1">Lo que más se atrasó</p>${lateList.map(x => `<div class="flex justify-between gap-3 py-0.5"><span class="truncate">${escapeHtml(x.title)}</span><span class="shrink-0 text-neutral-500">${x.n} ${x.n === 1 ? 'vez' : 'veces'}</span></div>`).join('')}</div>` : ''}`;
      }
      function closeStats() { statsModal.classList.add('hidden'); }
      document.getElementById('statsBtn').addEventListener('click', () => {
        statsMonday = getMondayOfWeek(state.view==='month'?parseDateStr(state.selectedAgendaDateStr):state.currentDate);
        renderStats();
        statsModal.classList.remove('hidden');
      });
      statsModal.addEventListener('click', (e) => {
        const b = e.target.closest('[data-stats]');
        if (e.target === statsModal || (b && b.dataset.stats === 'close')) { closeStats(); return; }
        if (b) { statsMonday.setDate(statsMonday.getDate() + (b.dataset.stats === 'next' ? 7 : -7)); renderStats(); }
      });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeStats(); });

      // --- PUENTE PARA LA SINCRONIZACIÓN (Firebase) ---
      // El módulo de abajo usa esto para leer/escribir datos y enterarse de los cambios.
      let syncFrame = 0;
      const sync = {
        cols: ['events', 'tasks', 'goals', 'lists', 'cats', 'log', 'diary'],
        mergeLog,
        get(col) {
          if(['events','diary','log'].includes(col))return readAll(col);
          return col==='tasks'?tasks:col==='goals'?goals:col==='cats'?customCats:lists;
        },
        set(col,val){
          if(['events','diary','log'].includes(col)){storeBlocks(col,val,monthsOf(col));active[col]=null;selectPeriod();}
          else if (col === 'tasks') { tasks = val; localStorage.setItem(STORAGE_TASKS_KEY, JSON.stringify(val)); }
          else if (col === 'goals') { planCache=null;goals = val; localStorage.setItem(STORAGE_GOALS_KEY, JSON.stringify(val)); }
          else if (col === 'cats') { customCats = val; localStorage.setItem(STORAGE_CATS_KEY, JSON.stringify(val)); applyCats(); renderCategoryUI(); }
          else { lists = val; localStorage.setItem(STORAGE_LISTS_KEY, JSON.stringify(val)); }
        },
        rerender(col) {
          if(col==='log' && statsModal.classList.contains('hidden'))return;
          if(col==='log' && statsMonday){renderStats();return}
          if (!syncFrame) syncFrame = requestAnimationFrame(() => { syncFrame = 0; render(); }); },
        toast: showToast,
        onChange: null
      };
      window.calendarSync = sync;
      function notifySync(col) { try { if (sync.onChange) sync.onChange(col); } catch (e) { /* no debe romper el guardado */ } }

      // --- INICIALIZACIÓN ---
      // --- FOTOGRAFÍA DE FONDO (solo tema Pétalo) ---
      // Se guarda como JPEG reducido en este navegador; no entra en los respaldos ni en la nube.
      const BG_KEY = 'cal_petalo_bg_v1';
      function applyPetaloBg() {
        let url = '';
        try { url = localStorage.getItem(BG_KEY) || ''; } catch (e) { url = ''; }
        if (url) htmlEl.style.setProperty('--petalo-photo', `url("${url}")`);
        else htmlEl.style.removeProperty('--petalo-photo');
        htmlEl.classList.toggle('has-photo', !!url);
      }
      function resizeImage(file, max = 1600) {
        return new Promise((resolve, reject) => {
          const src = URL.createObjectURL(file);
          const img = new Image();
          img.onload = () => {
            const s = Math.min(1, max / Math.max(img.width, img.height));
            const c = document.createElement('canvas');
            c.width = Math.round(img.width * s);
            c.height = Math.round(img.height * s);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            URL.revokeObjectURL(src);
            resolve(c.toDataURL('image/jpeg', 0.82));
          };
          img.onerror = () => { URL.revokeObjectURL(src); reject(new Error('imagen')); };
          img.src = src;
        });
      }
      const bgInput = document.createElement('input');
      bgInput.type = 'file';
      bgInput.accept = 'image/*';
      bgInput.className = 'hidden';
      document.body.appendChild(bgInput);
      bgInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        bgInput.value = '';
        if (!file) return;
        try {
          const url = await resizeImage(file);
          localStorage.setItem(BG_KEY, url);
          applyPetaloBg();
          dataDropdown.classList.add('hidden');
          showToast('Fotografía de fondo guardada');
        } catch (err) {
          showToast('No se pudo cargar la imagen');
        }
      });
      const bgMenu = document.createElement('div');
      bgMenu.innerHTML = `<button type="button" id="petaloBgBtn" class="w-full text-left px-3.5 py-2 hover:bg-neutral-100 dark:hover:bg-darkHover flex items-center gap-2 transition"><span class="w-1.5 h-1.5 rounded-full bg-rose-300"></span>Fotografía de fondo</button><button type="button" id="petaloBgClear" class="w-full text-left px-3.5 py-2 hover:bg-neutral-100 dark:hover:bg-darkHover flex items-center gap-2 transition"><span class="w-1.5 h-1.5 rounded-full bg-neutral-400"></span>Quitar fotografía</button>`;
      dataDropdown.insertBefore(bgMenu, dataDropdown.querySelector('.my-1'));
      document.getElementById('petaloBgBtn').addEventListener('click', () => bgInput.click());
      document.getElementById('petaloBgClear').addEventListener('click', () => {
        try { localStorage.removeItem(BG_KEY); } catch (e) { /* sin almacenamiento */ }
        applyPetaloBg();
        dataDropdown.classList.add('hidden');
        showToast('Fotografía quitada');
      });
      applyPetaloBg();

      initTheme();
      loadCats();
      try{migrate()}catch(err){alert('No se pudo migrar el historial. Conserva el respaldo y comprueba el espacio disponible.');throw err}
      const areas={agenda:['day','week','month','tasks'],planificacion:['year','plan'],archivo:['notes']};
      const page=document.body.dataset.page;
      const fileMode=location.protocol==='file:';
      const areaFor=v=>Object.keys(areas).find(k=>areas[k].includes(v));
      const params=new URLSearchParams(location.hash.slice(1));
      const initial=areaFor(params.get('v'))?params.get('v'):null;
      const readView=k=>areas[k].includes(localStorage.getItem('vista_'+k))?localStorage.getItem('vista_'+k):({agenda:isDesktop()?'month':'week',planificacion:'year',archivo:'notes'})[k];
      state.view=initial||readView(page);
      if(/^\d{4}-\d{2}-\d{2}$/.test(params.get('d'))) state.currentDate=parseDateStr(params.get('d'));
      state.planStart=state.currentDate.getFullYear();
      state.selectedAgendaDateStr=toDateStr(state.currentDate);
      function linkFor(k,v=readView(k)){
        const d=(state.view==='plan'&&state.planStart!==state.currentDate.getFullYear())?state.planStart+'-01-01':toDateStr(state.currentDate);
        return (fileMode?'':k+'.html')+'#v='+v+'&d='+d;
      }
      function updateAreas(){
        const k=areaFor(state.view);
        if(!fileMode && page!==k){location.assign(linkFor(k,state.view));return false}
        const hash='#v='+state.view+'&d='+toDateStr(state.currentDate);
        if(!fileMode && location.hash && location.hash!==hash)try{history.replaceState(null,'',location.pathname+hash)}catch{}
        if(k==='archivo' || state.view==='year')state.selectedAgendaDateStr=toDateStr(state.currentDate);
        if(state.view!=='plan')state.planStart=state.currentDate.getFullYear();
        localStorage.setItem('vista_'+k,state.view);
        document.querySelectorAll('a[data-area]').forEach(a=>{
          a.href=linkFor(a.dataset.area);
          a.setAttribute('aria-current',a.dataset.area===k?'page':'false');
        });
        document.querySelectorAll('[data-view]').forEach(b=>b.style.display=areas[k].includes(b.dataset.view)?'inline-block':'none');
        document.getElementById('archiveStats').hidden=k!=='archivo';
        
        document.title=({agenda:'Agenda',planificacion:'Planificación',archivo:'Archivo'})[k]+' · Calendario';
        return true;
      }
      document.querySelectorAll('a[data-area]').forEach(a=>a.addEventListener('click',e=>{
        if(fileMode && a.hash===location.hash){e.preventDefault();window.dispatchEvent(new Event('hashchange'))}
      }));
      window.addEventListener('hashchange',()=>{
        const q=new URLSearchParams(location.hash.slice(1));
        const v=q.get('v')||readView(page);
        if(!areaFor(v))return;
        if(/^\d{4}-\d{2}-\d{2}$/.test(q.get('d')))state.currentDate=parseDateStr(q.get('d'));
        state.selectedAgendaDateStr=toDateStr(state.currentDate);
        state.planStart=state.currentDate.getFullYear();
        state.view=v;render();
      });
      window.addEventListener('storage',e=>{
        if(!e.key?.startsWith(baseKey))return;
        const [, ,col,m]=e.key.split('.');
        if(active[col]?.includes(m)){ active[col]=null;render(); }
      });
      window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
      document.getElementById('archiveStats').onclick=()=>document.getElementById('statsBtn').click();

      loadTasksAndGoals();

      normalizeTasks();
      renderCategoryUI();
      render();
      setTimeout(runAutoBackup, 1500);
    })();
  