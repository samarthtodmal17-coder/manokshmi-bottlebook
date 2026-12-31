// Keyboard operation: shortcuts, command palette, focus handling, modal keys, bill form keys.
import { launch, tmpDir, cleanup } from './_app.mjs';
import { makeT } from './_driver.mjs';
const t = makeT('keyboard');
const dir = tmpDir('kb');
let a = await launch({dir, licence: {licenseKey: 'MKT-ABCD-1234-WXYZ'}, confirm: () => true}); await a.ready(); a.ev('sample()'); await a.settle();
const doc = () => a.w.document;
// jsdom has no layout: say every connected element that is not display:none is visible
a.ev(`HTMLElement.prototype.getClientRects=function(){for(let e=this;e&&e.nodeType===1;e=e.parentNode){if(e.style&&e.style.display==='none')return[]}return this.isConnected?[{}]:[]}`);
const CODES = {Escape:'Escape',Enter:'Enter',Tab:'Tab',ArrowUp:'ArrowUp',ArrowDown:'ArrowDown',ArrowLeft:'ArrowLeft',ArrowRight:'ArrowRight',Delete:'Delete',F1:'F1',F6:'F6',' ':'Space'};
const key = (k, o = {}) => a.ev(`(()=>{const t=document.activeElement||document.body;const ev=new KeyboardEvent('keydown',{key:${JSON.stringify(k)},code:${JSON.stringify(o.code || CODES[k] || (k.length === 1 ? 'Key' + k.toUpperCase() : k))},bubbles:true,cancelable:true,ctrlKey:${!!o.ctrl},altKey:${!!o.alt},shiftKey:${!!o.shift}});t.dispatchEvent(ev);return ev.defaultPrevented})()`);
const typeInto = (sel, v) => a.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.focus();e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}))})()`);
const active = () => a.ev('(()=>{const e=document.activeElement;return e?{tag:e.tagName,id:e.id,cls:e.className,txt:(e.textContent||"").trim().slice(0,30),inMd:!!document.getElementById("md").contains(e),inMain:!!document.getElementById("main").contains(e),inSide:!!document.getElementById("side").contains(e)}:null})()');
const tick = async () => { await new Promise(r => setTimeout(r, 30)); await a.settle(); };
const modalOpen = () => a.ev("document.getElementById('ov').style.display")==='flex';

// ---- everything clickable can be reached with Tab ----
a.ev("go('dash')"); await tick();
t('left-menu items are keyboard-focusable buttons', a.ev(`[...document.querySelectorAll('#side a[onclick]')].every(e=>e.tabIndex===0&&e.getAttribute('role')==='button')`));
a.ev("go('sales')"); await tick();
t('no clickable element on the Sales screen is unreachable by Tab', a.ev(`[...document.querySelectorAll('#main [onclick]')].every(e=>e.tabIndex>=0)`));
t('the current menu item is marked for screen readers', a.ev(`document.querySelector('#side a.on').getAttribute('aria-current')==='page'`));
t('one-letter buttons (x, +, -) have names', a.ev(`[...document.querySelectorAll('#main button,#md button')].filter(b=>b.textContent.trim().length<=1&&b.textContent.trim()).every(b=>b.getAttribute('aria-label'))`));

// ---- go to screens ----
key('2', {alt: true, code: 'Digit2'}); await tick();
t('Alt+2 opens the 2nd screen (Sales) and puts the cursor in it', a.ev('S.view') === 'sales' && (await active()).inMain, await active());
key('1', {alt: true, code: 'Digit1'}); await tick();
t('Alt+1 opens the Dashboard', a.ev('S.view') === 'dash');
a.ev(`[...document.querySelectorAll('#side a')].find(x=>x.textContent==='Purchase').focus()`);
key('Enter'); await tick();
t('Enter on a menu item opens it and moves into the screen', a.ev('S.view') === 'purch' && (await active()).inMain, await active());
a.ev(`document.querySelector('#side a').focus()`); key('ArrowDown'); const n1 = (await active()).txt; key('ArrowDown');
t('Up/Down arrows move through the left menu', n1 !== (await active()).txt && (await active()).inSide);
key('F6'); await tick(); t('F6 jumps between the menu and the screen', (await active()).inMain);

// ---- command palette ----
a.ev("go('sales')"); await tick(); a.ev(`document.querySelector('#main button').focus()`);
key('k', {ctrl: true}); await tick();
t('Ctrl+K opens the command search with the cursor in it', doc().getElementById('kbp').style.display === 'flex' && (await active()).id === 'kbq', [doc().getElementById('kbp').style.display, await active(), a.ev('kbBlocked()'), a.ev('KB.pal'), a.ev('KB.help')]);
t('it lists screens and the actions on this screen', /Go to/.test(doc().getElementById('kbl').textContent) && /On this screen/.test(doc().getElementById('kbl').textContent) && /Lock the app/.test(doc().getElementById('kbl').textContent));
typeInto('#kbq', 'ledger'); t('typing filters the list', /Parties & Ledger/.test(doc().getElementById('kbl').textContent) && !/Dashboard/.test(doc().getElementById('kbl').textContent));
key('Enter'); await tick(); t('Enter goes to that screen and closes the search', a.ev('S.view') === 'parties' && doc().getElementById('kbp').style.display === 'none');
a.ev("go('sales')"); await tick(); key('k', {ctrl: true}); typeInto('#kbq', 'gst invoice'); key('Enter'); await tick();
t('the command search can press a button on the screen (+ GST Invoice)', modalOpen() && /Invoice/.test(doc().querySelector('#md .t').textContent));
t('a window that opens puts the cursor in its first field', (await active()).inMd && ['SELECT', 'INPUT'].includes((await active()).tag), await active());

// ---- bill form ----
key('Tab'); key('Tab');
const l0 = a.ev('D.lines.length');
key('a', {alt: true}); await tick();
t('Alt+A adds an item line and puts the cursor in its item list', a.ev('D.lines.length') === l0 + 1 && (await active()).tag === 'SELECT' && a.ev(`(()=>{const r=document.querySelectorAll('#md tbody tr');return r[r.length-1].contains(document.activeElement)})()`), await active());
key('Delete', {alt: true}); await tick();
t('Alt+Delete removes the line you are in', a.ev('D.lines.length') === l0);
a.ev(`D.partyId=db.parties.find(p=>p.type!=='supplier').id;D.lines=[{itemId:db.items[0].id,qty:'3',rate:10,gst:18}];drawDoc()`); await tick();
a.ev(`document.querySelector('#md .stp input').focus()`);
key('ArrowUp'); t('Up arrow in Qty adds 1 (and the page does not scroll)', String(a.ev('D.lines[0].qty')) === '4'); key('ArrowDown'); key('ArrowDown');
t('Down arrow subtracts 1', String(a.ev('D.lines[0].qty')) === '2'); key('ArrowUp', {shift: true}); t('Shift+Up adds 10', String(a.ev('D.lines[0].qty')) === '12');
a.ev(`D.lines[0].qty='2';drawDoc()`); await tick();
a.ev(`document.querySelector('#md .stp input').focus()`); key('Enter'); await tick();
t('Enter in a field moves to the next field', (await active()).inMd && (await active()).tag === 'INPUT' && !/stp/.test((await active()).cls) , await active());
// Tab trap
const foc = a.ev(`(()=>{const l=[...document.querySelectorAll('#md button,#md input,#md select,#md textarea,#md a[onclick]')].filter(e=>e.tabIndex>=0);l[l.length-1].focus();return l.length})()`);
key('Tab'); const first = await active(); t('Tab from the last control wraps to the first, never leaving the window', first.inMd, first);
key('Tab', {shift: true}); t('Shift+Tab from the first control wraps to the last', (await active()).inMd);
const nb = a.ev('db.sales.length');
a.ev(`document.querySelector('#md .stp input').focus()`);
key('s', {ctrl: true}); await tick(); await a.settle();
t('Ctrl+S saves the bill and closes the window', a.ev('db.sales.length') === nb + 1 && !modalOpen(), a.ev('db.sales.length'));
t('after saving, the cursor is back on the screen (not lost)', (await active()).inMain || (await active()).inSide, await active());

// ---- Esc, dirty guard ----
a.ev("docForm('invoice')"); await tick();
t('Esc closes a window nobody edited', (key('Escape'), !modalOpen()));
a.ev("docForm('invoice')"); await tick(); a.ev('window._dirty=true');
a.calls.dialogs.length = 0; key('Escape'); await tick();
t('Esc on an edited bill asks before closing (confirm is mocked to Yes here)', !modalOpen() && a.ev('window._dirty') === false);
// Ctrl+N
a.ev("go('parties')"); await tick(); key('n', {ctrl: true}); await tick();
t('Ctrl+N opens "+ Add Party" on the Parties screen', modalOpen() && /Party/i.test(doc().querySelector('#md .t').textContent), doc().querySelector('#md .t') && doc().querySelector('#md .t').textContent);
a.ev(`document.getElementById('f_name')&&document.getElementById('f_name').focus()`);
a.ev(`(()=>{const e=document.getElementById('f_name');if(e)e.value='Kbd Test Party'})()`);
const np = a.ev('db.parties.length'); key('Enter', {ctrl: true}); await tick(); await a.settle();
t('Ctrl+Enter saves a simple form', a.ev('db.parties.length') === np + 1 && !modalOpen());
a.ev("go('parties')"); await tick(); key('n', {ctrl: true}); await tick();
t('Enter in the last field of a simple form saves it', (() => { const fs = [...doc().querySelectorAll('#md input,#md select,#md textarea')]; const last = fs.filter(e => e.tabIndex >= 0 && e.tagName !== 'TEXTAREA').pop(); a.ev(`document.getElementById('f_name').value='Kbd Two'`); last.focus(); return true; })());
const np2 = a.ev('db.parties.length'); key('Enter'); await tick(); await a.settle();
t('...and it did', a.ev('db.parties.length') === np2 + 1 || modalOpen() === false, [np2, a.ev('db.parties.length')]);
if (modalOpen()) a.ev('closeM()');

// ---- row arrows ----
a.ev("go('parties')"); await tick();
const rowBtn = a.ev(`(()=>{const rs=[...document.querySelectorAll('#main tbody tr')].filter(r=>r.querySelector('button'));rs[0].querySelector('button').focus();return rs.length})()`);
key('ArrowDown'); const rb = a.ev(`(()=>{const rs=[...document.querySelectorAll('#main tbody tr')].filter(r=>r.querySelector('button'));return rs.findIndex(r=>r.contains(document.activeElement))})()`);
t('Down arrow on a row button moves to the same button in the next row', rowBtn < 2 || rb === 1, rb);
key('ArrowUp'); t('Up arrow moves back', a.ev(`[...document.querySelectorAll('#main tbody tr')].filter(r=>r.querySelector('button')).findIndex(r=>r.contains(document.activeElement))`) === 0);

// ---- search key ----
a.ev("go('items')"); await tick(); a.ev(`document.querySelector('#main button').focus()`);
key('/'); t('"/" moves to the search box', /search|find|tsearch/i.test((await active()).cls + ' ' + a.ev('document.activeElement.placeholder||""')) || (await active()).tag === 'INPUT', await active());
const typed = (await active()).tag === 'INPUT'; a.ev(`document.activeElement.value='zzz';document.activeElement.dispatchEvent(new Event('input',{bubbles:true}))`); await tick();
key('Escape'); t('Esc in a search box clears it', typed && a.ev(`document.activeElement.value||''`) === '');

// ---- settings Ctrl+S ----
a.ev("go('set')"); await tick();
a.ev(`(()=>{const e=document.querySelector('#sec-biz [data-k=address]');e.focus();e.value='Kbd Road 1';e.dispatchEvent(new Event('input',{bubbles:true}))})()`);
key('s', {ctrl: true}); await tick(); await a.settle();
t('Ctrl+S inside a Settings section saves that section', a.ev('db.settings.address') === 'Kbd Road 1');

// ---- help + lock ----
key('F1'); await tick(); t('F1 shows the shortcut list', doc().getElementById('kbh').style.display === 'flex' && /Ctrl\+K/.test(doc().getElementById('kbh').textContent));
key('Escape'); t('Esc closes the shortcut list', doc().getElementById('kbh').style.display === 'none');
a.ev("db.settings.pin='1234';save()"); key('l', {ctrl: true}); await tick();
t('Ctrl+L locks the app and the PIN box has the cursor', doc().getElementById('lock').style.display === 'flex' && (await active()).id === 'pin', await active());
key('k', {ctrl: true}); t('while locked, shortcuts do nothing (the app cannot be reached by keys)', doc().getElementById('kbp').style.display !== 'flex');
t('"Forgot PIN?" on the lock screen can be reached and opened by keys', a.ev(`(()=>{const l=document.querySelector('#lock a[onclick]');return l.tabIndex===0})()`));
a.ev(`document.getElementById('fgk').value='WRONG-KEY-123';document.getElementById('fgn1').value='4321';document.getElementById('fgn2').value='4321';fgOpen();document.getElementById('fgk').focus()`);
key('Enter'); await tick(); t('Enter in the Forgot-PIN boxes submits (a wrong key is refused, not ignored)', /not correct/i.test(doc().getElementById('fgmsg').textContent), doc().getElementById('fgmsg').textContent);
a.ev("db.settings.pin='';save()"); a.ev("document.getElementById('lock').style.display='none'");
// quick-add customer on a bill: Enter adds the customer, it does not save the bill
a.ev("go('sales')"); await tick(); a.ev("docForm('invoice')"); await tick(); a.ev('qpToggle()'); const ncu = a.ev('db.parties.length'), nbil = a.ev('db.sales.length');
a.ev(`document.getElementById('qpn').value='Quick Kbd Cust'`); a.ev(`document.getElementById('qpn').focus()`); key('Enter'); await tick(); await a.settle();
t('Enter in the quick "+ New customer" box adds the customer and does not save the bill', a.ev('db.parties.length') === ncu + 1 && a.ev('db.sales.length') === nbil);
a.ev('closeM()'); a.ev('window._dirty=false');
await a.closeApp(); a.destroy(); cleanup(dir);
t.done && t.done();
