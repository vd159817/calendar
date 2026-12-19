(async()=>{

    const S = window.calendarSync;
    const $ = (id) => document.getElementById(id);

    const firebaseConfig = {
      apiKey: "AIzaSyBF1Cp1IrWH8P-O5O6Wh2waGXh1UPBVd8c",
      authDomain: "calendario-ad783.firebaseapp.com",
      projectId: "calendario-ad783",
      storageBucket: "calendario-ad783.firebasestorage.app",
      messagingSenderId: "982719330860",
      appId: "1:982719330860:web:7e855398ca2b2d5c566f89"
    };
    const SDK = 'https://www.gstatic.com/firebasejs/13.1.0/';
    const COLS = S.cols;

    // ---------- Estado y avisos ----------
    const DOT = { local: '#a3a3a3', ok: '#10b981', syncing: '#f59e0b', offline: '#f59e0b', error: '#ef4444' };
    const TXT = {
      local: 'Sin sesión: tus datos solo están en este dispositivo. Inicia sesión para verlos también en tus otros dispositivos.',
      ok: 'Sincronizado.',
      syncing: 'Sincronizando…',
      offline: 'Sin conexión: tus cambios se enviarán cuando vuelva internet.'
    };
    let user = null, auth = null, db = null, Au = null, F = null;
    let inflight = 0, lastError = '';

    function refreshStatus() {
      let s;
      if (!user) s = 'local';
      else if (lastError) s = 'error';
      else if (!navigator.onLine) s = 'offline';
      else if (inflight > 0) s = 'syncing';
      else s = 'ok';
      $('syncDot').style.background = DOT[s];
      $('syncStatusText').textContent = s === 'error' ? lastError : TXT[s];
    }
    window.addEventListener('online', refreshStatus);
    window.addEventListener('offline', refreshStatus);

    // ---------- Modal ----------
    const modal = $('syncModal');
    function renderModalState() {
      $('syncForm').classList.toggle('hidden', !!user);
      $('syncSignedIn').classList.toggle('hidden', !user);
      if (user) $('syncUserEmail').textContent = user.email || '';
    }
    function openModal() { renderModalState(); refreshStatus(); modal.classList.remove('hidden'); if (!user) setTimeout(() => $('syncEmail').focus(), 50); }
    function closeModal() { modal.classList.add('hidden'); }
    $('syncBtn').addEventListener('click', openModal);
    $('closeSyncModalBtn').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

    function authMsg(code) {
      switch (code) {
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found': return 'Correo o contraseña incorrectos.';
        case 'auth/invalid-email': return 'El correo no es válido.';
        case 'auth/too-many-requests': return 'Demasiados intentos. Espera un momento.';
        case 'auth/network-request-failed': return 'Sin conexión.';
        case 'auth/operation-not-allowed': return 'El acceso con correo y contraseña no está activado en Firebase.';
        default: return 'No se pudo iniciar sesión (' + (code || 'error') + ').';
      }
    }
    function errText(e) {
      if (e && e.code === 'permission-denied') return 'Permiso denegado: revisa las reglas de Firestore.';
      return 'No se pudo sincronizar (' + ((e && e.code) || 'error') + ').';
    }

    // ---------- Marcas de "cambios sin enviar" ----------
    const DKEY = 'minimal_calendar_dirty_v1';
    let dirty = {};
    try { dirty = JSON.parse(localStorage.getItem(DKEY)) || {}; } catch (e) { dirty = {}; }
    function setDirty(col, v) { dirty[col] = v; try { localStorage.setItem(DKEY, JSON.stringify(dirty)); } catch (e) {} }

    const ver = {}, timers = {};
    S.onChange = (col) => {
      ver[col] = (ver[col] || 0) + 1;
      setDirty(col, true);
      clearTimeout(timers[col]);
      timers[col] = setTimeout(() => push(col), 500);
    };

    // ---------- Reglas de combinación ----------
    function valid(col, v) {
      if (col === 'goals') return v && typeof v === 'object' && !Array.isArray(v);
      if (col === 'lists') return Array.isArray(v) && v.length >= 1;
      return Array.isArray(v);
    }
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    // Primera vez que este dispositivo se sincroniza: se unen los datos de ambos lados.
    function merge(col, local, remote) {
      if (col === 'log' || col === 'diary') return S.mergeLog(Array.isArray(local) ? local : [], remote);
      if (col === 'events' || col === 'tasks' || col === 'cats') {
        const m = new Map();
        const kid = (x) => x && (x.id || x.key);
        remote.forEach(x => { if (kid(x)) m.set(kid(x), x); });
        (Array.isArray(local) ? local : []).forEach(x => { if (kid(x)) m.set(kid(x), x); });
        return Array.from(m.values());
      }
      if (col === 'goals') {
        const out = {}, l = local && typeof local === 'object' ? local : {};
        new Set([...Object.keys(remote), ...Object.keys(l)]).forEach(k => {
          const m = new Map();
          (remote[k] || []).forEach(g => { if (g && g.id) m.set(g.id, g); });
          (l[k] || []).forEach(g => { if (g && g.id) m.set(g.id, g); });
          out[k] = Array.from(m.values());
        });
        return out;
      }
      return remote; // listas: manda la nube
    }

    // ---------- Subir / bajar ----------
    async function push(col) {
      if (!user || !db) return;
      const u = user, v = ver[col] || 0, val = S.get(col);
      inflight++; refreshStatus();
      try {
        await F.setDoc(F.doc(db, 'usuarios', u.uid, 'calendario', col),
          { json: JSON.stringify(val), updatedAt: F.serverTimestamp() });
        if ((ver[col] || 0) === v) setDirty(col, false);
        lastError = '';
      } catch (e) {
        console.error(e); lastError = errText(e);
      } finally {
        inflight--; refreshStatus();
      }
    }

    function onRemote(u, col, snap) {
      if (snap.metadata.hasPendingWrites) return;          // es el eco de lo que acabamos de subir
      if (snap.metadata.fromCache) { refreshStatus(); return; } // sin conexión: esperar al servidor
      let remote = null;
      if (snap.exists()) {
        try { remote = JSON.parse(snap.data().json); } catch (e) { remote = undefined; }
        if (remote === undefined || !valid(col, remote)) { lastError = 'Los datos de la nube están dañados (' + col + ').'; refreshStatus(); return; }
      }
      lastError = '';
      const local = S.get(col);
      const firstKey = 'minimal_calendar_synced_' + u.uid + '_' + col;
      const first = !localStorage.getItem(firstKey);
      let result;
      if (remote === null) result = local;                 // la nube está vacía: se sube lo de este dispositivo
      else if (first || col === 'log' || col === 'diary') result = merge(col, local, remote);  // primera vez (y el registro siempre): unir
      else if (dirty[col]) result = local;                 // hay cambios locales sin enviar: ganan
      else result = remote;                                // normal: manda la nube
      try { localStorage.setItem(firstKey, '1'); } catch (e) {}

      const changedLocal = !same(result, local);
      if (changedLocal) { S.set(col, result); }
      if (remote === null || !same(result, remote)) push(col);
      else setDirty(col, false);
      if (changedLocal) S.rerender();
      refreshStatus();
    }

    let unsubs = [];
    function detach() { unsubs.forEach(f => { try { f(); } catch (e) {} }); unsubs = []; }
    function attach(u) {
      detach();
      COLS.forEach(col => {
        const ref = F.doc(db, 'usuarios', u.uid, 'calendario', col);
        unsubs.push(F.onSnapshot(ref, (snap) => onRemote(u, col, snap), (err) => {
          console.error(err); lastError = errText(err); refreshStatus();
        }));
      });
    }

    // ---------- Cargar Firebase ----------
    try {
      const [A, AuthM, FsM] = await Promise.all([
        import(SDK + 'firebase-app.js'),
        import(SDK + 'firebase-auth.js'),
        import(SDK + 'firebase-firestore.js')
      ]);
      Au = AuthM; F = FsM;
      const app = A.initializeApp(firebaseConfig);
      auth = Au.getAuth(app);
      db = F.getFirestore(app);
    } catch (e) {
      console.error(e);
      lastError = 'No se pudo cargar Firebase. El calendario sigue funcionando solo en este dispositivo.';
      refreshStatus();
    }

    if (auth) {
      $('syncForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        $('syncError').textContent = '';
        $('syncSubmit').disabled = true;
        try {
          await Au.signInWithEmailAndPassword(auth, $('syncEmail').value.trim(), $('syncPass').value);
          $('syncPass').value = '';
          closeModal();
          S.toast('Sesión iniciada');
        } catch (err) {
          $('syncError').textContent = authMsg(err.code);
        } finally {
          $('syncSubmit').disabled = false;
        }
      });

      $('syncSignOutBtn').addEventListener('click', async () => {
        try { await Au.signOut(auth); closeModal(); S.toast('Sesión cerrada'); } catch (e) {}
      });

      Au.onAuthStateChanged(auth, (u) => {
        user = u; lastError = ''; detach();
        if (u) attach(u);
        renderModalState(); refreshStatus();
      });
    } else {
      $('syncForm').addEventListener('submit', (e) => e.preventDefault());
    }
    refreshStatus();
  
})();