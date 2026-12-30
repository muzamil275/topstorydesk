"use strict";
(() => {
  const c=window.PNW_CONFIG||{},q=s=>document.querySelector(s);
  const K={lang:'pnw_language',mode:'pnw_mode',token:'pnw_token',refresh:'pnw_refresh_token',email:'pnw_saved_email',remember:'pnw_remember_login'};
  localStorage.removeItem(K.lang);
  const routeLanguage=location.pathname==='/ur'||location.pathname==='/ur/'||location.pathname.startsWith('/ur/')?'ur':'en';
  const savedLanguage=routeLanguage;
  const savedMode=localStorage.getItem(K.mode)||'basic';
  const S={lang:savedLanguage==='ur'?'ur':'en',mode:savedMode==='premium'?'premium':'basic',token:localStorage.getItem(K.token)||'',refresh:localStorage.getItem(K.refresh)||'',user:null,sub:null,pendingPayment:false,accessReady:false};
  let preferredMode=S.mode;
  let initialPremiumSelectionResolved=false;
  window.addEventListener('storage',e=>{
    if(e.key===K.refresh)S.refresh=e.newValue||'';
    if(e.key===K.token){
      S.token=e.newValue||'';
      if(S.token)initialPremiumSelectionResolved=false;
      S.accessReady=!S.token;
      if(!S.token){
        S.refresh='';S.user=null;S.sub=null;S.pendingPayment=false;
        window.__PNW_PREMIUM_ACCESS={checked:true,active:false,owner:false};
        window.dispatchEvent(new CustomEvent('pnw:premium-access-ready'));
        q('#accountButton').textContent='Sign in';
        setMode('basic');
        render();
      }else refresh();
    }
  });
  const esc=v=>String(v??'').replace(/[&<>\"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[x]));
  async function refreshSession(){
    if(!S.refresh)return false;
    let response;
    try{
      response=await fetch(`${c.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers:{apikey:c.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:S.refresh}),signal:AbortSignal.timeout(15000)});
    }catch{
      const error=Error('Authentication service is temporarily unavailable. Your session has been kept.');error.status=503;throw error;
    }
    const data=await response.json().catch(()=>({}));
    if(!response.ok){
      if(response.status===400||response.status===401)return false;
      const error=Error('Authentication service is temporarily unavailable. Your session has been kept.');error.status=503;throw error;
    }
    if(!data.access_token){
      const error=Error('Authentication service returned an incomplete refresh response. Your session has been kept.');error.status=503;throw error;
    }
    S.token=data.access_token;S.refresh=data.refresh_token||S.refresh;
    localStorage.setItem(K.token,S.token);localStorage.setItem(K.refresh,S.refresh);
    return true;
  }
  async function api(path,opt={},retry=true){const h=new Headers(opt.headers||{});if(S.token)h.set('Authorization',`Bearer ${S.token}`);const r=await fetch(`${c.API_URL||'/api'}${path}`,{...opt,headers:h});if(r.status===401&&retry&&S.refresh&&await refreshSession())return api(path,opt,false);const d=await r.json().catch(()=>({}));if(!r.ok){const error=Error(d.error||'Request failed.');error.status=r.status;throw error}return d}
  function toast(t,kind=''){const e=q('#toast');e.textContent=t;e.className=`toast ${kind}`;e.classList.remove('hidden');clearTimeout(window.__t);window.__t=setTimeout(()=>e.classList.add('hidden'),4200)}
  function setMode(m){
    preferredMode=m==='premium'?'premium':'basic';
    const hasPremiumAccess=!!(S.user&&(S.user.isOwner||S.sub?.active));
    const activeMode=preferredMode==='premium'&&!hasPremiumAccess?'basic':preferredMode;
    S.mode=activeMode;
    localStorage.setItem(K.mode,activeMode);
    document.body.dataset.mode=activeMode;
    document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===activeMode));
    q('#basicMode').classList.toggle('hidden',activeMode!=='basic');
    q('#premiumMode').classList.toggle('hidden',activeMode!=='premium');
    q('.premium-strip')?.classList.toggle('hidden',activeMode!=='basic');
    render();
  }
  function requestReadingMode(mode){
    if(mode!=='premium')pendingModeRequest=null;
    if(mode==='premium'&&S.token&&!S.accessReady){
      pendingModeRequest='premium';
      if(accountRefreshInFlight)return;
      return refresh();
    }
    const hasPremiumAccess=!!(S.user&&(S.user.isOwner||S.sub?.active));
    if(mode==='premium'&&!hasPremiumAccess)return subscribe();
    return setMode(mode);
  }
  function setLang(){
    document.documentElement.lang=S.lang;
    document.documentElement.dir=S.lang==='ur'?'rtl':'ltr';
    q('#languageToggle').textContent=S.lang==='en'?'اردو':'English';
    localStorage.removeItem(K.lang);
    sessionStorage.setItem(K.lang,S.lang);
    const categoryMatch=location.pathname.match(/^\/(?:ur\/)?category\/([a-z-]+)\/?$/);
    const isHome=location.pathname==='/'||location.pathname==='/ur'||location.pathname==='/ur/';
    if(isHome||categoryMatch){
      const category=categoryMatch?.[1];
      const target=S.lang==='ur'?(category?'/ur/category/'+category:'/ur/'):(category?'/category/'+category:'/');
      if(location.pathname!==target)history.replaceState({language:S.lang},'',target+location.search+location.hash);
      const canonical=document.querySelector('link[rel="canonical"]');
      if(canonical)canonical.href='https://topstorydesk.tech'+target;
      const ogUrl=document.querySelector('meta[property="og:url"]');
      if(ogUrl)ogUrl.content='https://topstorydesk.tech'+target;
      const englishPath=category?'/category/'+category:'/';
      const urduPath=category?'/ur/category/'+category:'/ur/';
      const englishAlternate=document.querySelector('link[hreflang="en-PK"]');
      const urduAlternate=document.querySelector('link[hreflang="ur-PK"]');
      const defaultAlternate=document.querySelector('link[hreflang="x-default"]');
      if(englishAlternate)englishAlternate.href='https://topstorydesk.tech'+englishPath;
      if(urduAlternate)urduAlternate.href='https://topstorydesk.tech'+urduPath;
      if(defaultAlternate)defaultAlternate.href='https://topstorydesk.tech'+englishPath;
      const locale=document.querySelector('meta[property="og:locale"]');
      if(locale)locale.content=S.lang==='ur'?'ur_PK':'en_PK';
    }
    render();
  }
  function render(){const ok=!!(S.user&&(S.user.isOwner||S.sub?.active));q('#premiumState').textContent=ok?'Premium access is active.':'Premium mode is separate from Basic mode and requires active access.'}
  function passwordScore(v){return [v.length>=12,/[a-z]/.test(v),/[A-Z]/.test(v),/\d/.test(v),/[^\da-zA-Z]/.test(v)].filter(Boolean).length}
  const strongPassword=v=>passwordScore(v)===5;
  function passwordGuidance(form){const input=form?.querySelector('input[name="password"]'),box=form?.querySelector('.password-guidance');if(!input||!box)return;const bars=[...box.querySelectorAll('.password-meter i')],status=box.querySelector('.password-status');const update=()=>{const v=input.value,score=passwordScore(v);bars.forEach((b,i)=>b.classList.toggle('active',i<score));status.textContent=score===5?'Strong password. You are good to go.':`Use 12+ characters with uppercase, lowercase, a number, and a symbol. ${score}/5 checks passed.`;box.dataset.level=String(score)};input.addEventListener('input',update);update()}
  function passwordToggle(form){const input=form?.querySelector('input[name="password"]');if(!input||input.parentElement.querySelector('.password-toggle'))return;const wrap=document.createElement('div');wrap.className='password-wrap';input.parentNode.insertBefore(wrap,input);wrap.appendChild(input);const b=document.createElement('button');b.type='button';b.className='password-toggle';b.textContent='Show';b.setAttribute('aria-label','Show password');wrap.appendChild(b);b.onclick=()=>{const show=input.type==='password';input.type=show?'text':'password';b.textContent=show?'Hide':'Show';b.setAttribute('aria-label',`${show?'Hide':'Show'} password`)}}
  function closeModal(){const r=q('#modalRoot');r.classList.add('hidden');r.setAttribute('aria-hidden','true');r.innerHTML=''}
  function modal(html){const r=q('#modalRoot');r.innerHTML=`<div class="modal" role="dialog" aria-modal="true"><button class="close" aria-label="Close">×</button>${html}</div>`;r.classList.remove('hidden');r.setAttribute('aria-hidden','false');r.querySelector('.close').onclick=closeModal;const f=r.querySelector('form');passwordToggle(f);passwordGuidance(f)}
  function premiumPreview(){return '<div class="auth-premium-preview"><span class="auth-premium-kicker">PREMIUM PREVIEW</span><h3>See what Premium adds.</h3><div class="auth-premium-grid"><div><b>Deep brief</b><span>More context around each story.</span></div><div><b>Source context</b><span>Cleaner source details and links.</span></div><div><b>Priority layout</b><span>A richer, focused reading workspace.</span></div></div></div>'}
  function auth(signup=false){const saved=localStorage.getItem(K.email)||'',remember=localStorage.getItem(K.remember)!=='false';modal(`<h2>${signup?'Create your account':'Sign in'}</h2><form id="authForm">${signup?'<label>Name<input name="displayName" maxlength="60" required autocomplete="name"></label>':''}<label>Email<input name="email" type="email" value="${esc(saved)}" required autocomplete="email"></label><label>Password<input name="password" type="password" minlength="${signup?'12':'8'}" required autocomplete="${signup?'new-password':'current-password'}"></label>${signup?'<div class="password-guidance" aria-live="polite"><div class="password-meter" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><p class="password-status">Use 12+ characters with uppercase, lowercase, a number, and a symbol. 0/5 checks passed.</p><span>Choose a unique password you have not used elsewhere.</span></div>':'<label class="remember-row"><input name="remember" type="checkbox" '+(remember?'checked':'')+'> <span>Remember this device</span></label>'}<button class="primary" type="submit">${signup?'Create account':'Sign in'}</button></form>${signup?'':'<button class="footer-link" id="forgotPassword" type="button">Forgot password?</button>'}${!signup?premiumPreview():''}<button class="footer-link" id="authSwitch" type="button">${signup?'Already have an account? Sign in':'Need an account? Create one'}</button>`);q('#authSwitch').onclick=()=>auth(!signup);q('#forgotPassword')?.addEventListener('click',forgotPassword);q('#authForm').onsubmit=e=>login(e,signup)}
  function forgotPassword(){const saved=localStorage.getItem(K.email)||'';modal(`<h2>Reset your password</h2><p>Enter your account email and we’ll send a secure reset link.</p><form id="recoverForm"><label>Email<input name="email" type="email" value="${esc(saved)}" required autocomplete="email"></label><button class="primary" type="submit">Send reset link</button></form><button class="footer-link" type="button" data-auth-back>Back to sign in</button>`);q('#recoverForm').onsubmit=requestPasswordReset;q('[data-auth-back]').onclick=()=>auth(false)}
  async function requestPasswordReset(e){e.preventDefault();const f=new FormData(e.currentTarget),email=String(f.get('email')).trim();try{const redirectTo=location.origin+'/';const r=await fetch(`${c.SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`,{method:'POST',headers:{apikey:c.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({email})}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.msg||d.error_description||d.message||'Unable to send reset link.');localStorage.setItem(K.email,email);closeModal();toast('Reset link sent. Check your email to continue.','success')}catch(x){toast(x.message,'error')}}
  function resetPassword(accessToken){modal(`<h2>Choose a new password</h2><p>Set a strong password for your account.</p><form id="resetForm"><label>New password<input name="password" type="password" minlength="12" required autocomplete="new-password"></label><div class="password-guidance" aria-live="polite"><div class="password-meter" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><p class="password-status">Use 12+ characters with uppercase, lowercase, a number, and a symbol. 0/5 checks passed.</p><span>Choose a unique password you have not used elsewhere.</span></div><button class="primary" type="submit">Update password</button></form>`);q('#resetForm').onsubmit=e=>saveNewPassword(e,accessToken)}
  async function saveNewPassword(e,accessToken){e.preventDefault();const f=new FormData(e.currentTarget),password=String(f.get('password'));if(!strongPassword(password))return toast('Choose a stronger password: 12+ characters, uppercase, lowercase, number, and symbol.','error');try{const r=await fetch(`${c.SUPABASE_URL}/auth/v1/user`,{method:'PUT',headers:{apikey:c.SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${accessToken}`,'Content-Type':'application/json'},body:JSON.stringify({password})}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.msg||d.error_description||d.message||'Unable to update password.');try{fetch(`${c.SUPABASE_URL}/auth/v1/logout`,{method:'POST',headers:{apikey:c.SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${accessToken}`},keepalive:true}).catch(()=>{})}catch{}localStorage.removeItem(K.token);localStorage.removeItem(K.refresh);localStorage.removeItem('pnw_session_started_at');S.token='';S.refresh='';S.user=null;S.sub=null;S.pendingPayment=false;S.accessReady=true;window.__PNW_PREMIUM_ACCESS={checked:true,active:false,owner:false};window.dispatchEvent(new CustomEvent('pnw:premium-access-ready'));setMode('basic');history.replaceState(null,document.title,location.pathname+location.search);closeModal();toast('Password updated successfully. Please sign in again.','success');auth(false)}catch(x){toast(x.message,'error')}}
  async function logout(){const token=S.token;try{if(token)fetch(`${c.SUPABASE_URL}/auth/v1/logout`,{method:'POST',headers:{apikey:c.SUPABASE_PUBLISHABLE_KEY,Authorization:`Bearer ${token}`},keepalive:true}).catch(()=>{})}catch{}localStorage.removeItem(K.token);localStorage.removeItem(K.refresh);localStorage.removeItem('pnw_session_started_at');S.token='';S.refresh='';S.user=null;S.sub=null;S.pendingPayment=false;initialPremiumSelectionResolved=false;window.__PNW_PREMIUM_ACCESS={checked:true,active:false,owner:false};window.dispatchEvent(new CustomEvent('pnw:premium-access-ready'));q('#accountButton').textContent='Sign in';closeModal();setMode('basic');toast('You have been logged out.','success')}
  function account(){const label=S.user?.isOwner?'Owner / Premium':S.sub?.active?'Premium account':'My account';modal(`<span class="auth-premium-kicker">ACCOUNT</span><h2>${esc(label)}</h2><p class="account-email">${esc(S.user?.email||localStorage.getItem(K.email)||'Signed in account')}</p><div class="account-actions"><button class="secondary" type="button" data-account-premium>Open Premium</button><button class="primary" type="button" data-account-logout>Log out</button></div>`);q('[data-account-premium]').onclick=()=>{closeModal();requestReadingMode('premium')};q('[data-account-logout]').onclick=logout}
  async function login(e,signup){e.preventDefault();const f=new FormData(e.currentTarget),email=String(f.get('email')).trim(),password=String(f.get('password')),remember=signup||f.get('remember')==='on';if(signup&&!strongPassword(password))return toast('Choose a stronger password: 12+ characters, uppercase, lowercase, number, and symbol.','error');remember?localStorage.setItem(K.email,email):localStorage.removeItem(K.email);localStorage.setItem(K.remember,String(remember));const body=signup?{email,password,data:{display_name:String(f.get('displayName')).trim()}}:{email,password};try{const r=await fetch(`${c.SUPABASE_URL}${signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password'}`,{method:'POST',headers:{apikey:c.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify(body)}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.msg||d.error_description||'Authentication failed.');if(!d.access_token){closeModal();return toast('Check your email to confirm the account, then sign in.','success')}S.token=d.access_token;S.refresh=d.refresh_token||'';S.accessReady=false;initialPremiumSelectionResolved=false;localStorage.setItem(K.token,S.token);if(S.refresh)localStorage.setItem(K.refresh,S.refresh);localStorage.setItem('pnw_session_started_at',String(Date.now()));window.dispatchEvent(new Event('pnw:session-established'));closeModal();await refresh();toast('Signed in successfully.','success')}catch(x){toast(x.message,'error')}}
  function subscribe(){if(S.user?.isOwner||S.sub?.active)return setMode('premium');if(!S.token)return auth(true);if(S.pendingPayment||S.sub?.status==='pending')return toast('Your payment is awaiting owner verification.','success');modal(`<h2>Premium mode</h2><p>Introductory offer: 2 months for the price of 1; later payments unlock one month.</p><div class="payment-method"><b>Easypaisa</b>${esc(c.PAYMENT_EASYPAISA||'See owner payment instructions')}</div><div class="payment-method"><b>UBL Bank</b>${esc(c.PAYMENT_UBL||'See owner payment instructions')}</div><form id="paymentForm"><label>Method<select name="method"><option value="easypaisa">Easypaisa</option><option value="ubl">UBL Bank</option></select></label><label>Transaction ID<input name="transactionId" minlength="6" maxlength="80" required autocomplete="off"></label><label>Proof<input name="proof" type="file" accept="image/jpeg,image/png,application/pdf" required></label><button class="primary">Submit for verification</button></form>`);q('#paymentForm').onsubmit=submitPayment}
  async function submitPayment(e){e.preventDefault();const f=new FormData(e.currentTarget),file=f.get('proof');if(!(file instanceof File)||file.size>5242880)return toast('Proof must be JPG, PNG or PDF under 5 MB.','error');try{const d=await api('/payments',{method:'POST',body:f});closeModal();toast(d.message,'success');refresh()}catch(x){toast(x.message,'error')}}
  let accountRefreshInFlight = false;
  let accountRefreshQueued = false;
  let pendingModeRequest = null;
  function flushPendingModeRequest(){
    if(!pendingModeRequest||!S.accessReady)return;
    const requestedMode=pendingModeRequest;
    pendingModeRequest=null;
    if(!S.token)return;
    if(requestedMode==='premium'){
      const hasPremiumAccess=!!(S.user&&(S.user.isOwner||S.sub?.active));
      if(hasPremiumAccess)setMode('premium');
      else subscribe();
    }
  }
  async function refresh(){
    if(accountRefreshInFlight){accountRefreshQueued=true;return;}
    accountRefreshInFlight=true;
    try{
      if(!S.token){
        S.user=null;S.sub=null;S.pendingPayment=false;S.accessReady=true;
        window.__PNW_PREMIUM_ACCESS={checked:true,active:false,owner:false};
        window.dispatchEvent(new CustomEvent('pnw:premium-access-ready'));
        q('#accountButton').textContent='Sign in';
        setMode(preferredMode);
        render();
        return;
      }
      const requestedToken=S.token;
      try{
        const d=await api('/me',{signal:AbortSignal.timeout(15000)});
        if(requestedToken!==S.token)return;
        S.user=d.user;S.sub=d.subscription;S.pendingPayment=Boolean(d.pendingPayment);S.accessReady=true;
        const hasActivePremium=Boolean(S.user?.isOwner||S.sub?.active);
        if(!initialPremiumSelectionResolved){
          if(hasActivePremium)preferredMode='premium';
          else if(preferredMode==='premium')preferredMode='basic';
          initialPremiumSelectionResolved=true;
        }
        q('#accountButton').textContent=d.user.isOwner?'Owner / Premium':d.subscription?.active?'Premium account':'My account';
        window.__PNW_PREMIUM_ACCESS={checked:true,active:Boolean(d.user?.isOwner||d.subscription?.active),owner:Boolean(d.user?.isOwner)};
        window.dispatchEvent(new CustomEvent('pnw:premium-access-ready'));
        setMode(preferredMode);
        render();
      }catch(error){
        if(requestedToken!==S.token)return;
        if(error?.status===401){
          localStorage.removeItem(K.token);localStorage.removeItem(K.refresh);localStorage.removeItem('pnw_session_started_at');
          S.token='';S.refresh='';S.user=null;S.sub=null;S.pendingPayment=false;S.accessReady=true;
          window.__PNW_PREMIUM_ACCESS={checked:true,active:false,owner:false};
          window.dispatchEvent(new CustomEvent('pnw:premium-access-ready'));
          q('#accountButton').textContent='Sign in';setMode('basic');
        }else{
          q('#accountButton').textContent='Account temporarily unavailable';
          toast('Account details could not be refreshed. Your sign-in has been kept.','error');
        }
      }
    }finally{
      accountRefreshInFlight=false;
      if(accountRefreshQueued){
        accountRefreshQueued=false;
        return refresh();
      }
      flushPendingModeRequest();
    }
  }
  function support(){
    const phone=String(c.OWNER_PHONE||'').replace(/[^\d]/g,'');
    const email=String(c.SUPPORT_EMAIL||'contact@topstorydesk.tech');
    const whatsappCard=phone
      ? `<div class="payment-method support-card"><b>WhatsApp</b><a class="support-action" href="https://wa.me/${esc(phone)}?text=${encodeURIComponent('Hello, I need help with TopStoryDesk.')}" target="_blank" rel="noopener noreferrer">Open WhatsApp</a><small>${esc(c.OWNER_PHONE||'')}</small></div>`
      : '';
    modal(`<span class="support-kicker">SUPPORT</span><h2>How can we help?</h2><p>Contact support directly for account, payment, access, or feedback questions.</p>${whatsappCard}<div class="payment-method support-card"><b>Email</b><a class="support-action" href="mailto:${esc(email)}?subject=TopStoryDesk%20Support">Email support</a><small>${esc(email)}</small></div><button class="secondary" type="button" data-action="copy-support">Copy email address</button><p><a href="/contact.html">Contact form - news tips and corrections</a></p>`);
    q('[data-action="copy-support"]').onclick=async()=>{
      try{
        await navigator.clipboard.writeText(email);
        toast('Support email copied.','success');
      }catch{
        toast(email);
      }
    };
  }
  function install(){if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})}
  window.addEventListener('online',()=>{if(S.token)refresh()});
  document.addEventListener('click',e=>{const target=e.target instanceof Element?e.target:null;if(!target)return;if(target.closest('[data-action="open-support"], #premium-anchor .primary:not(#heroCta)'))return;const m=target.closest('[data-mode]');if(m)return requestReadingMode(m.dataset.mode);const a=target.closest('[data-action]')?.dataset.action;if(a==='subscribe')return subscribe();if(a==='open-support')return support();if(a==='copy-support')return});
  function handleRecovery(){const p=new URLSearchParams(location.hash.replace(/^#/,'')||'');if(p.get('type')!=='recovery'||!p.get('access_token'))return false;resetPassword(p.get('access_token'));return true}
  q('#languageToggle').onclick=()=>{S.lang=S.lang==='en'?'ur':'en';setLang();document.dispatchEvent(new Event('pnw:language-changed'))};q('#accountButton').onclick=()=>S.token?account():auth(false);q('#year').textContent=new Date().getFullYear();install();setLang();setMode(S.mode);if(!handleRecovery())refresh();
})();
