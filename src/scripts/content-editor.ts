const API = 'https://asfiyae-admin-api.m14m1389kh.workers.dev';
const BASE = import.meta.env.BASE_URL || '/';
const DATA_URL = BASE + 'data/content-overrides.json';
const EDIT_MODE = new URLSearchParams(location.search).get('asfiyae-edit') === '1';
const EXCLUDED = new Set(['SCRIPT','STYLE','NOSCRIPT','SVG','PATH','INPUT','TEXTAREA','SELECT','OPTION','IFRAME','CANVAS']);
const candidates = new Map();
const dirty = new Map();
let overrides = {};

function elementKey(element) {
  const parts = [];
  let current = element;
  while (current && current !== document.body) {
    const parent = current.parentElement;
    if (!parent) break;
    const siblings = [...parent.children].filter(item => item.tagName === current.tagName);
    parts.push(current.tagName.toLowerCase() + ':nth-of-type(' + (siblings.indexOf(current) + 1) + ')');
    current = parent;
  }
  return location.pathname + '|' + parts.reverse().join('>');
}
function directTextNode(element) {
  const nodes = [...element.childNodes].filter(node => node.nodeType === Node.TEXT_NODE && node.nodeValue?.trim());
  return nodes.length === 1 ? nodes[0] : null;
}
function isEditableElement(element) {
  if (!(element instanceof HTMLElement) || EXCLUDED.has(element.tagName)) return false;
  if (element.closest('[aria-hidden="true"],[data-no-edit],.asfiyae-edit-ui,[contenteditable="true"]')) return false;
  if (!['H1','H2','H3','H4','H5','P','DIV','BUTTON','SPAN','A','LI','STRONG','EM','SMALL','LABEL','BLOCKQUOTE','FIGCAPTION','DT','DD','TIME','SUMMARY'].includes(element.tagName)) return false;
  return !!directTextNode(element) && element.getClientRects().length > 0;
}
function applyOverrides() {
  document.querySelectorAll('body *').forEach(element => {
    if (!(element instanceof HTMLElement)) return;
    const value = overrides[elementKey(element)];
    const node = directTextNode(element);
    if (typeof value === 'string' && node) node.nodeValue = value;
  });
}
function addEditorStyles() {
  const style = document.createElement('style');
  style.dataset.noEdit = 'true';
  style.textContent = `
    .asfiyae-edit-ui{font:13px/1.5 Tahoma,system-ui,sans-serif!important;z-index:2147483000!important}
    .asfiyae-edit-toolbar{position:fixed;inset:auto 12px 12px auto;display:flex;align-items:center;gap:8px;flex-wrap:wrap;max-width:min(760px,calc(100vw - 24px));padding:9px 12px;background:#101827;color:#fff;border:1px solid #41516a;border-radius:14px;box-shadow:0 10px 40px #0005}
    .asfiyae-edit-toolbar strong{margin-inline-end:auto;max-width:180px}
    .asfiyae-edit-toolbar button{border:0;border-radius:9px;padding:8px 13px;background:#2563eb;color:white;cursor:pointer}
    @media(max-width:600px){.asfiyae-edit-toolbar{inset:auto 8px 8px 8px;justify-content:center;gap:6px;padding:8px}.asfiyae-edit-toolbar strong{flex-basis:100%;max-width:none;text-align:center}.asfiyae-edit-toolbar button{padding:7px 9px;font-size:12px}.asfiyae-edit-status{inset:auto 8px 104px 8px;max-width:none}}
    .asfiyae-edit-toolbar button[data-action="discard"]{background:#35445b}
    .asfiyae-edit-pencil{position:fixed;width:28px;height:28px;padding:0;border:1px solid #fff;border-radius:9px;background:#2563eb;color:#fff;box-shadow:0 2px 10px #0003;cursor:pointer;font-size:17px;line-height:26px;text-align:center}
    .asfiyae-edit-target{outline:2px dashed #2563eb!important;outline-offset:3px!important;cursor:text!important}
    .asfiyae-edit-target[contenteditable="plaintext-only"]{background:#2563eb0d!important}
    .asfiyae-edit-status{position:fixed;inset:auto auto 76px 12px;max-width:min(420px,calc(100vw - 24px));padding:9px 13px;border-radius:10px;background:#101827;color:#fff;box-shadow:0 5px 24px #0004}
  `;
  document.head.append(style);
}
async function initEditor() {
  const token = (() => { try { return sessionStorage.getItem('asfiyae_admin_token') || ''; } catch { return ''; } })();
  const access = token ? await fetch(API + '/api/me', { headers: { authorization: 'Bearer ' + token } }).then(response => response.ok ? response.json() : null).catch(() => null) : null;
  if (!access || (!access.primary && !access.permissions?.includes('content:update'))) {
    const notice = document.createElement('div');
    notice.className = 'asfiyae-edit-ui';
    notice.textContent = 'برای ویرایش زنده، ورود مدیر با دسترسی ویرایش محتوا لازم است.';
    notice.style.cssText = 'position:fixed;inset:12px 12px auto 12px;z-index:2147483000;padding:12px;background:#7f1d1d;color:white;border-radius:12px;font:14px Tahoma,sans-serif';
    document.body.append(notice);
    return;
  }
  addEditorStyles();
  const toolbar = document.createElement('div');
  toolbar.className = 'asfiyae-edit-ui asfiyae-edit-toolbar';
  toolbar.innerHTML = '<strong>ویرایش زندهٔ محتوای سایت</strong><span data-count>۰ تغییر</span><button type="button" data-action="save">ذخیره و انتشار</button><button type="button" data-action="discard">لغو تغییرات</button><button type="button" data-action="admin">بازگشت به پنل</button>';
  document.body.append(toolbar);
  const status = document.createElement('div');
  status.className = 'asfiyae-edit-ui asfiyae-edit-status';
  status.textContent = token ? 'برای ویرایش، روی علامت قلم کنار متن کلیک کنید.' : 'نشست مدیر در این برگه در دسترس نیست؛ از پنل ادمین دوباره وارد شوید و حالت ویرایش را باز کنید.';
  document.body.append(status);
  const count = toolbar.querySelector('[data-count]');
  const pencils = new Map();
  const updateCount = () => { count.textContent = dirty.size.toLocaleString('fa-IR') + ' تغییر'; };
  const position = (element, button) => {
    const rect = element.getBoundingClientRect();
    button.style.left = Math.max(4, Math.min(innerWidth - 34, rect.left - 12)) + 'px';
    button.style.top = Math.max(4, Math.min(innerHeight - 34, rect.top - 4)) + 'px';
    button.hidden = rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth;
  };
  const scan = () => {
    if (!token) return;
    document.querySelectorAll('body *').forEach(element => {
      if (!isEditableElement(element) || candidates.has(element)) return;
      const key = elementKey(element);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'asfiyae-edit-ui asfiyae-edit-pencil';
      button.textContent = '✎';
      button.title = 'ویرایش این متن';
      button.setAttribute('aria-label', 'ویرایش متن');
      button.addEventListener('click', () => {
        if (element.isContentEditable) { element.focus(); return; }
        element.contentEditable = 'plaintext-only';
        element.classList.add('asfiyae-edit-target');
        element.focus();
        const range = document.createRange();
        range.selectNodeContents(element);
        range.collapse(false);
        const selection = getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        status.textContent = 'متن را همین‌جا ویرایش کنید؛ پیش‌نمایش به‌صورت زنده نمایش داده می‌شود.';
      });
      document.body.append(button);
      candidates.set(element, { key, button });
      pencils.set(element, button);
      position(element, button);
      element.addEventListener('input', () => {
        const text = directTextNode(element)?.nodeValue?.trim() ?? element.innerText ?? element.textContent ?? '';
        dirty.set(key, { text, element });
        updateCount();
      });
      element.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          element.textContent = overrides[key] ?? element.dataset.originalText ?? element.textContent;
          element.contentEditable = 'false';
          element.classList.remove('asfiyae-edit-target');
          dirty.delete(key);
          updateCount();
        }
      });
      element.dataset.originalText ??= element.textContent || '';
    });
  };
  const reposition = () => pencils.forEach((button, element) => position(element, button));
  // Keep edit mode active while navigating between every same-origin page and menu route.
  const preserveEditMode = event => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link || link.hasAttribute('download')) return;
    let target;
    try { target = new URL(link.href, location.href); } catch { return; }
    if (target.origin !== location.origin) return;
    target.searchParams.set('asfiyae-edit', '1');
    link.href = target.pathname + target.search + target.hash;
  };
  document.addEventListener('click', preserveEditMode, true);
  addEventListener('scroll', reposition, { passive: true });
  addEventListener('resize', reposition);
  const observer = new MutationObserver(records => {
    if (records.some(record => !record.target.parentElement?.closest('.asfiyae-edit-ui'))) scan();
    reposition();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  scan();
  toolbar.querySelector('[data-action="admin"]').addEventListener('click', () => { location.href = BASE + 'admin/'; });
  toolbar.querySelector('[data-action="discard"]').addEventListener('click', () => {
    dirty.forEach(({ element }, key) => {
      element.textContent = overrides[key] ?? element.dataset.originalText ?? '';
      element.contentEditable = 'false';
      element.classList.remove('asfiyae-edit-target');
    });
    dirty.clear();
    updateCount();
    status.textContent = 'تغییرات ذخیره‌نشده لغو شدند.';
  });
  toolbar.querySelector('[data-action="save"]').addEventListener('click', async event => {
    if (!dirty.size) { status.textContent = 'تغییری برای انتشار وجود ندارد.'; return; }
    const button = event.currentTarget;
    button.disabled = true;
    status.textContent = 'در حال ثبت تغییرات و آغاز انتشار…';
    const changes = [...dirty.entries()].map(([key, value]) => ({ key, text: value.text }));
    try {
      const response = await fetch(API + '/api/site/content', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
        body: JSON.stringify({ changes })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'content_publish_failed');
      changes.forEach(item => { overrides[item.key] = item.text; });
      status.textContent = 'تغییرات ثبت شد؛ در حال انتشار روی سایت اصلی…';
      dirty.clear();
      updateCount();
      for (let attempt = 0; attempt < 48; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 5000));
        const check = await fetch(API + '/api/publish-status?sha=' + encodeURIComponent(result.commitSha), {
          headers: { authorization: 'Bearer ' + token }
        });
        const state = await check.json().catch(() => ({}));
        if (state.state === 'published') {
          status.textContent = 'انتشار با موفقیت انجام شد. صفحه برای دریافت نسخهٔ نهایی تازه‌سازی می‌شود…';
          setTimeout(() => location.reload(), 1200);
          return;
        }
        if (state.state === 'failed' || state.state === 'superseded') throw new Error('publication_' + state.state);
      }
      status.textContent = 'تغییرات ثبت شده‌اند؛ انتشار هنوز در حال انجام است. پس از پایان فرایند، صفحه را تازه‌سازی کنید.';
    } catch (error) {
      status.textContent = 'انتشار ناموفق: ' + String(error?.message || 'خطای نامشخص');
    } finally {
      button.disabled = false;
    }
  });
}
async function start() {
  try {
    const response = await fetch(DATA_URL, { cache: 'no-store' });
    if (response.ok) {
      const payload = await response.json();
      if (payload && payload.entries && typeof payload.entries === 'object') overrides = payload.entries;
    }
  } catch {}
  applyOverrides();
  if (EDIT_MODE) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initEditor, { once: true });
    else initEditor();
  }
}
void start();
