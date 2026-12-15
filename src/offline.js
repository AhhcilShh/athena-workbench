import { icon } from './views.js';

const scope = new URL('../', import.meta.url).href;
const workerURL = new URL('sw.js', scope).href;
const prefix = 'athena-workbench:offline:' + scope + ':';

async function registration() {
  const reg = await navigator.serviceWorker.getRegistration(scope);
  if (!reg || reg.scope !== scope) return null;
  const worker = reg.installing || reg.waiting || reg.active;
  if (worker && worker.scriptURL !== workerURL) {
    throw new Error('Another application manages offline storage for this address.');
  }
  return reg;
}

function activated(worker) {
  return new Promise((resolve, reject) => {
    function check() {
      if (worker.state !== 'activated' && worker.state !== 'redundant') return;
      worker.removeEventListener('statechange', check);
      if (worker.state === 'activated') resolve();
      else reject(new Error('Check your connection and free space, then try again.'));
    }
    worker.addEventListener('statechange', check);
    check();
  });
}

function hasFiles(worker) {
  return new Promise(resolve => {
    if (!worker) return resolve(false);
    const channel = new MessageChannel();
    const finish = result => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(result);
    };
    const timer = setTimeout(() => finish(false), 5000);
    channel.port1.onmessage = event => finish(event.data === true);
    worker.postMessage('check-offline-assets', [channel.port2]);
  });
}

async function clearOffline(reg) {
  if (reg) await reg.unregister();
  const names = await caches.keys();
  await Promise.all(names.filter(n => n.startsWith(prefix)).map(n => caches.delete(n)));
}

export async function initOffline(button, toast) {
  if (!button) return;
  let saved = false;
  let busy = false;
  let checkId = 0;

  function display(label, glyph, title, disabled = false) {
    button.hidden = false;
    button.innerHTML = icon(glyph) + '<span>' + label + '</span>';
    button.disabled = disabled;
    button.title = title;
    button.setAttribute('aria-pressed', String(saved));
  }
  function render() {
    if (saved) display('Available offline', 'check', 'Remove the offline app files. Saved records will stay on this device.');
    else display('Save for offline', 'download', 'Download all tools for offline use on this device.');
  }

  async function refresh() {
    if (busy) return;
    const id = ++checkId;
    try {
      const reg = await registration();
      const ready = await hasFiles(reg?.active);
      if (id !== checkId || busy) return;
      saved = ready;
      render();
    } catch {
      if (id === checkId && !busy) display('Offline unavailable', 'download', 'Allow site storage to use offline mode.', true);
    }
  }

  if (!('serviceWorker' in navigator) || !('caches' in window) || !isSecureContext) {
    display('Offline unavailable', 'download', 'Offline mode requires HTTPS or localhost and a supported browser.', true);
    return;
  }
  display('Checking offline', 'clock', 'Checking the installed copy.', true);
  button.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    ++checkId;
    display(saved ? 'Removing files…' : 'Saving tools…', 'clock', 'Updating offline storage.', true);
    try {
      const existing = await registration();
      if (saved) {
        await clearOffline(existing);
        saved = false;
        toast('Offline app files removed. Saved records are unchanged.');
      } else {
        // Unregister an incomplete installation so the same release can be reinstalled.
        if (existing && !await hasFiles(existing.active)) await clearOffline(existing);
        const reg = await navigator.serviceWorker.register(workerURL, { scope, updateViaCache: 'none' });
        const worker = reg.installing || reg.waiting || reg.active;
        if (!worker) throw new Error('Offline installation is unavailable.');
        await activated(worker);
        saved = await hasFiles(worker);
        if (!saved) throw new Error('Offline files could not be verified.');
        toast('All tools saved for offline use on this device.');
      }
    } catch {
      toast('Could not update offline files. Check your connection and browser storage.', 'error');
    } finally {
      busy = false;
      render();
    }
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (saved && !busy) toast('An updated offline copy is ready. Reload when you finish your work.');
    refresh();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  await refresh();
}
