// Licensing: the real app's activation screen talking to the REAL activate.js handler (tools/fixtures/activate.real.mjs,
// a verbatim copy of licensing-platform/functions/api/activate.js) backed by an in-memory stand-in for Cloudflare D1.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { launch, tmpDir, cleanup } from './_app.mjs';
import { makeD1 } from './_d1.mjs';
import { makeT, sleep, ROOT } from './_driver.mjs';
import * as activate from './fixtures/activate.real.mjs';
const t = makeT('licence');
const VER = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const URL_ACT = 'https://licensing-platform.pages.dev/api/activate';
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
// is the fixture still identical to the live platform source (only checked on a PC where that folder exists)
const live = path.resolve(ROOT, '../tauri-app-phase2-v2/licensing-platform/functions/api/activate.js');
if(fs.existsSync(live)) t('fixture is identical to the live licensing-platform activate.js', sha(live) === sha(path.join(ROOT, 'tools/fixtures/activate.real.mjs')));
else console.log('   (info) licensing-platform folder not found next to this project - fixture not compared');

function server(){
  const d1 = makeD1(); d1.addCustomer(1, 'Shree Aqua Beverages'); d1.addCustomer(2, 'Other Customer');
  d1.addLicense({license_key: 'BB-GOOD-0001', product_id: 'manokshmi-bottlebook'});
  d1.addLicense({license_key: 'BB-REVO-0002', product_id: 'manokshmi-bottlebook', status: 'revoked'});
  d1.addLicense({license_key: 'BB-EXPD-0003', product_id: 'manokshmi-bottlebook', expires_at: '2020-01-01T00:00:00.000Z'});
  d1.addLicense({license_key: 'CC-CARCARE-1', product_id: 'manokshmi-carcare'});
  const seen = [];
  const fetchImpl = async (url, init) => {
    if(url !== URL_ACT) throw new Error('unexpected URL ' + url);
    const body = JSON.parse(init.body); seen.push(body);
    const res = await activate.onRequestPost({request: new Request(url, {method: 'POST', headers: init.headers, body: init.body}), env: {DB: d1.DB}});
    return res;
  };
  return {d1, seen, fetchImpl};
}
async function gate(a){ await a.until(() => a.w.document.getElementById('licenseGate'), 6000); return a.w.document.getElementById('licenseGate'); }
async function enter(a, key){ const d = a.w.document; d.getElementById('lgKey').value = key; d.getElementById('lgGo').click(); const before = d.getElementById('lgErr').textContent; await a.until(() => !d.getElementById('licenseGate') || (d.getElementById('lgGo').disabled === false && d.getElementById('lgErr').textContent !== ''), 6000); return d.getElementById('lgErr') ? d.getElementById('lgErr').textContent : ''; }

// 1) first start: gate, nothing read from the database until activated
{ const s = server(), dir = tmpDir('l1'); const a = await launch({dir, fetchImpl: s.fetchImpl});
  const g = await gate(a);
  t('no licence: activation screen shown', !!g && /Enter your licence key/.test(g.textContent) && /7030600711/.test(g.textContent));
  t('no licence: database NOT opened (an unlicensed copy never reads data)', !a.calls.sqlLoad);
  let msg = await enter(a, 'WRONG-KEY');
  t('wrong key: clear message "wasn\'t found"', /wasn't found for this product/.test(msg), msg);
  msg = await enter(a, 'CC-CARCARE-1');
  t('a key of ANOTHER product (CarCare) is refused', /wasn't found for this product/.test(msg), msg);
  msg = await enter(a, 'BB-REVO-0002'); t('revoked key: message says revoked', /revoked/i.test(msg), msg);
  msg = await enter(a, 'BB-EXPD-0003'); t('expired key: message says expired', /expired/i.test(msg), msg);
  t('database still not opened after all those failures', !a.calls.sqlLoad);
  await enter(a, 'BB-GOOD-0001'); await a.ready();
  t('valid key: gate closes, app starts, database opened once', !a.w.document.getElementById('licenseGate') && a.calls.sqlLoad === 1);
  const body = s.seen[s.seen.length - 1];
  t('request body: licenseKey, productId, deviceId, appVersion, dbVersion', body.licenseKey === 'BB-GOOD-0001' && body.productId === 'manokshmi-bottlebook' && body.deviceId === 'TEST-MACHINE-1' && body.appVersion === VER && String(body.dbVersion) === '1', body);
  const lic = s.d1.store.licenses.find(l => l.license_key === 'BB-GOOD-0001');
  t('server: first device claimed the key', lic.device_id === 'TEST-MACHINE-1' && !!lic.activated_at && lic.app_version === VER);
  const stored = JSON.parse(a.w.localStorage.getItem('bottleBookLicense_v1'));
  t('licence stored on this PC with customer name', stored.ok && stored.licenseKey === 'BB-GOOD-0001' && stored.customerName === 'Shree Aqua Beverages');
  t('app shows who it is licensed to', (a.ev("go('set');document.getElementById('main').textContent")).includes('Licensed to: Shree Aqua Beverages'));
  a.ev('sample()'); await a.settle(); const cnt = x => x.rows().filter(r => r.store !== 'kv').length; const rowsBefore = cnt(a); const ls = a.w.localStorage.getItem('bottleBookLicense_v1'); a.destroy();

  // 2) restart on the same PC: no gate, no server call (checked less than 14 days ago)
  const b = await launch({dir, fetchImpl: s.fetchImpl, licence: JSON.parse(ls)}); const n0 = s.seen.length; await b.ready(); await sleep(200);
  t('same PC, next start: no activation screen and no server call', !b.w.document.getElementById('licenseGate') && s.seen.length === n0);
  t('data still there', cnt(b) === rowsBefore); b.destroy();

  // 3) second PC with the same key
  const c = await launch({dir: tmpDir('l1b'), fetchImpl: s.fetchImpl, invoke: {get_device_fingerprint: () => 'OTHER-PC-9'}});
  await gate(c); msg = await enter(c, 'BB-GOOD-0001');
  t('second PC, same key: "already activated on a different device"', /already activated on a different device/.test(msg), msg);
  t('second PC: database never opened', !c.calls.sqlLoad); c.destroy(); cleanup(c.dir);

  // 4) 14-day re-check, same PC -> heartbeat
  const old = JSON.parse(ls); old.lastCheckedAt = new Date(Date.now() - 15 * 864e5).toISOString();
  const hbBefore = s.d1.store.events.filter(e => e.type === 'heartbeat').length;
  const e = await launch({dir, fetchImpl: s.fetchImpl, licence: old}); await e.ready(); await sleep(300);
  t('after 14+ days online: licence re-checked with the server (heartbeat)', s.d1.store.events.filter(x => x.type === 'heartbeat').length === hbBefore + 1);
  t('re-check success: last-checked date refreshed, no screen', (Date.now() - new Date(JSON.parse(e.w.localStorage.getItem('bottleBookLicense_v1')).lastCheckedAt).getTime()) < 60000 && !e.w.document.getElementById('licenseGate'));
  e.destroy();

  // 5) revoked later -> locks access only; data untouched
  lic.status = 'revoked';
  const f = await launch({dir, fetchImpl: s.fetchImpl, licence: old}); await f.ready(); await gate(f);
  t('revoked after activation: screen with clear message at next re-check', /revoked/i.test(f.w.document.getElementById('lgErr').textContent), f.w.document.getElementById('lgErr').textContent);
  t('revoked: stored licence removed (so a restart asks again)', f.w.localStorage.getItem('bottleBookLicense_v1') === null);
  t('revoked: shop data is NOT touched', cnt(f) === rowsBefore); f.destroy();

  // 6) expired
  lic.status = 'active'; lic.expires_at = '2020-01-01T00:00:00.000Z';
  const g2 = await launch({dir, fetchImpl: s.fetchImpl, licence: old}); await g2.ready(); await gate(g2);
  t('expired after activation: clear message', /expired/i.test(g2.w.document.getElementById('lgErr').textContent), g2.w.document.getElementById('lgErr').textContent); g2.destroy();

  // 7) renewed -> works again
  lic.expires_at = null; const h = await launch({dir, fetchImpl: s.fetchImpl}); await gate(h); await enter(h, 'BB-GOOD-0001'); await h.ready();
  t('renewed key: same PC activates again', !h.w.document.getElementById('licenseGate')); h.destroy();

  // 8) customer changes PC: admin "moves the key" (clears device) -> new PC claims it
  lic.device_id = null; const j = await launch({dir: tmpDir('l1c'), fetchImpl: s.fetchImpl, invoke: {get_device_fingerprint: () => 'NEW-PC-1'}}); await gate(j); await enter(j, 'BB-GOOD-0001'); await j.ready();
  t('key moved to a new PC: new PC activates, server records the new device', s.d1.store.licenses.find(l => l.license_key === 'BB-GOOD-0001').device_id === 'NEW-PC-1'); j.destroy(); cleanup(j.dir);
  cleanup(dir); }

// 9) offline / server trouble never locks a working customer out
{ const s = server(); const dir = tmpDir('l2'); const old = {licenseKey: 'BB-GOOD-0001', lastCheckedAt: new Date(Date.now() - 40 * 864e5).toISOString()};
  const a = await launch({dir, licence: old, fetchImpl: async () => { throw new TypeError('Failed to fetch'); }}); await a.ready(); await sleep(300);
  t('offline for 40 days: app keeps working, no lock', !a.w.document.getElementById('licenseGate')); a.destroy();
  const b = await launch({dir, licence: old, fetchImpl: async () => new Response('oops', {status: 500, headers: {'Content-Type': 'application/json'}})}); await b.ready(); await sleep(300);
  t('server error 500 during re-check: app keeps working', !b.w.document.getElementById('licenseGate')); b.destroy();
  const c = await launch({dir: tmpDir('l2c'), fetchImpl: async () => { throw new TypeError('Failed to fetch'); }}); await gate(c);
  const msg = await enter(c, 'ANY');
  t('first activation offline: tells the user to check the internet', /reach the activation server/.test(msg), msg); c.destroy(); cleanup(dir); }
t.done(); process.exit(process.exitCode || 0);
