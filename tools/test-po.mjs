// Purchase orders: the REAL www/index.html in jsdom with real SQLite.
import fs from 'node:fs'; import path from 'node:path';
import { launch, tmpDir, cleanup } from './_app.mjs';
import { makeT } from './_driver.mjs';
const t = makeT('purchase-orders');
let CONF = () => true;
const dir = tmpDir('po');
let a = await launch({dir, licence: {}, confirm: m => CONF(m)});
await a.ready(); a.ev('sample()'); await a.settle();
const supId = a.ev("db.parties.find(p=>p.type==='supplier').id"), otherSup = a.ev("(()=>{const x={id:'sup2',name:'Second Supplier',type:'supplier',state:'Maharashtra',phone:'9800000009',opening:0};db.parties.push(x);save();return x.id})()");
const pre = a.ev("db.items.find(i=>i.kind==='preform').id"), cap = a.ev("db.items.find(i=>i.kind==='cap').id");
const dlg = () => a.calls.dialogs.slice();
const bal0 = a.ev(`bal('${supId}')`), stockPre0 = a.ev(`stock('${pre}')`), stockCap0 = a.ev(`stock('${cap}')`);
t('boots with no errors and the PO screen is in the menu', a.calls.errors.length === 0 && /Purchase Orders/.test(a.w.document.getElementById('side').textContent));
a.ev("go('po')"); t('empty PO screen renders', /No purchase orders yet/.test(a.w.document.getElementById('main').textContent));

// ---- 1. create a PO with an advance ----
const prints0 = a.calls.print;
a.ev(`docForm('po')`);
t('new PO form: draft state, expected date 7 days ahead', a.ev('D.state') === 'Draft' && a.ev('D.type') === 'po' && a.ev('D.delivery') === a.ev('addDays(today(),7)'));
t('PO form shows supplier-side labels and PO fields', /Expected delivery date/.test(a.w.document.getElementById('modal') ? a.w.document.getElementById('modal').textContent : a.w.document.body.textContent) && /Delivery terms/.test(a.w.document.body.textContent));
a.ev(`D.partyId='${supId}';D.ptext='30% advance, balance in 15 days';D.dtext='Freight paid';D.lines=[{itemId:'${pre}',qty:100000,rate:2.2,gst:18},{itemId:'${cap}',qty:50000,rate:0.5,gst:18}];D.pays=[{id:'adv1',date:today(),amount:50000,mode:'UPI',note:'advance'}];saveDoc()`); await a.settle();
let po = a.store('pos')[0];
t('PO saved: number PO-0001, total 289100, advance 50000', po && po.no === 'PO-0001' && po.total === 289100 && po.paid === 50000 && po.type === 'po', po);
t('PO stored in its own table; counter persisted', a.store('pos').length === 1 && a.store('meta').find(r => r.id === 'counters').v.po === 1);
t('print prompt opened the print dialog and marked the PO as Sent', a.calls.print === prints0 + 1 && a.ev(`byId(db.pos,'${po.id}').state`) === 'Sent');
t('a PO does NOT change stock', a.ev(`stock('${pre}')`) === stockPre0 && a.ev(`stock('${cap}')`) === stockCap0);
t('advance shows in the supplier ledger once, as a payment out', a.ev(`ledgerEvents('${supId}').filter(e=>/Advance paid against PO-0001/.test(e.t)&&e.dr===50000).length`) === 1 && Math.abs(a.ev(`bal('${supId}')`) - (bal0 + 50000)) < 1e-6);
t('status Sent, nothing received, pending = ordered', a.ev(`poStatus(byId(db.pos,'${po.id}'))`) === 'Sent' && a.ev(`poPendQty(byId(db.pos,'${po.id}'))`) === 150000);
t('item list shows quantity on order', a.ev(`poOnOrder('${pre}')`) === 100000 && a.ev(`poOnOrder('${cap}')`) === 50000);
a.ev("go('items')"); t('Items screen has an On order column', /On order/.test(a.w.document.getElementById('main').textContent) && /1,00,000|100000/.test(a.w.document.getElementById('main').textContent));
a.ev("go('po')");
t('PO screen lists it with a status badge', /PO-0001/.test(a.w.document.getElementById('main').textContent) && />Sent</.test(a.w.document.getElementById('main').innerHTML));
t('dashboard shows open purchase orders', (a.ev("go('dash'),document.getElementById('main').textContent")) && /Open purchase orders/.test(a.w.document.getElementById('main').textContent));

// ---- 2. print / thermal / WhatsApp / PDF / image ----
a.ev(`printDoc('${po.id}')`); const pa = a.w.document.getElementById('pa').innerHTML;
t('A4 print: PURCHASE ORDER, Supplier, terms and Deliver-to', /PURCHASE ORDER/.test(pa) && /Supplier:/.test(pa) && /30% advance, balance in 15 days/.test(pa) && /Deliver to/.test(pa) && /Advance paid/.test(pa) && /Balance:/.test(pa) && !/Goods once sold/.test(pa) && !/Payment methods/.test(pa));
a.ev(`printDoc('${po.id}','thermal')`); const th = a.w.document.getElementById('pa').innerHTML;
t('80mm print: PURCHASE ORDER, Supplier, advance and balance', /PURCHASE ORDER/.test(th) && /Supplier:/.test(th) && /Advance paid/.test(th) && /Balance due/.test(th));
const txt = a.ev(`billText(byId(db.pos,'${po.id}'))`);
t('WhatsApp text: PO number, required-by date, advance, terms, quote-PO request', /PURCHASE ORDER PO-0001/.test(txt) && /Required by/.test(txt) && /Advance paid/.test(txt) && /Freight paid/.test(txt) && /Quote PO-0001/.test(txt) && !/Thank you for your business/.test(txt), txt);
let ok = true; try { a.ev(`invoiceCanvas(byId(db.pos,'${po.id}'))`); } catch (e) { ok = false; }
t('bill image/PDF canvas draws a PO', ok);
const pdf = await a.ev(`billPdfBlob(byId(db.pos,'${po.id}')).then(b=>b.size)`);
t('PO PDF is produced', pdf > 500, pdf);

// ---- 3. receive part of the goods ----
a.ev(`poReceive('${po.id}')`);
t('Receive opens a purchase bill with the pending items, PO rates and the advance adjusted', a.ev('D.type') === 'purchase' && a.ev('D.poId') === po.id && a.ev('D.lines.length') === 2 && a.ev('D.lines[0].rate') === 2.2 && a.ev("D.pays.length") === 1 && a.ev('D.pays[0].fromPo') === po.id && a.ev('D.pays[0].amount') === 50000);
t('purchase form shows the PO box', /Against purchase order/.test(a.w.document.body.textContent) && /Receiving against/.test(a.w.document.body.textContent));
a.ev(`D.lines[0].qty=40000;D.lines[1].qty='';D.billNo='RD-501';saveDoc()`); await a.settle();
let pur = a.store('purchases').find(p => p.poId === po.id);
t('bill saved against the PO: 40000 preforms, total 103840, advance 50000 adjusted', pur && pur.total === 103840 && pur.paid === 50000 && pur.poNo === 'PO-0001' && pur.pays[0].fromPo === po.id && pur.pays[0].srcPay === 'adv1', pur);
t('stock rose by exactly what was received', a.ev(`stock('${pre}')`) === stockPre0 + 40000 && a.ev(`stock('${cap}')`) === stockCap0);
t('status Part received, pending 60000 + 50000', a.ev(`poStatus(byId(db.pos,'${po.id}'))`) === 'Part received' && a.ev(`poPendQty(byId(db.pos,'${po.id}'))`) === 110000 && a.ev(`poLines(byId(db.pos,'${po.id}'))[0].recv`) === 40000);
t('supplier balance = advance minus bill (advance counted once)', Math.abs(a.ev(`bal('${supId}')`) - (bal0 - 53840)) < 1e-6, a.ev(`bal('${supId}')`) - bal0);
t('ledger closing balance equals the balance (no double count)', Math.abs(a.ev(`statementData('${supId}','','').close`) - a.ev(`bal('${supId}')`)) < 1e-6 && a.ev(`ledgerEvents('${supId}').filter(e=>e.dr===50000).length`) === 1);
t('purchase list shows the PO number', (a.ev("go('purch'),document.getElementById('main').innerHTML")) && /PO-0001/.test(a.w.document.getElementById('main').innerHTML));
t('daily report counts the advance once', (() => { const d = a.ev(`dailyText(today())`); return /50,000|50000/.test(d); })());

// ---- 4. over-receipt and wrong rate warnings ----
a.calls.dialogs.length = 0;
a.ev(`poReceive('${po.id}')`); a.ev(`D.lines[0].qty=70000;D.lines[0].rate=2.5;D.billNo='RD-502'`);
CONF = m => !/^Check against/.test(m);   // refuse the PO warning
a.ev('saveDoc()'); await a.settle();
const warn = dlg().find(m => /^confirm: Check against PO-0001/.test(m)) || '';
t('over-receipt and rate difference warn before saving', /pending on PO 60000/.test(warn.replace(/,/g, '')) && /differs from PO rate/.test(warn), warn);
t('refusing the warning saves nothing', a.store('purchases').filter(p => p.poId === po.id).length === 1);
CONF = () => true; a.ev(`D.lines[0].qty=60000;D.lines[0].rate=2.2;D.lines[1].qty='';D.pays=[]`); a.ev('saveDoc()'); await a.settle();
t('second receipt saved without warnings; 60000 preforms received', a.store('purchases').filter(p => p.poId === po.id).length === 2 && a.ev(`poLines(byId(db.pos,'${po.id}'))[0].recv`) === 100000);
t('status still Part received (caps outstanding)', a.ev(`poStatus(byId(db.pos,'${po.id}'))`) === 'Part received');
a.calls.dialogs.length = 0;
a.ev(`poReceive('${po.id}')`); a.ev(`D.lines[0].qty=50000;D.billNo='RD-503';D.pays=[]`); a.ev('saveDoc()'); await a.settle();
t('last receipt: status Received, nothing pending, no longer open', a.ev(`poStatus(byId(db.pos,'${po.id}'))`) === 'Received' && a.ev(`poPendQty(byId(db.pos,'${po.id}'))`) === 0 && a.ev(`poOnOrder('${cap}')`) === 0);
t('Receive on a finished PO is refused', (a.ev(`poReceive('${po.id}')`), dlg().some(m => /Nothing is pending/.test(m))));

// ---- 5. editing, deleting, protecting ----
const rcvd = a.store('purchases').filter(p => p.poId === po.id);
a.ev(`docForm('po','${po.id}')`); a.ev(`D.lines[0].qty=90000`); a.calls.dialogs.length = 0; a.ev('saveDoc()');
t('PO quantity cannot be set below what was received', dlg().some(m => /already received, so the ordered quantity cannot be less/.test(m)) && a.ev(`byId(db.pos,'${po.id}').lines[0].qty`) === 100000);
a.ev(`docForm('po','${po.id}')`); a.ev(`D.partyId='sup2'`); a.calls.dialogs.length = 0; a.ev('saveDoc()');
t('supplier cannot be changed after goods are received', dlg().some(m => /supplier cannot be changed/.test(m)));
a.ev(`docForm('po','${po.id}')`); a.ev(`D.pays=[]`); a.calls.dialogs.length = 0; a.ev('saveDoc()');
t('an advance that was adjusted into a bill cannot be removed', dlg().some(m => /already been adjusted/.test(m)));
a.ev('closeM()');
a.calls.dialogs.length = 0; a.ev(`poDel('${po.id}')`);
t('PO with bills cannot be deleted', dlg().some(m => /Bills are already entered/.test(m)) && a.store('pos').length === 1);
a.calls.dialogs.length = 0; a.ev(`delRec('parties','${supId}')`);
t('supplier with a PO cannot be deleted', dlg().some(m => /cannot be deleted/.test(m)));
// deleting a bill re-opens the PO quantity automatically
a.ev(`delDoc('purchases','${rcvd[rcvd.length - 1].id}')`); await a.settle();
t('deleting a received bill reduces received quantity and reopens the PO (status derived)', a.ev(`poStatus(byId(db.pos,'${po.id}'))`) === 'Part received' && a.ev(`poPendQty(byId(db.pos,'${po.id}'))`) === 50000);
a.ev(`restoreTrash(db.trash[0].id)`); await a.settle();
t('restoring the bill brings the PO back to Received', a.ev(`poStatus(byId(db.pos,'${po.id}'))`) === 'Received');

// ---- 6. second PO: draft, WhatsApp marks it sent, cancel, close, reopen ----
CONF = m => !/Print now/.test(m);
a.ev(`docForm('po');D.partyId='${otherSup}';D.lines=[{itemId:'${cap}',qty:20000,rate:0.5,gst:18}];saveDoc()`); await a.settle();
const po2 = a.store('pos').find(p => p.no === 'PO-0002');
t('second PO numbered PO-0002 and stays Draft when not printed', po2 && a.ev(`poStatus(byId(db.pos,'${po2.id}'))`) === 'Draft' && a.ev(`poOnOrder('${cap}')`) === 0);
t('last purchase rate is suggested for a supplier', a.ev(`lastRate('${pre}','${supId}')`) === 2.2);
a.ev(`waBill('${po2.id}')`); a.ev(`document.getElementById('wphone')&&0`);
a.ev(`waText('${po2.id}')`); await a.settle();
t('sending on WhatsApp marks the PO as Sent', a.ev(`byId(db.pos,'${po2.id}').state`) === 'Sent' && a.ev(`poOnOrder('${cap}')`) === 20000);
a.ev(`docForm('purchase')`); a.ev(`pickParty('${otherSup}')`);
t('a supplier with an open PO is offered it in the purchase form', new RegExp('PO-0002').test(a.w.document.body.textContent) && /Direct purchase - no PO/.test(a.w.document.body.textContent));
a.ev(`poLink('${po2.id}')`);
t('choosing the PO fills the pending items and supplier', a.ev('D.poId') === po2.id && a.ev('D.partyId') === otherSup && a.ev('D.lines[0].qty') === 20000);
a.ev(`pickParty('${supId}')`); t('changing the supplier unlinks the PO', a.ev("D.poId") === '' && a.ev('D.pays.length') === 0);
a.ev('window._dirty=false;closeM()');
a.ev(`poSet('${po2.id}','Cancelled')`); await a.settle();
t('cancel works when nothing is received; it leaves the on-order list', a.ev(`poStatus(byId(db.pos,'${po2.id}'))`) === 'Cancelled' && a.ev(`poOnOrder('${cap}')`) === 0 && !a.ev(`poOpen(byId(db.pos,'${po2.id}'))`));
a.ev(`poSet('${po2.id}','Sent')`); a.ev(`byId(db.pos,'${po2.id}').delivery='2020-01-01';0`);
t('overdue is flagged for sent POs past the expected date', a.ev(`poOverdue(byId(db.pos,'${po2.id}'))`) === true);
a.ev("S.pof='Overdue';go('po')"); t('Overdue tab lists it', /PO-0002/.test(a.w.document.getElementById('main').textContent) && /late/.test(a.w.document.getElementById('main').innerHTML));
a.ev("S.pof='all';go('po')");
a.ev(`poReceive('${po2.id}')`); a.ev(`D.lines[0].qty=5000;D.billNo='X1'`); a.ev('saveDoc()'); await a.settle();
t('part receipt on PO-0002; Cancel is now refused, Close is allowed', (a.calls.dialogs.length = 0, a.ev(`poSet('${po2.id}','Cancelled')`), dlg().some(m => /Use Close instead/.test(m))) && (a.ev(`poSet('${po2.id}','Closed')`), a.ev(`poStatus(byId(db.pos,'${po2.id}'))`) === 'Closed'));
t('closed PO no longer counts as on order or open', a.ev(`poOnOrder('${cap}')`) === 0 && !a.ev(`poLive(byId(db.pos,'${po2.id}'))`));
a.ev(`poSet('${po2.id}','Sent')`); t('reopen puts it back to Part received', a.ev(`poStatus(byId(db.pos,'${po2.id}'))`) === 'Part received');
a.ev(`poView('${po2.id}')`); t('PO detail window shows lines, receipts and actions', /Bills received against this PO/.test(a.w.document.body.textContent) && /Receive goods/.test(a.w.document.body.textContent) && /Pending/.test(a.w.document.body.textContent));
a.ev('closeM()');

// ---- 7. low-stock suggestion, export, data check ----
a.ev(`db.items.find(i=>i.id==='${cap}').minStock=100000000;save()`);
a.ev('poSuggest()'); t('low-stock suggestion fills a new PO with the short items', a.ev('D.type') === 'po' && a.ev('D.lines.some(l=>l.itemId)') && a.ev('D.lines.every(l=>l.qty>0)'));
a.ev('window._dirty=false;closeM()'); a.ev(`db.items.find(i=>i.id==='${cap}').minStock=0;save()`);
let ex = true; try { a.ev('expPO()'); } catch (e) { ex = false; }
t('CSV export runs', ex);
t('data check reports no problem with purchase orders', (() => { try { a.ev('checkData()'); return true; } catch (e) { return false; } })());
t('memory equals database for POs and bills', (() => { const m = JSON.parse(a.ev('JSON.stringify(db)')); const rows = a.store('pos'); return rows.length === m.pos.length && m.pos.every(r => JSON.stringify(rows.find(x => x.id === r.id)) === JSON.stringify(r)); })());

// ---- 8. backup / restore / restart keep everything ----
const snap = a.ev('JSON.stringify({pos:db.pos,purchases:db.purchases,c:db.counters})');
await a.closeApp(); await a.settle();
const bks = fs.readdirSync(path.join(a.docs, 'Manokshmi BottleBook Backups')).filter(f => /\.json$/.test(f));
const bk = JSON.parse(fs.readFileSync(path.join(a.docs, 'Manokshmi BottleBook Backups', bks[0]), 'utf8'));
t('backup file contains the purchase orders', JSON.parse(bk.payload).pos.length === 2);
a.destroy();
a = await launch({dir, licence: {}, confirm: m => true}); await a.ready();
t('restart: purchase orders, bills and counters identical', a.ev('JSON.stringify({pos:db.pos,purchases:db.purchases,c:db.counters})') === snap && a.calls.errors.length === 0, a.calls.errors);
t('restart: status and pending quantities recomputed the same', a.ev(`poStatus(byId(db.pos,'${po.id}'))`) === 'Received' && a.ev(`poStatus(byId(db.pos,'${po2.id}'))`) === 'Part received');
// restore a backup made before purchase orders existed (no pos key): must load, with no POs
const old = JSON.parse(bk.payload); delete old.pos; old.purchases = old.purchases.map(p => { const q = Object.assign({}, p); delete q.poId; delete q.poNo; q.pays = (q.pays || []).filter(x => !x.fromPo); return q; });
const text = JSON.stringify(old);
await a.ev(`applyData(parseBackup(${JSON.stringify(text)}))`); await a.settle();
t('restoring an old backup (no purchase orders) empties the PO table in the database', a.store('pos').length === 0 && a.store('purchases').length > 0);
a.destroy(); a = await launch({dir, licence: {}}); await a.ready();
t('the app opens on it: zero POs, PO screen works, no errors', a.ev('db.pos.length') === 0 && a.ev("go('po'),document.getElementById('main').textContent").includes('No purchase orders yet') && a.calls.errors.length === 0, a.calls.errors);
a.ev(`docForm('po');D.partyId=db.parties.find(p=>p.type==='supplier').id;D.lines=[{itemId:db.items[0].id,qty:10,rate:5,gst:18}];saveDoc()`); await a.settle();
t('a new PO after that restore is numbered from the restored counter and saved', a.store('pos').length === 1 && /^PO-000\d$/.test(a.store('pos')[0].no));
await a.closeApp(); a.destroy(); cleanup(dir);
t.done && t.done();
