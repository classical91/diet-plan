import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../work-meals-app.js', import.meta.url), 'utf8');
const KEY = 'work-meals:v3', CODE = 'desktop-mobile-private-code-123';

// The /api/dinner-plan rules from dinner-sync.js, in memory: a PUT lands only on the
// revision it was based on.
function server(row = null) {
  const s = { row, online: true, puts: 0 };
  s.fetch = async (url, { method = 'GET', body } = {}) => {
    if (url === '/api/ai') return { ok: true, status: 200, json: async () => ({ configured: false }) };
    if (!s.online) throw new TypeError('Failed to fetch');
    const reply = (status, payload) => ({ status, ok: status < 300, json: async () => payload });
    if (method === 'GET') return s.row ? reply(200, structuredClone(s.row)) : reply(404, { error: 'No synced plan yet.' });
    s.puts++;
    const { plan, revision } = JSON.parse(body);
    if (s.row ? s.row.revision !== revision : revision !== 0) return reply(409, { error: 'The plan changed on another device.' });
    s.row = { plan, revision: (s.row?.revision || 0) + 1 };
    return reply(200, { revision: s.row.revision });
  };
  return s;
}

// One open tab of the planner, sharing `storage` with any tab opened after it.
function tab(storage, api) {
  const nodes = new Map(), timers = [], listeners = {};
  const document = { querySelector(selector) {
    if (!nodes.has(selector)) nodes.set(selector, { value: '', textContent: '', innerHTML: '', hidden: false });
    return nodes.get(selector);
  } };
  const page = { reloads: 0 };
  vm.runInContext(source, vm.createContext({
    document, URLSearchParams, confirm: () => true, fetch: api.fetch,
    location: { search: '', reload: () => page.reloads++ },
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) },
    setTimeout: fn => timers.push(fn), clearTimeout: () => timers.splice(0),
    addEventListener: (type, fn) => (listeners[type] = fn)
  }));
  page.$ = selector => document.querySelector(selector);
  page.plan = () => JSON.parse(storage.get(KEY));
  page.settle = async () => {
    for (let i = 0; i < 30; i++) {
      await new Promise(resolve => setImmediate(resolve));
      timers.splice(0).forEach(fn => fn());
    }
  };
  // A real change to the plan, made the way the reader makes it.
  page.edit = () => page.$('#genOpts').onchange({ target: { id: 'lunchLeft', checked: true } });
  page.fire = type => listeners[type]();
  return page;
}

// A browser that last matched revision 1 of the synced plan.
async function syncedDevice(api) {
  const storage = new Map([['work-meals:sync-code', CODE]]);
  const first = tab(storage, api);
  await first.settle();
  assert.equal(api.row.revision, 1);
  return storage;
}

test('changes made offline are sent up later, not replaced by the synced copy', async () => {
  const api = server();
  const storage = await syncedDevice(api);
  api.online = false;
  const offline = tab(storage, api);
  await offline.settle();
  offline.edit();
  await offline.settle();
  assert.match(offline.$('#syncStatus').textContent, /Offline/);

  // The tab is closed and the device reconnects.
  api.online = true;
  const later = tab(storage, api);
  await later.settle();
  assert.equal(later.reloads, 0);
  assert.equal(api.row.revision, 2);
  assert.equal(api.row.plan.gen.lunch, true);
  assert.equal(later.plan().gen.lunch, true);
  assert.match(later.$('#syncStatus').textContent, /Synced across devices/);
});

test('coming back online sends the changes straight away', async () => {
  const api = server();
  const storage = await syncedDevice(api);
  const page = tab(storage, api);
  await page.settle();
  api.online = false;
  page.edit();
  await page.settle();
  api.online = true;
  page.fire('online');
  await page.settle();
  assert.equal(api.row.plan.gen.lunch, true);
});

test('a new tab with nothing new on either side does not reload', async () => {
  const api = server();
  const storage = await syncedDevice(api);
  const page = tab(storage, api);
  await page.settle();
  assert.equal(page.reloads, 0);
  assert.equal(api.puts, 1);
});

test('a plan changed only on another device replaces this unchanged one', async () => {
  const api = server();
  const storage = await syncedDevice(api);
  api.row = { revision: 2, plan: { ...api.row.plan, gen: { batch: '3', lunch: false } } };
  const page = tab(storage, api);
  await page.settle();
  assert.equal(page.reloads, 1);
  assert.equal(page.plan().gen.batch, '3');
});

test('when both devices changed the plan, nothing is overwritten until the reader chooses', async () => {
  for (const choice of ['#syncKeepLocal', '#syncUseRemote']) {
    const api = server();
    const storage = await syncedDevice(api);
    api.online = false;
    const offline = tab(storage, api);
    await offline.settle();
    offline.edit();
    await offline.settle();
    const theirs = { ...api.row.plan, gen: { batch: '3', lunch: false } };
    api.row = { revision: 2, plan: theirs };
    api.online = true;

    const page = tab(storage, api);
    await page.settle();
    assert.equal(page.reloads, 0);
    assert.equal(page.$('#syncChoices').hidden, false);
    assert.equal(page.plan().gen.lunch, true);
    assert.equal(api.row.revision, 2);

    page.$(choice).onclick();
    await page.settle();
    if (choice === '#syncKeepLocal') {
      assert.equal(api.row.revision, 3);
      assert.equal(api.row.plan.gen.lunch, true);
    } else {
      assert.equal(page.reloads, 1);
      assert.equal(page.plan().gen.batch, '3');
    }
  }
});

test('a save refused because another device saved first asks rather than reloading', async () => {
  const api = server();
  const storage = await syncedDevice(api);
  const page = tab(storage, api);
  await page.settle();
  api.row = { revision: 2, plan: api.row.plan };
  page.edit();
  await page.settle();
  assert.equal(page.reloads, 0);
  assert.equal(page.$('#syncChoices').hidden, false);
  assert.equal(page.plan().gen.lunch, true);
});

test('a dinner arriving through sync cannot inject markup into the planner', async () => {
  const api = server();
  const storage = new Map();
  const plan = tab(storage, api).plan();
  const evil = "x' onclick='alert(1)";
  plan.v = 99;
  plan.dinners = [{ id: evil, icon: '<b>', name: 'Burger', meats: [evil, 'beef'] }];
  plan.days[plan.selectedDay].dinner = { type: 'meal', pick: evil.slice(0, 40), name: 'Burger', meat: evil };
  storage.set(KEY, JSON.stringify(plan));

  const html = tab(storage, api).$('#slots').innerHTML;
  assert.ok(html.includes('Burger'));
  assert.ok(!html.includes("onclick='"), 'an attribute was broken out of');
  assert.ok(!html.includes('<b> '), 'markup in the icon was rendered');
});
