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
      local: 'Signed out. Your data is stored on this device. Sign in to access it on other devices.',
      ok: 'Synced.',
      syncing: 'Syncing…',
      offline: 'Offline. Changes will sync when you reconnect.'
    };
    let user = null, auth = null, db = null, Au = null, F = null;
    const pending=new Map(), ready=new Set(), failures=new Map();
    let epoch=0,lastError='',started=0;
    const labels={events:'events',tasks:'tasks',log:'history',diary:'notes',lists:'lists',goals:'goals',cats:'categories'};
    const retry=document.createElement('button');
    retry.id='retryCloud';retry.type='button';retry.hidden=true;
    retry.className='px-3 py-2 rounded-lg border text-xs';
    $('syncStatusText').after(retry);
    function refreshStatus(){
      const waiting=user?COLS.filter(c=>!ready.has(c)||pending.has(c)||dirty[c]):[];
      if(!waiting.length)started=0;
      else if(!started)started=Date.now();
      const slow=started && Date.now()-started>=15000;
      let status='local',detail='';
      if(lastError){status='error';detail=lastError}
      else if(user && failures.size){
        status='error';detail=Array.from(failures,([k,v])=>labels[k]+' · '+v).join(' / ');
      }else if(user && !navigator.onLine)status='offline';
      else if(user && waiting.length){
        status='syncing';
        detail=(slow?'Waiting for Firebase confirmation · ':'Syncing · ')+waiting.map(k=>labels[k]).join(', ');
        if(slow)detail+='. Your local changes are still in this browser.';
      }else if(user)status='ok';
      $('syncDot').style.background=DOT[status];
      $('syncStatusText').textContent=detail||TXT[status];
      retry.hidden=!(slow||status==='error'||status==='offline');
      retry.textContent=lastError?'Reload':'Retry';
    }
    retry.onclick=()=>{
      if(lastError){location.reload();return}
      if(!user||!navigator.onLine)return refreshStatus();
      if(!pending.size)attach(user);
      else if(F.disableNetwork && F.enableNetwork){
        retry.disabled=true;
        started=Date.now();
        F.disableNetwork(db).then(()=>F.enableNetwork(db)).catch(err=>{lastError=errText(err)})
          .finally(()=>{retry.disabled=false;refreshStatus()});
      }
      refreshStatus();
    };
    setInterval(()=>{if(started)refreshStatus()},2000);
    window.addEventListener('online',()=>{if(user&&failures.size)attach(user);refreshStatus()});
    window.addEventListener('offline',refreshStatus);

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
        case 'auth/user-not-found': return 'Incorrect email or password.';
        case 'auth/invalid-email': return 'Invalid email address.';
        case 'auth/too-many-requests': return 'Too many attempts. Please wait a moment.';
        case 'auth/network-request-failed': return 'Offline.';
        case 'auth/operation-not-allowed': return 'Email and password sign-in is disabled in Firebase.';
        default: return 'Sign-in failed (' + (code || 'error') + ').';
      }
    }
    function errText(e) {
      if (e && e.code === 'permission-denied') return 'Permission denied. Check Firestore rules.';
      return 'Sync failed (' + ((e && e.code) || 'error') + ').';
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
      timers[col] = setTimeout(() => push(col), 500);refreshStatus();
    };

    // ---------- Reglas de combinación ----------
    function valid(col, v) {
      if (col === 'goals') return v && typeof v === 'object' && !Array.isArray(v);
      if (col === 'lists') return Array.isArray(v) && v.length >= 1;
      return Array.isArray(v);
    }
    // Los bloques mensuales y el historial de la nube no comparten orden físico.
    function same(col,a,b){
      if(a===b)return true;
      if(!Array.isArray(a)||!Array.isArray(b)||!['log','diary','events'].includes(col))return JSON.stringify(a)===JSON.stringify(b);
      if(a.length!==b.length)return false;
      const counts=new Map();
      for(const row of a){const key=JSON.stringify(row);counts.set(key,(counts.get(key)||0)+1)}
      for(const row of b){const key=JSON.stringify(row),n=counts.get(key);if(!n)return false;counts.set(key,n-1)}
      return true;
    }

    // Primera time que este dispositivo se sincroniza: se unen los datos de ambos lados.
    function merge(col, local, remote) {
      if (col === 'log' || col === 'diary') return S.mergeLog(Array.isArray(local) ? local : [], remote);
      if (col === 'events' || col === 'tasks' || col === 'cats') {
        const m = new Map();
        const kid = (x) => x && (x.id ?? x.key);
        remote.forEach(x => { if (kid(x)!=null) m.set(String(kid(x)), x); });
        (Array.isArray(local) ? local : []).forEach(x => { if (kid(x)!=null) m.set(String(kid(x)), x); });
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
    async function push(col){
      if(!user||!db||!ready.has(col)||pending.has(col)||!dirty[col])return;
      clearTimeout(timers[col]);
      const token={v:ver[col]||0};
      pending.set(col,token);refreshStatus();
      try{
        const json=JSON.stringify(S.get(col));
        if(new TextEncoder().encode(json).length>=1048576)throw {code:'document-too-large'};
        await F.setDoc(F.doc(db,'usuarios',user.uid,'calendario',col),{json,updatedAt:F.serverTimestamp()});
        if(pending.get(col)!==token)return;
        failures.delete(col);
        if((ver[col]||0)===token.v)setDirty(col,false);
      }catch(err){
        if(pending.get(col)===token)failures.set(col,err.code==='document-too-large'?'Collection exceeds the document size limit. Export a backup.':errText(err));
      }finally{
        if(pending.get(col)===token){
          pending.delete(col);
          if(!failures.has(col)&&dirty[col])push(col);
          refreshStatus();
        }
      }
    }

    function onRemote(u, col, snap) {
      if (snap.metadata.hasPendingWrites) return;          // es el eco de lo que acabamos de subir
      if (snap.metadata.fromCache) { refreshStatus(); return; } // sin conexión: esperar al servidor
      let remote = null;
      if (snap.exists()) {
        try { remote = JSON.parse(snap.data().json); } catch (e) { remote = undefined; }
        if (remote === undefined || !valid(col, remote)) { failures.set(col,'Unexpected data format.'); refreshStatus(); return; }
      }
      ready.add(col);
      if(pending.has(col)&&!['log','diary'].includes(col))return;
      failures.delete(col);
      const local = S.get(col);
      const firstKey = 'minimal_calendar_synced_' + u.uid + '_' + col;
      const first = !localStorage.getItem(firstKey);
      let result;
      if (remote === null) result = local;                 // la nube está vacía: se sube lo de este dispositivo
      else if (first || col === 'log' || col === 'diary') result = merge(col, local, remote);  // primera time (y el registro siempre): unir
      else if (dirty[col]) result = local;                 // hay cambios locales sin enviar: ganan
      else result = remote;                                // normal: manda la nube
      try { localStorage.setItem(firstKey, '1'); } catch (e) {}

      const changedLocal=!same(col,result,local);
      if(changedLocal){S.set(col,result);S.rerender(col)}
      if(remote===null||!same(col,result,remote)){
        if(pending.has(col)){
          if(changedLocal)S.onChange(col);
        }else{setDirty(col,true);push(col)}
      }else if(!pending.has(col)){clearTimeout(timers[col]);setDirty(col,false)}
      refreshStatus();
    }

    let unsubs=[];
    function detach(){
      epoch++;
      unsubs.forEach(f=>{try{f()}catch{}});
      unsubs=[];ready.clear();failures.clear();pending.clear();started=0;
      Object.values(timers).forEach(clearTimeout);
    }
    function attach(u){
      detach();
      const generation=epoch;
      for(const col of COLS){
        const ref=F.doc(db,'usuarios',u.uid,'calendario',col);
        const fail=err=>{
          if(epoch!==generation)return;
          ready.delete(col);
          failures.set(col,err.name==='QuotaExceededError'?'Local storage full.':errText(err));
          refreshStatus();
        };
        unsubs.push(F.onSnapshot(ref,{includeMetadataChanges:true},snap=>{
          if(generation!==epoch)return;
          try{onRemote(u,col,snap)}catch(err){fail(err)}
        },fail));
      }
      refreshStatus();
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
      lastError = 'Firebase could not load. The calendar still works on this device.';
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
          S.toast('Signed in');
        } catch (err) {
          $('syncError').textContent = authMsg(err.code);
        } finally {
          $('syncSubmit').disabled = false;
        }
      });

      $('syncSignOutBtn').addEventListener('click', async () => {
        try { await Au.signOut(auth); closeModal(); S.toast('Signed out'); } catch (e) {}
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