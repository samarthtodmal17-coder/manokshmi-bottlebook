/* ============ Settings by section (each with its own Save), PIN recovery, searchable lists, quantity stepper ============ */
const SETSEC=[['biz','Business'],['bill','Bills & printing'],['fmt','Bill format'],['num','Numbering'],['po','Purchase orders'],['pay','Payments'],['gqr','UPI QR on bills'],['sec','Security'],['app','App & licence'],['data','Data & backup']];
function secHead(id,title,note){return `<div class="sech"><h3 style="margin:0">${title}</h3><span class="dirty" style="display:none">Unsaved changes</span></div>${note?`<p class="note" style="margin:4px 0 10px">${note}</p>`:''}`}
function secBar(id,label){return `<div class="bar" style="margin-top:10px"><button onclick="saveSec('${id}')">${label||'Save'}</button><span class="note">Nothing in this section changes until you click Save.</span></div>`}
function secDirty(el){const p=el.closest('.panel');if(!p)return;p.dataset.dirty='1';const d=p.querySelector('.dirty');if(d)d.style.display='inline-block'}
function saveSec(id){
  const p=$('#sec-'+id);if(!p)return;const st=db.settings,vals={};
  p.querySelectorAll('[data-k]').forEach(el=>{vals[el.dataset.k]=el.dataset.num?+el.value:(el.tagName==='SELECT'?el.value:el.value.trim())});
  if(id==='biz'){
    if(!vals.company){alert('Enter the company name.');return}
    if(vals.phone&&vals.phone.replace(/\D/g,'').length<10){alert('The owner mobile number must have 10 digits.');return}
    if(vals.gstin&&!/^[0-9A-Za-z]{15}$/.test(vals.gstin)&&!confirm('A GSTIN has 15 letters/digits. Save "'+vals.gstin+'" anyway?'))return;
    if(vals.upi&&!/^[\w.\-]{2,}@[A-Za-z0-9]{2,}$/.test(vals.upi)&&!confirm('The UPI ID should look like name@bank. Save "'+vals.upi+'" anyway?'))return;
    if(vals.gstin)vals.gstin=vals.gstin.toUpperCase()}
  if(id==='gqr'){if(vals.gqrMode==='img'&&!st.gqr){alert('Upload your QR picture first.');return}if(vals.gqrMode==='upi'&&!st.upi){alert('Enter your UPI ID under Business details first.');return}}
  if(id==='num'){for(const k of Object.keys(vals)){if(!vals[k]){alert('A prefix cannot be empty.');return}}}
  Object.assign(st,vals);save();p.dataset.dirty='';const d=p.querySelector('.dirty');if(d)d.style.display='none';toast('Saved',2500);render()}
function secGo(id){const e=$('#sec-'+id);if(e)e.scrollIntoView({behavior:'smooth',block:'start'})}
const RK_CHARS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rkNorm=k=>String(k||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const rkHash=k=>String(cyrb('bbrecov|'+rkNorm(k)));
function rkMake(){let a=new Uint32Array(12);try{(window.crypto||crypto).getRandomValues(a)}catch(e){for(let i=0;i<12;i++)a[i]=Math.floor(Math.random()*4294967296)}let s='';for(let i=0;i<12;i++){s+=RK_CHARS[a[i]%RK_CHARS.length];if(i%4===3&&i<11)s+='-'}return s}
function rkShow(k){showM('Your recovery key',`<p class="note">If you ever forget the owner PIN, this key lets you set a new PIN without losing any data. <b>Write it down now and keep it somewhere safe (not on this computer).</b> It is not stored anywhere in readable form, so it cannot be shown again.</p><div style="font:700 26px/1.4 monospace;letter-spacing:2px;text-align:center;padding:18px;border:1px dashed var(--bd);border-radius:6px;margin:12px 0;user-select:all">${esc(k)}</div><div class="bar"><button onclick="closeM()">I have written it down</button><button class="sec" onclick="window.print()">Print</button></div>`)}
function rkNew(){if(db.settings.recov&&!confirm('Make a new recovery key? The old one will stop working.'))return;const k=rkMake();db.settings.recov=rkHash(k);logA('Recovery key created');save();rkShow(k);render()}
function saveSecurity(){
  const st=db.settings,g=i=>($('#'+i)||{}).value||'',c=i=>!!($('#'+i)||{}).checked;
  let pin=st.pin||'',sp=st.staffPin||'',newOwner=false;
  if(c('rmpin')){pin='';sp=''}else if(g('pin1')||g('pin2')){
    if(!/^\d{4,8}$/.test(g('pin1'))){alert('The owner PIN must be 4 to 8 digits (numbers only).');return}
    if(g('pin1')!==g('pin2')){alert('The two owner PIN boxes do not match.');return}
    newOwner=!st.pin;pin=g('pin1')}
  if(c('rmsp'))sp='';else if(g('sp1')||g('sp2')){
    if(!/^\d{4,8}$/.test(g('sp1'))){alert('The staff PIN must be 4 to 8 digits (numbers only).');return}
    if(g('sp1')!==g('sp2')){alert('The two staff PIN boxes do not match.');return}
    sp=g('sp1')}
  if(sp&&!pin){alert('Set an owner PIN first. A staff PIN works only together with an owner PIN.');return}
  if(sp&&sp===pin){alert('The staff PIN must be different from the owner PIN.');return}
  const ld=+($('#lockdays')||{}).value||0;
  st.pin=pin;st.staffPin=sp;st.lockDays=ld;
  if(!pin)st.recov='';
  let key=null;if(pin&&!st.recov){key=rkMake();st.recov=rkHash(key)}
  logA('Security settings saved');save();toast('Saved',2500);render();if(key)rkShow(key)}
/* ---- forgot PIN (lock screen) ---- */
let FG_FAIL=0,FG_UNTIL=0;
function fgOpen(){const b=$('#fgbox');if(b)b.style.display=b.style.display==='block'?'none':'block';const m=$('#fgmsg');if(m)m.textContent=''}
function fgReset(){
  const m=$('#fgmsg'),say=t=>{m.textContent=t},now=Date.now(),st=db.settings;
  if(now<FG_UNTIL){say('Too many wrong tries. Please wait '+Math.ceil((FG_UNTIL-now)/1000)+' seconds.');return}
  const k=$('#fgk').value,a=$('#fgn1').value,b=$('#fgn2').value;
  if(!rkNorm(k)){say('Enter your recovery key or your licence key.');return}
  if(!/^\d{4,8}$/.test(a)){say('The new PIN must be 4 to 8 digits.');return}
  if(a!==b){say('The two new PIN boxes do not match.');return}
  if(st.staffPin&&a===st.staffPin){say('The owner PIN must be different from the staff PIN.');return}
  const okRec=!!st.recov&&rkHash(k)===String(st.recov),okLic=!!(window.bottlebookCheckLicenseKey&&window.bottlebookCheckLicenseKey(k));
  if(!okRec&&!okLic){FG_FAIL++;if(FG_FAIL>=5){FG_UNTIL=now+60000;FG_FAIL=0}say('That key is not correct.');return}
  FG_FAIL=0;say('');st.pin=a;if($('#fgclr').checked)st.staffPin='';
  if(!st.recov){const nk=rkMake();st.recov=rkHash(nk)}
  logA('Owner PIN was reset using the '+(okRec?'recovery key':'licence key'));save();
  ROLE='owner';$('#lock').style.display='none';$('#pin').value='';$('#fgbox').style.display='none';['fgk','fgn1','fgn2'].forEach(i=>$(('#'+i)).value='');render();toast('New owner PIN set. Your data is untouched.',5000)}
/* ---- the Settings screen ---- */
function vSet(){
  const s=db.settings,
   f=(k,l,o)=>{o=o||{};return `<div class="fld" ${o.full?'style="grid-column:1/-1"':''}><label>${l}</label>${o.ta?`<textarea data-k="${k}" oninput="secDirty(this)">${esc(s[k])}</textarea>`:`<input data-k="${k}" value="${esc(s[k])}" oninput="secDirty(this)" ${o.ph?`placeholder="${esc(o.ph)}"`:''}>`}</div>`},
   sel=(k,l,opts,def,num)=>{const cur=(s[k]==null||s[k]==='')?def:s[k];return `<div class="fld"><label>${l}</label><select data-k="${k}" ${num?'data-num="1"':''} onchange="secDirty(this)">${opts.map(o=>`<option value="${o[0]}" ${String(cur)===String(o[0])?'selected':''}>${o[1]}</option>`).join('')}</select></div>`},
   P=(id,title,note,body,bar)=>`<div class="panel" id="sec-${id}">${secHead(id,title,note)}${body}${bar===false?'':secBar(id)}</div>`,
   chips=`<div class="tabs" style="margin-bottom:10px">${SETSEC.map(x=>`<a onclick="secGo('${x[0]}')">${x[1]}</a>`).join('')}</div><div class="bar"><input class="search" placeholder="Find a setting..." oninput="setFind(this.value)"><span class="note">Each section has its own Save button.</span></div>`;
  const sealBody=`<div class="g2"><div class="fld"><label>Company stamp</label>${s.stamp?`<div style="background:var(--head);border:1px solid var(--bd);border-radius:4px;padding:8px;margin-bottom:6px"><img src="${s.stamp}" style="max-height:80px"></div><button class="sm red" onclick="sealDel('stamp')">Remove stamp</button> `:''}<input type="file" accept="image/*" onchange="sealUpload('stamp',this)"></div>
  <div class="fld"><label>Signature</label>${s.sign?`<div style="background:var(--head);border:1px solid var(--bd);border-radius:4px;padding:8px;margin-bottom:6px"><img src="${s.sign}" style="max-height:80px"></div><button class="sm red" onclick="sealDel('sign')">Remove signature</button> `:''}<input type="file" accept="image/*" onchange="sealUpload('sign',this)"></div></div>
  <label style="display:flex;gap:8px;align-items:center;margin:8px 0 0"><input type="checkbox" id="bgrem" checked style="width:auto"> Remove white background when uploading</label><p class="note">A stamp or signature is saved as soon as you choose the picture.</p>`;
  const secPanel=`<div class="panel" id="sec-sec"><div class="sech"><h3 style="margin:0">Security: PINs</h3></div>
   <p class="note" style="margin:4px 0 10px">Owner PIN: ${s.pin?'<b>set</b>':'<b>not set</b> (the software opens without a PIN)'} &nbsp;|&nbsp; Staff PIN: ${s.staffPin?'<b>set</b>':'<b>not set</b>'} &nbsp;|&nbsp; Recovery key: ${s.recov?'<b>made</b>':'<b>not made</b>'}. PINs are 4 to 8 digits. Staff can bill and receive payments but cannot delete, see reports, wages or settings.</p>
   <div class="g2"><div class="fld"><label>New owner PIN</label><input type="password" id="pin1" inputmode="numeric" maxlength="8" autocomplete="new-password" oninput="secDirty(this)" placeholder="${s.pin?'Leave empty to keep the current PIN':'4 to 8 digits'}"></div><div class="fld"><label>Repeat owner PIN</label><input type="password" id="pin2" inputmode="numeric" maxlength="8" autocomplete="new-password" oninput="secDirty(this)"></div>
   <div class="fld"><label>New staff PIN</label><input type="password" id="sp1" inputmode="numeric" maxlength="8" autocomplete="new-password" oninput="secDirty(this)" placeholder="${s.staffPin?'Leave empty to keep the current PIN':'4 to 8 digits'}"></div><div class="fld"><label>Repeat staff PIN</label><input type="password" id="sp2" inputmode="numeric" maxlength="8" autocomplete="new-password" oninput="secDirty(this)"></div></div>
   <div class="g2"><label style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" id="rmpin" style="width:auto" onchange="secDirty(this)"> Remove the owner PIN (and staff PIN) - no lock</label><label style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" id="rmsp" style="width:auto" onchange="secDirty(this)"> Remove only the staff PIN</label></div>
   <div class="fld" style="margin-top:10px"><label>Lock old bills from editing/deleting after</label><select id="lockdays" onchange="secDirty(this)">${[[0,'Never (no lock)'],[7,'7 days'],[30,'30 days'],[90,'90 days']].map(o=>`<option value="${o[0]}" ${num(s.lockDays)===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select></div>
   <div class="note" style="margin:10px 0"><b>If the owner forgets the PIN:</b> on the lock screen click <b>Forgot PIN</b> and enter the recovery key (or the licence key you got when you bought the software) to set a new PIN. No data is lost. <b>If a staff member forgets the staff PIN:</b> the owner sets a new one here.</div>
   <div class="bar"><button onclick="saveSecurity()">Save security settings</button><button class="sec" onclick="rkNew()">${s.recov?'Make a new recovery key':'Make a recovery key'}</button><span class="dirty" style="display:none">Unsaved changes</span></div></div>`;
  const dataBody=`<div class="note" id="stinfo" style="margin-bottom:8px"></div><div class="bar"><button class="sec" onclick="checkData()">Check data for problems</button></div>
  <h3>Daily snapshots (last 10 days, kept inside the database)</h3><div id="snaps"></div>${(setTimeout(listSnaps,0),'')}
  <h3>Backup</h3><p class="note">Your data is in a database file on this computer. An automatic backup file is saved every day, whenever you close the app and a few minutes after changes, in <b>Documents\\Manokshmi BottleBook Backups</b> (last 14 days kept). <b>Copy that folder to a pen drive or Google Drive now and then</b> - a backup on the same computer cannot protect against a dead disk.</p>
  <div class="bar"><button onclick="window.bottlebookBackupNow().then(f=>toast('Backup saved in Documents\\\\Manokshmi BottleBook Backups',4000)).catch(e=>toast('Backup failed: '+(e&&e.message||e),6000))">Backup now</button><button class="sec" onclick="window.bottlebookRevealBackups().catch(e=>toast('Could not open the folder: '+(e&&e.message||e),4000))">Open backup folder</button><button class="sec" onclick="backup()">Save backup file...</button><button class="sec" onclick="$('#rf').click()">Restore backup</button><input type="file" id="rf" accept=".json" style="display:none" onchange="restore(this)"><span class="sp"></span><button class="sec" onclick="sample()">Load sample data (demo)</button><button class="red" onclick="wipe()">Erase everything</button></div>`;
  return `<h2>Settings & Backup</h2>${chips}<div id="setbody">
  ${P('biz','Business details','These appear on every bill, report and message.',`<div class="g2">${f('company','Company name *',{full:1})}${f('address','Address',{full:1})}${f('gstin','GSTIN')}${f('phone','Owner mobile (daily report goes here)')}${f('state','Your state')}${f('upi','UPI ID for bill QR (e.g. name@bank)')}${f('bank','Bank details for invoice',{full:1})}</div>`)}
  ${P('bill','Bills & printing','How bills are printed and sent.',`<div class="g2">${sel('paper','Bill paper (Print button)',[['a4','A4 sheet'],['thermal','Thermal roll 80mm']],'a4')}${sel('waMode','When you click WhatsApp send',[['auto','Open WhatsApp app first, WhatsApp Web if the app is not available'],['app','WhatsApp app only'],['web','WhatsApp Web only']],'auto')}${sel('showSeal','Stamp & signature on bills',[['yes','Show on bills'],['no','Do not show']],'yes')}${f('terms','Invoice terms',{full:1,ta:1})}</div>`)}
  ${P('stamp','Stamp & signature','Upload a photo or scan of your company stamp and the owner\'s signature.',sealBody,false)}
  ${P('fmt','Bill format','Choose how your bills look. For one bill you can pick a different format in the bill form or in the WhatsApp window.',`<div class="g2">${sel('billFmt','Format for all bills',FMTS.map(x=>[x[0],esc(x[1])]),'classic')}<div class="fld"><label>Colour</label><input type="color" data-k="fmtColor" value="${esc(fmtColor())}" onchange="secDirty(this)" style="height:38px;padding:2px;width:90px"></div></div>
  <div class="fld"><label>Top banner picture (your shop name, logo and photos made as one wide picture; optional)</label><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">${s.banner?`<img src="${s.banner}" style="max-width:320px;max-height:90px;border:1px solid var(--bd)"><button class="sm red" onclick="bannerDel()">Remove banner</button>`:''}<input type="file" accept="image/*" onchange="bannerUpload(this)"></div></div>
  <p class="note">The banner is used by the ruled-form and plain formats. Without a banner they print your company name as text. The colour band and half-page (A5) formats always use text. <button class="sm sec" onclick="fmtPreview()">Preview this format</button></p>`)}
  ${P('gqr','General UPI QR on bills','Your own QR code (no amount) printed on every bill, so customers can scan it and type the amount themselves.',`<div class="g2">${sel('gqrMode','QR on bills',[['off','Do not show'],['img','My own QR picture (uploaded below)'],['upi','Make a QR from my UPI ID (Business details)']],'off')}${sel('gqrScope','Show it on',[['all','All bills: invoices, orders and quotations'],['inv','Invoices only']],'all')}${f('gqrText','Text under the QR',{ph:'Scan to pay by UPI'})}</div>
  <div class="fld"><label>Your QR picture (from GPay / PhonePe / Paytm / your bank: take a screenshot and crop it to just the QR)</label><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">${s.gqr?`<div style="background:#fff;border:1px solid var(--bd);border-radius:4px;padding:6px"><img src="${s.gqr}" style="width:120px;height:120px;object-fit:contain"></div><button class="sm red" onclick="sealDel('gqr')">Remove picture</button>`:''}<input type="file" accept="image/*" onchange="gqrUpload(this)"></div></div>
  <p class="note">If a bill already has a payment QR for a particular amount, that one is shown instead. Scan your QR with a phone once to check it before you give bills to customers.</p>`)}
  ${P('num','Numbering (prefixes)','The letters in front of the bill numbers, for example INV-0001. Changing a prefix affects new bills only.',`<div class="g2">${f('invPrefix','Invoice prefix')}${f('chPrefix','Challan prefix')}${f('ordPrefix','Order prefix')}${f('quoPrefix','Quotation prefix')}${f('cnPrefix','Credit note prefix')}${f('purPrefix','Purchase prefix')}${f('poPrefix','Purchase order prefix')}</div>`)}
  ${P('po','Purchase orders','Defaults for new purchase orders.',`<div class="g2">${f('poPay','Default payment terms on purchase orders')}${f('poTerms','Terms printed on purchase orders',{full:1,ta:1})}</div>`)}
  <div id="sec-pay">${methodsPanel()}${termsPanel()}</div>
  ${secPanel}
  <div id="sec-app">${appPanel()}</div>
  <div class="panel" id="sec-data"><div class="sech"><h3 style="margin:0">Data safety & backup</h3></div>${dataBody}</div></div>`}
function setFind(q){q=String(q||'').toLowerCase();document.querySelectorAll('#setbody .panel, #setbody #sec-pay>.panel, #setbody #sec-app>.panel').forEach(p=>{p.style.display=!q||p.textContent.toLowerCase().includes(q)||[...p.querySelectorAll('input,select,textarea')].some(i=>(i.value||'').toLowerCase().includes(q))?'':'none'})}
/* ---- quantity box with + and - (typing allowed; no arrows; the mouse wheel never changes it) ---- */
function qtyIn(i,el){let v=el.value.replace(/[^0-9.]/g,'').replace(/^(\d*\.\d*)\./,'$1');if(v!==el.value)el.value=v;D.lines[i].qty=v;tots()}
function qtyStep(btn,i,d){const el=btn.parentNode.querySelector('input');let v=Math.round((num(D.lines[i].qty)+d)*1000)/1000;if(v<0)v=0;D.lines[i].qty=v?String(v):'';el.value=v?String(v):'';window._dirty=true;tots()}
document.addEventListener('wheel',e=>{const a=document.activeElement;if(a&&a.type==='number')a.blur()},{passive:true});
/* ---- quick add of a new customer / supplier while making a bill ---- */
function qpToggle(){const e=$('#qp');if(e){e.style.display=e.style.display==='block'?'none':'block';const n=$('#qpn');if(n&&e.style.display==='block')n.focus()}}
function qpAdd(){const n=($('#qpn').value||'').trim(),ph=($('#qpp').value||'').trim();
  if(!n){alert('Enter the name.');return}
  if(ph&&ph.replace(/\D/g,'').length<10){alert('The mobile number must have 10 digits (or leave it empty).');return}
  if(db.parties.some(p=>p.name.trim().toLowerCase()===n.toLowerCase())&&!confirm('A party named "'+n+'" already exists. Add another one with the same name?'))return;
  const isP=D.type==='purchase'||D.type==='po',p={id:uid(),name:n,type:isP?'supplier':'customer',phone:ph,gstin:'',state:db.settings.state,address:'',credit:0,terms:'',opening:0};
  db.parties.push(p);logA('Added '+(isP?'supplier':'customer')+' '+n);save();window._dirty=true;pickParty(p.id);drawDoc()}
/* ---- search in every long list and every long drop-down ---- */
function uxEnhance(){
  document.querySelectorAll('.tw').forEach(tw=>{
    if(tw.dataset.sx)return;tw.dataset.sx='1';
    if(tw.querySelectorAll('tbody tr').length<6)return;
    let p=tw.previousElementSibling,found=false;
    for(let k=0;k<6&&p;k++,p=p.previousElementSibling){if(p.matches&&(p.matches('input.search')||p.querySelector('input.search'))){found=true;break}}
    if(found)return;
    const i=document.createElement('input');i.className='search tsearch';i.placeholder='Search in this list...';
    i.oninput=()=>{const q=i.value.toLowerCase();tw.querySelectorAll('tbody tr').forEach(tr=>tr.style.display=tr.textContent.toLowerCase().includes(q)?'':'none')};
    tw.parentNode.insertBefore(i,tw)});
  document.querySelectorAll('select').forEach(s=>{
    if(s.dataset.sx||s.closest('#side')||s.options.length<10)return;s.dataset.sx='1';
    const i=document.createElement('input');i.className='search ssearch';i.placeholder='Type to search, Enter to pick';
    const match=o=>!o.hidden&&o.value!==''&&o.textContent.toLowerCase().includes(i.value.toLowerCase());
    i.oninput=()=>{const q=i.value.toLowerCase();[...s.options].forEach(o=>{o.hidden=!!q&&!o.selected&&o.value!==''&&!o.textContent.toLowerCase().includes(q)})};
    i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const o=[...s.options].find(match);if(o){s.value=o.value;s.dispatchEvent(new Event('change',{bubbles:true}));i.value='';[...s.options].forEach(x=>x.hidden=false)}}};
    s.parentNode.insertBefore(i,s)})}
(function(){let tm=0;try{new MutationObserver(()=>{clearTimeout(tm);tm=setTimeout(uxEnhance,40)}).observe(document.body,{childList:true,subtree:true})}catch(e){}})();
/* ============ Bulk WhatsApp messages ============ */
const BULK_TPL=[
 ['greet','Festival / greeting','Namaste {name}, wishing you and your family a very happy festival from {company}. Thank you for your support.'],
 ['due','Payment reminder','Namaste {name}, a gentle reminder from {company}: {due} is pending in your account. Kindly arrange the payment at the earliest. Thank you.'],
 ['offer','New rate / offer','Namaste {name}, {company} has new rates and offers for you. Please call {phone} to place your order.'],
 ['stock','Stock ready','Namaste {name}, fresh stock is ready at {company}. Call {phone} to book your order.'],
 ['custom','Write my own','']];
const bulkPhone=p=>{const d=String((p&&p.phone)||'').replace(/\D/g,'');return d.length>=10?d.slice(-10):''};
function bulkB(){if(!S.bulk)S.bulk={aud:'cust',idle:30,tpl:'greet',text:BULK_TPL[0][2],pick:{},q:'',queue:null,i:0};return S.bulk}
function bulkAudience(){const B=bulkB(),t=today(),out=[];
  const lastSale=id=>{let m='';db.sales.forEach(x=>{if(x.partyId===id&&x.type==='invoice'&&x.date>m)m=x.date});return m};
  db.parties.forEach(p=>{const isC=p.type!=='supplier',isS=p.type==='supplier'||p.type==='both',due=bal(p.id);let ok=false;
    if(B.aud==='cust')ok=isC;else if(B.aud==='due')ok=isC&&due>0.5;else if(B.aud==='idle'){if(isC){const l=lastSale(p.id);ok=!l||l<addDays(t,-num(B.idle||30))}}
    else if(B.aud==='sup')ok=isS;else if(B.aud==='all')ok=true;else if(B.aud==='pick')ok=true;
    if(ok)out.push({p,due:Math.max(0,due)})});
  return out.sort((a,b)=>a.p.name.localeCompare(b.p.name))}
function bulkMsg(text,p,due){const s=db.settings;return String(text||'').replace(/\{name\}/g,p.name||'').replace(/\{due\}/g,inr(due||0)).replace(/\{company\}/g,s.company||'').replace(/\{phone\}/g,s.phone||'')}
function bulkSet(k,v){const B=bulkB();B[k]=v;if(k==='aud')B.pick={};render()}
function bulkTpl(id){const B=bulkB(),t=BULK_TPL.find(x=>x[0]===id);B.tpl=id;if(t&&t[2]!==''||id==='custom')B.text=t?t[2]:'';render()}
function bulkText(el){bulkB().text=el.value;bulkPrev()}
function bulkPrev(){const B=bulkB(),el=$('#bulkprev');if(!el)return;const L=bulkRecips();el.textContent=L.length?bulkMsg(B.text,L[0].p,L[0].due):'Choose at least one customer to see the message.'}
function bulkRecips(){const B=bulkB();return bulkAudience().filter(x=>bulkPhone(x.p)&&(B.aud!=='pick'||B.pick[x.p.id]))}
function bulkPickAll(on){const B=bulkB();bulkAudience().forEach(x=>{if(bulkPhone(x.p)){if(on)B.pick[x.p.id]=true;else delete B.pick[x.p.id]}});render()}
function bulkStart(){const B=bulkB(),L=bulkRecips();
  if(!L.length){alert('There is nobody with a valid mobile number to send to.');return}
  if(!String(B.text||'').trim()){alert('Write the message first.');return}
  if(L.length>50&&!confirm('You are about to message '+L.length+' people. WhatsApp can block a number that sends many messages quickly. Messaging more than about 50 people a day is risky. Continue?'))return;
  B.queue=L.map(x=>({id:x.p.id,name:x.p.name,phone:x.p.phone,msg:bulkMsg(B.text,x.p,x.due),st:'Waiting'}));B.i=0;logA('Bulk WhatsApp started for '+L.length+' people');render()}
function bulkOpen(i){const B=bulkB(),q=B.queue&&B.queue[i];if(!q)return;wa(q.phone,q.msg);q.st='Opened'}
function bulkNext(){const B=bulkB();if(!B.queue)return;bulkOpen(B.i);B.i++;if(B.i>=B.queue.length)bulkDone();else render()}
function bulkSkip(){const B=bulkB();if(!B.queue)return;B.queue[B.i].st='Skipped';B.i++;if(B.i>=B.queue.length)bulkDone();else render()}
function bulkDone(){const B=bulkB(),n=B.queue.filter(x=>x.st==='Opened').length;logA('Bulk WhatsApp finished: '+n+' chats opened, '+(B.queue.length-n)+' skipped');save();B.i=B.queue.length;render()}
function bulkStop(){const B=bulkB();if(B.queue&&B.i<B.queue.length&&!confirm('Stop sending? The people not yet done will not be messaged.'))return;if(B.queue&&B.i<B.queue.length)logA('Bulk WhatsApp stopped after '+B.queue.filter(x=>x.st==='Opened').length+' chats');save();B.queue=null;render()}
function bulkNew(){bulkB().queue=null;render()}
function vBulk(){
  const B=bulkB();
  if(B.queue){const q=B.queue,done=B.i>=q.length,cur=q[B.i],opened=q.filter(x=>x.st==='Opened').length;
    return `<h2>Bulk WhatsApp</h2><div class="panel">${done?`<h3 style="margin-top:0">Finished</h3><p>${opened} chats opened, ${q.length-opened} skipped.</p><div class="bar"><button onclick="bulkNew()">Send another message</button></div>`
     :`<h3 style="margin-top:0">Sending ${B.i+1} of ${q.length}</h3><div class="prog" style="margin:8px 0"><i style="width:${Math.round(B.i/q.length*100)}%"></i></div>
     <p><b>${esc(cur.name)}</b> &nbsp; ${esc(cur.phone)}</p><div class="note" style="white-space:pre-wrap;margin:8px 0;padding:10px;border:1px solid var(--bd);border-radius:6px">${esc(cur.msg)}</div>
     <p class="note">Click <b>Open chat</b>. WhatsApp opens with this message typed in - press <b>Send</b> there, come back here and click the button again for the next person. WhatsApp does not allow any software to send by itself.</p>
     <div class="bar"><button onclick="bulkNext()">Open chat &amp; go to next</button><button class="sec" onclick="bulkSkip()">Skip this person</button><button class="red" onclick="bulkStop()">Stop</button></div>`}</div>
     <div class="panel">${tbl(['#','Name','Mobile','Status',''],q.map((x,i)=>[i+1,esc(x.name),esc(x.phone),x.st==='Opened'?'<span class="badge ok">Opened</span>':x.st==='Skipped'?'<span class="badge low">Skipped</span>':i===B.i?'<span class="badge">Next</span>':'Waiting',`<button class="sm sec" onclick="bulkOpen(${i});render()">Open again</button>`]),'-')}</div>`}
  const A=bulkAudience(),R=bulkRecips(),noPh=A.filter(x=>!bulkPhone(x.p)).length,L=R[0];
  const aud=[['cust','All customers'],['due','Customers who owe money'],['idle','Customers who have not bought for a while'],['sup','All suppliers'],['all','Everyone in the party list'],['pick','I will choose the people']];
  const rows=(B.aud==='pick'?A:[]).filter(x=>!B.q||x.p.name.toLowerCase().includes(B.q.toLowerCase())).map(x=>[`<input type="checkbox" style="width:auto" ${!bulkPhone(x.p)?'disabled':''} ${B.pick[x.p.id]?'checked':''} onchange="bulkB().pick['${x.p.id}']=this.checked;bulkPrev();bulkCount()">`,esc(x.p.name),bulkPhone(x.p)?esc(x.p.phone):'<span class="neg">no number</span>',x.due>0.5?inr(x.due):'-']);
  return `<h2>Bulk WhatsApp</h2>
  <div class="note" style="margin-bottom:10px">Send one message to many customers: festival wishes, payment reminders, new rates. WhatsApp opens one chat at a time with the message already typed; you press Send. Message only people who know you, and not more than about 50 a day, or WhatsApp may block your number.</div>
  <div class="panel"><h3 style="margin-top:0">1. Who should get it?</h3><div class="g2"><div class="fld"><select onchange="bulkSet('aud',this.value)">${aud.map(o=>`<option value="${o[0]}" ${B.aud===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select></div>
   ${B.aud==='idle'?`<div class="fld"><label>No purchase in the last (days)</label><input type="number" value="${esc(B.idle)}" onchange="bulkSet('idle',+this.value||30)"></div>`:''}</div>
   <p class="note" id="bulkcount"></p>
   ${B.aud==='pick'?`<div class="bar"><input class="search" placeholder="Search people..." value="${esc(B.q)}" oninput="bulkB().q=this.value;render()"><button class="sm sec" onclick="bulkPickAll(true)">Tick all</button><button class="sm sec" onclick="bulkPickAll(false)">Untick all</button></div>${tbl(['','Name','Mobile','Owes you'],rows,'No parties')}`:''}</div>
  <div class="panel"><h3 style="margin-top:0">2. Message</h3><div class="fld"><label>Start from a ready message</label><select onchange="bulkTpl(this.value)">${BULK_TPL.map(t=>`<option value="${t[0]}" ${B.tpl===t[0]?'selected':''}>${t[1]}</option>`).join('')}</select></div>
   <div class="fld"><label>Message (you can edit it)</label><textarea rows="5" oninput="bulkText(this)">${esc(B.text)}</textarea></div>
   <p class="note">Words in { } are filled in for each person: <b>{name}</b> their name, <b>{due}</b> the amount they owe, <b>{company}</b> your company, <b>{phone}</b> your mobile.</p>
   <div class="note" style="margin:8px 0">Preview for the first person:</div><div id="bulkprev" style="white-space:pre-wrap;padding:10px;border:1px solid var(--bd);border-radius:6px;background:var(--head)">${L?esc(bulkMsg(B.text,L.p,L.due)):'Choose at least one person to see the message.'}</div></div>
  <div class="bar"><button id="bulkgo" onclick="bulkStart()">Start sending</button><span class="note" id="bulkn"></span></div>${(setTimeout(bulkCount,0),'')}`}
function bulkCount(){const B=bulkB(),A=bulkAudience(),R=bulkRecips(),no=A.filter(x=>!bulkPhone(x.p)).length;
  const c=$('#bulkcount');if(c)c.textContent=(B.aud==='pick'?R.length+' ticked. ':A.length+' people match. ')+(B.aud!=='pick'?R.length+' have a valid mobile number and will get the message.':'')+(no?' '+no+' have no valid mobile number and are skipped.':'');
  const n=$('#bulkn');if(n)n.textContent=R.length+' will be messaged';}
/* ============ General UPI QR on every bill (no amount) ============ */
const gqrLink=()=>`upi://pay?pa=${db.settings.upi}&pn=${encodeURIComponent(db.settings.company)}&cu=INR`;
function gqrOn(d){const s=db.settings;if(!d||!s.gqrMode||s.gqrMode==='off')return false;
  if(!(s.gqrScope==='inv'?['invoice']:['invoice','order','quote']).includes(d.type))return false;
  return s.gqrMode==='img'?!!s.gqr:!!s.upi}
function gqrInner(px){const s=db.settings,cap=esc(s.gqrText||'Scan to pay by UPI');
  return (s.gqrMode==='img'?`<img src="${s.gqr}" style="width:${px}px;height:${px}px;object-fit:contain">`:qrSvg(gqrLink(),px))+`<br>${cap}`+(s.gqrMode==='upi'&&s.upi?`<br>${esc(s.upi)}`:'')}
function gqrCanvas(x,ly,T){const s=db.settings,sz=150;x.fillStyle='#fff';x.fillRect(30,ly,sz,sz);x.strokeStyle='#e3e6e9';x.strokeRect(30,ly,sz,sz);
  if(s.gqrMode==='img'){const im=SEAL.gqr;if(im&&im.complete&&im.naturalWidth){const k=Math.min((sz-10)/im.naturalWidth,(sz-10)/im.naturalHeight),w=im.naturalWidth*k,h=im.naturalHeight*k;x.drawImage(im,30+(sz-w)/2,ly+(sz-h)/2,w,h)}}
  else{const M=qrMatrix(gqrLink()),cell=Math.max(1,Math.floor(sz/(M.length+6))),off=Math.floor((sz-cell*(M.length+6))/2);x.fillStyle='#000';M.forEach((r,j)=>r.forEach((v,i)=>{if(v)x.fillRect(30+off+(i+3)*cell,ly+off+(j+3)*cell,cell,cell)}))}
  T(s.gqrText||'Scan to pay by UPI',30+sz+16,ly+70,'bold 14px Arial');if(s.gqrMode==='upi'&&s.upi)T(s.upi,30+sz+16,ly+92,'12px Arial','left','#6b7680');return sz+10}
function gqrUpload(el){const f=el.files[0];if(!f)return;const r=new FileReader();
  r.onload=()=>{const im=new Image();im.onload=()=>{
    if(Math.max(im.width,im.height)/Math.min(im.width,im.height)>1.3&&!confirm('This picture is not square. Please crop it to just the QR code (no phone screen or name around it) so it scans well. Use it anyway?'))return;
    const k=Math.min(1,480/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);
    db.settings.gqr=c.toDataURL('image/png');if(!db.settings.gqrMode||db.settings.gqrMode==='off')db.settings.gqrMode='img';logA('UPI QR picture uploaded');save();loadSeals();render();toast('QR saved. It now appears on your bills.',4000)};
    im.onerror=()=>alert('That file could not be read as a picture.');im.src=r.result};r.readAsDataURL(f)}
