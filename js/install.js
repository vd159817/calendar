(() => {
  let promptEvent, installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  const byId = id => document.getElementById(id);
  function refresh() {
    if (!byId('installStatus')) return;
    byId('installStatus').textContent = installed ? 'Calendar is installed or running in app mode.' :
      promptEvent ? 'Chrome is ready to install Calendar.' :
      'Chrome has not offered installation yet. Check your app list first. If Calendar is missing, use a regular Chrome tab, interact with the calendar and try again. On Android, look for Add to Home screen or Install and create shortcut in the Chrome menu.';
    byId('installNow').style.display = promptEvent && !installed ? 'inline-block' : 'none';
  }
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    promptEvent = e;
    refresh();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    promptEvent = null;
    refresh();
  });
  document.addEventListener('DOMContentLoaded', () => {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-labelledby','installTitle');
    dialog.style.cssText='margin:auto;width:min(90vw,380px);padding:22px;border-radius:18px;background:#191d25;color:#f5f7fb;font:14px/1.5 system-ui;max-height:85dvh;overflow:auto';
    dialog.innerHTML = `<form method="dialog"><button style="float:right;padding:5px;color:#9edaff">Close</button></form>
      <h2 id="installTitle" style="font-size:19px;font-weight:600">Install Calendar</h2>
      <p id="installStatus" aria-live="polite" style="margin:16px 0"></p>
      <button id="installNow" style="background:#a3dfff;color:#102033;padding:10px 18px;border-radius:10px;font-weight:600">Install app</button>
      <div style="margin-top:20px;padding-top:14px;border-top:1px solid #424955;color:#b5c5da">Installation checks</div>
      <div style="line-height:2" aria-live="polite"><div id="secureCheck"></div><div id="manifestCheck"></div><div id="workerCheck"></div></div>
      <button id="checkAgain" style="margin-top:12px;color:#9edaff">Check again</button>`;
    document.body.append(dialog);
    async function check() {
      refresh();
      byId('secureCheck').textContent = isSecureContext ? 'Secure connection ✓' : 'Open the HTTPS version';
      byId('workerCheck').textContent = 'Checking service worker…';
      byId('manifestCheck').textContent = 'Checking app files…';
      navigator.serviceWorker?.getRegistration().then(r => {
        byId('workerCheck').textContent = r?.active ? 'Service worker active ✓' : 'Service worker pending or missing. Reload and retry.';
      }).catch(()=>byId('workerCheck').textContent='Service worker unavailable');
      if (!navigator.serviceWorker) byId('workerCheck').textContent='Service worker unavailable';
      try {
        const url = document.querySelector('link[rel=manifest]').href;
        const res = await fetch(url,{cache:'no-store'});
        if (!res.ok) throw Error();
        const m = await res.json();
        if (!m.name || new URL(m.start_url,url).href !== new URL('agenda.html',location.href).href) throw Error();
        byId('manifestCheck').textContent='Manifest loaded ✓ · Checking icons…';
        await Promise.all([192,512].map(async n => {
          const img = new Image();
          img.src = new URL(m.icons.find(i=>i.sizes===n+'x'+n).src,url);
          await img.decode();
          if (img.naturalWidth!==n || img.naturalHeight!==n) throw Error();
        }));
        byId('manifestCheck').textContent='Manifest and icons loaded ✓';
      } catch {
        byId('manifestCheck').textContent='Check manifest.json, start URL and app icons.';
      }
    }
    byId('installTop').onclick = byId('calendarInstall').onclick = () => {
      byId('dataDropdown').classList.add('hidden');
      dialog.showModal();
      check();
    };
    byId('checkAgain').onclick = check;
    byId('installNow').onclick = async () => {
      const event = promptEvent;
      if (!event) return;
      promptEvent = null;
      refresh();
      try {
        await event.prompt();
        const choice = await event.userChoice;
        if (choice.outcome === 'accepted' && !installed) byId('installStatus').textContent='Installation requested. Check your app list.';
      } catch { byId('installStatus').textContent='Chrome could not open the prompt. Reload and try again.'; }
    };
  });
})();
