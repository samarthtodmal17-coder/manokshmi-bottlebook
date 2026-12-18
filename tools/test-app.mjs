// The REAL www/index.html running in jsdom with real SQLite (+ the real migration files).
import fs from 'node:fs'; import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { launch, tmpDir, cleanup } from './_app.mjs';
import { makeT, sleep } from './_driver.mjs';
const t = makeT('app');
const ARRS = ['parties','items','sales','purchases','payments','production','machines','moulds','downtime','maint','staff','advances','orders','pos','expenses','trash'], METAK = ['settings','counters','attendance','cost','log'];
const J = x => JSON.stringify(x);
// Does the database hold exactly what the app has in memory?
function memMatchesDb(a){
  const mem = a.ev('JSON.stringify(db)'); const db = JSON.parse(mem); let ok = true, why = '';
  for(const st of ARRS){ const rows = a.store(st); const ids = new Set(rows.map(r => r.id)); const m = db[st] || [];
    if(rows.length !== m.length){ ok = false; why = st + ' count ' + rows.length + ' vs ' + m.length; break; }
    for(const r of m){ const d = rows.find(x => x.id === r.id); if(!d || J(d) !== J(r)){ ok = false; why = st + ' record differs ' + r.id; break; } } if(!ok) break; }
  if(ok){ const meta = Object.fromEntries(a.store('meta').map(r => [r.id, r.v])); for(const k of METAK){ if(db[k] === undefined) continue; if(J(meta[k]) !== J(db[k])){ ok = false; why = 'meta ' + k + ' differs'; break; } } }
  return {ok, why};
}
const dir = tmpDir('app');
let a = await launch({dir, licence: {}});
await a.ready();
t('boots with a stored licence and no errors', a.calls.errors.length === 0, a.calls.errors);
t('licence gate is not shown', !a.w.document.getElementById('licenseGate'));
t('database opened exactly once through the SQL plugin', a.calls.sqlLoad === 1);
t('brand watermark in the header', /Product of Manokshmi Technologies/.test(a.w.document.getElementById('side').textContent));
t('fresh database: defaults loaded', a.ev('db.settings.paper') === 'a4' && a.ev('db.settings.autoBackup') === undefined && a.ev('db.sales.length') === 0);
a.ev('sample()'); await a.settle();
t('sample data is in SQLite and equals memory', memMatchesDb(a).ok, memMatchesDb(a).why);
const cid = a.ev("db.parties.find(p=>p.type==='customer').id"), bot = a.ev("db.items.find(i=>i.kind==='finished').id");
// -------- a real bill through the real form code --------
a.ev(`docForm('invoice');D.partyId='${cid}';D.lines=[{itemId:'${bot}',qty:1000,rate:3.5,gst:18}];D.pays=[{id:'pp1',date:today(),amount:1000,mode:'Cash',note:''}];saveDoc()`); await a.settle();
const sales = a.store('sales'); const inv = sales.find(s => s.type === 'invoice' && s.total === 4130);
t('invoice saved: total 4130 (3500 + 18% GST), paid 1000', !!inv && inv.paid === 1000 && inv.taxable === 3500, inv);
t('bill number counter persisted', a.store('meta').find(r => r.id === 'counters').v.sale === a.ev('db.counters.sale') && a.ev('db.counters.sale') >= 2);
t('memory == database after the bill', memMatchesDb(a).ok, memMatchesDb(a).why);
t('"Print now?" asked and print dialog opened once', a.calls.print === 1);
const balBefore = a.ev(`bal('${cid}')`), stockBefore = a.ev(`stock('${bot}')`);
// -------- edit a payment, delete to recycle bin, restore --------
a.ev(`billPay&&0`); a.ev(`(()=>{const d=db.sales.find(x=>x.id==='${inv.id}');d.pays.push({id:'pp2',date:today(),amount:500,mode:'UPI',note:''});d.paid=1500;save()})()`); await a.settle();
t('part payment update reaches the database', a.store('sales').find(s => s.id === inv.id).paid === 1500 && memMatchesDb(a).ok);
a.ev(`delDoc('sales','${inv.id}')`); await a.settle();
t('delete: bill leaves sales, appears in trash (database agrees)', !a.store('sales').some(s => s.id === inv.id) && a.store('trash').length === 1 && memMatchesDb(a).ok);
t('stock/ledger recalculated after delete', a.ev(`stock('${bot}')`) !== stockBefore || a.ev(`bal('${cid}')`) !== balBefore);
a.ev(`restoreTrash('${a.store('trash')[0].id}')`); await a.settle();
t('restore from recycle bin brings the bill back', a.store('sales').some(s => s.id === inv.id) && a.store('trash').length === 0 && memMatchesDb(a).ok);
// -------- close the app the way a customer does, then open it again --------
const balAfter = a.ev(`bal('${cid}')`), stockAfter = a.ev(`stock('${bot}')`);
await a.closeApp(); await a.settle();
const snapshotMem = a.ev('JSON.stringify(db)');
t('close: save + backup + database closed + exit requested', a.calls.exits >= 1);
const backups = fs.readdirSync(path.join(a.docs, 'Manokshmi BottleBook Backups')).filter(f => /^BottleBook-auto-\d{4}-\d{2}-\d{2}\.json$/.test(f));
t('daily backup file exists in Documents\\Manokshmi BottleBook Backups', backups.length === 1, backups);
const bk = JSON.parse(fs.readFileSync(path.join(a.docs, 'Manokshmi BottleBook Backups', backups[0]), 'utf8'));
t('backup file is self-checking and holds all sales', bk.app === 'manokshmi-bottlebook' && bk.counts.sales === a.store('sales').length && typeof bk.sum === 'string');
a.destroy();
a = await launch({dir, licence: {}}); await a.ready();
t('restart: everything is back (same data, same order)', a.ev('JSON.stringify(db)') === snapshotMem);
t('restart: party balance and stock identical', a.ev(`bal('${cid}')`) === balAfter && a.ev(`stock('${bot}')`) === stockAfter);
await a.until(() => a.store('kv').some(r => /^snap-\d{4}/.test(r.id)), 3000);
t('restart: daily snapshot taken', a.store('kv').some(r => /^snap-\d{4}/.test(r.id)));
t('restart: no errors', a.calls.errors.length === 0, a.calls.errors);
// -------- every screen opens --------
const views = a.ev("NAV.map(n=>n[0])"); let badView = [];
for(const v of views){ try{ a.ev(`go('${v}')`); }catch(e){ badView.push(v + ': ' + e.message); } }
t('all ' + views.length + ' screens render without errors', badView.length === 0 && a.calls.errors.length === 0, [badView, a.calls.errors]);
t('settings screen shows app, backup and licence info', (a.ev("go('set');document.getElementById('main').textContent")).includes('Licensed to: Test Customer') && a.ev("document.getElementById('main').textContent").includes('Backup now'));
a.ev("window.bottlebookCheckUpdate(true)"); await sleep(60);
t('"Check for updates" button works (reports up to date)', a.ev("document.getElementById('toast').textContent").includes('latest version'));
// -------- thermal 80mm and A4 printing --------
a.ev("db.settings.upi='shop@upi';save()");
const pid = a.ev("db.sales.find(x=>x.type==='invoice').id"); const p0 = a.calls.print;
a.ev(`printDoc('${pid}','thermal')`);
t('thermal: receipt rendered, 80mm page, QR present', /class="th"/.test(a.calls.lastPrintPa) && a.calls.lastPgs === '@page{size:80mm auto;margin:2mm}' && a.calls.lastPth && /<svg/.test(a.calls.lastPrintPa) && a.calls.print === p0 + 1);
t('thermal: shows total, GST split, balance', /TOTAL/.test(a.calls.lastPrintPa) && /CGST/.test(a.calls.lastPrintPa) && /Balance due/.test(a.calls.lastPrintPa));
t('thermal: page style reset after printing', a.w.document.getElementById('pgs').textContent === '' && !a.w.document.body.classList.contains('pth'));
a.ev(`printDoc('${pid}','a4')`);
t('A4: normal invoice layout, no thermal page size', /class="inv"/.test(a.calls.lastPrintPa) && a.calls.lastPgs === '');
a.ev("db.settings.paper='thermal';save()"); a.ev(`printDoc('${pid}')`);
t('setting "Thermal roll 80mm" makes the Print button use the receipt', /class="th"/.test(a.calls.lastPrintPa));
const ch = a.ev("db.sales.find(x=>x.type==='invoice')"); 
// -------- WhatsApp: app first, web if the app is missing --------
a.calls.open.length = 0; a.waInstalled.v = true; a.ev("db.settings.waMode='auto'"); await a.ev("wa('98000 00001','hello')"); await sleep(50);
t('WhatsApp auto + app installed -> opens whatsapp:// (the app)', /^whatsapp:\/\/send\?phone=919800000001&text=hello$/.test(a.calls.open[0] || ''), a.calls.open);
a.calls.open.length = 0; a.waInstalled.v = false; await a.ev("wa('9800000001','hello')"); await sleep(50);
t('WhatsApp auto + app missing -> opens WhatsApp Web', /^https:\/\/web\.whatsapp\.com\/send\?phone=919800000001/.test(a.calls.open[0] || ''), a.calls.open);
a.calls.open.length = 0; a.ev("db.settings.waMode='web'"); await a.ev("wa('9800000001','x')"); await sleep(50);
t('WhatsApp "web only" -> Web even when the app exists', /^https:\/\/web\.whatsapp\.com/.test(a.calls.open[0] || ''));
a.calls.open.length = 0; a.ev("db.settings.waMode='app'"); await a.ev("wa('9800000001','x')"); await sleep(50);
t('WhatsApp "app only" -> app link', /^whatsapp:\/\//.test(a.calls.open[0] || ''));
a.ev("db.settings.waMode='auto'");
// -------- image / PDF of a bill (canvas stub) --------
a.ev("window.__pdf=null;billPdfBlob(db.sales.find(x=>x.type==='invoice')).then(b=>{window.__pdf=b})"); await a.until(() => a.ev('window.__pdf') !== null, 3000);
t('bill PDF is produced (canvas stubbed)', a.ev('window.__pdf') && a.ev('window.__pdf.size') > 200);
// -------- WhatsApp PDF: saved, copied to the clipboard as a file, chat opened --------
{ const inv = a.ev("db.sales.find(x=>x.type==='invoice').id"); a.calls.open.length = 0; a.calls.invoke.length = 0; a.waInstalled.v = true;
  a.ev(`document.body.insertAdjacentHTML('beforeend','<input id="wphone" value="9800000001">')`);
  await a.ev(`waPdf('${inv}')`); await a.until(() => a.calls.open.length > 0, 4000);
  t('WhatsApp PDF: file saved in Exports and copied to the clipboard', a.calls.invoke.includes('copy_file_to_clipboard') && fs.readdirSync(path.join(a.docs, 'Manokshmi BottleBook Exports')).some(f => /\.pdf$/.test(f)));
  t('WhatsApp PDF: chat opens and the user is told to press Ctrl+V', /^whatsapp:\/\//.test(a.calls.open[0] || '') && a.ev("document.getElementById('toast').textContent").includes('Ctrl+V')); }
// -------- backup file / restore / checksums --------
const txt = a.ev('backupObj()'); const parsed = a.ev(`parseBackup(${J(txt)})`);
t('backup file round-trips', parsed.sales.length === a.ev('db.sales.length'));
const tampered = J(Object.assign(JSON.parse(txt), {payload: JSON.parse(txt).payload.replace('"sales"', '"sales "')}));
let msg = ''; try{ a.ev(`parseBackup(${J(tampered)})`); }catch(e){ msg = e.message; }
t('a damaged backup is refused (checksum)', /damaged/.test(msg), msg);
msg = ''; try{ a.ev(`parseBackup('{"hello":1}')`); }catch(e){ msg = e.message; }
t('a foreign file is refused', /Not a BottleBook backup/.test(msg), msg);
t('an old plain-JSON backup from the browser edition is still readable', a.ev(`parseBackup(${J(J({parties: [], items: [], sales: []}))})`).sales.length === 0);
// restore: put different data in, then restore the earlier backup file content
const salesN = a.ev('db.sales.length'), parN = a.ev('db.parties.length');
a.ev("db.parties.push({id:'extra1',name:'Extra',type:'customer',phone:'',gstin:'',state:'Maharashtra',address:'',opening:0});save()"); await a.settle();
await a.ev(`applyData(parseBackup(${J(txt)}))`);
t('restore: database equals the backup (extra party gone, snapshot kept)', a.store('parties').length === parN && !a.store('parties').some(p => p.id === 'extra1') && a.store('kv').some(r => r.id === 'snap-before-restore'));
a.destroy();
// -------- wipe keeps a backup and the snapshots --------
a = await launch({dir, licence: {}}); await a.ready();
t('after restore + restart the data is the backup', a.ev('db.sales.length') === salesN && a.ev('db.parties.length') === parN);
await a.ev('wipe()'); await a.settle();
t('erase: database empty (no records, no settings)', a.rows().filter(r => r.store !== 'kv').length === 0);
t('erase: snapshots survive', a.store('kv').some(r => /^snap-/.test(r.id)));
t('erase: a safety backup was written first', fs.readdirSync(path.join(a.docs, 'Manokshmi BottleBook Backups')).some(f => /^BottleBook-auto-/.test(f)));
a.destroy();
// -------- backup rotation: only the newest 14 daily files are kept --------
{ const d2 = tmpDir('rot'); const bdir = path.join(d2, 'Documents', 'Manokshmi BottleBook Backups'); fs.mkdirSync(bdir, {recursive: true});
  for(let i = 1; i <= 20; i++) fs.writeFileSync(path.join(bdir, `BottleBook-auto-2020-01-${String(i).padStart(2, '0')}.json`), '{}');
  fs.writeFileSync(path.join(bdir, 'my-own-copy.json'), '{}');
  const b = await launch({dir: d2, licence: {}}); await b.ready(); b.ev('sample()'); await b.settle(); await b.ev('window.bottlebookBackupNow()'); await sleep(100);
  const files = fs.readdirSync(bdir); const auto = files.filter(f => /^BottleBook-auto-/.test(f));
  t('rotation: 14 automatic files kept, newest present', auto.length === 14 && auto.some(f => f.includes(new Date().getFullYear())), auto.length);
  t('rotation: a file the owner put there is never deleted', files.includes('my-own-copy.json'));
  b.destroy(); cleanup(d2); }
{ const d8 = tmpDir('pdf'); const b = await launch({dir: d8, licence: {}, invoke: {copy_file_to_clipboard: () => { throw new Error('clipboard busy'); }}}); await b.ready(); b.ev('sample()'); await b.settle();
  b.ev(`document.body.insertAdjacentHTML('beforeend','<input id="wphone" value="9800000001">')`);
  await b.ev(`waPdf(db.sales[0].id)`); await b.until(() => b.calls.open.length > 0, 4000);
  t('WhatsApp PDF, clipboard unavailable: folder opened with the file selected, chat still opens', !!b.calls.revealed && /\.pdf$/.test(b.calls.revealed) && b.calls.open.length === 1 && b.ev("document.getElementById('toast').textContent").includes('clip icon'));
  b.destroy(); cleanup(d8); }
// -------- a database that cannot be opened: no writes, clear message --------
{ const d3 = tmpDir('bad'); const b = await launch({dir: d3, licence: {}, loadError: 'unable to open database file'}); await sleep(600);
  t('cannot open database: error screen, app does not start', /could not open your data/.test(b.w.document.body.textContent) && !b.ev('typeof READY!=="undefined"&&READY'));
  t('cannot open database: no row written anywhere', !fs.existsSync(path.join(d3, 'bottlebook.db')) || b.rows().length === 0);
  b.destroy(); cleanup(d3); }
{ const d4 = tmpDir('bad2'); const first = await launch({dir: d4, licence: {}}); await first.ready(); first.ev('sample()'); await first.settle(); const before = first.rows().length; first.destroy();
  const raw = new DatabaseSync(path.join(d4, 'bottlebook.db')); raw.exec('ALTER TABLE records RENAME TO records_x'); raw.close();
  const b = await launch({dir: d4, licence: {}, rawSchema: true}); await sleep(700);
  t('migration missing / table gone: error screen, nothing written', /could not open your data/.test(b.w.document.body.textContent));
  const raw2 = new DatabaseSync(path.join(d4, 'bottlebook.db')); raw2.exec('ALTER TABLE records_x RENAME TO records'); raw2.close();
  t('...and the data is still intact afterwards', b.rows().length === before, [b.rows().length, before]); b.destroy(); cleanup(d4); }
{ const d5 = tmpDir('bad3'); const first = await launch({dir: d5, licence: {}}); await first.ready(); first.ev('sample()'); await first.settle(); const n = first.store('sales').length; first.destroy();
  const raw = new DatabaseSync(path.join(d5, 'bottlebook.db')); raw.prepare("INSERT INTO records(store,id,json) VALUES ('sales','zz-bad','{not json')").run(); raw.close();
  const b = await launch({dir: d5, licence: {}}); await b.ready();
  t('one damaged row: app starts, other rows load', b.ev('db.sales.length') === n);
  b.ev("db.settings.company='Changed';save()"); b.ev(`docForm('invoice');D.partyId='${b.ev("db.parties.find(p=>p.type==='customer').id")}';D.lines=[{itemId:'${b.ev("db.items[0].id")}',qty:1,rate:1,gst:18}];saveDoc()`); await b.settle();
  const raw2 = new DatabaseSync(path.join(d5, 'bottlebook.db')); const stillThere = raw2.prepare("SELECT COUNT(*) c FROM records WHERE id='zz-bad'").get().c; raw2.close();
  t('the damaged row is kept untouched (never deleted by later saves)', stillThere === 1);
  b.destroy(); cleanup(d5); }
// -------- data written by an older app version (missing newer fields) --------
{ const d6 = tmpDir('old'); const first = await launch({dir: d6, licence: {}}); await first.ready(); first.destroy();
  const raw = new DatabaseSync(path.join(d6, 'bottlebook.db'));
  raw.prepare("INSERT INTO records(store,id,json) VALUES ('meta','settings',?)").run(J({id: 'settings', v: {company: 'Old Customer Ltd', gstin: '27AAAAA0000A1Z5'}}));
  raw.prepare("INSERT INTO records(store,id,json) VALUES ('meta','counters',?)").run(J({id: 'counters', v: {sale: 41}}));
  raw.prepare("INSERT INTO records(store,id,json) VALUES ('sales','s1',?)").run(J({id: 's1', type: 'invoice', no: 'INV-0041', date: '2026-01-01', partyId: 'p1', lines: [], paid: 100, total: 100}));
  raw.close();
  const b = await launch({dir: d6, licence: {}}); await b.ready();
  t('older data: company kept, new settings get defaults', b.ev('db.settings.company') === 'Old Customer Ltd' && b.ev('db.settings.paper') === 'a4' && b.ev('db.settings.methods.length') >= 4 && b.ev('db.counters.cn') === 0 && b.ev('db.counters.sale') === 41);
  t('older data: legacy "paid" bill gets a payment record (migrate)', b.ev("go('sales');db.sales[0].pays.length") === 1 && b.calls.errors.length === 0, b.calls.errors);
  b.destroy(); cleanup(d6); }
// -------- performance with a big factory database --------
{ const d7 = tmpDir('perf'); const b = await launch({dir: d7, licence: {}}); await b.ready();
  b.ev(`(()=>{for(let i=0;i<6000;i++)db.sales.push({id:'s'+String(i).padStart(5,'0'),type:'invoice',no:'INV-'+i,date:'2026-02-01',partyId:'p',lines:[{itemId:'i',qty:10,rate:5,gst:18}],taxable:50,gst:9,total:59,paid:59,pays:[{id:'x'+i,date:'2026-02-01',amount:59,mode:'Cash',note:''}]});save()})()`);
  const t0 = Date.now(); await b.settle(); const full = Date.now() - t0;
  const t1 = Date.now(); b.ev("db.sales[10].paid=1;save()"); const diffMs = Date.now() - t1; await b.settle();
  t('perf: 6000 bills stored', b.store('sales').length === 6000);
  t('perf: saving one small change with 6000 bills in memory takes < 250 ms (was ' + diffMs + ' ms)', diffMs < 250, diffMs);
  b.destroy(); const t2 = Date.now(); const c = await launch({dir: d7, licence: {}}); await c.ready(); const boot = Date.now() - t2;
  t('perf: reopening a database with 6000 bills takes < 4 s (was ' + boot + ' ms)', boot < 4000 && c.ev('db.sales.length') === 6000, boot);
  console.log('   (info) first full write ' + full + ' ms, one-change save ' + diffMs + ' ms, reopen ' + boot + ' ms'); c.destroy(); cleanup(d7); }
a.destroy(); cleanup(dir);
t.done(); process.exit(process.exitCode || 0);
