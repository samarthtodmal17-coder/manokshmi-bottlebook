/* ============ Purchase Orders ============
   A purchase order (PO) is a request to a supplier. It does NOT change stock or the ledger by itself.
   Stock and the ledger change only when goods arrive and a Purchase bill is saved against the PO.
   Received quantity, pending quantity and status are always worked out from the linked purchase bills,
   so editing or deleting a bill can never leave the PO out of step.
   An advance paid on the PO is shown in the supplier ledger; when a bill is saved against the PO the advance
   is adjusted into that bill (the pay row carries fromPo/srcPay, so it is never counted twice). */
const addDays=(d,n)=>{const x=new Date(d+'T12:00:00');x.setDate(x.getDate()+n);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
const poBought=(po,itemId,except)=>{let s=0;db.purchases.forEach(p=>{if(p.poId===po.id&&p.id!==except)p.lines.forEach(l=>{if(l.itemId===itemId)s+=num(l.qty)})});return s};
function poLines(po,except){const m={},o=[];(po.lines||[]).forEach(l=>{let x=m[l.itemId];if(!x){x=m[l.itemId]={itemId:l.itemId,qty:0,rate:num(l.rate),gst:l.gst};o.push(x)}x.qty+=num(l.qty)});
  o.forEach(x=>{x.recv=poBought(po,x.itemId,except);x.pend=Math.max(0,x.qty-x.recv)});return o}
function poStatus(po){if(po.state==='Cancelled')return 'Cancelled';const L=poLines(po),r=L.reduce((a,x)=>a+x.recv,0);
  if(r>0&&L.every(x=>x.recv>=x.qty-1e-9))return 'Received';if(po.state==='Closed')return 'Closed';if(r>0)return 'Part received';return po.state==='Sent'?'Sent':'Draft'}
const poOpen=po=>['Draft','Sent','Part received'].includes(poStatus(po));
const poLive=po=>['Sent','Part received'].includes(poStatus(po));
const poOverdue=po=>!!(poLive(po)&&po.delivery&&po.delivery<today());
const poPendVal=po=>poLines(po).reduce((a,x)=>a+x.pend*x.rate*(1+num(x.gst)/100),0);
const poPendQty=po=>poLines(po).reduce((a,x)=>a+x.pend,0);
const poOnOrder=id=>db.pos.reduce((a,po)=>poLive(po)?a+poLines(po).filter(x=>x.itemId===id).reduce((b,x)=>b+x.pend,0):a,0);
const poOO=id=>{const q=poOnOrder(id);return q>0?qf(q):'-'};
function poPct(po){const L=poLines(po);let t=0,r=0,tq=0,rq=0;L.forEach(x=>{t+=x.qty*x.rate;r+=Math.min(x.recv,x.qty)*x.rate;tq+=x.qty;rq+=Math.min(x.recv,x.qty)});return t>0?Math.round(r/t*100):tq>0?Math.round(rq/tq*100):0}
/* advance paid on the PO */
const poPaid=po=>(po.pays||[]).reduce((a,x)=>a+num(x.amount),0);
const poAdvIn=d=>(d.pays||[]).reduce((a,x)=>a+(x.fromPo?num(x.amount):0),0);
const poUsedOf=(po,srcId,except)=>{let s=0;db.purchases.forEach(p=>{if(p.poId===po.id&&p.id!==except)(p.pays||[]).forEach(x=>{if(x.fromPo&&(!srcId||x.srcPay===srcId))s+=num(x.amount)})});return s};
function poAllocate(po,total,except){let need=total;const out=[];
  (po.pays||[]).slice().sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0).forEach(x=>{if(need<=0.005)return;const rem=num(x.amount)-poUsedOf(po,x.id,except),take=Math.min(rem,need);
    if(take>0.005){out.push({id:uid(),date:x.date,amount:Math.round(take*100)/100,mode:x.mode,note:'Advance paid against '+po.no,fromPo:po.id,srcPay:x.id});need-=take}});return out}
function poTrimAdv(d){const po=byId(db.pos,d.poId);if(!po){d.pays=d.pays.filter(x=>!x.fromPo);return}
  const tot=calc(d.lines,isIgst(d.partyId)).total,u2={};let used=0;
  d.pays=d.pays.map(x=>{if(!x.fromPo)return x;const src=(po.pays||[]).find(z=>z.id===x.srcPay);if(!src)return null;
    const room=Math.max(0,num(src.amount)-poUsedOf(po,src.id,d.id)-(u2[src.id]||0)),a=Math.min(num(x.amount),room,Math.max(0,tot-used));
    u2[src.id]=(u2[src.id]||0)+a;used+=a;return a>0.005?Object.assign({},x,{amount:Math.round(a*100)/100}):null}).filter(Boolean)}
const lastRate=(itemId,partyId)=>{let best=null;db.purchases.concat(db.pos).forEach(d=>{if(d.partyId!==partyId||d.type==='po'&&d.state==='Cancelled')return;d.lines.forEach(l=>{if(l.itemId===itemId&&num(l.rate)>0&&(!best||d.date>=best.d))best={d:d.date,r:num(l.rate)}})});return best?best.r:0};
/* checks before a PO or a bill against a PO is saved. Returns false to stop saving. */
function poSaveCheck(d){
  if(d.type==='po'){
    const old=byId(db.pos,d.id),rec=db.purchases.some(p=>p.poId===d.id);
    if(old&&rec){
      if(old.partyId!==d.partyId){alert('Goods are already received against this PO, so the supplier cannot be changed.');return false}
      const want={};d.lines.forEach(l=>{want[l.itemId]=(want[l.itemId]||0)+num(l.qty)});
      for(const x of poLines(old)){if((want[x.itemId]||0)<x.recv-1e-9){alert(nm(db.items,x.itemId)+': '+qf(x.recv)+' is already received, so the ordered quantity cannot be less than that.');return false}}
      const ids={};db.purchases.forEach(p=>{if(p.poId===d.id)(p.pays||[]).forEach(x=>{if(x.fromPo&&x.srcPay)ids[x.srcPay]=1})});
      for(const sid of Object.keys(ids)){const s=(d.pays||[]).find(z=>z.id===sid);if(!s||num(s.amount)<poUsedOf(d,sid)-0.005){alert('An advance payment on this PO has already been adjusted in a purchase bill, so it cannot be removed or reduced. Change that bill first.');return false}}
    }
    return true}
  if(d.type==='purchase'&&d.poId){
    const po=byId(db.pos,d.poId);if(!po)return true;const W=[];
    if(poStatus(po)==='Cancelled'){alert(po.no+' is cancelled. Reopen it first, or choose "Direct purchase".');return false}
    if(po.partyId!==d.partyId){alert('This bill is for a different supplier than '+po.no+'.');return false}
    if(poStatus(po)==='Closed')W.push(po.no+' is closed');
    const L=poLines(po,d.id),got={};d.lines.forEach(l=>{got[l.itemId]=(got[l.itemId]||0)+num(l.qty)});
    Object.keys(got).forEach(id=>{const x=L.find(z=>z.itemId===id),n=nm(db.items,id);if(!x)W.push(n+' is not on '+po.no);else if(got[id]>x.pend+1e-9)W.push(n+': pending on PO '+qf(x.pend)+', this bill '+qf(got[id]))});
    const seen={};d.lines.forEach(l=>{const x=L.find(z=>z.itemId===l.itemId);if(x&&!seen[l.itemId]&&Math.abs(num(l.rate)-x.rate)>0.004){seen[l.itemId]=1;W.push(nm(db.items,l.itemId)+': rate '+inr(l.rate)+' differs from PO rate '+inr(x.rate))}});
    return !W.length||confirm('Check against '+po.no+':\n- '+W.join('\n- ')+'\n\nSave anyway?')}
  return true}
/* ---- PO form extras ---- */
function poFields(){return `<div class="g3"><div class="fld"><label>Payment terms (printed on the PO)</label><input value="${esc(D.ptext||'')}" oninput="D.ptext=this.value" placeholder="e.g. 30% advance, balance within 15 days"></div>
  <div class="fld"><label>Delivery terms</label><input value="${esc(D.dtext||'')}" oninput="D.dtext=this.value" placeholder="e.g. Freight paid, deliver at factory gate"></div>
  <div class="fld"><label>Supplier quotation / reference</label><input value="${esc(D.ref||'')}" oninput="D.ref=this.value"></div></div>`}
function poPurchaseBox(){
  if(D.type!=='purchase')return '';
  const cur=D.poId,opts=db.pos.filter(p=>(poOpen(p)||p.id===cur)&&(!D.partyId||p.partyId===D.partyId));
  if(!opts.length&&!cur)return '';
  let h=`<div class="fld"><label>Against purchase order (optional)</label><select onchange="poLink(this.value)"><option value="">Direct purchase - no PO</option>${opts.map(p=>`<option value="${p.id}" ${p.id===cur?'selected':''}>${esc(p.no)} - ${esc(nm(db.parties,p.partyId))} - pending ${qf(poPendQty(p))}</option>`).join('')}</select></div>`;
  const po=cur&&byId(db.pos,cur);
  if(po)h+=`<div class="note" style="margin-bottom:8px">Receiving against <b>${esc(po.no)}</b>. `+poLines(po,D.id).map(x=>esc(nm(db.items,x.itemId))+': ordered '+qf(x.qty)+', received before '+qf(x.recv)+', pending '+qf(x.pend)+' at '+inr(x.rate)).join(' &nbsp;|&nbsp; ')+'</div>';
  return h}
function poLink(id){
  if(!id){D.poId='';D.poNo='';D.pays=(D.pays||[]).filter(x=>!x.fromPo);drawDoc();return}
  const po=byId(db.pos,id);if(!po)return;
  if(D.lines.some(l=>l.itemId)&&!D.poId&&!confirm('Replace the items on this bill with the pending items of '+po.no+'?')){drawDoc();return}
  D.partyId=po.partyId;D.poId=po.id;D.poNo=po.no;
  D.lines=poLines(po,D.id).filter(x=>x.pend>0).map(x=>({itemId:x.itemId,qty:x.pend,rate:x.rate,gst:x.gst}));if(!D.lines.length)D.lines=[{itemId:'',qty:'',rate:'',gst:18}];
  D.pays=(D.pays||[]).filter(x=>!x.fromPo).concat(poAllocate(po,calc(D.lines.filter(l=>l.itemId),isIgst(D.partyId)).total,D.id));
  if(!D.note)D.note='Against '+po.no;drawDoc()}
function poReceive(id){const po=byId(db.pos,id);if(!po)return;
  if(!poOpen(po)||poPendQty(po)<=0){alert('Nothing is pending on '+po.no+'.');return}
  D={id:uid(),type:'purchase',date:today(),partyId:'',vehicle:'',billNo:'',delivery:'',status:'Pending',lines:[{itemId:'',qty:'',rate:'',gst:18}],paid:'',pays:[],collect:'',terms:'',note:'',_new:true};
  window._dirty=true;poLink(po.id)}
/* ---- print / WhatsApp text ---- */
function poTermsList(d){const s=db.settings,a=[];if(d.ptext)a.push(['Payment terms',d.ptext]);if(d.dtext)a.push(['Delivery terms',d.dtext]);if(d.ref)a.push(['Your quotation / ref',d.ref]);if(d.note)a.push(['Note',d.note]);a.push(['Deliver to',(s.company||'')+(s.address?', '+s.address:'')]);return a}
function poTermsHtml(d){const s=db.settings;return '<table style="margin-top:6px"><tbody>'+poTermsList(d).map(r=>`<tr><td style="width:26%"><b>${esc(r[0])}</b></td><td>${esc(r[1])}</td></tr>`).join('')+'</tbody></table><p style="font-size:11px"><b>Terms:</b> '+esc(s.poTerms||'')+'</p><p style="font-size:11px">Please confirm this order and the delivery date. Quote the PO number on your challan and bill.</p>'}
function poTermsText(d){const s=db.settings;return poTermsList(d).map(r=>r[0]+': '+r[1]).join('.  ')+'.  '+(s.poTerms||'')}
function poText(d){const s=db.settings,p=byId(db.parties,d.partyId)||{},c=calc(d.lines,d.igst);
  let t=`*${s.company}*\n*PURCHASE ORDER ${d.no}*\nDate: ${dmy(d.date)}\nTo: ${p.name||''}\n`;if(d.delivery)t+=`Required by: ${dmy(d.delivery)}\n`;t+='\n';
  d.lines.forEach((l,i)=>{const it=byId(db.items,l.itemId)||{};t+=`${i+1}. ${it.name} - ${qf(l.qty)} ${it.unit||''} x ₹${num(l.rate).toFixed(2)} = ${inr(num(l.qty)*num(l.rate))}\n`});
  t+=`\nTaxable: ${inr(c.taxable)}\n${d.igst?'IGST: '+inr(c.igst):'CGST: '+inr(c.cgst)+', SGST: '+inr(c.sgst)}\n*Total: ${inr(c.total)}*\n`;
  (d.pays||[]).forEach(x=>{t+=`Advance paid ${dmy(x.date)} (${x.mode}): ${inr(x.amount)}\n`});
  poTermsList(d).forEach(r=>{t+=`${r[0]}: ${r[1]}\n`});
  return t+`\nPlease confirm this order and the delivery date. Quote ${d.no} on your challan and bill.\n${s.company}${s.phone?' | '+s.phone:''}`}
/* ---- marking as sent ---- */
function poSent(id){const po=byId(db.pos,id);if(po&&po.state==='Draft'&&poStatus(po)==='Draft'){po.state='Sent';logA(po.no+' marked Sent');save();toast(po.no+' marked as Sent',3500);if(S.view==='po')render()}}
function poSet(id,st){const po=byId(db.pos,id);if(!po)return;const has=db.purchases.some(x=>x.poId===id);
  if(st==='Cancelled'){if(has){alert('Goods are already received against this PO. Use Close instead.');return}if(!confirm('Cancel '+po.no+'? Nothing is deleted and you can reopen it later.'))return}
  if(st==='Closed'&&!confirm('Close '+po.no+'? The pending quantity ('+qf(poPendQty(po))+') will no longer be expected. Received goods and bills stay as they are.'))return;
  po.state=st;logA(po.no+' marked '+st);save();render();poView(id)}
function poDel(id){const po=byId(db.pos,id);if(!po)return;
  if(db.purchases.some(x=>x.poId===id)){alert('Bills are already entered against this PO. Delete or unlink those purchase entries first, or use Close.');return}
  if(poPaid(po)>0&&!confirm('An advance of '+inr(poPaid(po))+' is recorded on this PO. Deleting the PO removes it from the supplier ledger too. Continue?'))return;
  delDoc('pos',id)}
/* ---- screens ---- */
function poBadge(st){const c={Received:'ok',Cancelled:'low'}[st]||'';return `<span class="badge ${c}">${st}</span>`}
function vPO(){
  const f=S.pof||'all',m=mon(today());
  const all=db.pos.slice().sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:b.no.localeCompare(a.no));
  const F={all:()=>true,Draft:d=>poStatus(d)==='Draft',Sent:d=>poStatus(d)==='Sent',Part:d=>poStatus(d)==='Part received',Received:d=>poStatus(d)==='Received',Overdue:poOverdue,Closed:d=>['Closed','Cancelled'].includes(poStatus(d))};
  const list=all.filter(F[f]||F.all),live=db.pos.filter(poLive),od=db.pos.filter(poOverdue).length;
  const rcv=db.purchases.filter(p=>p.poId&&mon(p.date)===m).reduce((a,p)=>a+num(p.total),0);
  const rows=list.map(d=>{const st=poStatus(d),ov=poOverdue(d),can=poOpen(d)&&poPendQty(d)>0;
    return [esc(d.no),dmy(d.date),esc(nm(db.parties,d.partyId)),d.delivery?(ov?`<span class="neg">${dmy(d.delivery)} (late)</span>`:dmy(d.delivery)):'-',inr(d.total),`<div class="prog" style="min-width:60px"><i style="width:${poPct(d)}%"></i></div><small>${poPct(d)}%</small>`,poBadge(st),
    `<button class="sm" onclick="poView('${d.id}')">Open</button> ${can?`<button class="sm" onclick="poReceive('${d.id}')">Receive</button> `:''}<button class="sm sec" onclick="printDoc('${d.id}')">Print</button> <button class="sm wa" onclick="waBill('${d.id}')">WhatsApp</button> <button class="sm red" onclick="poDel('${d.id}')">Del</button>`]});
  const tab=(k,l)=>`<a class="${f===k?'on':''}" onclick="S.pof='${k}';render()">${l}</a>`;
  return `<h2>Purchase Orders</h2><div class="bar"><button onclick="docForm('po')">+ New Purchase Order</button><button class="sec" onclick="poSuggest()">Order low-stock items</button><button class="sec" onclick="expPO()">Export CSV</button><span class="sp"></span>${srchBox()}</div>
  <div class="note" style="margin-bottom:8px">A purchase order does not change stock or the ledger. When the goods arrive click <b>Receive</b>: it opens a purchase bill with the pending items, and stock and the supplier ledger update when you save that bill.</div>
  <div class="cards"><div class="card"><div class="l">Open orders</div><div class="v">${live.length}</div></div><div class="card"><div class="l">Value still to receive</div><div class="v">${inr(live.reduce((a,d)=>a+poPendVal(d),0))}</div></div><div class="card"><div class="l">Overdue</div><div class="v ${od?'neg':''}">${od}</div></div><div class="card"><div class="l">Received this month</div><div class="v">${inr(rcv)}</div></div></div>
  <div class="tabs">${tab('all','All')}${tab('Draft','Draft')}${tab('Sent','Sent')}${tab('Part','Part received')}${tab('Overdue','Overdue')}${tab('Received','Received')}${tab('Closed','Closed / cancelled')}</div>
  ${tbl(['No','Date','Supplier','Expected','Value','Received','Status',''],rows,'No purchase orders yet')}`}
function poView(id){const po=byId(db.pos,id);if(!po)return;
  const st=poStatus(po),L=poLines(po),rc=db.purchases.filter(x=>x.poId===id).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0),paid=poPaid(po),used=poUsedOf(po),can=poOpen(po)&&poPendQty(po)>0;
  const lr=L.map(x=>{const it=byId(db.items,x.itemId)||{};return [esc(it.name),qf(x.qty)+' '+esc(it.unit||''),qf(x.recv),`<b class="${x.pend>0?'neg':''}">${qf(x.pend)}</b>`,inr(x.rate),inr(x.pend*x.rate*(1+num(x.gst)/100))]});
  const rr=rc.map(x=>[esc(x.no),dmy(x.date),esc(x.billNo||''),inr(x.total),inr(x.paid),`<button class="sm sec" onclick="docForm('purchase','${x.id}')">Open</button>`]);
  const b=(f,l,c)=>`<button class="${c||'sec'}" onclick="${f}">${l}</button>`;
  showM(esc(po.no)+' - '+esc(nm(db.parties,po.partyId)),`<div class="note" style="margin-bottom:8px">Status: ${poBadge(st)} &nbsp; Date ${dmy(po.date)}${po.delivery?' &nbsp; Expected '+dmy(po.delivery):''} &nbsp; Value <b>${inr(po.total)}</b> &nbsp; Received ${poPct(po)}%</div>
  ${tbl(['Item','Ordered','Received','Pending','PO rate','Pending value (with GST)'],lr,'-')}
  <h3>Bills received against this PO</h3>${tbl(['Purchase no','Date','Supplier bill','Total','Paid',''],rr,'Nothing received yet')}
  ${paid>0?`<div class="note" style="margin:8px 0">Advance paid on this PO: <b>${inr(paid)}</b>. Adjusted in bills: ${inr(used)}. Still with the supplier: <b>${inr(paid-used)}</b>.${st==='Cancelled'&&paid-used>0.5?' Record the refund under Parties &gt; Received.':''}</div>`:''}
  ${po.ptext||po.dtext||po.ref||po.note?`<div class="note" style="margin:8px 0">${poTermsList(po).filter(r=>r[0]!=='Deliver to').map(r=>esc(r[0])+': '+esc(r[1])).join(' &nbsp;|&nbsp; ')}</div>`:''}
  <div class="bar">${can?b("poReceive('"+id+"')",'Receive goods','')+'':''}${st!=='Cancelled'?b("billPay('"+id+"')",'Pay advance'):''}${st==='Draft'?b("poSet('"+id+"','Sent')",'Mark as sent'):''}${st==='Sent'?b("poSet('"+id+"','Draft')",'Back to draft'):''}${poOpen(po)&&rc.length?b("poSet('"+id+"','Closed')",'Close (short supply)'):''}${poOpen(po)&&!rc.length?b("poSet('"+id+"','Cancelled')",'Cancel PO','red'):''}${st==='Closed'||st==='Cancelled'?b("poSet('"+id+"','Sent')",'Reopen'):''}<span class="sp"></span>${b("printDoc('"+id+"')",'Print')}${b("printDoc('"+id+"','thermal')",'80mm')}${b("dlPdf('"+id+"')",'PDF')}${b("waBill('"+id+"')",'WhatsApp','wa')}${b("docForm('po','"+id+"')",'Edit')}${b('closeM()','Close window')}</div>`,true)}
function poSuggest(){
  if(!db.parties.length){alert('Add a supplier first.');return}
  const low=db.items.filter(i=>num(i.minStock)>0&&stock(i.id)+poOnOrder(i.id)<=num(i.minStock));
  if(!low.length){alert('No item is at or below its minimum level (counting what is already on order).');return}
  docForm('po');D.lines=low.map(i=>({itemId:i.id,qty:Math.max(1,Math.ceil(num(i.minStock)*2-stock(i.id)-poOnOrder(i.id))),rate:i.rate||'',gst:i.gst}));
  D.note='Suggested from low stock: order up to twice the minimum level';drawDoc()}
function expPO(){const rows=[['PO no','Date','Supplier','Item','Ordered','Received','Pending','Rate','Expected','Status']];
  db.pos.slice().sort((a,b)=>a.date<b.date?-1:1).forEach(d=>{poLines(d).forEach(x=>{const it=byId(db.items,x.itemId)||{};rows.push([d.no,d.date,nm(db.parties,d.partyId),it.name,x.qty,x.recv,x.pend,x.rate.toFixed(2),d.delivery||'',poStatus(d)])})});csv('purchase-orders',rows)}
