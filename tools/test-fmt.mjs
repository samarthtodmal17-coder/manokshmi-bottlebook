// Bill formats: default + per-bill choice, print output, image/PDF fallback, banner, colour.
import { launch, tmpDir, cleanup } from './_app.mjs';
import { makeT } from './_driver.mjs';
const t = makeT('bill-formats');
const dir = tmpDir('fmt');
let a = await launch({dir, licence: {licenseKey: 'MKT-ABCD-1234-WXYZ'}, confirm: () => true}); await a.ready(); a.ev('sample()'); await a.settle();
const doc = () => a.w.document, pa = () => doc().getElementById('pa').innerHTML;
const setv = (sel, v) => a.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const inv = a.ev("db.sales.find(x=>x.type==='invoice'&&num(x.total)-num(x.paid)>0.5).id");
const pname = a.ev(`byId(db.parties,byId(db.sales,'${inv}').partyId).name`), no = a.ev(`byId(db.sales,'${inv}').no`);
a.ev("db.settings.upi='shreeaqua@upi';db.settings.terms='50% advance; 50% on delivery';save()");

t('defaults: Classic format, teal colour, no banner', a.ev('db.settings.billFmt') === 'classic' && /^#[0-9a-f]{6}$/i.test(a.ev('db.settings.fmtColor')) && a.ev('db.settings.banner') === '');
a.ev(`printDoc('${inv}','a4')`); t('Classic bill prints exactly as before (no new layout)', /TAX INVOICE/.test(pa()) && !/class="fm"/.test(pa()));
a.ev("go('set')");
t('Settings has a "Bill format" section with format list, colour, banner upload and preview', !!doc().getElementById('sec-fmt') && doc().querySelectorAll('#sec-fmt [data-k=billFmt] option').length === 9 && !!doc().querySelector('#sec-fmt [data-k=fmtColor]') && !!doc().querySelector('#sec-fmt input[type=file]') && /fmtPreview/.test(doc().getElementById('sec-fmt').innerHTML));
setv('#sec-fmt [data-k=billFmt]', 'form'); setv('#sec-fmt [data-k=fmtColor]', '#2e7d32'); a.ev("saveSec('fmt')"); await a.settle();
t('Saving stores format and colour', a.ev('db.settings.billFmt') === 'form' && a.ev('db.settings.fmtColor') === '#2e7d32');

// the sample pad format
a.ev(`printDoc('${inv}','a4')`); let h = pa();
t('Ruled form: party, bill no, date, table heads, totals, note, signature block, chosen colour', h.includes(pname) && h.includes(no) && /Particulars/.test(h) && /Total Amt\./.test(h) && /Note :/.test(h) && /Authorised signatory/.test(h) && /--c:#2e7d32/.test(h), h.slice(0, 200));
t('Ruled form pads the list to a full printed-pad look (10+ rows)', (h.match(/<tr>/g) || []).length >= 11);
t('Ruled form shows the amount QR when money is due', /<svg/.test(h) && /Scan to pay/.test(h));
t('terms become the Note lines', /- 50% advance/.test(h) && /- 50% on delivery/.test(h));
t('it is printed on A4 paper', !/A5/.test(a.calls.lastPgs));
// banner
a.ev(`db.settings.banner='${PNG}';save()`); a.ev(`printDoc('${inv}','a4')`);
t('an uploaded banner is placed at the top of the ruled form', pa().includes(PNG) && /class="bn"/.test(pa()));
a.ev("db.settings.banner='';save()");
// other formats
for (const [f, must] of [['plain', /TAX INVOICE/], ['band', /BILL TO/], ['a5', /TAX INVOICE/], ['side', /BILL TO/], ['poster', /BILL TO/], ['gold', /BILLED TO/], ['mono', /THANK YOU/]]) {
  a.ev(`db.settings.billFmt='${f}';save()`); a.ev(`printDoc('${inv}','a4')`); h = pa();
  t(`${f}: shows party, number, items, GST lines, total, terms and signature`, h.includes(pname) && h.includes(no) && must.test(h) && /CGST|IGST/.test(h) && /TOTAL/.test(h) && /Terms:/.test(h) && /Authorised signatory/.test(h) && /class="fm"/.test(h));
  t(`${f}: prints on ${f==='a5'?'an A5':'an A4'} page`, f==='a5'?/A5/.test(a.calls.lastPgs):!/A5/.test(a.calls.lastPgs));
}
a.ev("db.settings.billFmt='band';save()"); a.ev(`db.settings.banner='${PNG}';save()`); a.ev(`printDoc('${inv}','a4')`);
t('the colour band ignores the banner picture (it is the header already)', !pa().includes(PNG)); a.ev("db.settings.banner='';save()");
// challan has no money, PO prints
const ch = a.ev("(db.sales.find(x=>x.type==='challan')||{}).id");
a.ev("db.settings.billFmt='form';save()");
if (ch) { a.ev(`printDoc('${ch}','a4')`); t('a delivery challan in the ruled form shows no rates or totals', !/Total Amt/.test(pa()) && !/Rate/.test(pa()) && /Particulars/.test(pa())); }
const po = a.ev("(db.pos[0]||{}).id"); 
// per-bill choice
a.ev(`(()=>{const c=JSON.parse(JSON.stringify(byId(db.sales,'${inv}')));c.id='clone1';c.no='INV-CLONE';delete c.fmt;db.sales.push(c);save()})()`);
a.ev("db.settings.billFmt='classic';save()");
a.ev(`docForm('invoice','${inv}')`);
const sel = doc().querySelector('#md select[onchange^="D.fmt"]');
t('the bill form has a "Bill format" box defaulting to the Settings format', !!sel && sel.value === '' && /Default \(Classic/.test(sel.options[0].textContent));
a.ev(`(()=>{const s=document.querySelector('#md select[onchange^="D.fmt"]');s.value='band';s.onchange.call(s)})()`); a.ev('saveDoc()'); await a.settle();
t('the choice is saved with that bill only', a.ev(`byId(db.sales,'${inv}').fmt`) === 'band' && !a.ev(`db.sales.filter(x=>x.id!=='${inv}').some(x=>x.fmt)`));
a.ev(`printDoc('${inv}','a4')`); t('that bill prints in its own format while others stay Classic', /BILL TO/.test(pa()));
const other = 'clone1'; a.ev(`printDoc('${other}','a4')`); t('another bill still uses the Settings format', /TAX INVOICE/.test(pa()) && !/class="fm"/.test(pa()));
// WhatsApp window
a.ev(`waBill('${inv}')`);
const ws = doc().querySelector('#md select[onchange^="fmtSet"]');
t('the WhatsApp window has a format box too', !!ws && ws.value === 'band');
a.ev(`(()=>{const s=document.querySelector('#md select[onchange^="fmtSet"]');s.value='a5';s.onchange.call(s)})()`); t('changing it there changes the bill', a.ev(`byId(db.sales,'${inv}').fmt`) === 'a5'); a.ev('closeM()');
a.ev(`fmtSet('${inv}','')`); t('"Default" clears the bill\'s own choice', a.ev(`byId(db.sales,'${inv}').fmt`) === '');
// PDF / image fallback and page size
a.ev(`byId(db.sales,'${inv}').fmt='form'`);
a.ev("fmtCanvas=async()=>{throw new Error('boom')}");
const pdf1 = await a.ev(`billPdfBlob(byId(db.sales,'${inv}')).then(async b=>({n:b.size,s:new TextDecoder('latin1').decode(new Uint8Array(await b.arrayBuffer())).slice(0,2000)}))`);
t('if the new format cannot be drawn as a picture, the PDF still works (classic layout, A4 page)', pdf1.n > 500 && /MediaBox \[0 0 595\.28 841\.89\]/.test(pdf1.s));
a.ev(`byId(db.sales,'${inv}').fmt='a5'`); a.ev("fmtCanvas=async(d)=>invoiceCanvas(d,1)");
const pdf2 = await a.ev(`billPdfBlob(byId(db.sales,'${inv}')).then(async b=>new TextDecoder('latin1').decode(new Uint8Array(await b.arrayBuffer())).slice(0,2000))`);
t('A5 PDFs use an A5 page', /MediaBox \[0 0 419\.53 595\.28\]/.test(pdf2));
const imgOk = await a.ev(`billCanvas(byId(db.sales,'${inv}'),1).then(c=>!!c&&c.fmtOk===true)`); t('the picture path marks a good render', imgOk);
// preview
a.ev("go('set')"); setv('#sec-fmt [data-k=billFmt]', 'plain'); a.ev('fmtPreview()');
t('Preview shows the chosen (not yet saved) format with a real bill', doc().getElementById('ov').style.display === 'flex' && /Plain/.test(doc().querySelector('#md .t').textContent) && /class="fm"/.test(doc().getElementById('md').innerHTML)); a.ev('closeM()');
// unknown value in old data is treated as Classic
a.ev(`byId(db.sales,'${inv}').fmt='nope'`); t('an unknown format name falls back to Classic', a.ev(`fmtOf(byId(db.sales,'${inv}'))`) === 'classic');
await a.closeApp(); a.destroy(); cleanup(dir);
t.done && t.done();
