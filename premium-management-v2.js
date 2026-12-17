(() => {
  'use strict';
  const q = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>\"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[x]));
  const token = () => localStorage.getItem('pnw_token') || '';
  const api = async (url, options = {}) => {
    const headers = new Headers(options.headers || {});
    if (token()) headers.set('Authorization', `Bearer ${token()}`);
    const r = await fetch(url, {...options, headers, cache:'no-store'});
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || 'Request failed.'); e.status = r.status; throw e; }
    return d;
  };
  const toast = (text, kind='success') => { const t=q('#toast'); if(!t)return; t.textContent=text; t.className=`toast ${kind}`; t.classList.remove('hidden'); clearTimeout(window.__pnwPMToast); window.__pnwPMToast=setTimeout(()=>t.classList.add('hidden'),4200); };
  const releaseObjectUrls = root => root?.querySelectorAll('[data-object-url]').forEach(element => {
    const url = element.dataset.objectUrl;
    if (url) URL.revokeObjectURL(url);
    delete element.dataset.objectUrl;
  });
  const close = () => { const r=q('#modalRoot'); if(!r)return; releaseObjectUrls(r); r.classList.add('hidden'); r.setAttribute('aria-hidden','true'); r.innerHTML=''; };
  const open = html => { const r=q('#modalRoot'); if(!r)return; releaseObjectUrls(r); r.innerHTML=`<div class="modal workspace-overlay premium-management-modal" role="dialog" aria-modal="true">${html}</div>`; r.classList.remove('hidden'); r.setAttribute('aria-hidden','false'); r.querySelector('.close')?.addEventListener('click',close); };
  const fmt = d => d ? new Date(d).toLocaleDateString(document.documentElement.lang==='ur'?'ur-PK':'en-PK',{dateStyle:'medium'}) : 'No expiry';
  const daysLeft = d => d ? Math.max(0,Math.ceil((new Date(d).getTime()-Date.now())/86400000)) : null;
  function installStyle(){if(q('#pnw-premium-management-v2-style'))return;const s=document.createElement('style');s.id='pnw-premium-management-v2-style';s.textContent=`#modalRoot .premium-management-modal{max-width:min(780px,calc(100vw - 28px));max-height:calc(100dvh - 28px);overflow:auto}.premium-management-modal .pm-summary{display:grid;gap:5px;padding:15px 16px;border:1px solid var(--premium-line,#26303d);border-radius:12px;background:var(--premium-surface,#0b1018);margin:14px 0}.premium-management-modal .pm-summary strong{text-transform:capitalize}.premium-management-modal .pm-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}.premium-management-modal .pm-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:16px 0}.premium-management-modal .pm-stats span{display:grid;gap:2px;padding:10px;border:1px solid var(--premium-line,#26303d);border-radius:10px;text-align:center}.premium-management-modal .pm-toolbar{display:flex;gap:8px;justify-content:flex-end;margin-bottom:8px}.premium-management-modal .pm-list{display:grid;gap:9px;max-height:52vh;overflow:auto}.premium-management-modal .pm-customer{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px;border:1px solid var(--premium-line,#26303d);border-radius:12px;background:var(--premium-surface,#0b1018)}.premium-management-modal .pm-customer-main{display:grid;gap:4px;min-width:0}.premium-management-modal .pm-customer-main span,.premium-management-modal .pm-customer-main small{font-size:.84rem;color:var(--premium-muted,#9aa4b2);overflow-wrap:anywhere}.premium-management-modal .pm-customer-actions{display:flex;gap:7px;flex-wrap:wrap;justify-content:flex-end}.premium-management-modal .pm-history{display:grid;gap:7px;margin-top:14px}.premium-management-modal .pm-history .payment-method{display:grid;gap:3px}.premium-management-modal .pm-history small{opacity:.72}.premium-management-modal .pm-payment{margin-top:18px;padding-top:18px;border-top:1px solid var(--premium-line,#26303d)}.premium-management-modal .pm-payment h3{margin:4px 0 8px}.premium-management-modal .pm-payment form{margin-top:12px}.premium-management-modal .pm-actions button,.premium-management-modal .pm-customer-actions button{white-space:nowrap}.premium-management-modal .pm-payment-queue{display:grid;gap:10px;margin:18px 0}.premium-management-modal .pm-payment-review{display:grid;gap:9px;padding:12px;border:1px solid var(--premium-line,#26303d);border-radius:12px;background:var(--premium-surface,#0b1018)}.premium-management-modal .pm-payment-review-main{display:grid;gap:4px;overflow-wrap:anywhere}.premium-management-modal .pm-payment-review-main small{opacity:.75}.premium-management-modal .pm-payment-review-actions{display:flex;gap:8px;flex-wrap:wrap}.premium-management-modal .pm-proof-preview img{display:block;max-width:100%;max-height:380px;object-fit:contain}.premium-management-modal .pm-proof-preview iframe{display:block;width:100%;height:420px;border:0;background:#fff;border-radius:8px}.premium-management-modal .pm-proof-preview:empty{display:none}@media(max-width:600px){.premium-management-modal .pm-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.premium-management-modal .pm-customer{align-items:flex-start;flex-direction:column}.premium-management-modal .pm-customer-actions{width:100%;justify-content:flex-start}}`;document.head.appendChild(s)}
  function paymentMarkup(){
const c=window.PNW_CONFIG||{};
return `<section class="pm-payment"><span class="auth-premium-kicker">PAYMENT</span><h3>Submit Premium payment</h3><p>Send Rs ${esc(c.PREMIUM_PRICE||500)} using one of the listed methods, then submit the transaction ID and proof for owner verification.</p><div class="payment-method"><b>Easypaisa</b><span>${esc(c.PAYMENT_EASYPAISA||'See owner payment instructions')}</span></div><div class="payment-method"><b>UBL Bank</b><span>${esc(c.PAYMENT_UBL||'See owner payment instructions')}</span></div><form id="pmPaymentForm" enctype="multipart/form-data"><label>Method<select name="method" required><option value="easypaisa">Easypaisa</option><option value="ubl">UBL Bank</option></select></label><label>Transaction ID<input name="transactionId" minlength="6" maxlength="80" required autocomplete="off"></label><label>Proof<input name="proof" type="file" accept="image/jpeg,image/png,application/pdf" required></label><button class="primary" id="pmPaymentSubmit" type="submit">Submit for verification</button></form></section>`;
}
async function submitPayment(e){
e.preventDefault();
const form=e.currentTarget,b=q('#pmPaymentSubmit'),f=new FormData(form),file=f.get('proof');
if(!(file instanceof File)||file.size>5*1024*1024){toast('Proof must be a JPG, PNG or PDF under 5 MB.','error');return;}
if(b){b.disabled=true;b.textContent='Submitting…';}
try{
 const d=await api('/payments',{method:'POST',body:f});
 close();
 toast(d.message||'Payment proof submitted. Premium will be activated after owner verification.','success');
 setTimeout(()=>window.PNW_PREMIUM_MANAGE?.(),350);
}catch(e){
 if(b){b.disabled=false;b.textContent='Submit for verification';}
 toast(e.message||'Could not submit the payment.','error');
}}
function confirmCancelUser(accessEnds){open(`<button class="close" type="button" aria-label="Close">×</button><span class="auth-premium-kicker">PREMIUM</span><h2>Cancel Premium</h2><p>Do you want to cancel your Premium subscription?</p><p class="muted">Your current access remains available until ${esc(fmt(accessEnds))}.</p><div class="pm-actions"><button class="secondary" type="button" id="pmUserNo">No</button><button class="primary" type="button" id="pmUserYes">Yes, cancel</button></div>`);q('#pmUserNo').onclick=close;q('#pmUserYes').onclick=async()=>{const b=q('#pmUserYes');b.disabled=true;b.textContent='Cancelling…';try{await api('/subscription',{method:'POST'});close();toast('Premium cancelled. Access remains available until your current expiry date.');setTimeout(()=>location.reload(),450)}catch(e){b.disabled=false;b.textContent='Yes, cancel';toast(e.message||'Could not cancel Premium.','error')}}}
  async function openUserManager(data){
const s=data?.subscription;
const status=s?.status==='cancelled'?'Cancellation scheduled':s?.status==='provisional'?'Awaiting payment verification':s?.active?'Active':'Not active';
const payments=Array.isArray(data?.payments)?data.payments:[];
const pendingPayment=payments.some(p=>p.status==='pending');
const rows=payments.length?payments.map(p=>`<div class="payment-method"><b>${esc(String(p.method||'').toUpperCase())}</b><span>${esc(p.status)} · ${esc(p.transaction_id)} · Rs ${esc(p.amount)}</span><small>${esc(fmt(p.created_at))}</small></div>`).join(''):'<p class="muted">No payment history available yet.</p>';
const active=Boolean(s?.active);
const effectiveStatus=pendingPayment&&!active?'Awaiting verification':status;
open(`<button class="close" type="button" aria-label="Close">×</button><span class="auth-premium-kicker">PREMIUM</span><h2>Manage Premium</h2><div class="pm-summary"><strong>${esc(effectiveStatus)}</strong><span>${s?.access_ends_at?`Access until ${esc(fmt(s.access_ends_at))} · ${daysLeft(s.access_ends_at)} day(s) left`:pendingPayment?'Your payment proof is waiting for owner verification.':active?'Premium access is active.':'Premium access is not active.'}</span></div>${s?.status==='cancelled'?'<p>Your Premium is cancelled and will not renew. Access stays available until the current expiry date.</p>':pendingPayment&&!active?'<p>Your payment has been submitted successfully. Please wait for the owner to verify the payment proof.</p>':active?'<p>Manage your access below. Cancelling prevents continued Premium access after the current period.</p>':'<p>Your Premium subscription is not currently active. Submit your payment below for owner verification.</p>'}<div class="pm-actions">${active&&s?.status!=='cancelled'?'<button class="primary" type="button" id="pmUserCancel">Cancel Premium</button>':''}<button class="secondary" type="button" id="pmUserHistory">Payment history</button></div><div id="pmUserPayments" class="pm-history hidden">${rows}</div>${!active&&!pendingPayment?paymentMarkup():''}`);
q('#pmUserHistory')?.addEventListener('click',()=>q('#pmUserPayments')?.classList.toggle('hidden'));
q('#pmUserCancel')?.addEventListener('click',()=>confirmCancelUser(s?.access_ends_at));
q('#pmPaymentForm')?.addEventListener('submit',submitPayment);
}
function confirmOwnerAction(action,id){const cancel=action==='cancel';open(`<button class="close" type="button" aria-label="Close">×</button><span class="auth-premium-kicker">OWNER</span><h2>${cancel?'Cancel Premium':'Extend Premium'}</h2><p>${cancel?'Do you want to cancel Premium for this user?':'Add one month of Premium access for this user?'}</p><div class="pm-actions"><button class="secondary" type="button" id="pmOwnerNo">No</button><button class="primary" type="button" id="pmOwnerYes">${cancel?'Yes, cancel':'Yes, extend'}</button></div>`);q('#pmOwnerNo').onclick=close;q('#pmOwnerYes').onclick=async()=>{const b=q('#pmOwnerYes');b.disabled=true;b.textContent=cancel?'Cancelling…':'Extending…';try{const d=await api(`/admin/subscriptions?id=${encodeURIComponent(id)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})});close();toast(cancel?'Premium cancelled for the user.':`Premium extended until ${fmt(d.subscription?.access_ends_at)}.`);setTimeout(openOwnerManager,350)}catch(e){b.disabled=false;b.textContent=cancel?'Yes, cancel':'Yes, extend';toast(e.message||'Action failed.','error')}}}
  async function previewPaymentProof(id, card) {
    const preview = card.querySelector('[data-proof-preview]');
    const button = card.querySelector('[data-pm-proof]');
    if (!preview || !button) return;
    button.disabled = true;
    button.textContent = 'Loading proof…';
    if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
    delete preview.dataset.objectUrl;
    preview.textContent = '';
    try {
      const response = await fetch('/api/admin/payment?id=' + encodeURIComponent(id), {
        headers: { Authorization: 'Bearer ' + token() },
        cache: 'no-store'
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Payment proof could not be opened.');
      }
      const blob = await response.blob();
      const contentType = String(response.headers.get('content-type') || blob.type || '').toLowerCase();
      if (!['image/jpeg', 'image/png', 'application/pdf'].includes(contentType)) {
        throw new Error('This payment proof has an unsupported file type.');
      }
      const objectUrl = URL.createObjectURL(blob);
      preview.dataset.objectUrl = objectUrl;
      preview.innerHTML = contentType === 'application/pdf'
        ? '<iframe title="Payment proof PDF" src="' + objectUrl + '"></iframe>'
        : '<img src="' + objectUrl + '" alt="Uploaded payment proof">';
      button.textContent = 'Refresh proof';
    } catch (error) {
      preview.textContent = error.message || 'Payment proof could not be opened.';
      button.textContent = 'Retry proof';
    } finally {
      button.disabled = false;
    }
  }

  async function reviewPayment(id, action, card) {
    const buttons = [...card.querySelectorAll('button')];
    const status = card.querySelector('[data-payment-status]');
    buttons.forEach(button => { button.disabled = true; });
    if (status) status.textContent = action === 'approve' ? 'Approving payment…' : 'Rejecting payment…';
    try {
      await api('/admin/payment?id=' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      });
      toast(action === 'approve'
        ? 'Payment approved and Premium access activated.'
        : 'Payment rejected.', 'success');
      try {
        await openOwnerManager();
      } catch {
        toast('The payment review was saved, but the owner queue could not refresh. Use Refresh to reload it.', 'error');
      }
    } catch (error) {
      if (status) status.textContent = error.message || 'Payment review failed. Please retry.';
      buttons.forEach(button => { button.disabled = false; });
      toast(error.message || 'Payment review failed.', 'error');
    }
  }

  async function openOwnerManager(initialData) {
    const data = initialData || await api('/admin/subscriptions');
    const counts = data.counts || {};
    const customers = Array.isArray(data.customers)
      ? data.customers.filter(s => ['active','provisional','cancelled'].includes(s.status))
      : [];
    let paymentData = { payments: [] };
    let paymentError = '';
    try {
      paymentData = await api('/admin/payments');
    } catch (error) {
      paymentError = error.message || 'Pending payment queue is temporarily unavailable.';
    }
    const pendingPayments = Array.isArray(paymentData.payments) ? paymentData.payments : [];
    const rows = customers.length
      ? customers.map(s => `<article class="pm-customer" data-id="${esc(s.id)}"><div class="pm-customer-main"><strong>${esc(s.display_name||'Premium user')}</strong><span>${esc(s.status)}${s.access_ends_at?` · until ${esc(fmt(s.access_ends_at))}`:''}</span></div><div class="pm-customer-actions">${['active','provisional'].includes(s.status)?'<button class="secondary" type="button" data-pm-owner-cancel>Cancel</button>':''}${s.access_ends_at?'<button class="primary" type="button" data-pm-owner-extend>+1 month</button>':''}</div></article>`).join('')
      : '<p class="muted">No Premium customers found.</p>';
    const paymentRows = pendingPayments.length
      ? pendingPayments.map(payment => `<article class="pm-payment-review" data-payment-id="${esc(payment.id)}">
          <div class="pm-payment-review-main">
            <strong>${esc(String(payment.method || '').toUpperCase())} · Rs ${esc(payment.amount)}</strong>
            <span>Transaction ID: ${esc(payment.transaction_id)}</span>
            <small>User: ${esc(String(payment.user_id || '').slice(0, 8))} · Submitted: ${esc(fmt(payment.created_at))}</small>
          </div>
          <div class="pm-payment-review-actions">
            <button class="secondary" type="button" data-pm-proof>View proof</button>
            <button class="primary" type="button" data-pm-approve>Approve</button>
            <button class="secondary" type="button" data-pm-reject>Reject</button>
          </div>
          <div class="pm-proof-preview" data-proof-preview></div>
          <p role="status" data-payment-status></p>
        </article>`).join('')
      : '<p class="muted">No pending payments require review.</p>';
    open(`<button class="close" type="button" aria-label="Close">×</button><span class="auth-premium-kicker">OWNER AREA</span><h2>Premium Management</h2>
      <div class="pm-stats"><span><b>${esc(counts.active||0)}</b>Active</span><span><b>${esc(counts.provisional||0)}</b>Provisional</span><span><b>${esc(counts.cancelled||0)}</b>Cancelled</span><span><b>${esc(counts.total||0)}</b>Total</span></div>
      <div class="pm-toolbar"><button class="secondary" type="button" id="pmOwnerRefresh">Refresh</button></div>
      <section class="pm-payment-queue" aria-labelledby="pmPaymentQueueHeading"><h3 id="pmPaymentQueueHeading">Pending payment reviews (${pendingPayments.length})</h3>${paymentError ? '<p role="alert">'+esc(paymentError)+'</p>' : ''}${paymentRows}</section>
      <h3>Premium customers</h3><div class="pm-list">${rows}</div>`);
    q('#pmOwnerRefresh').onclick = () => openOwnerManager();
    q('.pm-list')?.querySelectorAll('[data-pm-owner-cancel]').forEach(button => {
      button.onclick = () => confirmOwnerAction('cancel', button.closest('[data-id]')?.dataset.id);
    });
    q('.pm-list')?.querySelectorAll('[data-pm-owner-extend]').forEach(button => {
      button.onclick = () => confirmOwnerAction('extend', button.closest('[data-id]')?.dataset.id);
    });
    q('.pm-payment-queue')?.querySelectorAll('[data-payment-id]').forEach(card => {
      const id = card.dataset.paymentId;
      card.querySelector('[data-pm-proof]')?.addEventListener('click', () => previewPaymentProof(id, card));
      card.querySelector('[data-pm-approve]')?.addEventListener('click', () => reviewPayment(id, 'approve', card));
      card.querySelector('[data-pm-reject]')?.addEventListener('click', () => reviewPayment(id, 'reject', card));
    });
  }
  async function manage(){installStyle();try{let ownerData=null;try{ownerData=await api('/admin/subscriptions')}catch(e){if(![401,403].includes(e.status))throw e}if(ownerData)return openOwnerManager(ownerData);const user=await api('/subscription');return openUserManager(user)}catch(e){toast(e.message||'Could not open Premium management.','error')}}
  window.PNW_PREMIUM_MANAGE=manage;
})();
