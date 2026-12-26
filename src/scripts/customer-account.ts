const API = 'https://asfiyae-admin-api.m14m1389kh.workers.dev';
const panel = document.querySelector<HTMLDialogElement>('#customerAccount');
if (panel) {
  const fa = panel.dataset.lang === 'fa';
  const $ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = panel) => root.querySelector<T>(selector)!;
  const auth = $('[data-account-auth]'), home = $('[data-account-home]');
  const authForm = $('[data-auth-form]') as HTMLFormElement;
  const status = $('[data-auth-status]');
  let mode: 'login' | 'register' = 'login';
  let user: {id:string;email:string;displayName:string;phone?:string}|null = null;
  let activeThread = '';
  let activeThreadStatus = 'open';
  let supportFilter: 'open' | 'closed' = 'open';
  let sessionToken = '';
  try { sessionToken = sessionStorage.getItem('asfiyae-customer-session') || ''; } catch {}
  const t = (faText:string,enText:string) => fa ? faText : enText;
  const fmtDate = (value:string) => { try { return new Date(value).toLocaleDateString(fa?'fa-IR':'en-US'); } catch { return value; } };
  async function request(path:string, options:RequestInit = {}) {
    const response = await fetch(API + path, { ...options, credentials:'omit', cache:'no-store', headers:{ ...(options.body ? {'content-type':'application/json'} : {}), ...(sessionToken ? { authorization:'Bearer '+sessionToken } : {}), ...(options.headers||{}) } });
    const payload = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(payload.error || 'request_failed');
    return payload;
  }
  function showStatus(message:string, error=false) { status.textContent=message; status.dataset.state=error?'error':'success'; }
  function setMode(next:'login'|'register') {
    mode=next;
    $('[data-register-only]').toggleAttribute('hidden',mode!=='register');
    $('[data-auth-submit]').textContent=t(mode==='register'?'ساخت حساب':'ورود',mode==='register'?'Create account':'Sign in');
    $('[data-auth-switch]').textContent=t(mode==='register'?'حساب دارید؟ وارد شوید':'حساب ندارید؟ ثبت‌نام کنید',mode==='register'?'Already registered? Sign in':'New here? Create an account');
    $('[data-password-hint]').textContent=t('حداقل ۱۲ نویسه؛ رمز را در اختیار دیگران قرار ندهید.','At least 12 characters. Keep your password private.');
    $('[data-auth-lead]').textContent=t(mode==='register'?'برای ساخت حساب، نام، ایمیل و رمز عبور خود را وارد کنید.':'برای دسترسی به سفارش‌ها و پشتیبانی وارد شوید یا حساب بسازید.',mode==='register'?'Create an account with your name, email and password.':'Sign in or create an account to access orders and support.');
    (authForm.elements.namedItem('displayName') as HTMLInputElement).required=mode==='register';
    (authForm.elements.namedItem('password') as HTMLInputElement).autocomplete=mode==='register'?'new-password':'current-password';
    showStatus('');
  }
  function setLoggedIn(value:boolean) { auth.hidden=value; home.hidden=!value; }
  function node(tag:string, cls:string, text:string) { const el=document.createElement(tag); if(cls) el.className=cls; el.textContent=text; return el; }
  function empty(target:HTMLElement, text:string) { target.replaceChildren(node('p','account-empty',text)); }
  async function loadOverview() {
    if (!user) return;
    const [orders,favorites,threads] = await Promise.all([
      request('/api/customer/orders'), request('/api/customer/favorites'), request('/api/customer/support')
    ]);
    $('[data-stat-orders]').textContent=String(orders.orders.length);
    $('[data-stat-favorites]').textContent=String(favorites.favorites.length);
    const unread=threads.threads.reduce((total:any,item:any)=>total+Number(item.unread_count||0),0);
    $('[data-stat-unread]').textContent=String(unread);
    $('[data-order-count]').textContent=String(orders.orders.length);
    $('[data-support-count]').textContent=String(unread||threads.threads.length);
    await renderOrders(orders.orders);
    await renderFavorites(favorites.favorites);
    await renderThreads(threads.threads);
  }
  async function renderOrders(items:any[]) {
    const target=$('[data-orders-list]');
    target.replaceChildren();
    if (!items.length) return empty(target,t('هنوز سفارشی به حساب شما متصل نشده است.','No orders are linked to your account yet.'));
    const labels:any={new:t('ثبت‌شده','Received'),reviewing:t('در حال بررسی','Reviewing'),contact_needed:t('نیازمند ارتباط','Contact needed'),accepted:t('پذیرفته‌شده','Accepted'),completed:t('تکمیل‌شده','Completed'),rejected:t('ردشده','Declined')};
    for(const item of items){const card=node('article','account-item','');card.append(node('strong','',t('سفارش ','Order ')+item.id.slice(0,8).toUpperCase()),node('small','',labels[item.status]||item.status),node('small','',t('تاریخ ثبت: ','Created: ')+fmtDate(item.created_at)),node('small','',t('موعد تحویل: ','Due: ')+item.deadline));target.append(card);}
  }
  async function renderFavorites(ids:string[]) {
    const target=$('[data-favorites-list]');target.replaceChildren();
    const index:Record<string,string>={};
    if(!ids.length) return empty(target,t('هنوز اثری ذخیره نکرده‌اید.','You have not saved any work yet.'));
    for(const id of ids){const card=node('article','account-item','');card.append(node('strong','',index[id]||id));const link=node('a','','');link.setAttribute('href',(fa?'/q7n4-vx29-kp/fa/works/':'/q7n4-vx29-kp/en/works/')+encodeURIComponent(id)+'/');link.textContent=t('مشاهده اثر','View work');card.append(link);target.append(card);}
  }
  async function renderThreads(items:any[]) {
    const target=$('[data-threads-list]');target.replaceChildren();
    const visible=items.filter((item:any)=>supportFilter==='closed'?item.status==='closed':item.status!=='closed');
    if(!visible.length) return empty(target,supportFilter==='closed'?t('تیکت بسته‌ای ندارید.','No closed tickets.'):t('تیکت بازی ندارید؛ برای شروع تیکت جدید بسازید.','No open tickets. Create a new ticket to get started.'));
    for(const item of visible){
      const card=node('article','account-item','');
      const state=item.status==='closed'?t('بسته','Closed'):item.status==='waiting'?t('در انتظار پاسخ شما','Waiting for you'):t('باز','Open');
      card.append(node('strong','',item.subject),node('small','',state+' · '+t('آخرین فعالیت: ','Last activity: ')+fmtDate(item.last_message_at)));
      const open=node('button','btn btn-ghost account-compact-btn',t('باز کردن گفتگو','Open chat'));open.type='button';open.addEventListener('click',()=>openThread(item.id,item.subject,item.status));card.append(open);target.append(card);
    }
  }
  async function openThread(id:string,subject:string,statusValue='open') {
    activeThread=id;activeThreadStatus=statusValue;
    $('[data-chat-title]').textContent=subject;
    $('[data-threads-list]').hidden=true;$('[data-new-thread]').hidden=true;$('[data-chat]').hidden=false;
    await loadThread();
  }
  async function loadThread() {
    const result=await request('/api/customer/support/'+activeThread);
    activeThreadStatus=result.thread.status;
    $('[data-chat-status]').textContent=activeThreadStatus==='closed'?t('این تیکت بسته شده است','This ticket is closed'):activeThreadStatus==='waiting'?t('در انتظار پاسخ شما','Waiting for your reply'):t('تیکت باز','Open ticket');
    $('[data-ticket-close]').hidden=activeThreadStatus==='closed';
    $('[data-ticket-reopen]').hidden=activeThreadStatus!=='closed';
    $('[data-chat-form]').hidden=activeThreadStatus==='closed';
    const target=$('[data-chat-messages]');target.replaceChildren();
    for(const msg of result.messages){
      const bubble=node('article','account-message','');bubble.dataset.sender=msg.sender_type;
      bubble.append(node('small','',(msg.sender_type==='admin'?t('مدیر پشتیبانی','Admin'):t('شما','You'))+' · '+fmtDate(msg.created_at)));
      bubble.append(node('p','',msg.body));target.append(bubble);
    }
    target.scrollTop=target.scrollHeight;
  }
  async function refreshThreads() {
    const result=await request('/api/customer/support');
    await renderThreads(result.threads);
    const unread=result.threads.reduce((total:number,item:any)=>total+Number(item.unread_count||0),0);
    $('[data-support-count]').textContent=String(unread||result.threads.length);
    $('[data-stat-unread]').textContent=String(unread);
  }
  function setView(view:string) {
    panel.querySelectorAll<HTMLElement>('[data-view]').forEach(el=>el.hidden=el.dataset.view!==view);
    panel.querySelectorAll<HTMLButtonElement>('[data-account-view]').forEach(el=>el.classList.toggle('is-active',el.dataset.accountView===view));
    if(view==='overview') loadOverview().catch(()=>{});
    if(view==='support') refreshThreads().catch(()=>{});
    if(view==='profile' && user) { const form=$('[data-profile-form]') as HTMLFormElement; (form.elements.namedItem('displayName') as HTMLInputElement).value=user.displayName; (form.elements.namedItem('email') as HTMLInputElement).value=user.email; (form.elements.namedItem('phone') as HTMLInputElement).value=user.phone||''; }
  }
  async function enter(userData:any, token?:string) {
    if(token){sessionToken=token;try{sessionStorage.setItem('asfiyae-customer-session',token);}catch{}}
    user={id:userData.id,email:userData.email,displayName:userData.displayName,phone:userData.phone||''};
    $('[data-user-name]').textContent=user.displayName;$('[data-user-email]').textContent=user.email;
    const profile=$('[data-profile-form]') as HTMLFormElement; (profile.elements.namedItem('displayName') as HTMLInputElement).value=user.displayName; (profile.elements.namedItem('email') as HTMLInputElement).value=user.email; (profile.elements.namedItem('phone') as HTMLInputElement).value=user.phone||'';
    setLoggedIn(true);setView('overview');
    try {
      const data=await request('/api/customer/favorites');
      let guest:string[]=[];try{const saved=JSON.parse(localStorage.getItem('asfiyae-favorites')||'[]');if(Array.isArray(saved))guest=saved.filter((id:any)=>typeof id==='string');}catch{}
      const merged=[...new Set([...data.favorites,...guest])];
      await Promise.all(guest.map(slug=>request('/api/customer/favorites',{method:'POST',body:JSON.stringify({slug,enabled:true})}).catch(()=>null)));
      localStorage.setItem('asfiyae-favorites',JSON.stringify(merged));
      document.dispatchEvent(new CustomEvent('asfiyae:favorites-updated'));
      await loadOverview();
    } catch {}
  }
  async function refreshSession() {
    try { const data=await request('/api/customer/me');await enter(data.user); }
    catch { user=null;setLoggedIn(false); }
  }
  document.querySelectorAll('[data-account-open]').forEach(button=>button.addEventListener('click',()=>{if(!panel.open)panel.showModal();void refreshSession();}));
  $('[data-account-close]').addEventListener('click',()=>panel.close());
  panel.addEventListener('click',event=>{if(event.target===panel)panel.close();});
  $('[data-auth-switch]').addEventListener('click',()=>setMode(mode==='login'?'register':'login'));
  authForm.addEventListener('submit',async event=>{
    event.preventDefault();if(!authForm.reportValidity())return;
    const data=new FormData(authForm);
    const payload:any={email:String(data.get('email')||''),password:String(data.get('password')||'')};
    if(mode==='register')payload.displayName=String(data.get('displayName')||'');
    const submit=$('[data-auth-submit]') as HTMLButtonElement;submit.disabled=true;
    try {const result=await request('/api/customer/'+(mode==='register'?'register':'login'),{method:'POST',body:JSON.stringify(payload)});await enter(result.user,result.token);}
    catch(error){const code=error instanceof Error?error.message:'';const messages:any={email_exists:t('این ایمیل قبلاً ثبت شده است.','This email is already registered.'),invalid_credentials:t('ایمیل یا رمز عبور صحیح نیست.','Email or password is incorrect.'),weak_password:t('رمز عبور باید حداقل ۱۲ نویسه باشد.','Password must be at least 12 characters.'),invalid_email:t('ایمیل معتبر وارد کنید.','Enter a valid email address.'),invalid_name:t('نام نمایشی معتبر وارد کنید.','Enter a valid display name.')};showStatus(messages[code]||t('ارتباط برقرار نشد؛ دوباره تلاش کنید.','Request failed. Please try again.'),true);}
    finally{submit.disabled=false;}
  });
  panel.querySelectorAll<HTMLButtonElement>('[data-account-view]').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.accountView!)));
  $('[data-account-view="assistant"]').addEventListener('click',()=>{
    setView('assistant');
    const host=document.querySelector<HTMLElement>('[data-assistant]');
    const slot=$('[data-assistant-slot]');
    if(host&&host.parentElement!==slot)slot.append(host);
    const launch=host?.querySelector<HTMLButtonElement>('.as-launch');
    if(host&&launch&&!host.classList.contains('is-open'))launch.click();
  });
  $('[data-assistant-back]').addEventListener('click',()=>{
    const host=document.querySelector<HTMLElement>('[data-assistant]');
    const launch=host?.querySelector<HTMLButtonElement>('.as-launch');
    if(host?.classList.contains('is-open'))launch?.click();
    setView('overview');
  });
  $('[data-account-logout]').addEventListener('click',async()=>{try{await request('/api/customer/logout',{method:'POST'});}catch{}sessionToken='';try{sessionStorage.removeItem('asfiyae-customer-session');}catch{}user=null;setLoggedIn(false);setMode('login');});
  $('[data-ticket-new]').addEventListener('click',()=>{$('[data-chat]').hidden=true;$('[data-threads-list]').hidden=true;$('[data-new-thread]').hidden=false;});
  $('[data-ticket-cancel]').addEventListener('click',()=>{$('[data-new-thread]').hidden=true;$('[data-threads-list]').hidden=false;});
  panel.querySelectorAll<HTMLButtonElement>('[data-ticket-filter]').forEach(button=>button.addEventListener('click',()=>{
    supportFilter=button.dataset.ticketFilter as 'open'|'closed';
    panel.querySelectorAll<HTMLButtonElement>('[data-ticket-filter]').forEach(item=>item.classList.toggle('is-active',item===button));
    $('[data-chat]').hidden=true;$('[data-new-thread]').hidden=true;$('[data-threads-list]').hidden=false;
    refreshThreads().catch(()=>{});
  }));
  $('[data-new-thread]').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget as HTMLFormElement;if(!form.reportValidity())return;const data=new FormData(form);try{const result=await request('/api/customer/support',{method:'POST',body:JSON.stringify({subject:data.get('subject'),body:data.get('body')})});form.reset();supportFilter='open';panel.querySelectorAll<HTMLButtonElement>('[data-ticket-filter]').forEach(item=>item.classList.toggle('is-active',item.dataset.ticketFilter==='open'));await refreshThreads();await openThread(result.thread.id,result.thread.subject,result.thread.status);}catch{showStatus(t('ایجاد تیکت ناموفق بود.','Could not create ticket.'),true);}});
  $('[data-chat-back]').addEventListener('click',()=>{$('[data-chat]').hidden=true;$('[data-threads-list]').hidden=false;activeThread='';refreshThreads().catch(()=>{});});
  $('[data-chat-form]').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget as HTMLFormElement;if(!form.reportValidity())return;const data=new FormData(form);try{await request('/api/customer/support/'+activeThread+'/messages',{method:'POST',body:JSON.stringify({body:data.get('body')})});form.reset();await loadThread();}catch{showStatus(t('ارسال پیام ناموفق بود.','Could not send message.'),true);}});
  async function changeTicketStatus(next:'open'|'closed') { if(!activeThread)return;try{await request('/api/customer/support/'+activeThread+'/status',{method:'PATCH',body:JSON.stringify({status:next})});activeThreadStatus=next;if(next==='open'){supportFilter='open';panel.querySelectorAll<HTMLButtonElement>('[data-ticket-filter]').forEach(item=>item.classList.toggle('is-active',item.dataset.ticketFilter==='open'));}await loadThread();await refreshThreads();}catch{showStatus(t('تغییر وضعیت تیکت ناموفق بود.','Could not update ticket status.'),true);} }
  $('[data-ticket-close]').addEventListener('click',()=>changeTicketStatus('closed'));
  $('[data-ticket-reopen]').addEventListener('click',()=>changeTicketStatus('open'));
  $('[data-profile-form]').addEventListener('submit',async event=>{
    event.preventDefault();const form=event.currentTarget as HTMLFormElement;if(!form.reportValidity())return;
    const data=new FormData(form);const submit=form.querySelector<HTMLButtonElement>('button[type=submit]')!;submit.disabled=true;
    const profileStatus=$('[data-profile-status]');
    try{const result=await request('/api/customer/profile',{method:'PUT',body:JSON.stringify({displayName:data.get('displayName'),phone:data.get('phone')})});user=result.user;$('[data-user-name]').textContent=user!.displayName;profileStatus.textContent=t('مشخصات با موفقیت ذخیره شد.','Profile updated.');profileStatus.dataset.state='success';}
    catch{profileStatus.textContent=t('ذخیره مشخصات انجام نشد.','Could not save profile.');profileStatus.dataset.state='error';}
    finally{submit.disabled=false;}
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&panel.open)panel.close();});
  setMode('login');setLoggedIn(false);
  document.addEventListener('asfiyae:favorites-updated',()=>{if(user)loadOverview().catch(()=>{});});
}
