// Power-cut sweep at APP level: the real app saves a bill / deletes a bill / restores a backup while the
// "computer dies" right before SQL statement N, for EVERY N. Then the database file is opened fresh (as the next
// start would) and the invariants are checked, and the real app is started on that file.
import { launch, tmpDir, cleanup } from './_app.mjs';
import { makeT, sleep } from './_driver.mjs';
const t = makeT('app-crash-safety');
const J = JSON.stringify;
import path from 'node:path'; import { DatabaseSync } from 'node:sqlite';
const rowsOf = dir => { const d = new DatabaseSync(path.join(dir, 'bottlebook.db')); const r = d.prepare('SELECT store,id,json FROM records ORDER BY rowid').all(); d.close(); return r; };
const stateDir = dir => { const rows = rowsOf(dir), by = st => rows.filter(r => r.store === st).map(r => JSON.parse(r.json)); return {sales: by('sales'), trash: by('trash'), parties: by('parties'), items: by('items'), meta: Object.fromEntries(by('meta').map(r => [r.id, r.v]))}; };
const state = a => stateDir(a.dir);

async function sweep(name, action, check, opts = {}){
  // dry run: how many write statements does the action need?
  let total = 0, counting = false;
  { const d = tmpDir('dry'); const a = await launch({dir: d, licence: {}, sqlHooks: {beforeExecute: async () => { if(counting) total++; }}}); await a.ready(); a.ev('sample()'); await a.settle();
    if(opts.prep) await opts.prep(a); counting = true; await action(a); await a.settle(); counting = false; a.destroy(); cleanup(d); }
  const N = total;
  for(let k = 1; k <= N + 1; k++){
    const d = tmpDir('k'); let armed = false, n = 0, dead = false;
    const a = await launch({dir: d, licence: {}, sqlHooks: {beforeExecute: async () => { if(armed){ n++; if(n === k) dead = true; } if(dead) throw new Error('power cut'); }}});
    await a.ready(); a.ev('sample()'); await a.settle(); if(opts.prep) await opts.prep(a);
    const old = state(a); armed = true;
    try{ await action(a); }catch(e){}
    await sleep(250); a.destroy();                       // the process is gone: no close(), no flush
    const after = stateDir(d);
    check(k, k > N, old, after);
    // the next start of the real app must work on whatever is on disk
    const b = await launch({dir: d, licence: {}}); let ok = true;
    try{ await b.ready(); for(const v of b.ev('NAV.map(n=>n[0])')) b.ev(`go('${v}')`); }catch(e){ ok = false; }
    t(name + ': kill ' + k + ' - app starts on the left-over file and every screen opens', ok && b.calls.errors.length === 0, b.calls.errors);
    b.destroy(); cleanup(d);
  }
  return N;
}

// A. saving a bill: sale + bill-number counter + activity log must be all-or-nothing
{ const cid = 'x', run = a => { const c = a.ev("db.parties.find(p=>p.type==='customer').id"), i = a.ev("db.items.find(i=>i.kind==='finished').id"); a.ev(`docForm('invoice');D.partyId='${c}';D.lines=[{itemId:'${i}',qty:500,rate:4,gst:18}];D.pays=[];saveDoc()`); };
  const N = await sweep('save bill', async a => run(a), (k, complete, old, now) => {
    const added = now.sales.length - old.sales.length, cDelta = now.meta.counters.sale - old.meta.counters.sale, lDelta = (now.meta.log || []).length - (old.meta.log || []).length;
    t(`save bill, power cut before statement ${k}: sale, counter and log agree (all-old or all-new)`, (added === 0 && cDelta === 0 && lDelta === 0) || (added === 1 && cDelta === 1 && lDelta === 1), {added, cDelta, lDelta});
    t(`save bill, kill ${k}: no existing record changed or lost`, old.sales.every(s => now.sales.some(x => J(x) === J(s))) && old.parties.length === now.parties.length);
    if(complete) t('save bill completes when not killed', added === 1 && cDelta === 1); });
  t('saving a bill is ONE database statement (atomic)', N === 1, N); }

// B. delete to recycle bin: the bill must never be in neither place
{ let victim = null;
  const N = await sweep('delete bill', async a => { a.ev(`delDoc('sales','${victim}')`); }, (k, complete, old, now) => {
    const inSales = now.sales.some(s => s.id === victim), inTrash = now.trash.some(x => x.rec && x.rec.id === victim);
    t(`delete bill, power cut before statement ${k}: bill is still in sales or in the recycle bin (never lost)`, inSales || inTrash, {inSales, inTrash});
    t(`delete bill, kill ${k}: other bills untouched`, old.sales.filter(s => s.id !== victim).every(s => now.sales.some(x => J(x) === J(s))));
    if(complete) t('delete bill completes: gone from sales, in recycle bin', !inSales && inTrash); },
    {prep: async a => { victim = a.ev("db.sales[0].id"); }});
  t('delete = write the recycle-bin copy first, remove after (2 statements)', N === 2, N); }

// C. restore a backup file: killed at every statement, nothing that the backup holds is ever missing
{ const dB = tmpDir('src'); const src = await launch({dir: dB, licence: {}}); await src.ready();
  src.ev("db.parties.push({id:'bk-p1',name:'Backup Party',type:'customer',phone:'',gstin:'',state:'Maharashtra',address:'',opening:0});db.items.push({id:'bk-i1',name:'Backup Item',kind:'raw',unit:'Kg',hsn:'',gst:18,rate:1,opening:5,minStock:0});save()"); await src.settle();
  const backupText = src.ev('backupObj()'); src.destroy(); cleanup(dB);
  let total = 0, counting = false;
  { const d = tmpDir('dry'); const a = await launch({dir: d, licence: {}, sqlHooks: {beforeExecute: async () => { if(counting) total++; }}}); await a.ready(); a.ev('sample()'); await a.settle(); counting = true; await a.ev(`applyData(parseBackup(${J(backupText)}))`); counting = false; a.destroy(); cleanup(d); }
  for(let k = 1; k <= total + 1; k++){
    const d = tmpDir('k'); let armed = false, n = 0, dead = false;
    const a = await launch({dir: d, licence: {}, sqlHooks: {beforeExecute: async () => { if(armed){ n++; if(n === k) dead = true; } if(dead) throw new Error('power cut'); }}});
    await a.ready(); a.ev('sample()'); await a.settle(); const old = a.rows().filter(r => r.store !== 'kv'); armed = true;
    try{ await a.ev(`applyData(parseBackup(${J(backupText)}))`); }catch(e){}
    await sleep(200); const now = a.rows().filter(r => r.store !== 'kv'); a.destroy();
    const newHas = now.some(r => r.id === 'bk-p1') && now.some(r => r.id === 'bk-i1');
    const oldAll = old.every(o => now.some(r => r.store === o.store && r.id === o.id));
    t(`restore, power cut before statement ${k}: either all old rows still there, or the whole backup is there`, oldAll || newHas, {oldAll, newHas});
    const b = await launch({dir: d, licence: {}}); let ok = true; try{ await b.ready(); }catch(e){ ok = false; } t(`restore, kill ${k}: app starts afterwards`, ok && b.calls.errors.length === 0); b.destroy(); cleanup(d);
  }
  t('restore ran as statements: write backup rows, then delete leftovers', total >= 2, total); }
t.done(); process.exit(process.exitCode || 0);
