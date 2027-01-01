#!/usr/bin/env python3
"""Builds www/index.html (desktop app) from the browser edition of BottleBook.
Usage: python3 tools/build-www.py <browser-edition.html> www/index.html
Every replacement asserts that its anchor exists exactly once, so a changed source fails loudly."""
import re,sys
src,dst=sys.argv[1],sys.argv[2]
s=open(src,encoding='utf-8').read()
def rep(a,b,n=1):
    global s
    c=s.count(a)
    assert c==n,(c,a[:90])
    s=s.replace(a,b)
def rex(pat,b,flags=re.S):
    global s
    m=re.findall(pat,s,flags);assert len(m)==1,(len(m),pat[:80])
    s=re.sub(pat,lambda _:b,s,flags=flags)

# ---- 0. branding / scripts ----
rep("<title>Manokshmi BottleBook – Bottle Manufacturing Management</title>","<title>Manokshmi BottleBook</title>")
rep("<script>\n/* ============ Core ============ */","<script src=\"sqlite-adapter.js\"></script>\n<script src=\"tauri-integration.js\"></script>\n<script>\n/* ============ Core ============ */")
rep("<small>Manokshmi Technologies</small>","<small>Product of Manokshmi Technologies</small>")

# ---- 1. persistence core ----
rep("const KEY='manokshmi_bottlebook_v1';\n","")
CORE=r"""let db=DEF();
/* ============ Storage: SQLite file (bottlebook.db) through sqlite-adapter.js ============
   Every record (sale, party, item ...) is one row; settings/counters/attendance/cost/log are 'meta' rows.
   save() compares the data with what is already stored and writes only what changed (puts first, deletes after).
   Nothing is written until the database has been read successfully (READY) - a failed load can never wipe data. */
const ARRS=['parties','items','sales','purchases','payments','production','machines','moulds','downtime','maint','staff','advances','orders','expenses','trash'],METAK=['settings','counters','attendance','cost','log'];
let DBH=null,READY=false,PERS={},PMETA={},saveWarn=false,dirtyT=null;
function showSaveWarn(e){
 saveWarn=true;let b=document.getElementById('saveWarn');
 if(!b){b=document.createElement('div');b.id='saveWarn';b.style.cssText='position:fixed;left:0;right:0;top:0;z-index:99998;background:#b91c1c;color:#fff;padding:10px 14px;font:700 14px Arial,sans-serif;text-align:center;cursor:pointer';b.onclick=()=>{b.style.display='none'};document.body.appendChild(b)}
 b.style.display='block';b.textContent='The last change could NOT be saved to the database ('+String(e&&e.message||e).slice(0,120)+'). The app keeps retrying. Do not switch the computer off - take a backup now (Settings). Click to hide.';
 try{window.bottlebookPlog&&window.bottlebookPlog('SAVE FAILED: '+String(e&&e.message||e))}catch(_){}
}
function hideSaveWarn(){if(saveWarn){saveWarn=false;const b=document.getElementById('saveWarn');if(b)b.style.display='none'}}
async function openDB(){
 const T=window.__TAURI__;
 if(!(T&&T.sql&&window.BottlebookSql))throw new Error('This program must be opened as the Manokshmi BottleBook desktop app, not as a web page.');
 const d=await T.sql.load('sqlite:bottlebook.db');
 DBH=BottlebookSql.create({execute:(q,p)=>d.execute(q,p),select:(q,p)=>d.select(q,p),close:()=>d.close()},{onError:showSaveWarn,onOk:hideSaveWarn});
 window.BottlebookDB=DBH;await DBH.init();return DBH;
}
async function loadAll(){
 await openDB();let bad=0;const o=DEF();PERS={};PMETA={};
 for(const st of ARRS){const r=await DBH.getStore(st);o[st]=r.rows;bad+=r.bad;r.rows.forEach(x=>{PERS[st+'\u0001'+x.id]=JSON.stringify(x)})}
 const m=await DBH.getStore('meta');bad+=m.bad;
 m.rows.forEach(r=>{if(METAK.includes(r.id)&&r.v!==undefined){o[r.id]=r.v;PMETA[r.id]=JSON.stringify(r.v)}});
 o.settings=Object.assign(DEF().settings,o.settings);o.counters=Object.assign(DEF().counters,o.counters);
 o.trash.sort((x,y)=>String(y.t||'')<String(x.t||'')?-1:String(y.t||'')>String(x.t||'')?1:0);
 db=o;
 if(bad)setTimeout(()=>toast('Warning: '+bad+' damaged record(s) could not be read and were skipped. Restore a backup if something is missing.',9000),800);
}
function persistDiff(){
 if(!READY||!DBH)return;
 const seen={};
 ARRS.forEach(st=>{if(!Array.isArray(db[st]))db[st]=[];db[st].forEach(r=>{if(!r||typeof r!=='object')return;if(!r.id)r.id=uid();const k=st+'\u0001'+r.id,j=JSON.stringify(r);seen[k]=1;if(PERS[k]!==j){PERS[k]=j;DBH.put(st,r.id,r)}})});
 Object.keys(PERS).forEach(k=>{if(!seen[k]){const i=k.indexOf('\u0001');delete PERS[k];DBH.del(k.slice(0,i),k.slice(i+1))}});
 METAK.forEach(m=>{if(db[m]===undefined)return;const j=JSON.stringify(db[m]);if(PMETA[m]!==j){PMETA[m]=j;DBH.put('meta',m,{id:m,v:db[m]})}});
}
const save=()=>{try{persistDiff()}catch(e){showSaveWarn(e)}
 clearTimeout(dirtyT);dirtyT=setTimeout(()=>{window.bottlebookBackupSoon&&window.bottlebookBackupSoon()},10*60000)};
window.__bottlebookFlush=()=>{try{persistDiff()}catch(e){}};"""
rex(r"let db;\ntry\{db=Object\.assign\(DEF\(\).*?setTimeout\(backup,600\)\};",CORE)

# ---- 2. startup lock moved into boot ----
rep("if(db.settings.pin||db.settings.staffPin)$('#lock').style.display='flex';\n","")

# ---- 3. replace IndexedDB mirror / snapshots ----
SNAP=r"""/* ============ Data safety: daily snapshots (inside the database) ============ */
const cyrb=s=>{let h1=0xdeadbeef,h2=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);h1=Math.imul(h1^c,2654435761);h2=Math.imul(h2^c,1597334677)}h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);return(4294967296*(2097151&h2)+(h1>>>0)).toString(36)};
const cnts=o=>({sales:(o.sales||[]).length,purchases:(o.purchases||[]).length,parties:(o.parties||[]).length,items:(o.items||[]).length});
const hasData=o=>(o.sales||[]).length+(o.purchases||[]).length+(o.parties||[]).length+(o.items||[]).length>0;
const SNAPRE=/^snap-\d{4}-\d{2}-\d{2}$/;
async function snapNow(id){if(!hasData(db))return;await DBH.put('kv','snap-info-'+id.slice(5),{id:'snap-info-'+id.slice(5),at:new Date().toISOString(),counts:cnts(db)});await DBH.put('kv',id,{id,at:new Date().toISOString(),data:JSON.stringify(db)})}
async function dailySnap(){try{const id='snap-'+today();let ids=(await DBH.getIds('kv')).map(x=>x.id);if(!ids.includes(id))await snapNow(id);ids=(await DBH.getIds('kv')).map(x=>x.id).filter(x=>SNAPRE.test(x)).sort();
  for(const k of ids.slice(0,Math.max(0,ids.length-10))){await DBH.del('kv','snap-info-'+k.slice(5));await DBH.del('kv',k)}}catch(e){try{window.bottlebookPlog('daily snapshot failed: '+(e&&e.message||e))}catch(_){}}}
async function listSnaps(){const el=$('#snaps');if(!el)return;try{const ids=(await DBH.getIds('kv')).map(x=>x.id).filter(x=>SNAPRE.test(x)||x==='snap-before-restore').sort().reverse();
  const rows=[];for(const k of ids){const inf=await DBH.getOne('kv','snap-info-'+k.slice(5)),c=(inf&&inf.counts)||{};rows.push([k==='snap-before-restore'?'Before the last restore':dmy(k.slice(5)),c.sales!=null?(c.sales+' sales, '+c.purchases+' purchases, '+c.parties+' parties'):'-',`<button class="sm sec" onclick="restoreSnap('${k}')">Restore</button>`])}
  el.innerHTML=tbl(['Day','Contents',''],rows,'No daily snapshots yet (one is taken each day you open the app)');
  const st=$('#stinfo');if(st){const v=window.bottlebookLicenseInfo&&window.bottlebookLicenseInfo();st.textContent='Last backup file: '+(db.settings.lastAuto?new Date(db.settings.lastAuto).toLocaleString('en-IN'):'-')+' | Licensed to: '+((v&&v.customerName)||'-')}}catch(e){el.innerHTML='<div class="note">Snapshots could not be read: '+esc(e&&e.message||e)+'</div>'}}
async function applyData(o){
 const d=Object.assign(DEF(),o);d.settings=Object.assign(DEF().settings,d.settings);d.counters=Object.assign(DEF().counters,d.counters);
 await snapNow('snap-before-restore');await DBH.idle();READY=false;
 const E=[];ARRS.forEach(st=>(d[st]||[]).forEach(r=>{if(r&&typeof r==='object'){if(!r.id)r.id=uid();E.push({store:st,id:r.id,obj:r})}}));
 METAK.forEach(m=>{if(d[m]!==undefined)E.push({store:'meta',id:m,obj:{id:m,v:d[m]}})});
 try{await DBH.replaceAll(E)}catch(e){READY=true;throw e}
 toast('Restored - reloading...');setTimeout(()=>location.reload(),900)}
async function restoreSnap(k){if(!confirm('Replace ALL current data with the snapshot of '+(k==='snap-before-restore'?'before the last restore':dmy(k.slice(5)))+'? Current data is saved as a snapshot first.'))return;
  try{const x=await DBH.getOne('kv',k);if(!x||!x.data)throw new Error('snapshot not found');await applyData(JSON.parse(x.data))}catch(e){alert('Could not restore: '+(e&&e.message||e))}}
"""
rex(r"/\* ============ Data safety: IndexedDB mirror \+ snapshots ============ \*/.*?\n\(async\(\)=>\{try\{if\(navigator\.storage&&navigator\.storage\.persist\).*?\}catch\(e\)\{\}\}\)\(\);\n",SNAP)

# ---- 4. backup / restore / wipe ----
BK=r"""function backupObj(){const payload=JSON.stringify(db);return JSON.stringify({app:'manokshmi-bottlebook',v:1,at:new Date().toISOString(),counts:cnts(db),sum:cyrb(payload),payload})}
function parseBackup(text){let o;try{o=JSON.parse(text)}catch(e){throw new Error('Not a BottleBook backup file')}
 if(o&&o.app==='manokshmi-bottlebook'&&typeof o.payload==='string'){if(cyrb(o.payload)!==o.sum)throw new Error('Backup file is damaged (checksum does not match). Do not use it - try another backup.');o=JSON.parse(o.payload)}
 if(!(o&&Array.isArray(o.parties)&&Array.isArray(o.items)&&Array.isArray(o.sales)))throw new Error('Not a BottleBook backup file');return o}
async function backup(){const name='BottleBook-'+(db.settings.company||'backup').replace(/[^\w]+/g,'-')+'-'+today()+'.json';
 try{const full=await window.bottlebookSaveFile(new Blob([backupObj()],{type:'application/json'}),name);db.settings.lastBackup=new Date().toISOString();save();toast('Backup saved: '+full+' - copy it to a pen drive',7000)}catch(e){toast('Could not save the backup: '+(e&&e.message||e),7000)}}
function restore(el){const f=el.files[0];if(!f)return;const r=new FileReader();r.onload=async()=>{let o;try{o=parseBackup(r.result)}catch(e){alert(e.message||'Not a valid backup file');el.value='';return}
  if(!confirm('Replace all current data with this backup ('+(o.sales||[]).length+' sales, '+(o.parties||[]).length+' parties)?\nA safety snapshot of the current data is kept.')){el.value='';return}
  try{await applyData(o)}catch(e){alert('Restore failed, nothing was changed: '+(e&&e.message||e))}};r.readAsText(f)}
async function wipe(){if(!confirm('Erase ALL data? A safety backup is saved first.')||!confirm('Really erase everything?'))return;
 if(hasData(db)){try{await window.bottlebookBackupNow()}catch(e){alert('Erase cancelled: could not save a safety backup first ('+(e&&e.message||e)+')');return}}
 try{await snapNow('snap-before-restore');await DBH.idle();READY=false;await DBH.replaceAll([]);toast('Erased - reloading...');setTimeout(()=>location.reload(),900)}catch(e){READY=true;alert('Erase failed: '+(e&&e.message||e))}}
window.__bottlebookBackupText=()=>Promise.resolve(backupObj());
window.__bottlebookStats=()=>({records:ARRS.filter(x=>x!=='trash').reduce((n,x)=>n+(db[x]||[]).length,0)});
window.__bottlebookBackupDone=()=>{db.settings.lastAuto=new Date().toISOString();save();if($('#stinfo'))listSnaps()};
window.__bottlebookToast=m=>toast(m,5000);
"""
rex(r"function backup\(\)\{localStorage\.setItem\('bb_lastbk'.*?\nfunction wipe\(\)\{[^\n]*\n",BK)

# ---- 5. settings panel text ----
rep("<h3>Automatic snapshots (last 10 days, kept inside this browser)</h3>","<h3>Daily snapshots (last 10 days, kept inside the database)</h3>")
rep("""<p class="note">Data is stored in this browser/computer only. Take a backup every day and keep a copy on a pen drive or WhatsApp to yourself.</p>
  <div class="bar"><button onclick="backup()">Download backup</button>""","""<p class="note">Your data is in a database file on this computer. An automatic backup file is saved every day, whenever you close the app and a few minutes after changes, in <b>Documents\\Manokshmi BottleBook Backups</b> (last 14 days kept). <b>Copy that folder to a pen drive or Google Drive now and then</b> - a backup on the same computer cannot protect against a dead disk.</p>
  <div class="bar"><button onclick="window.bottlebookBackupNow().then(f=>toast('Backup saved in Documents\\\\Manokshmi BottleBook Backups',4000)).catch(e=>toast('Backup failed: '+(e&&e.message||e),6000))">Backup now</button><button class="sec" onclick="window.bottlebookRevealBackups().catch(e=>toast('Could not open the folder: '+(e&&e.message||e),4000))">Open backup folder</button><button class="sec" onclick="backup()">Save backup file...</button>""")
rep("""<button class="sec" onclick="sample()">Load sample data (demo)</button>""","""<button class="sec" onclick="sample()">Load sample data (demo)</button>""")
# autoBackup selector -> paper selector
rex(r'<div class="fld"><label>[^<]*</label><select onchange="db\.settings\.autoBackup=this\.value;save\(\)">.*?</select></div>',
 "<div class=\"fld\"><label>Bill paper (Print button)</label><select onchange=\"db.settings.paper=this.value;save()\"><option value=\"a4\" ${s.paper!=='thermal'?'selected':''}>A4 sheet</option><option value=\"thermal\" ${s.paper==='thermal'?'selected':''}>Thermal roll 80mm</option></select></div>")
rep("autoBackup:'no',","paper:'a4',")
# app / licence / updates panel
rep("${methodsPanel()}${termsPanel()}","${appPanel()}${methodsPanel()}${termsPanel()}")
rep("/* ============ Settings ============ */","""/* ============ Settings ============ */
function appPanel(){const v=window.bottlebookLicenseInfo&&window.bottlebookLicenseInfo();
  return `<div class="panel"><h3 style="margin-top:0">This app</h3><div class="note" style="margin-bottom:8px">Version ${esc(window.BOTTLEBOOK_VERSION||'')} | Licensed to: ${esc((v&&v.customerName)||'-')} ${v&&v.tier?'('+esc(v.tier)+')':''} | Support: 7030600711</div>
  <div class="bar"><button class="sec" onclick="window.bottlebookCheckUpdate&&window.bottlebookCheckUpdate(true)">Check for updates</button><button class="sec" onclick="window.bottlebookCheckWa().then(ok=>{toast(ok?'WhatsApp app found':'WhatsApp app not found - WhatsApp Web will be used',4000)})">Check WhatsApp app</button></div></div>`}""")

# ---- 6. WhatsApp: desktop launcher ----
WA=r"""async function wa(phone,text){let p=String(phone||'').replace(/\D/g,'');if(p.length>10)p=p.slice(-10);const n=p?'91'+p:'',q=encodeURIComponent(text),mode=db.settings.waMode||'auto',
  app='whatsapp://send?'+(n?'phone='+n+'&':'')+'text='+q,web='https://web.whatsapp.com/send?'+(n?'phone='+n+'&':'')+'text='+q;
  if(mode==='web'){window.openExternal(web);return}
  if(mode==='app'){window.openExternal(app);return}
  let has=false;try{has=await window.bottlebookCheckWa()}catch(e){}
  if(has)window.openExternal(app);else{toast('WhatsApp app not found - opening WhatsApp Web',4000);window.openExternal(web)}}"""
rex(r"function wa\(phone,text\)\{.*?\},3000\)\}\n",WA+"\n")
rep("if(navigator.canShare&&navigator.canShare({files:[file]}))","if(!window.IS_TAURI&&navigator.canShare&&navigator.canShare({files:[file]}))",2)
rep("dlBlob(blob,d.no+'.pdf');toast('PDF downloaded. In the WhatsApp chat click the clip icon > Document and choose it.');wa(ph,msg)","""try{const full=await window.bottlebookSaveFile(blob,d.no+'.pdf');let copied=false;try{await window.bottlebookCopyFile(full);copied=true}catch(e){}
    if(copied)toast('PDF copied. In the WhatsApp chat click the message box, press Ctrl+V, then Enter to send.',10000);
    else{toast('PDF saved in Documents\\\\Manokshmi BottleBook Exports. In the chat click the clip icon > Document and choose it.',10000);window.bottlebookRevealFile&&window.bottlebookRevealFile(full).catch(()=>{})}}
  catch(e){toast('Could not save the PDF: '+(e&&e.message||e),7000)}
  wa(ph,msg)""")
rep("toast('Image downloaded - attach it in WhatsApp')","toast('Image saved in Documents\\\\Manokshmi BottleBook Exports - attach it in WhatsApp',6000)")
rex(r'<div class="note">Image: on a phone or supported browser.*?\(Websites cannot attach images to WhatsApp automatically\.\)</div>',
 '<div class="note">Text: the chat opens with the message ready. Image: the bill image is copied - press Ctrl+V in the chat, then Send. PDF: the file is saved in Documents\\\\Manokshmi BottleBook Exports and copied - in the chat click the message box, press Ctrl+V, then Enter. (WhatsApp does not allow another program to send files by itself.)</div>')

# ---- 7. thermal 80mm printing ----
rep("function printDoc(id){","function printDocA4(id){")
rep("""Authorised signatory</div>`}</div>`;
  window.print();
}""","""Authorised signatory</div>`}</div>`;
  printNow('a4');
}""")
THERM=r"""
function thermalHtml(d){
  const p=byId(db.parties,d.partyId)||{},s=db.settings,isC=d.type==='challan',ig=d.igst;
  const c=isC?null:calc(d.lines,ig),due=isC?0:num(d.total)-num(d.paid),showQR=d.type==='invoice'&&upiOn()&&due>0.5;
  const title=({invoice:'TAX INVOICE',challan:'DELIVERY CHALLAN',order:'SALE ORDER',quote:'QUOTATION',return:'CREDIT NOTE'})[d.type];
  const lab=d.type==='invoice'?'Received':d.type==='order'?'Advance':d.type==='return'?'Refunded':'';
  const L=(a,b,cls)=>`<div class="tl ${cls||''}"><span>${a}</span><span>${b}</span></div>`;
  const rows=d.lines.map(l=>{const it=byId(db.items,l.itemId)||{};return `<div class="tn">${esc(it.name)}${it.hsn&&!isC?' ('+esc(it.hsn)+')':''}</div>`+L(qf(l.qty)+' '+esc(it.unit)+(isC?'':' x '+num(l.rate).toFixed(2)),isC?'':(num(l.qty)*num(l.rate)).toFixed(2))}).join('');
  return `<div class="th"><div class="tc"><b class="tbig">${esc(s.company)}</b><br>${esc(s.address)}<br>${s.gstin?'GSTIN: '+esc(s.gstin)+'<br>':''}${s.phone?'Mob: '+esc(s.phone):''}</div><div class="tc tb" style="margin-top:3px">${title}</div><hr>
  ${L('No: '+esc(d.no),dmy(d.date))}<div>Party: ${esc(p.name||'')}</div>${p.gstin?'<div>GSTIN: '+esc(p.gstin)+'</div>':''}${d.vehicle?'<div>Vehicle: '+esc(d.vehicle)+'</div>':''}<hr>
  ${rows}<hr>
  ${isC?'<div class="tc">Receiver sign: ____________</div>':L('Taxable',c.taxable.toFixed(2))+(ig?L('IGST',c.igst.toFixed(2)):L('CGST',c.cgst.toFixed(2))+L('SGST',c.sgst.toFixed(2)))+L('Round off',c.round.toFixed(2))+L('TOTAL','Rs '+c.total.toFixed(2),'tb tbig')+(lab?(d.pays||[]).map(x=>L(lab+' '+dmy(x.date),num(x.amount).toFixed(2))).join(''):'')+((d.type==='invoice'||d.type==='order')?L('Balance due',due.toFixed(2),'tb'):'')}
  ${showQR?`<hr><div class="tc">${qrSvg(upiLink(qrAmt(d),d.no),150)}<br>Scan to pay Rs ${qrAmt(d).toFixed(2)}</div>`:''}
  <hr><div class="tc">Thank you!<br><small>Product of Manokshmi Technologies</small></div></div>`}
function printNow(mode){const st=document.getElementById('pgs')||document.head.appendChild(Object.assign(document.createElement('style'),{id:'pgs'}));
  st.textContent=mode==='thermal'?'@page{size:80mm auto;margin:2mm}':'';document.body.classList.toggle('pth',mode==='thermal');window.print()}
window.addEventListener('afterprint',()=>{const st=document.getElementById('pgs');if(st)st.textContent='';document.body.classList.remove('pth')});
function printDoc(id,mode){mode=mode||db.settings.paper||'a4';if(mode==='thermal'){const d=docOf(id);if(!d)return;$('#pa').innerHTML=thermalHtml(d);printNow('thermal')}else printDocA4(id)}
"""
rep("\n/* ============ Expenses & Log ============ */",THERM+"\n/* ============ Expenses & Log ============ */")
rep("""@media print{body{background:#fff}""",""".th{width:72mm;font:12px/1.35 Consolas,'Courier New',monospace;color:#000}.th .tl{display:flex;justify-content:space-between;gap:6px}.th .tc{text-align:center}.th .tb{font-weight:700}.th .tbig{font-size:15px}.th .tn{margin-top:2px}.th hr{border:0;border-top:1px dashed #000;margin:4px 0}.th svg{width:34mm;height:34mm}.th small{font-size:10px}
@media print{body{background:#fff}""")
rep("""<button class="sm" onclick="printDoc('${d.id}')">Print</button>""","""<button class="sm" onclick="printDoc('${d.id}')">Print</button> <button class="sm sec" onclick="printDoc('${d.id}','thermal')">80mm</button>""",2)

# ---- 7b. purchase orders (version 0.1.2) ----
import os
PO=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'po-module.js'),encoding='utf-8').read()
rep("\n/* ============ Costing ============ */","\n"+PO+"\n/* ============ Costing ============ */")
# data model
rep("orders:[],expenses:[],","orders:[],pos:[],expenses:[],")
rep("counters:{sale:0,pur:0,ch:0,ord:0,quo:0,cn:0}","counters:{sale:0,pur:0,ch:0,ord:0,quo:0,cn:0,po:0}")
rep("chPrefix:'CH-',","chPrefix:'CH-',poPrefix:'PO-',poPay:'',poTerms:'Supply strictly as per the quantity, rate and specification on this order. Quote the PO number on your challan and bill. Goods that do not match the order may be rejected.',")
rep("'orders','expenses','trash'],METAK","'orders','pos','expenses','trash'],METAK")
rep("function migrate(){[db.sales,db.purchases,db.orders]","function migrate(){[db.sales,db.purchases,db.orders,db.pos]")
rep("const anyDoc=id=>byId(db.sales,id)||byId(db.orders,id)||byId(db.purchases,id);","const anyDoc=id=>byId(db.sales,id)||byId(db.orders,id)||byId(db.purchases,id)||byId(db.pos,id);")
rep("const docOf=id=>byId(db.sales,id)||byId(db.orders,id);","const docOf=id=>byId(db.sales,id)||byId(db.orders,id)||byId(db.pos,id);")
rep("const colOf=t=>t==='purchase'?db.purchases:","const colOf=t=>t==='po'?db.pos:t==='purchase'?db.purchases:")
rep("purchase:['pur','purPrefix'],","purchase:['pur','purPrefix'],po:['po','poPrefix'],")
rep("purchase:'Purchase',order:'Sale Order'","purchase:'Purchase',po:'Purchase Order',order:'Sale Order'")
# ledger and balances: advance on a PO is a payment to the supplier; the part adjusted into a bill is counted once
rep("db.purchases.forEach(d=>{if(d.partyId===pid)b-=num(d.total)-num(d.paid)});","db.purchases.forEach(d=>{if(d.partyId===pid)b-=num(d.total)-num(d.paid)+poAdvIn(d)});\n  db.pos.forEach(d=>{if(d.partyId===pid)b+=poPaid(d)});")
rep("const pe=(d,lab,dir)=>(d.pays||[]).forEach(","const pe=(d,lab,dir)=>(d.pays||[]).filter(x=>!x.fromPo).forEach(")
rep("  db.payments.forEach(x=>{if(x.partyId===pid)ev.push(","  db.pos.forEach(d=>{if(d.partyId===pid)pe(d,'Advance paid against','out')});\n  db.payments.forEach(x=>{if(x.partyId===pid)ev.push(")
# daily cash: PO advances count on the day paid; the adjusted copy inside a bill is not counted again
rep("+pd(db.purchases,d)+pd(db.sales.filter(x=>x.type==='return'),d)","+pd2(db.purchases,d)+pd(db.pos,d)+pd(db.sales.filter(x=>x.type==='return'),d)")
rep("const pd=(arr,dt)=>arr.reduce(","const pd2=(arr,dt)=>arr.reduce((a,x)=>a+(x.pays||[]).filter(z=>z.date===dt&&!z.fromPo).reduce((b,z)=>b+num(z.amount),0),0);\n  const pd=(arr,dt)=>arr.reduce(")
# checks and guards
rep("db.sales.concat(db.purchases,db.orders).forEach(","db.sales.concat(db.purchases,db.orders,db.pos).forEach(")
rep("db.purchases.some(d=>d.partyId===id)||db.payments.some","db.purchases.some(d=>d.partyId===id)||db.pos.some(d=>d.partyId===id)||db.payments.some")
rep("db.sales.concat(db.purchases).some(d=>d.lines.some(l=>l.itemId===id))","db.sales.concat(db.purchases,db.pos).some(d=>d.lines.some(l=>l.itemId===id))")
# navigation
rep("['purch','','Purchase'],","['purch','','Purchase'],['po','','Purchase Orders'],")
rep("purch:vPurch,","purch:vPurch,po:vPO,")
# settings
rep("${f('purPrefix','Purchase prefix')}","${f('purPrefix','Purchase prefix')}${f('poPrefix','Purchase order prefix')}${f('poPay','Default payment terms on purchase orders')}${f('poTerms','Terms printed on purchase orders',1)}")
# items: quantity on order
rep("inr(Math.max(0,s)*num(i.rate)),`<button","poOO(i.id),inr(Math.max(0,s)*num(i.rate)),`<button")
rep("'Stock','Value','Actions'","'Stock','On order','Value','Actions'")
# purchase list shows the PO number
rep("esc(d.billNo||''),inr(d.total),inr(d.paid)","esc(d.billNo||'')+(d.poNo?' <span class=\"badge\">'+esc(d.poNo)+'</span>':''),inr(d.total),inr(d.paid)")
# dashboard
rep("""  </div>
  <div class="grid2"><div class="panel"><h3 style="margin-top:0">Sales vs Purchase""","""   <div class="card"><div class="l">Open purchase orders</div><div class="v">${db.pos.filter(poLive).length}</div><div class="s">${inr(db.pos.filter(poLive).reduce((a,d)=>a+poPendVal(d),0))} to receive${db.pos.some(poOverdue)?' · '+db.pos.filter(poOverdue).length+' overdue':''}</div></div>
  </div>
  <div class="grid2"><div class="panel"><h3 style="margin-top:0">Sales vs Purchase""")
# export button
rep("""<button class="sec" onclick="expPur()">Purchase register</button>""","""<button class="sec" onclick="expPur()">Purchase register</button><button class="sec" onclick="expPO()">Purchase orders</button>""")
# forms
rep("function pickParty(v){D.partyId=v;","function pickParty(v){{const po=D.poId&&byId(db.pos,D.poId);if(po&&po.partyId!==v){D.poId='';D.poNo='';D.pays=(D.pays||[]).filter(x=>!x.fromPo)}}D.partyId=v;")
rep("const t=D.type,isP=t==='purchase',","const t=D.type,isP=t==='purchase'||t==='po',")
rep("const third=isP?","const third=t==='po'?`<label>Expected delivery date</label><input type=\"date\" value=\"${esc(D.delivery)}\" onchange=\"D.delivery=this.value\">`:isP?")
rep("${isP?'Payments made':","${t==='po'?'Advance paid to supplier (optional)':isP?'Payments made':")
rep("""   <div class="fld">${third}</div></div>
   <div class="tw">""","""   <div class="fld">${third}</div></div>
   ${t==='po'?poFields():poPurchaseBox()}
   <div class="tw">""")
rep("  window._dirty=true;drawDoc();\n}\nfunction drawDoc(){","  if(t==='po'&&!ex){D.state='Draft';D.delivery=addDays(today(),7);D.ptext=db.settings.poPay||'';D.dtext='';D.ref=''}\n  window._dirty=true;drawDoc();\n}\nfunction drawDoc(){")
rep("if(it){D.lines[i].rate=it.rate||'';D.lines[i].gst=it.gst}","if(it){D.lines[i].rate=(D.type==='po'&&lastRate(id,D.partyId))||it.rate||'';D.lines[i].gst=it.gst}")
# saving: keep advance links, trim them to the bill, check against the PO
rep("(D.pays||[]).filter(x=>num(x.amount)>0).map(x=>({id:x.id||uid(),date:x.date||D.date,amount:num(x.amount),mode:x.mode||'Cash',note:x.note||''}));","(D.pays||[]).filter(x=>num(x.amount)>0).map(x=>Object.assign({id:x.id||uid(),date:x.date||D.date,amount:num(x.amount),mode:x.mode||'Cash',note:x.note||''},x.fromPo?{fromPo:x.fromPo,srcPay:x.srcPay}:{}));\n  if(t==='purchase'&&D.poId)poTrimAdv(D);")
rep("  const fo=D.fromOrder;delete D.fromOrder;","  if(!poSaveCheck(D))return;\n  const fo=D.fromOrder;delete D.fromOrder;")
# paying an advance on a PO
rep("(d.type==='purchase'?'Pay supplier - ':","(d.type==='purchase'?'Pay supplier - ':d.type==='po'?'Advance to supplier - ':")
rep("if(d.type!=='purchase'&&p.phone&&confirm('Send receipt on WhatsApp?'))","if(d.type!=='purchase'&&d.type!=='po'&&p.phone&&confirm('Send receipt on WhatsApp?'))")
# print / image / PDF / WhatsApp
rep("({invoice:'TAX INVOICE',challan:'DELIVERY CHALLAN',order:'SALE ORDER',quote:'QUOTATION',return:'CREDIT NOTE'})","({invoice:'TAX INVOICE',challan:'DELIVERY CHALLAN',po:'PURCHASE ORDER',order:'SALE ORDER',quote:'QUOTATION',return:'CREDIT NOTE'})",3)
rep("const lab=d.type==='invoice'?'Received':d.type==='order'?'Advance':d.type==='return'?'Refunded':'';","const lab=d.type==='invoice'?'Received':d.type==='order'?'Advance':d.type==='po'?'Advance paid':d.type==='return'?'Refunded':'';",3)
rep("<td><b>Party:</b> ${esc(p.name)}","<td><b>${d.type==='po'?'Supplier':'Party'}:</b> ${esc(p.name)}")
rep("${d.type==='invoice'||d.type==='order'?'<br>Balance: '+due.toFixed(2):''}","${d.type==='invoice'||d.type==='order'||d.type==='po'?'<br>Balance: '+due.toFixed(2):''}")
rep("<p style=\"font-size:11px\"><b>Terms:</b> ${esc(s.terms)}</p>","${d.type==='po'?poTermsHtml(d):`<p style=\"font-size:11px\"><b>Terms:</b> ${esc(s.terms)}</p>`}")
rep("<div>Party: ${esc(p.name||'')}</div>","<div>${d.type==='po'?'Supplier':'Party'}: ${esc(p.name||'')}</div>")
rep("((d.type==='invoice'||d.type==='order')?L('Balance due'","((d.type==='invoice'||d.type==='order'||d.type==='po')?L('Balance due'")
rep("T('BILL TO',30,116","T(d.type==='po'?'SUPPLIER':'BILL TO',30,116")
rep("if(d.type==='invoice'||d.type==='order'){T(d.type==='order'?'Balance':'Balance due'","if(d.type==='invoice'||d.type==='order'||d.type==='po'){T(d.type==='order'||d.type==='po'?'Balance':'Balance due'")
rep("wrapT(x,'Terms: '+(s.terms||''),840,'11px Arial')","wrapT(x,d.type==='po'?poTermsText(d):'Terms: '+(s.terms||''),840,'11px Arial')")
rep("function billText(d){const s=db.settings,p=byId(db.parties,d.partyId)||{},isC=d.type==='challan';","function billText(d){if(d.type==='po')return poText(d);const s=db.settings,p=byId(db.parties,d.partyId)||{},isC=d.type==='challan';")
rep("function waText(id){wa(","function waText(id){poSent(id);wa(")
rep("async function waImage(id){const d=docOf(id),","async function waImage(id){poSent(id);const d=docOf(id),")
rep("async function waPdf(id){const d=docOf(id),","async function waPdf(id){poSent(id);const d=docOf(id),")
rep("function printDoc(id,mode){mode=mode||db.settings.paper||'a4';","function printDoc(id,mode){poSent(id);mode=mode||db.settings.paper||'a4';")
# purchase orders: no "how to pay us" block, wider quantity box
rep("${methodLines().length?'<br><br><b>Payment methods:</b><br>'+methodLines().map(esc).join('<br>'):''}","${methodLines().length&&d.type!=='po'?'<br><br><b>Payment methods:</b><br>'+methodLines().map(esc).join('<br>'):''}")
rep("{const ml=methodLines();if(ml.length){ly+=10;","{const ml=methodLines();if(ml.length&&d.type!=='po'){ly+=10;")
rep("<td style=\"width:90px\"><input type=\"number\" step=\"any\" value=\"${esc(l.qty)}\"","<td style=\"width:120px\"><input type=\"number\" step=\"any\" value=\"${esc(l.qty)}\"")

# ---- 7c. settings by section, PIN recovery, search everywhere, quantity stepper, bulk WhatsApp (version 0.1.3) ----
UX=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'ux-module.js'),encoding='utf-8').read()
UX+='\n'+open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'fmt-module.js'),encoding='utf-8').read()
UX+='\n'+open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'kb-module.js'),encoding='utf-8').read()
# remove the old single-page settings screen, the new one is in the module
a=s.index("function vSet(){const s=db.settings,f=(k,l,full)=>")
e=s.index("Erase everything</button></div></div>`}\n",a)+len("Erase everything</button></div></div>`}\n")
assert e-a<9000, e-a
s=s[:a]+s[e:]
rep("\n/* ============ Costing ============ */","\n"+UX+"\n/* ============ Costing ============ */")
# navigation
rep("['parties','','Parties & Ledger'],","['parties','','Parties & Ledger'],['bulk','','Bulk WhatsApp'],")
rep("purch:vPurch,po:vPO,","purch:vPurch,po:vPO,bulk:vBulk,")
# lock screen: forgot PIN
rep("""<div id="pe" class="neg" style="margin-top:8px"></div></div></div>""","""<div id="pe" class="neg" style="margin-top:8px"></div><a style="display:block;margin-top:10px;cursor:pointer;font-size:13px;text-decoration:underline" onclick="fgOpen()">Forgot PIN?</a>
<div id="fgbox" style="display:none;text-align:left;margin-top:10px"><p class="note" style="margin:0 0 8px"><b>Owner:</b> enter your recovery key (or the licence key you received when you bought this software) and choose a new PIN. Your data is not touched. <b>Staff:</b> ask the owner to set a new staff PIN in Settings.</p>
<input id="fgk" placeholder="Recovery key or licence key" autocomplete="off" style="margin-bottom:6px"><input id="fgn1" type="password" inputmode="numeric" maxlength="8" placeholder="New owner PIN (4 to 8 digits)" autocomplete="new-password" style="margin-bottom:6px"><input id="fgn2" type="password" inputmode="numeric" maxlength="8" placeholder="Repeat new PIN" autocomplete="new-password" style="margin-bottom:6px" onkeydown="if(event.key==='Enter')fgReset()">
<label style="display:flex;gap:6px;align-items:center;font-size:12px;margin-bottom:8px"><input type="checkbox" id="fgclr" style="width:auto"> Also remove the staff PIN</label><button onclick="fgReset()" style="width:100%">Set new PIN</button><div id="fgmsg" class="neg" style="margin-top:6px"></div></div></div></div>""")
# quantity box and quick add of a customer
rep("""<td style="width:120px"><input type="number" step="any" value="${esc(l.qty)}" oninput="D.lines[${i}].qty=this.value;tots()"></td>""","""<td style="width:170px"><div class="stp"><button type="button" tabindex="-1" onclick="qtyStep(this,${i},-1)">&minus;</button><input type="text" inputmode="decimal" value="${esc(l.qty)}" oninput="qtyIn(${i},this)" onfocus="this.select()"><button type="button" tabindex="-1" onclick="qtyStep(this,${i},1)">+</button></div></td>""")
rep("""<select onchange="pickParty(this.value)"><option value="">Select</option>${parties.map(p=>`<option value="${p.id}" ${p.id===D.partyId?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div>""","""<select onchange="pickParty(this.value)"><option value="">Select</option>${parties.map(p=>`<option value="${p.id}" ${p.id===D.partyId?'selected':''}>${esc(p.name)}</option>`).join('')}</select>${D.type==='quote'||D.type==='order'||D.type==='invoice'||D.type==='challan'||isP?`<div style="margin-top:4px"><a style="cursor:pointer;font-size:12px;text-decoration:underline" onclick="qpToggle()">+ New ${isP?'supplier':'customer'}</a></div><div id="qp" style="display:none;margin-top:6px;gap:6px"><input id="qpn" placeholder="Name" style="margin-bottom:4px"><input id="qpp" placeholder="Mobile (optional)" inputmode="numeric" style="margin-bottom:4px"><button type="button" class="sm" onclick="qpAdd()">Add and select</button></div>`:''}</div>""")
# css
rep("</style>",""".tabs a{cursor:pointer}
.sech{display:flex;align-items:center;gap:12px}.dirty{font-size:12px;background:#fff3cd;color:#6b5200;border:1px solid #ecd48a;border-radius:10px;padding:1px 9px}
.stp{display:flex;align-items:stretch}.stp input{width:72px;text-align:center;border-radius:0!important;margin:0!important}.stp button{width:36px;border:1px solid var(--bd);background:var(--head);color:var(--tx);font:600 18px/1 inherit;cursor:pointer;padding:0}.stp button:first-child{border-radius:5px 0 0 5px}.stp button:last-child{border-radius:0 5px 5px 0}.stp button:hover{background:var(--bd)}
input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}input[type=number]{-moz-appearance:textfield;appearance:textfield}
.tsearch,.ssearch{display:block;max-width:320px;margin:0 0 6px}.ssearch{max-width:100%;font-size:12px;padding:4px 8px}
#lock .bx{max-width:360px}
:focus-visible{outline:2px solid #2b7fb0!important;outline-offset:1px}
#side a:focus-visible{outline-offset:-2px;background:rgba(255,255,255,.12)}
.kbo{position:fixed;inset:0;background:rgba(20,28,34,.5);z-index:70;align-items:flex-start;justify-content:center;padding-top:12vh}
.kbb{background:var(--card);color:var(--tx);width:100%;max-width:560px;max-height:72vh;overflow:auto;border-radius:6px;padding:12px;box-shadow:0 12px 40px rgba(0,0,0,.3)}
.kbb input{width:100%;box-sizing:border-box;font-size:15px;padding:9px 11px;margin-bottom:6px}
.kbg{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut);padding:8px 8px 3px}
.kbi{display:flex;justify-content:space-between;gap:10px;padding:7px 9px;border-radius:4px;cursor:pointer}.kbi.on{background:var(--pri);color:#fff}
kbd{font:12px Consolas,monospace;background:var(--head);color:var(--tx);border:1px solid var(--bd);border-radius:3px;padding:1px 6px;white-space:nowrap}.kbi.on kbd{background:rgba(255,255,255,.15);color:#fff;border-color:rgba(255,255,255,.3)}.kbi kbd:empty{display:none}
.kbb table{width:100%;border-collapse:collapse}.kbb td,.kbb th{padding:4px 6px;text-align:left;vertical-align:top;font-size:13px}.kbb th{padding-top:10px;font-size:11px;text-transform:uppercase;color:var(--mut)}
</style>""")

# bill formats (0.1.6)
rep("chPrefix:'CH-',poPrefix:'PO-',","chPrefix:'CH-',poPrefix:'PO-',billFmt:'classic',fmtColor:'#4fa3ac',banner:'',")
rep("function printDocA4(id){\n","function printDocA4(id){\n  {const d0=docOf(id),f0=fmtOf(d0);if(f0!=='classic'){$('#pa').innerHTML=fmtHtml(d0,f0);printNow(f0==='a5'?'a5':'a4');return}}\n")
rep("st.textContent=mode==='thermal'?'@page{size:80mm auto;margin:2mm}':'';","st.textContent=mode==='thermal'?'@page{size:80mm auto;margin:2mm}':mode==='a5'?'@page{size:A5;margin:6mm}':'';")
rep("dlBlob(await toBlob(invoiceCanvas(d)),d.no+'.png')","dlBlob(await toBlob(await billCanvas(d)),d.no+'.png')")
rep("blob=await toBlob(invoiceCanvas(d)),file=new File([blob],d.no+'.png'","blob=await toBlob(await billCanvas(d)),file=new File([blob],d.no+'.png'")
rep("const c=invoiceCanvas(d,2),pw=595.28,ph=841.89,m=24,","const c=await billCanvas(d,2),f5=fmtOf(d)==='a5'&&!!c.fmtOk,pw=f5?419.53:595.28,ph=f5?595.28:841.89,m=24,")
rep("   ${t==='po'?poFields():poPurchaseBox()}\n","   ${t==='po'?poFields():poPurchaseBox()}\n   <div class=\"fld\" style=\"max-width:360px\"><label>Bill format (for printing, PDF and WhatsApp)</label>${fmtPick(D.fmt||'','D.fmt=this.value;window._dirty=true')}</div>\n")
rep('<div class="fld"><label>WhatsApp number</label><input id="wphone"','<div class="fld"><label>Bill format for the picture / PDF</label>${fmtPick(d.fmt||\'\',"fmtSet(\'"+d.id+"\',this.value)")}</div><div class="fld"><label>WhatsApp number</label><input id="wphone"')

# keyboard hint in the side menu (0.1.5)
rep('<div class="foot">${esc(db.settings.company)}</div>','<div class="foot">${esc(db.settings.company)}</div><div class="foot" style="opacity:.75">Ctrl+K commands &middot; F1 keys</div>')

# general UPI QR (no amount) on bills
rep("chPrefix:'CH-',poPrefix:'PO-',","chPrefix:'CH-',poPrefix:'PO-',gqrMode:'off',gqrScope:'all',gqrText:'Scan to pay by UPI',gqr:'',")
rep("function loadSeals(){['stamp','sign'].forEach(","function loadSeals(){['stamp','sign','gqr'].forEach(")
rep("+esc(s.upi):''}</td><td class=\"tr\">","+esc(s.upi):gqrOn(d)?'<br><br>'+gqrInner(120):''}</td><td class=\"tr\">")
rep("<br>Scan to pay Rs ${qrAmt(d).toFixed(2)}</div>`:''}","<br>Scan to pay Rs ${qrAmt(d).toFixed(2)}</div>`:gqrOn(d)?`<hr><div class=\"tc\">${gqrInner(150)}</div>`:''}")
rep("ly+=sz+10}\n  {const ml=methodLines();","ly+=sz+10}\n  if(!showQR&&gqrOn(d)){ly+=12;ly+=gqrCanvas(x,ly,T)}\n  {const ml=methodLines();")

# ---- 8. boot ----
BOOT=r"""(async function boot(){
 try{
  if(!window.IS_TAURI)throw new Error('This program must be opened as the Manokshmi BottleBook desktop app, not as a web page.');
  await window.ensureLicensed();          // licence first: an unlicensed copy never reads the data
  await loadAll();
 }catch(e){
  document.body.innerHTML='<div style="max-width:520px;margin:60px auto;padding:24px;background:#fff;border:1px solid #d5dbe0;border-radius:6px;font-family:Arial,sans-serif;color:#16212a"><h2 style="margin-top:0">BottleBook could not open your data</h2><p>Nothing has been changed or deleted. Close the app and open it again. If this message comes back, call support on <b>7030600711</b> and tell them this text:</p><pre style="white-space:pre-wrap;background:#eef1f3;padding:10px;border-radius:4px">'+String(e&&e.message||e).replace(/[<>&]/g,'')+'</pre></div>';
  return}
 if('BroadcastChannel' in window){const bc=new BroadcastChannel('bottlebook');const busy=await new Promise(r=>{const t=setTimeout(()=>r(false),500);bc.addEventListener('message',e=>{if(e.data==='busy'){clearTimeout(t);r(true)}});bc.postMessage('hello')});
  if(busy){document.body.innerHTML='<div style="max-width:520px;margin:60px auto;padding:24px;background:#fff;border:1px solid #d5dbe0;border-radius:6px;font-family:Arial,sans-serif"><h2 style="margin-top:0">BottleBook is already open in another window</h2><p>Using it in two windows at once can overwrite data. Close this window and use the one that is already open.</p><button onclick="location.reload()">Try again</button></div>';return}
  bc.onmessage=e=>{if(e.data==='hello')bc.postMessage('busy')}}
 READY=true;
 if(db.settings.pin||db.settings.staffPin)$('#lock').style.display='flex';
 loadSeals();render();
 await dailySnap();
 window.bottlebookStartDesktopServices&&window.bottlebookStartDesktopServices();
})();
</script>"""
rex(r"loadSeals\(\);render\(\);\nif\(localStorage\.getItem\('bb_lastbk'\).*?\n</script>",BOOT)
open(dst,'w',encoding='utf-8').write(s)
print('built',dst,len(s))
