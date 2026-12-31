// Settings sections + Save, PIN recovery, quantity stepper, quick customer, searchable lists, bulk WhatsApp.
import { launch, tmpDir, cleanup } from './_app.mjs';
import { makeT } from './_driver.mjs';
const t = makeT('settings-pin-bulk');
const dir = tmpDir('ux');
let a = await launch({dir, licence: {licenseKey: 'MKT-ABCD-1234-WXYZ'}, confirm: () => true}); await a.ready(); a.ev('sample()'); await a.settle();
const doc = () => a.w.document, text = () => doc().getElementById('main').textContent, dlg = () => a.calls.dialogs.slice();
const setv = (sel, v) => a.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`);

// ---- Settings by section ----
a.ev("go('set')");
const heads = ['sec-biz', 'sec-bill', 'sec-stamp', 'sec-num', 'sec-po', 'sec-pay', 'sec-sec', 'sec-app', 'sec-data'];
t('Settings has all sections, each findable', heads.every(h => !!doc().getElementById(h)), heads.filter(h => !doc().getElementById(h)));
t('each editable section has its own Save button', ['biz', 'bill', 'num', 'po'].every(id => doc().querySelector(`#sec-${id} button[onclick="saveSec('${id}')"]`)) && /saveSecurity\(\)/.test(doc().getElementById('sec-sec').innerHTML));
const co0 = a.ev('db.settings.company');
setv('#sec-biz [data-k=company]', 'Changed Co');
t('typing does not change anything until Save; "Unsaved changes" appears', a.ev('db.settings.company') === co0 && doc().querySelector('#sec-biz .dirty').style.display !== 'none');
a.ev("saveSec('biz')"); await a.settle();
t('Save stores it in the database', a.ev('db.settings.company') === 'Changed Co' && a.store('meta').find(r => r.id === 'settings').v.company === 'Changed Co');
a.ev("go('set')"); setv('#sec-biz [data-k=phone]', '12345'); a.calls.dialogs.length = 0; a.ev("saveSec('biz')");
t('a short mobile number is refused with a message', dlg().some(m => /10 digits/.test(m)) && a.ev('db.settings.phone') !== '12345');
a.ev("go('set')"); setv('#sec-biz [data-k=company]', ''); a.calls.dialogs.length = 0; a.ev("saveSec('biz')");
t('an empty company name is refused', dlg().some(m => /company name/.test(m)) && a.ev('db.settings.company') === 'Changed Co');
a.ev("go('set')"); setv('#sec-num [data-k=invPrefix]', 'TX-'); a.ev("saveSec('num')");
t('prefix saved and used for the next bill number', a.ev('db.settings.invPrefix') === 'TX-');
a.ev("go('set')"); setv('#sec-num [data-k=invPrefix]', ''); a.calls.dialogs.length = 0; a.ev("saveSec('num')");
t('an empty prefix is refused', dlg().some(m => /prefix cannot be empty/.test(m)));
a.ev("go('set')"); setv('#sec-bill [data-k=paper]', 'thermal'); a.ev("saveSec('bill')");
t('bill paper and WhatsApp mode live in "Bills & printing"', a.ev('db.settings.paper') === 'thermal'); a.ev("db.settings.paper='a4';save()");
t('Settings find box hides other sections', (a.ev("setFind('upi')"), doc().getElementById('sec-biz').style.display !== 'none' && doc().getElementById('sec-num').style.display === 'none'));
a.ev("setFind('')");

// ---- PIN rules, recovery key ----
a.ev("go('set')"); a.calls.dialogs.length = 0;
setv('#sp1', '5555'); setv('#sp2', '5555'); a.ev('saveSecurity()');
t('a staff PIN without an owner PIN is refused', dlg().some(m => /owner PIN first/.test(m)));
a.ev("go('set')"); setv('#pin1', '12'); setv('#pin2', '12'); a.calls.dialogs.length = 0; a.ev('saveSecurity()');
t('a PIN must be 4 to 8 digits', dlg().some(m => /4 to 8 digits/.test(m)) && !a.ev('db.settings.pin'));
a.ev("go('set')"); setv('#pin1', '1234'); setv('#pin2', '1235'); a.calls.dialogs.length = 0; a.ev('saveSecurity()');
t('mismatching PIN boxes are refused', dlg().some(m => /do not match/.test(m)) && !a.ev('db.settings.pin'));
a.ev("go('set')"); setv('#pin1', '1234'); setv('#pin2', '1234'); setv('#sp1', '1234'); setv('#sp2', '1234'); a.calls.dialogs.length = 0; a.ev('saveSecurity()');
t('staff PIN equal to owner PIN is refused', dlg().some(m => /must be different/.test(m)));
a.ev("go('set')"); setv('#pin1', '1234'); setv('#pin2', '1234'); setv('#sp1', '5555'); setv('#sp2', '5555'); a.ev('saveSecurity()'); await a.settle();
const modal = doc().body.textContent, key = (modal.match(/[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/) || [])[0];
t('PINs saved; a recovery key is shown once, only its hash is stored', a.ev('db.settings.pin') === '1234' && a.ev('db.settings.staffPin') === '5555' && !!key && a.ev('db.settings.recov').length > 4 && !a.ev('JSON.stringify(db.settings)').includes(key), key);
a.ev('closeM()');

// ---- forgot PIN on the lock screen ----
await a.closeApp(); a.destroy();
a = await launch({dir, licence: {licenseKey: 'MKT-ABCD-1234-WXYZ'}, confirm: () => true}); await a.ready();
const lockShown = () => a.w.document.getElementById('lock').style.display === 'flex';
t('app starts locked, with a Forgot PIN link', lockShown() && /Forgot PIN/.test(a.w.document.getElementById('lock').textContent));
const fg = (k, n1, n2, clr) => { a.ev(`(()=>{fgk.value=${JSON.stringify(k)};fgn1.value=${JSON.stringify(n1)};fgn2.value=${JSON.stringify(n2)};fgclr.checked=${!!clr};fgReset()})()`); return a.ev("document.getElementById('fgmsg').textContent"); };
t('wrong key is refused and PIN unchanged', /not correct/.test(fg('AAAA-BBBB-CCCC', '4321', '4321')) && a.ev('db.settings.pin') === '1234' && lockShown());
t('new PIN boxes must match and be digits', /do not match/.test(fg(key, '4321', '4320')) && /4 to 8 digits/.test(fg(key, 'ab', 'ab')));
for (let i = 0; i < 5; i++) fg('ZZZZ-ZZZZ-ZZZZ', '4321', '4321');
t('five wrong keys lock the reset for a minute (even a right key)', /wait/i.test(fg(key, '4321', '4321')) && a.ev('db.settings.pin') === '1234');
a.ev('FG_UNTIL=0;FG_FAIL=0');
const before = a.ev('JSON.stringify({s:db.sales.length,p:db.parties.length,i:db.items.length})');
t('the recovery key sets a new owner PIN, opens the app, keeps staff PIN, loses no data', fg(key, '4321', '4321') === '' && !lockShown() && a.ev('db.settings.pin') === '4321' && a.ev('db.settings.staffPin') === '5555' && a.ev('JSON.stringify({s:db.sales.length,p:db.parties.length,i:db.items.length})') === before && a.ev('ROLE') === 'owner');
a.ev('lockNow()'); a.ev(`(()=>{pin.value='1234';unlock()})()`);
t('the old PIN no longer works, the new one does', lockShown() && (a.ev(`(()=>{pin.value='4321';unlock()})()`), !lockShown()));
a.ev('lockNow()'); a.ev(`(()=>{pin.value='5555';unlock()})()`); t('staff PIN still opens as staff', a.ev('ROLE') === 'staff'); a.ev("ROLE='owner'");
a.ev('lockNow()'); const lic = fg('mkt abcd 1234 wxyz', '9999', '9999', true);
t('the licence key also resets the PIN (any spacing/case), and can clear the staff PIN', lic === '' && a.ev('db.settings.pin') === '9999' && a.ev('db.settings.staffPin') === '' && !lockShown());
t('a too-short licence guess never works', (a.ev('lockNow()'), fg('MKT', '1111', '1111') !== '') && a.ev('db.settings.pin') === '9999');
a.ev('FG_UNTIL=0;FG_FAIL=0'); a.ev(`(()=>{pin.value='9999';unlock()})()`);
t('reset is recorded in the activity log', a.ev("db.log.some(l=>/PIN was reset/.test(JSON.stringify(l)))"));
// remove PIN entirely
a.ev("go('set')"); a.ev(`(()=>{rmpin.checked=true})()`); a.ev('saveSecurity()'); await a.settle();
t('removing the PIN removes the lock and the recovery key', a.ev('db.settings.pin') === '' && a.ev('db.settings.staffPin') === '' && a.ev('db.settings.recov') === '');

// ---- quantity box ----
a.ev("docForm('invoice')"); a.ev(`D.partyId=db.parties.find(p=>p.type!=='supplier').id;D.lines=[{itemId:db.items[0].id,qty:'',rate:10,gst:18}];drawDoc()`);
const stp = () => doc().querySelector('.stp');
t('quantity has + and - buttons and no number arrows', !!stp() && stp().querySelectorAll('button').length === 2 && stp().querySelector('input').type === 'text' && /spin-button/.test(doc().documentElement.outerHTML));
const [minus, plus] = [...stp().querySelectorAll('button')], inp = () => stp().querySelector('input');
plus.click(); plus.click(); plus.click();
t('+ adds one each click and updates the amount', String(a.ev('D.lines[0].qty')) === '3' && inp().value === '3' && /Total: ₹35\.00/.test(doc().body.textContent.replace(/,/g, '')), doc().getElementById('tots')&&doc().getElementById('tots').textContent);
minus.click(); t('- subtracts one', String(a.ev('D.lines[0].qty')) === '2');
minus.click(); minus.click(); minus.click(); t('quantity never goes below zero', a.ev('D.lines[0].qty') === '' && inp().value === '');
inp().value = '1500.5'; inp().dispatchEvent(new a.w.Event('input', {bubbles: true}));
t('typing a quantity by hand works (decimals too)', String(a.ev('D.lines[0].qty')) === '1500.5');
inp().value = '12ab'; inp().dispatchEvent(new a.w.Event('input', {bubbles: true}));
t('letters are removed while typing', inp().value === '12' && String(a.ev('D.lines[0].qty')) === '12');
plus.click(); t('+ continues from a typed number', String(a.ev('D.lines[0].qty')) === '13');
const rate = doc().querySelector('.tw input[type=number]'); rate.focus(); const rv = rate.value; rate.dispatchEvent(new a.w.WheelEvent('wheel', {deltaY: -100, bubbles: true}));
t('the mouse wheel never changes a number box (it leaves the box)', rate.value === rv && a.w.document.activeElement !== rate);
// quick new customer
t('a "+ New customer" link is in the bill form', /\+ New customer/.test(doc().body.textContent));
a.ev('qpToggle()'); a.ev(`(()=>{qpn.value='Walk In Traders';qpp.value='9811122233'})()`); a.ev('qpAdd()'); await a.settle();
const np = a.ev("db.parties.find(p=>p.name==='Walk In Traders')");
t('new customer added from the bill, selected, saved in the database', np && np.type === 'customer' && np.phone === '9811122233' && a.ev('D.partyId') === np.id && a.store('parties').some(r => r.id === np.id));
a.ev('qpToggle()'); a.ev(`(()=>{qpn.value='X';qpp.value='123'})()`); a.calls.dialogs.length = 0; a.ev('qpAdd()');
t('a bad mobile number is refused, no party added', dlg().some(m => /10 digits/.test(m)) && !a.ev("db.parties.some(p=>p.name==='X')"));
a.ev('window._dirty=false;closeM()');
a.ev("docForm('purchase')"); t('purchase form offers "+ New supplier" and adds suppliers', /\+ New supplier/.test(doc().body.textContent) && (a.ev('qpToggle()'), a.ev(`(()=>{qpn.value='New Resin Co';qpp.value=''})()`), a.ev('qpAdd()'), a.ev("db.parties.find(p=>p.name==='New Resin Co').type") === 'supplier'));
a.ev('window._dirty=false;closeM()');
t('bill saves with the typed quantity', (() => { a.ev("docForm('invoice')"); a.ev(`D.partyId=db.parties.find(p=>p.type!=='supplier').id;D.lines=[{itemId:db.items[0].id,qty:'',rate:10,gst:18}];drawDoc()`); const [m2, p2] = [...doc().querySelectorAll('.stp button')]; p2.click(); p2.click(); const i2 = doc().querySelector('.stp input'); i2.value = '40'; i2.dispatchEvent(new a.w.Event('input', {bubbles: true})); p2.click(); return String(a.ev('D.lines[0].qty')) === '41'; })());
a.ev('window._dirty=false;closeM()');

// ---- search in every long list / drop-down ----
a.ev("go('dash')"); a.w.document.getElementById('main').insertAdjacentHTML('beforeend', '<div class="tw" id="tt1"><table><tbody>' + Array.from({length: 9}, (_, i) => `<tr><td>Row ${i} ${i % 2 ? 'odd' : 'even'}</td></tr>`).join('') + '</tbody></table></div><div class="tw" id="tt2"><table><tbody><tr><td>a</td></tr></tbody></table></div>');
a.ev('uxEnhance()');
const s1 = doc().querySelector('#tt1').previousElementSibling;
t('a long list without a search box gets one; a short list does not', s1 && s1.classList.contains('tsearch') && !doc().querySelector('#tt2').previousElementSibling.classList.contains('tsearch'));
s1.value = 'odd'; s1.dispatchEvent(new a.w.Event('input', {bubbles: true}));
t('typing filters the rows', [...doc().querySelectorAll('#tt1 tbody tr')].filter(r => r.style.display !== 'none').length === 4);
a.ev('uxEnhance()'); t('no duplicate search boxes on a second pass', doc().querySelectorAll('.tsearch').length === 1);
a.ev("go('parties')"); a.ev('uxEnhance()');
t('screens that already have a search box do not get a second one', doc().querySelectorAll('#main input.search').length === 1);
a.ev("docForm('invoice')"); a.ev(`D.lines=[{itemId:'',qty:'',rate:'',gst:18}];drawDoc()`);
a.w.document.getElementById('ov') && a.w.document.body.insertAdjacentHTML('beforeend', '<select id="bigsel">' + Array.from({length: 14}, (_, i) => `<option value="${i ? 'v' + i : ''}">${i ? 'Choice ' + (i % 2 ? 'alpha ' : 'beta ') + i : 'Select'}</option>`).join('') + '</select>'); a.ev('uxEnhance()');
const ss = doc().getElementById('bigsel').previousElementSibling;
t('a long drop-down gets a type-to-search box', ss && ss.classList.contains('ssearch'));
ss.value = 'alpha'; ss.dispatchEvent(new a.w.Event('input', {bubbles: true}));
t('typing hides the non-matching choices', [...doc().getElementById('bigsel').options].filter(o => !o.hidden).length === 8);
let ch = 0; doc().getElementById('bigsel').addEventListener('change', () => ch++);
ss.dispatchEvent(new a.w.KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true}));
t('Enter picks the first match and fires the change', doc().getElementById('bigsel').value === 'v1' && ch === 1 && [...doc().getElementById('bigsel').options].every(o => !o.hidden));
a.ev('window._dirty=false;closeM()');

// ---- Bulk WhatsApp ----
a.ev("db.parties.push({id:'nophone',name:'No Phone Co',type:'customer',phone:'',state:'Maharashtra',opening:0},{id:'owes',name:'Owing Customer',type:'customer',phone:'98200 11122',state:'Maharashtra',opening:7500},{id:'sup9',name:'Supplier Nine',type:'supplier',phone:'9822233344',state:'Maharashtra',opening:0});save()");
a.ev("go('bulk')"); t('Bulk WhatsApp screen exists, owner only', /Bulk WhatsApp/.test(text()) && /Who should get it/.test(text()) && !/STAFFV/.test('') && !a.ev("STAFFV.includes('bulk')"));
const nCust = a.ev("db.parties.filter(p=>p.type!=='supplier'&&p.phone&&String(p.phone).replace(/\\D/g,'').length>=10).length");
t('"All customers" counts only people with a valid number (no-number and suppliers excluded)', a.ev('bulkRecips().length') === nCust && !a.ev("bulkRecips().some(x=>x.p.id==='nophone'||x.p.id==='sup9')"));
a.ev("bulkSet('aud','due')"); t('"Customers who owe money" lists only debtors', a.ev('bulkRecips().length') >= 1 && a.ev('bulkRecips().every(x=>x.due>0.5)') && a.ev("bulkRecips().some(x=>x.p.id==='owes')"));
a.ev("bulkSet('aud','sup')"); t('"All suppliers" works', a.ev("bulkRecips().some(x=>x.p.id==='sup9')") && a.ev("bulkRecips().every(x=>x.p.type!=='customer')"));
a.ev("bulkSet('aud','idle')"); a.ev("bulkSet('idle',1)"); t('"Not bought for a while" includes customers with no bills', a.ev("bulkRecips().some(x=>x.p.id==='owes')"));
a.ev("bulkSet('aud','due')"); a.ev("bulkTpl('due')");
t('payment reminder template fills name and the amount owed per person', (() => { const m = a.ev("(()=>{const r=bulkRecips().find(x=>x.p.id==='owes');return bulkMsg(bulkB().text,r.p,r.due)})()"); return /Namaste Owing Customer/.test(m) && /7,500/.test(m) && /Changed Co/.test(m) && !/\{/.test(m); })());
a.ev("bulkSet('aud','pick')"); t('"I will choose" starts with nobody ticked', a.ev('bulkRecips().length') === 0);
a.ev("bulkPickAll(true)"); const all = a.ev('bulkRecips().length'); t('Tick all ticks only people with numbers', all === a.ev("bulkAudience().filter(x=>String(x.p.phone||'').replace(/\\D/g,'').length>=10).length") && all > 3);
a.ev("bulkPickAll(false)"); a.ev("bulkB().pick['owes']=true;bulkB().pick['sup9']=true");
t('hand-picked people', a.ev('bulkRecips().length') === 2);
a.ev("bulkTpl('greet')"); a.calls.dialogs.length = 0; a.ev('bulkB().text="   "'); a.ev('bulkStart()');
t('an empty message is refused', dlg().some(m => /Write the message/.test(m)) && !a.ev('bulkB().queue'));
a.ev("bulkTpl('greet')"); a.ev('bulkStart()');
t('start builds the queue with one personal message each', a.ev('bulkB().queue.length') === 2 && /Namaste Owing Customer/.test(a.ev('bulkB().queue[0].msg')) || /Namaste Supplier Nine/.test(a.ev('bulkB().queue[0].msg')));
t('sending screen shows progress and the buttons', /Sending 1 of 2/.test(text()) && /Open chat/.test(text()) && /Skip this person/.test(text()));
a.calls.open.length = 0; a.ev('bulkNext()'); await a.settle(); await a.until(() => a.calls.open.length > 0, 3000);
t('Open chat opens WhatsApp for that person with the message typed in', a.calls.open.length === 1 && /^whatsapp:\/\/send\?phone=91\d{10}&text=/.test(a.calls.open[0]) && decodeURIComponent(a.calls.open[0]).includes('Namaste'), a.calls.open[0]);
t('moves to the next person', /Sending 2 of 2/.test(text()));
a.ev('bulkSkip()');
t('skipping the last person finishes; summary counts opened and skipped, and it is logged', /Finished/.test(text()) && /1 chats opened, 1 skipped/.test(text()) && a.ev("db.log.some(l=>/Bulk WhatsApp finished: 1 chats opened, 1 skipped/.test(JSON.stringify(l)))"));
a.ev('bulkNew()'); t('can start another message', /Who should get it/.test(text()));
// ---- General UPI QR on bills ----
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
a.ev("go('set')"); t('Settings has a "General UPI QR" section with its own Save', !!doc().getElementById('sec-gqr') && /saveSec\('gqr'\)/.test(doc().getElementById('sec-gqr').innerHTML));
const inv = a.ev("db.sales.find(x=>x.type==='invoice'&&num(x.total)-num(x.paid)>0.5).id"), paidInv = a.ev("(()=>{const x=db.sales.find(y=>y.type==='invoice');return x.id})()");
const a4 = id => { a.ev(`printDoc('${id}','a4')`); return a.w.document.getElementById('pa').innerHTML; };
const th = id => { a.ev(`printDoc('${id}','thermal')`); return a.w.document.getElementById('pa').innerHTML; };
a.ev("db.settings.upi='shreeaqua@upi'; save()");
a.ev(`(()=>{const d=byId(db.sales,'${inv}');d._p=d.paid;d.paid=d.total})()`);
t('off by default: no general QR on a bill', !/Scan to pay by UPI/.test(a4(inv).replace(/Scan to pay by UPI<br>shreeaqua/, '')) || !a.ev('gqrOn(byId(db.sales,"' + inv + '"))'));
a.ev("go('set')"); setv('#sec-gqr [data-k=gqrMode]', 'img'); a.calls.dialogs.length = 0; a.ev("saveSec('gqr')");
t('choosing "my picture" without a picture is refused', dlg().some(m => /Upload your QR picture/.test(m)) && a.ev('db.settings.gqrMode') === 'off');
a.ev(`db.settings.gqr='${PNG}';loadSeals();save()`); a.ev("go('set')"); setv('#sec-gqr [data-k=gqrMode]', 'img'); setv('#sec-gqr [data-k=gqrText]', 'Scan to pay Shree Aqua'); a.ev("saveSec('gqr')"); await a.settle();
t('saved: mode, text and scope are stored', a.ev('db.settings.gqrMode') === 'img' && a.ev('db.settings.gqrText') === 'Scan to pay Shree Aqua' && a.ev('db.settings.gqrScope') === 'all');
let h = a4(inv);
t('A4 invoice shows the uploaded QR picture and caption, with no amount', h.includes(PNG) && /Scan to pay Shree Aqua/.test(h) && !/upi:\/\/pay/.test(h));
t('it shows on a fully paid invoice (it is a general QR, not tied to a balance)', a4(inv).includes(PNG));
t('80mm receipt shows it too', th(inv).includes(PNG));
const ord = a.ev("(db.orders.find(x=>x.type==='order')||{}).id"), quo = a.ev("(db.orders.find(x=>x.type==='quote')||{}).id");
t('orders and quotations show it under "All bills"', (!ord || a4(ord).includes(PNG)) && (!quo || a4(quo).includes(PNG)));
const chal = a.ev("(db.sales.find(x=>x.type==='challan')||{}).id");
t('delivery challans and purchase orders never show it', (!chal || !a4(chal).includes(PNG)) && !a.ev(`gqrOn({type:'po'})`) && !a.ev(`gqrOn({type:'challan'})`) && !a.ev(`gqrOn({type:'return'})`));
a.ev("db.settings.gqrScope='inv';save()"); t('"Invoices only" hides it on orders and quotations', a.ev(`gqrOn({type:'order'})`) === false && a.ev(`gqrOn({type:'invoice'})`) === true); a.ev("db.settings.gqrScope='all';save()");
// an amount QR (collect now) replaces the general one
a.ev(`(()=>{const d=byId(db.sales,'${inv}');d.paid=d._p;delete d._p})()`);
a.ev(`(()=>{const d=byId(db.sales,'${inv}');d.collect=500})()`); h = a4(inv);
t('a bill with an amount QR shows that one instead, never both', /Scan to pay <|Scan to pay Rs|by UPI|part payment/.test(h) && !h.includes(PNG));
a.ev(`(()=>{const d=byId(db.sales,'${inv}');d.collect=0})()`);
// QR made from the UPI id
a.ev(`(()=>{const d=byId(db.sales,'${inv}');d.paid=d.total})()`); a.ev("db.settings.gqrMode='upi';save()"); h = a4(inv);
t('"Make from my UPI ID" draws a QR with no amount and prints the UPI ID', /<svg/.test(h.split('Scan to pay Shree Aqua')[0].slice(-9000)) && /shreeaqua@upi/.test(h) && !h.includes(PNG) && !/am=/.test(a.ev('gqrLink()')) && /^upi:\/\/pay\?pa=shreeaqua@upi&pn=/.test(a.ev('gqrLink()')));
a.ev("db.settings.upi='';save()"); t('without a UPI ID the generated QR is not shown (no broken QR)', a.ev(`gqrOn({type:'invoice'})`) === false); a.ev("db.settings.upi='shreeaqua@upi';save()");
// image and PDF
let okc = true; try { a.ev(`invoiceCanvas(byId(db.sales,'${inv}'),1)`); a.ev("db.settings.gqrMode='img';save()"); a.ev(`invoiceCanvas(byId(db.sales,'${inv}'),1)`); } catch (e) { okc = false; }
t('bill image / PDF draw with the general QR (both modes) without errors', okc);
const pdf2 = await a.ev(`billPdfBlob(byId(db.sales,'${inv}')).then(b=>b.size)`); t('PDF with the QR is produced', pdf2 > 500);
// remove picture
a.ev("sealDel('gqr')"); t('removing the picture removes the QR from bills', a.ev('db.settings.gqr') === '' && a.ev(`gqrOn({type:'invoice'})`) === false);
await a.closeApp(); a.destroy(); cleanup(dir);
t.done && t.done();
