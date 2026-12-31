/* ============ Keyboard operation (version 0.1.5) ============ */
const KB={open:false,kb:false,last:null,opener:null,toMain:false,pal:false,sel:0,items:[],prev:null};
const kbVis=el=>!!(el&&(el.offsetWidth||el.offsetHeight||el.getClientRects().length));
const kbBlocked=()=>{const l=$('#lock');return !!((l&&getComputedStyle(l).display!=='none')||document.getElementById('lgKey'))};
const kbModal=()=>$('#ov').style.display==='flex';
const KB_SEL='a[onclick],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]';
const kbFocs=root=>root?[...root.querySelectorAll(KB_SEL)].filter(e=>kbVis(e)&&e.tabIndex>=0):[];
const kbField=e=>e.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=file]),select,textarea');
const kbTyping=t=>!!(t&&t.matches&&t.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=file]),textarea,select'));
function kbFocus(el){if(!el)return;el.focus();try{if(el.select&&/^(text|search|tel|email|number|)$/.test(el.type||''))el.select()}catch(e){}}
function kbLabel(el){return (el.getAttribute('aria-label')||el.textContent||el.title||'').replace(/\s+/g,' ').trim()}
function kbEnhance(){
  document.querySelectorAll('#side [onclick],#main [onclick],#md [onclick],#lock [onclick]').forEach(e=>{if(e.matches('button,input,select,textarea,summary')||e.hasAttribute('tabindex'))return;e.tabIndex=0;e.setAttribute('role','button')});
  document.querySelectorAll('#side a.on').forEach(a=>a.setAttribute('aria-current','page'));
  document.querySelectorAll('#main button,#md button').forEach(b=>{if(b.hasAttribute('aria-label'))return;const x=b.textContent.trim();
    const n={'x':'Remove','×':'Remove','−':'Decrease','+':'Increase'}[x];if(n){b.setAttribute('aria-label',n);b.title=b.title||n}})}
document.addEventListener('focusin',e=>{const t=e.target,r=['#md','#main','#side'].find(s=>$(s).contains(t));if(!r)return;
  KB.last={el:t,reg:r,idx:kbFocs($(r)).indexOf(t),id:t.id||'',txt:t.textContent.trim()}},true);
document.addEventListener('mousedown',()=>{KB.kb=false},true);
function kbFirst(root){const l=kbFocs(root);let el=l.find(e=>kbField(e)&&!e.classList.contains('ssearch')&&!e.classList.contains('tsearch'))||l.find(e=>kbField(e))||l[0];kbFocus(el)}
function kbRestore(o,fallbackMain){
  let el=null;
  if(o){if(o.el&&document.body.contains(o.el)&&kbVis(o.el))el=o.el;
    else{const root=$(o.reg),l=kbFocs(root);el=(o.id&&l.find(x=>x.id===o.id))||(o.idx>=0&&l[Math.min(o.idx,l.length-1)])||null}}
  if(!el&&fallbackMain!==false){const l=kbFocs($('#main'));el=l[0]}
  kbFocus(el)}
function kbMut(){
  kbEnhance();
  const open=kbModal(),ae=document.activeElement,lost=!ae||ae===document.body||!document.body.contains(ae);
  if(open&&!KB.open){KB.open=true;KB.opener=KB.last;kbFirst($('#md'));return}
  if(!open&&KB.open){KB.open=false;const o=KB.opener;KB.opener=null;setTimeout(()=>{if(!kbModal())kbRestore(o)},0);return}
  if(!lost||!KB.kb)return;
  if(KB.toMain){KB.toMain=false;kbFocus(kbFocs($('#main'))[0]);return}
  if(!KB.last)return;
  const l=KB.last;
  if(open){if(l.reg!=='#md')return;
    if(l.txt==='+ Add line'){const rows=$('#md').querySelectorAll('tbody tr'),r=rows[rows.length-1],s=r&&r.querySelector('select');if(s){kbFocus(s);return}}
    const list=kbFocs($('#md'));kbFocus(list[Math.min(Math.max(l.idx,0),list.length-1)]);return}
  if(l.reg==='#md')return;
  const root=$(l.reg),list=kbFocs(root);let el=(l.id&&list.find(x=>x.id===l.id))||(l.idx>=0&&list[Math.min(l.idx,list.length-1)]);
  if(el){el.focus();try{if(/^(text|search|tel|email)$/.test(el.type||''))el.setSelectionRange(el.value.length,el.value.length)}catch(e){}}}
{const mo=new MutationObserver(kbMut);['#side','#main','#md'].forEach(s=>mo.observe($(s),{childList:true,subtree:true}));mo.observe($('#ov'),{attributes:true,attributeFilter:['style']});
 const lk=new MutationObserver(()=>{const l=$('#lock');if(getComputedStyle(l).display!=='none'){setTimeout(()=>{const p=$('#pin');if(p&&kbVis(p))p.focus()},0)}else{KB.kb=true;KB.toMain=true;setTimeout(()=>{if(KB.toMain){KB.toMain=false;const li=kbFocs($('#main'));kbFocus(li.find(e=>kbField(e))||li[0])}},60)}});
 lk.observe($('#lock'),{attributes:true,attributeFilter:['style']});kbEnhance()}
/* ---- helpers for the actions ---- */
function kbNavLinks(){return [...$('#side').querySelectorAll('a')].filter(a=>/^go\(/.test(a.getAttribute('onclick')||''))}
function kbNav(i){const a=kbNavLinks()[i];if(!a)return;KB.kb=true;KB.toMain=true;a.click()}
function kbPrimary(){const bars=[...$('#md').querySelectorAll('.bar')].filter(b=>b.querySelector('.sp'));const bar=bars[bars.length-1];if(!bar)return null;
  const bs=[...bar.querySelectorAll('button:not(.sec)')];const b=bs[bs.length-1];return b&&!/^close$/i.test(b.textContent.trim())?b:null}
function kbSave(){
  if(kbModal()){const b=kbPrimary();if(b)b.click();else toast('Nothing to save here');return}
  const ae=document.activeElement,sec=ae&&ae.closest&&ae.closest('[id^="sec-"]');let b=sec&&sec.querySelector('button[onclick^="saveSec("],button[onclick^="saveSecurity("]');
  if(!b){const d=[...document.querySelectorAll('#main .dirty')].filter(kbVis)[0];const s=d&&d.closest('[id^="sec-"]');b=s&&s.querySelector('button[onclick^="saveSec("],button[onclick^="saveSecurity("]')}
  if(b)b.click();else toast('Nothing to save on this screen')}
function kbCloseModal(){if(!kbModal())return;if(window._dirty&&!confirm('Close without saving your changes?'))return;window._dirty=false;closeM()}
function kbNew(){if(kbModal())return;const bs=[...$('#main').querySelectorAll('button')].filter(b=>kbVis(b)&&/^\+/.test(b.textContent.trim()));const b=bs.find(x=>!x.classList.contains('sec'))||bs[0];if(b)b.click();else toast('Nothing to add on this screen')}
function kbSearch(){const root=kbModal()?$('#md'):$('#main');const l=[...root.querySelectorAll('input')].filter(kbVis);const el=l.find(e=>/tsearch|ssearch/.test(e.className)||/search|find/i.test(e.placeholder||''))||l.find(e=>/^(text|search|)$/.test(e.type));if(el){kbFocus(el)}else toast('No search box on this screen')}
function kbCycle(){const seq=kbModal()?['#md']:['#side','#main'];const a=document.activeElement;let i=seq.findIndex(s=>$(s).contains(a));i=(i+1)%seq.length;kbFirst($(seq[i]))}
/* ---- command palette and help ---- */
function kbMk(id,cls){let d=document.getElementById(id);if(!d){d=document.createElement('div');d.id=id;d.className='kbo';d.style.display='none';document.body.appendChild(d)}return d}
function kbItems(){const out=[],seen=new Set(),add=(g,l,run,h)=>{const key=g+'|'+l;if(!l||seen.has(key))return;seen.add(key);out.push({g,l,run,h:h||''})};
  const el=el=>()=>el.click();
  if(kbModal()){$('#md').querySelectorAll('button,[role=button],a[onclick]').forEach(b=>{if(!kbVis(b)||b.tabIndex<0&&!b.closest('.bar'))return;const l=kbLabel(b);if(/^(Remove|Decrease|Increase)$/.test(l))return;add('This window',l,el(b))})}
  else{kbNavLinks().forEach((a,i)=>add('Go to',kbLabel(a),()=>{KB.toMain=true;a.click()},i<10?'Alt+'+((i+1)%10):''));
    $('#main').querySelectorAll('button,[role=button],a[onclick]').forEach(b=>{if(!kbVis(b))return;const l=kbLabel(b);if(!l||/^(Remove|Decrease|Increase)$/.test(l))return;const r=b.closest('tr');const ctx=r&&r.cells&&r.cells[0]?(' - '+r.cells[0].textContent.replace(/\s+/g,' ').trim().slice(0,28)):'';add('On this screen',l+ctx,el(b))})}
  add('App','Lock the app',()=>lockNow(),'Ctrl+L');add('App','Switch dark / light',()=>dark(),'Alt+D');add('App','Show keyboard shortcuts',()=>kbHelp(),'F1');
  return out}
function kbPalDraw(){const q=($('#kbq').value||'').toLowerCase().split(/\s+/).filter(Boolean);
  const all=KB.items.filter(i=>q.every(w=>(i.g+' '+i.l).toLowerCase().includes(w)));KB.view=all.slice(0,60);if(KB.sel>=KB.view.length)KB.sel=Math.max(0,KB.view.length-1);
  let g='';$('#kbl').innerHTML=KB.view.length?KB.view.map((i,n)=>{const h=i.g!==g?`<div class="kbg">${esc(i.g)}</div>`:'';g=i.g;return h+`<div class="kbi${n===KB.sel?' on':''}" data-n="${n}"><span>${esc(i.l)}</span><kbd>${esc(i.h)}</kbd></div>`}).join(''):'<div class="kbg">Nothing matches</div>';
  const on=$('#kbl .on');if(on&&on.scrollIntoView)on.scrollIntoView({block:'nearest'})}
function kbPal(){if(KB.pal)return;KB.prev=document.activeElement;KB.pal=true;KB.sel=0;KB.items=kbItems();const o=kbMk('kbp');o.innerHTML=`<div class="kbb"><input id="kbq" placeholder="Type to find a screen or action...  (Up/Down, Enter, Esc)" autocomplete="off" aria-label="Command search"><div id="kbl" role="listbox"></div></div>`;o.style.display='flex';kbPalDraw();$('#kbq').focus();
  $('#kbq').addEventListener('input',()=>{KB.sel=0;kbPalDraw()});o.onmousedown=e=>{const it=e.target.closest('.kbi');if(it){e.preventDefault();KB.sel=+it.dataset.n;kbPalRun()}else if(e.target===o)kbPalClose()}}
function kbPalClose(){KB.pal=false;const o=$('#kbp');if(o)o.style.display='none';const p=KB.prev;KB.prev=null;if(p&&document.body.contains(p)&&kbVis(p))p.focus()}
function kbPalRun(){const it=KB.view[KB.sel];kbPalClose();if(it)setTimeout(()=>{KB.kb=true;it.run()},0)}
function kbPalKey(e){const k=e.key;
  if(k==='Escape'){e.preventDefault();kbPalClose()}
  else if(k==='ArrowDown'){e.preventDefault();KB.sel=Math.min(KB.sel+1,KB.view.length-1);kbPalDraw()}
  else if(k==='ArrowUp'){e.preventDefault();KB.sel=Math.max(KB.sel-1,0);kbPalDraw()}
  else if(k==='Enter'){e.preventDefault();kbPalRun()}
  else if(k==='Tab'){e.preventDefault()}}
const KB_KEYS=[['Move around','',''],['Ctrl+K','Command search: type any screen or action and press Enter',''],['Alt+1 ... Alt+9, Alt+0','Go to the 1st ... 10th screen in the left menu',''],['F6','Jump between the menu, the screen and an open window',''],['Up / Down','In the left menu: previous / next screen. In a list: move to the row above / below',''],['Left / Right','Move between the buttons in a row',''],['Tab / Shift+Tab','Next / previous field or button',''],['/','Go to the search box',''],
 ['Do things','',''],['Enter / Space','Press the focused button or link',''],['Ctrl+N','Add something new on this screen (+ Invoice, + Add Party ...)',''],['Ctrl+S or Ctrl+Enter','Save the open window or the settings section you are in',''],['Esc','Close the open window (asks first if you changed something). In a search box: clear it',''],['Enter in a field','Go to the next field. In the last field it saves',''],['Ctrl+P','Print (when a bill is open)',''],['Ctrl+L','Lock the app'],['Alt+D','Dark / light'],
 ['On a bill','',''],['Alt+A','Add an item line'],['Alt+Delete','Remove the line you are in'],['Up / Down in Qty','Add or subtract 1 (hold Shift for 10)'],['Type in the item list','Type the first letters to jump to an item'],['F1  or  ?','This help']];
function kbHelp(){KB.prev=document.activeElement;const o=kbMk('kbh');o.innerHTML=`<div class="kbb" role="dialog" aria-label="Keyboard shortcuts"><h3 style="margin:0 0 8px">Keyboard shortcuts</h3><table>${KB_KEYS.map(r=>r.length>2&&!r[1]?`<tr><th colspan="2">${esc(r[0])}</th></tr>`:r[1]===''?`<tr><th colspan="2">${esc(r[0])}</th></tr>`:`<tr><td><kbd>${esc(r[0])}</kbd></td><td>${esc(r[1])}</td></tr>`).join('')}</table><p class="note" style="margin:8px 0 0">Press Esc or Enter to close.</p></div>`;o.style.display='flex';KB.help=true;o.tabIndex=-1;o.focus()}
function kbHelpClose(){KB.help=false;const o=$('#kbh');if(o)o.style.display='none';const p=KB.prev;KB.prev=null;if(p&&document.body.contains(p)&&kbVis(p))p.focus()}
/* ---- the keys ---- */
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing)return;
  if(kbBlocked())return;
  KB.kb=true;
  const k=e.key,ctrl=e.ctrlKey||e.metaKey,alt=e.altKey,t=e.target,modal=kbModal();
  if(KB.help){e.preventDefault();if(k==='Escape'||k==='Enter'||k==='F1'||k===' ')kbHelpClose();return}
  if(KB.pal){kbPalKey(e);return}
  if(ctrl&&!alt&&(k==='k'||k==='K')){e.preventDefault();kbPal();return}
  if(k==='F1'||(k==='?'&&!kbTyping(t))){e.preventDefault();kbHelp();return}
  if(alt&&!ctrl&&/^Digit[0-9]$/.test(e.code)&&!modal){e.preventDefault();const n=+e.code.slice(5);kbNav(n===0?9:n-1);return}
  if(alt&&!ctrl&&(k==='d'||k==='D')){e.preventDefault();dark();return}
  if(ctrl&&!alt&&(k==='l'||k==='L')){e.preventDefault();lockNow();return}
  if(k==='F6'){e.preventDefault();kbCycle();return}
  if(ctrl&&!alt&&(k==='s'||k==='S')){e.preventDefault();kbSave();return}
  if(ctrl&&!alt&&k==='Enter'){e.preventDefault();kbSave();return}
  if(ctrl&&!alt&&(k==='n'||k==='N')){e.preventDefault();kbNew();return}
  if(ctrl&&!alt&&(k==='p'||k==='P')&&modal){const b=[...$('#md').querySelectorAll('button')].find(x=>/print/i.test(x.textContent)&&!/80mm/i.test(x.textContent));if(b){e.preventDefault();b.click();return}}
  if(k==='/'&&!ctrl&&!alt&&!kbTyping(t)){e.preventDefault();kbSearch();return}
  if(k==='Escape'){
    if(modal){e.preventDefault();kbCloseModal();return}
    if(kbTyping(t)){if(t.value&&/tsearch|ssearch|search/i.test(t.className+' '+(t.placeholder||''))){e.preventDefault();t.value='';t.dispatchEvent(new Event('input',{bubbles:true}))}else{e.preventDefault();t.blur();kbFocus(kbFocs($('#main'))[0])}}
    return}
  if(modal&&alt&&!ctrl&&(k==='a'||k==='A')){const b=[...$('#md').querySelectorAll('button')].find(x=>x.textContent.trim()==='+ Add line');if(b){e.preventDefault();KB.last={reg:'#md',txt:'+ Add line',idx:-1,id:''};b.click();return}}
  if(modal&&alt&&!ctrl&&(k==='Delete'||k==='Backspace')){const r=t.closest&&t.closest('#md tbody tr');const b=r&&[...r.querySelectorAll('button')].pop();if(b&&/^(x|×)$/.test(b.textContent.trim())){e.preventDefault();const n=[...r.parentNode.children].indexOf(r);b.click();setTimeout(()=>{const rows=$('#md').querySelectorAll('tbody tr'),rr=rows[Math.min(n,rows.length-1)],s=rr&&rr.querySelector('select,input');if(s)kbFocus(s)},0);return}}
  if(t.matches&&t.matches('.stp input')&&(k==='ArrowUp'||k==='ArrowDown')){e.preventDefault();const b=t.parentNode.querySelector(k==='ArrowUp'?'button:last-child':'button:first-child');for(let i=0;i<(e.shiftKey?10:1);i++)b.click();return}
  if(k==='Tab'&&modal){const l=kbFocs($('#md')),a=document.activeElement;if(!l.length){e.preventDefault();return}
    if(!$('#md').contains(a)){e.preventDefault();kbFocus(e.shiftKey?l[l.length-1]:l[0]);return}
    if(e.shiftKey&&a===l[0]){e.preventDefault();l[l.length-1].focus()}else if(!e.shiftKey&&a===l[l.length-1]){e.preventDefault();l[0].focus()}return}
  if((k==='Enter'||k===' ')&&t.matches&&t.matches('a[onclick],[role=button]')&&!t.matches('button,input,select,textarea')){e.preventDefault();if(t.closest('#side')){KB.toMain=true}t.click();return}
  if(k==='Enter'&&modal&&t.closest&&t.closest('#qp')){e.preventDefault();qpAdd();return}
  if(k==='Enter'&&modal&&!ctrl&&!alt&&!e.shiftKey&&t.matches&&t.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=file])')&&!t.classList.contains('ssearch')&&$('#md').contains(t)){
    const l=kbFocs($('#md')).filter(x=>kbField(x)&&!x.classList.contains('ssearch')),i=l.indexOf(t);e.preventDefault();
    if(i>=0&&i<l.length-1)kbFocus(l[i+1]);else kbSave();return}
  if(t.closest&&t.closest('#side')&&(k==='ArrowDown'||k==='ArrowUp'||k==='Home'||k==='End')){e.preventDefault();const l=kbFocs($('#side')),i=l.indexOf(t);kbFocus(k==='Home'?l[0]:k==='End'?l[l.length-1]:l[Math.max(0,Math.min(l.length-1,i+(k==='ArrowDown'?1:-1)))]);return}
  if(t.matches&&t.matches('button,[role=button],a[onclick]')&&(k==='ArrowDown'||k==='ArrowUp')){const tr=t.closest('tr');if(tr){const idx=kbFocs(tr).indexOf(t);let n=tr;for(;;){n=k==='ArrowDown'?n.nextElementSibling:n.previousElementSibling;if(!n)break;const f=kbFocs(n).filter(x=>!kbField(x));if(f.length){e.preventDefault();kbFocus(f[Math.min(idx,f.length-1)]);return}}}}
  if(t.matches&&t.matches('button,[role=button],a[onclick]')&&(k==='ArrowRight'||k==='ArrowLeft')&&!t.closest('#side')){const c=t.closest('.bar,td,tr');if(c){const l=kbFocs(c).filter(x=>x.matches('button,[role=button],a[onclick]')),i=l.indexOf(t),n=l[i+(k==='ArrowRight'?1:-1)];if(n){e.preventDefault();kbFocus(n)}}}
},true);
document.addEventListener('keydown',e=>{const t=e.target;if(e.key==='Enter'&&t.closest&&t.closest('#fgbox')&&t.tagName==='INPUT'){e.preventDefault();fgReset()}},true);
