import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const script = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const scope = 'https://example.org/athena-workbench/';

function worker() {
  const store = new Map();
  const handlers = {};
  const self = {
    registration: { scope },
    addEventListener: (name, fn) => { handlers[name] = fn; },
    skipWaiting() { this.skipped = true; },
    clients: { claim() { self.claimed = true; } }
  };
  const caches = {
    open: async name => {
      if (!store.has(name)) store.set(name, []);
      return {
        addAll: requests => { store.set(name, Array.from(requests)); },
        keys: () => store.get(name)
      };
    },
    keys: () => Array.from(store.keys()),
    has: name => store.has(name),
    delete: name => store.delete(name),
    match: async (url, { cacheName }) => store.get(cacheName)?.find(r => r.url === url)
  };
  runInNewContext(script, { self, caches, Request, URL, fetch: () => 'network' });

  async function emit(name, event = {}) {
    let job;
    handlers[name]({ ...event, waitUntil: p => { job = p; }, respondWith: p => { job = p; } });
    return job;
  }
  async function status() {
    let result;
    await emit('message', { data: 'check-offline-assets', ports: [{ postMessage: ok => { result = ok; } }] });
    return result;
  }
  return { emit, store, self, status };
}

test('offline install only saves static workbench assets under the current scope', async () => {
  const { emit, store, self, status } = worker();
  assert.equal(await status(), false);
  await emit('install');
  assert.equal(self.skipped, true);
  assert.equal(await status(), true);
  const files = [...store.values()][0];
  assert.equal(files.length, 19);
  assert.ok(files.every(request => request.url.startsWith(scope) && request.method === 'GET'));
  assert.ok(files.some(request => request.url.endsWith('/src/vendor/pdf-lib.js')));
  files.pop();
  assert.equal(await status(), false);
});

test('updating an offline copy only removes old versions in the same scope', async () => {
  const { emit, store, self } = worker();
  const foreign = 'athena-workbench:offline:https://example.org/other/:1';
  const old = 'athena-workbench:offline:' + scope + ':1';
  store.set(foreign, []);
  store.set(old, []);
  store.set('other-app', []);
  await emit('install');
  await emit('activate');
  assert.equal(self.claimed, true);
  assert.equal(store.has(old), false);
  assert.equal(store.has(foreign), true);
  assert.equal(store.has('other-app'), true);
  assert.equal(store.size, 3);
});

test('offline fetch only intercepts allowed GET requests and supports deep links', async () => {
  const { emit } = worker();
  await emit('install');
  const fetchURL = (url, mode = 'navigate', method = 'GET') => emit('fetch', { request: { url, mode, method } });
  assert.equal((await fetchURL(scope + '?lang=id#merge')).url, scope + 'index.html');
  assert.equal((await fetchURL(scope + 'src/app.js', 'cors')).url, scope + 'src/app.js');
  assert.equal(await fetchURL(scope + 'src/app.js?data=1', 'cors'), undefined);
  assert.equal(await fetchURL(scope + 'src/app.js', 'cors', 'POST'), undefined);
  assert.equal(await fetchURL('https://example.org/other/index.html'), undefined);
  assert.equal(await fetchURL(scope + 'export.csv'), undefined);
});
