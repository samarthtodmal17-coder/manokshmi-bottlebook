// Runs the REAL www/index.html (+ sqlite-adapter.js + tauri-integration.js) inside jsdom with a fake Tauri:
// the SQL plugin is backed by Node's real SQLite and the REAL migration files; fs/path write to a temp folder.
import { JSDOM, VirtualConsole, ResourceLoader } from 'jsdom';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { ROOT, openFile, sleep } from './_driver.mjs';

const conv = s => s.replace(/\$(\d+)/g, '?$1');
export function tmpDir(tag){ return fs.mkdtempSync(path.join(os.tmpdir(), 'bbapp-' + tag + '-')); }
export function cleanup(d){ try{ fs.rmSync(d, {recursive: true, force: true, maxRetries: 10, retryDelay: 100}); }catch(e){} }

class Loader extends ResourceLoader {
  fetch(url){
    const m = /\/(sqlite-adapter\.js|tauri-integration\.js)$/.exec(url);
    if(m) return Promise.resolve(fs.readFileSync(path.join(ROOT, 'www', m[1])));
    return Promise.resolve(Buffer.from(''));
  }
}

/* opts: dir (temp folder holding bottlebook.db + Documents), licence ({key,...} pre-stored), waInstalled, fetchImpl,
         sqlHooks {beforeExecute(sql,params,n)}, loadError (string), invoke overrides, keepDb (open an existing file) */
export async function launch(opts = {}){
  const dir = opts.dir || tmpDir('x'), dbFile = path.join(dir, 'bottlebook.db'), docs = path.join(dir, 'Documents');
  fs.mkdirSync(docs, {recursive: true});
  const calls = {invoke: [], open: [], print: 0, sqlLog: [], exits: 0, errors: [], toasts: [], dialogs: []};
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if(!/Not implemented: (navigation|window\.scrollTo|HTMLCanvasElement|HTMLFormElement)/.test(String(e.message))) calls.errors.push('jsdomError: ' + (e.detail || e.message)); });
  vc.on('error', e => calls.errors.push('console.error: ' + String(e).slice(0, 300)));
  let sqlDb = null; const st = {closeCb: null};
  const waInstalled = {v: opts.waInstalled === undefined ? true : opts.waInstalled};
  const dom = new JSDOM(fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8'), {
    url: 'http://tauri.localhost/index.html', runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w){
      w.alert = m => { calls.dialogs.push('alert: ' + m); };
      w.confirm = m => { calls.dialogs.push('confirm: ' + m); return opts.confirm ? opts.confirm(m) : true; };
      w.print = () => { calls.print++; calls.lastPrintPa = w.document.getElementById('pa').innerHTML; calls.lastPgs = (w.document.getElementById('pgs') || {}).textContent || ''; calls.lastPth = w.document.body.classList.contains('pth'); w.dispatchEvent(new w.Event('afterprint')); };
      w.scrollTo = () => {}; w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.Blob = Blob; w.File = File;
      w.URL.createObjectURL = () => 'blob:fake'; w.URL.revokeObjectURL = () => {};
      if(!w.crypto || !w.crypto.randomUUID) Object.defineProperty(w, 'crypto', {value: {randomUUID: () => 'uuid-' + Math.random().toString(36).slice(2), getRandomValues: a => a}, configurable: true});
      // canvas stub: records nothing, answers measureText, so invoice image/PDF code paths run
      const ctx = new Proxy({}, {get: (_, k) => k === 'measureText' ? (t => ({width: String(t).length * 7})) : k === 'canvas' ? {} : (() => ctx), set: () => true});
      w.HTMLCanvasElement.prototype.getContext = () => ctx;
      w.HTMLCanvasElement.prototype.toBlob = function(cb){ cb(new w.Blob([new Uint8Array([137, 80, 78, 71])], {type: 'image/png'})); };
      w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,/9j/4AAQ';
      w.Image = class { set src(v){ this._s = v; setTimeout(() => this.onload && this.onload(), 0); } get src(){ return this._s; } };
      if(opts.fetchImpl) w.fetch = (url, init) => opts.fetchImpl(url, init);
      Object.defineProperty(w.navigator, 'onLine', {value: true, configurable: true});
      if(opts.licence) w.localStorage.setItem('bottleBookLicense_v1', JSON.stringify(Object.assign({ok: true, licenseKey: 'TEST-KEY', deviceId: 'TEST-MACHINE-1', lastCheckedAt: new Date().toISOString(), customerName: 'Test Customer', tier: 'paid'}, opts.licence)));
      const inv = async (cmd, args) => {
        calls.invoke.push(cmd);
        if(opts.invoke && opts.invoke[cmd]) return opts.invoke[cmd](args);
        switch(cmd){
          case 'get_device_fingerprint': return 'TEST-MACHINE-1';
          case 'whatsapp_installed': return waInstalled.v;
          case 'open_external': calls.open.push(args.url); return null;
          case 'reveal_in_folder': calls.revealed = args.path; return null;
          case 'force_exit': calls.exits++; return null;
        }
        return null;
      };
      const sleepfs = async fn => fn();
      w.__TAURI__ = {
        core: {invoke: inv},
        sql: {load: async p => {
          calls.sqlLoad = (calls.sqlLoad || 0) + 1;
          if(opts.loadError) throw new Error(opts.loadError);
          if(!sqlDb) sqlDb = opts.rawSchema ? new DatabaseSync(dbFile) : openFile(dbFile, opts.upTo);
          let n = 0;
          return {
            execute: async (sql, params = []) => { n++; calls.sqlLog.push(sql); if(opts.sqlHooks && opts.sqlHooks.beforeExecute) await opts.sqlHooks.beforeExecute(sql, params, n); sqlDb.prepare(conv(sql)).run(...params); return {}; },
            select: async (sql, params = []) => sqlDb.prepare(conv(sql)).all(...params),
            close: async () => { try{ sqlDb.close(); }catch(e){} }
          };
        }},
        path: {documentDir: async () => docs, join: async (...p) => path.join(...p)},
        fs: {
          mkdir: async p => fs.mkdirSync(p, {recursive: true}),
          exists: async p => fs.existsSync(p),
          writeTextFile: async (p, t, o) => { if(o && o.append) fs.appendFileSync(p, t); else fs.writeFileSync(p, t); },
          writeFile: async (p, u8) => fs.writeFileSync(p, Buffer.from(u8)),
          rename: async (a, b) => fs.renameSync(a, b),
          readDir: async p => fs.readdirSync(p).map(name => ({name})),
          remove: async p => fs.rmSync(p, {force: true})
        },
        window: {getCurrentWindow: () => ({onCloseRequested: async cb => { st.closeCb = cb; return () => {}; }})},
        process: {exit: async () => { calls.exits++; }, relaunch: async () => {}},
        updater: {check: async () => null}
      };
    }
  });
  const w = dom.window;
  const api = {
    w, dir, dbFile, docs, calls, waInstalled,
    ev: code => w.eval(code),
    async ready(timeout = 8000){ const t0 = Date.now(); while(Date.now() - t0 < timeout){ try{ if(w.eval('typeof READY!=="undefined"&&READY')) return true; }catch(e){} await sleep(15); } throw new Error('app did not become ready; errors=' + JSON.stringify(calls.errors.slice(0, 3))); },
    async until(fn, timeout = 8000){ const t0 = Date.now(); while(Date.now() - t0 < timeout){ if(await fn()) return true; await sleep(15); } return false; },
    async settle(){ await sleep(120); await w.eval('window.BottlebookDB?window.BottlebookDB.idle():0'); },
    async closeApp(){ if(!st.closeCb) return; const p = st.closeCb({preventDefault(){}}); await sleep(60); await api.until(() => calls.exits > 0, 9000); return p; },
    rows(){ const d = new DatabaseSync(dbFile); const r = d.prepare('SELECT store,id,json FROM records ORDER BY store,id').all(); d.close(); return r; },
    store(name){ return api.rows().filter(r => r.store === name).map(r => JSON.parse(r.json)); },
    destroy(){ try{ w.close(); }catch(e){} }
  };
  return api;
}
export const BASE_DIR = ROOT;
