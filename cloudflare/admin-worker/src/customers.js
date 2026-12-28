import { passwordHash, verifyPasswordHash } from "./security-crypto.js";

const SESSION_SECONDS = 60 * 60 * 24 * 30;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const nowIso = () => new Date().toISOString();
const cleanText = (value, max) => String(value || "").trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").slice(0, max);
const randomId = () => crypto.randomUUID();
async function sha256(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function cookieToken(request) {
  const authorization = request.headers.get("authorization") || "";
  const bearer = authorization.match(/^Bearer ([a-f0-9]{64})$/i);
  if (bearer) return bearer[1];
  const raw = request.headers.get("cookie") || "";
  const match = raw.match(/(?:^|;\s*)asfiyae_customer=([A-Za-z0-9_-]{40,100})(?:;|$)/);
  return match ? match[1] : "";
}
export async function customerRegister(data, env, ip = 'unknown') {
  if (!env.ORDERS_DB || !env.SESSION_SECRET) throw new Error("accounts_unavailable");
  const email = cleanText(data?.email, 254).toLowerCase();
  const displayName = cleanText(data?.displayName, 80);
  const password = typeof data?.password === "string" ? data.password : "";
  if (!EMAIL_RE.test(email) || email.length > 254) throw new Error("invalid_email");
  if (displayName.length < 2 || displayName.length > 80) throw new Error("invalid_name");
  if (password.length < 12 || password.length > 256) throw new Error("weak_password");
  const attemptKey = await sha256(String(ip) + "|register|" + env.SESSION_SECRET);
  await env.ORDERS_DB.prepare("DELETE FROM customer_auth_attempts WHERE attempted_at<?").bind(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()).run();
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const attempts = await env.ORDERS_DB.prepare("SELECT COUNT(*) AS total FROM customer_auth_attempts WHERE attempt_key=? AND kind='register' AND attempted_at>=?").bind(attemptKey,cutoff).first();
  if (Number(attempts?.total || 0) >= 5) throw new Error("rate_limited");
  await env.ORDERS_DB.prepare("INSERT INTO customer_auth_attempts(attempt_key,kind,attempted_at) VALUES(?,'register',?)").bind(attemptKey,nowIso()).run();
  const id = randomId(), now = nowIso(), hash = await passwordHash(password);
  try {
    await env.ORDERS_DB.prepare("INSERT INTO customer_users(id,email,display_name,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,?)")
      .bind(id,email,displayName,hash,now,now).run();
  } catch (error) {
    if (/unique|constraint/i.test(String(error?.message || ""))) throw new Error("email_exists");
    throw error;
  }
  return createCustomerSession(id, env);
}
export async function customerLogin(data, env, ip = 'unknown') {
  if (!env.ORDERS_DB || !env.SESSION_SECRET) throw new Error("accounts_unavailable");
  const email = cleanText(data?.email, 254).toLowerCase();
  const password = typeof data?.password === "string" ? data.password : "";
  const attemptKey = await sha256(String(ip) + "|" + email + "|" + env.SESSION_SECRET);
  // A second IP-wide bucket prevents bypassing the account bucket by rotating email addresses.
  const ipAttemptKey = await sha256(String(ip) + "|login-ip|" + env.SESSION_SECRET);
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  // Prune expired unauthenticated attempts here as well; cleanup must not depend on an authenticated session.
  await env.ORDERS_DB.prepare("DELETE FROM customer_auth_attempts WHERE attempted_at<?").bind(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()).run();
  const [accountAttempts, ipAttempts] = await Promise.all([
    env.ORDERS_DB.prepare("SELECT COUNT(*) AS total FROM customer_auth_attempts WHERE attempt_key=? AND kind='login' AND attempted_at>=?").bind(attemptKey,cutoff).first(),
    env.ORDERS_DB.prepare("SELECT COUNT(*) AS total FROM customer_auth_attempts WHERE attempt_key=? AND kind='login-ip' AND attempted_at>=?").bind(ipAttemptKey,cutoff).first()
  ]);
  if (Number(accountAttempts?.total || 0) >= 8 || Number(ipAttempts?.total || 0) >= 30) throw new Error("rate_limited");
  const recordFailure = async () => {
    const attemptedAt = nowIso();
    await env.ORDERS_DB.batch([
      env.ORDERS_DB.prepare("INSERT INTO customer_auth_attempts(attempt_key,kind,attempted_at) VALUES(?,'login',?)").bind(attemptKey,attemptedAt),
      env.ORDERS_DB.prepare("INSERT INTO customer_auth_attempts(attempt_key,kind,attempted_at) VALUES(?,'login-ip',?)").bind(ipAttemptKey,attemptedAt)
    ]);
  };
  // Match the registration limit and avoid spending PBKDF2 work on oversized input.
  if (password.length > 256) {
    await recordFailure();
    throw new Error("invalid_credentials");
  }
  const user = await env.ORDERS_DB.prepare("SELECT id,email,display_name,password_hash,status FROM customer_users WHERE email = ? COLLATE NOCASE").bind(email).first();
  if (!user || user.status !== "active" || !await verifyPasswordHash(password, user.password_hash)) {
    await recordFailure();
    throw new Error("invalid_credentials");
  }
  await env.ORDERS_DB.batch([
    env.ORDERS_DB.prepare("DELETE FROM customer_auth_attempts WHERE attempt_key=? AND kind='login'").bind(attemptKey),
    env.ORDERS_DB.prepare("DELETE FROM customer_auth_attempts WHERE attempt_key=? AND kind='login-ip'").bind(ipAttemptKey)
  ]);
  return createCustomerSession(user.id, env);
}
async function createCustomerSession(userId, env) {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2,"0")).join("");
  const now = new Date(), expires = new Date(now.getTime() + SESSION_SECONDS * 1000);
  await env.ORDERS_DB.prepare("INSERT INTO customer_sessions(token_hash,user_id,created_at,expires_at,last_seen_at) VALUES(?,?,?,?,?)")
    .bind(await sha256(token),userId,now.toISOString(),expires.toISOString(),now.toISOString()).run();
  const user = await env.ORDERS_DB.prepare("SELECT id,email,display_name,phone,created_at FROM customer_users WHERE id = ?").bind(userId).first();
  return { token, user: { id: user.id, email: user.email, displayName: user.display_name, phone: user.phone || "", createdAt: user.created_at }, maxAge: SESSION_SECONDS };
}
export async function customerSession(request, env) {
  const token = cookieToken(request);
  if (!token || !env.ORDERS_DB) return null;
  const hash = await sha256(token), now = nowIso();
  await env.ORDERS_DB.prepare("DELETE FROM customer_sessions WHERE expires_at<=?").bind(now).run();
  await env.ORDERS_DB.prepare("DELETE FROM customer_auth_attempts WHERE attempted_at<?").bind(new Date(Date.now()-24*60*60*1000).toISOString()).run();
  const session = await env.ORDERS_DB.prepare("SELECT s.user_id,u.email,u.display_name,u.phone,u.status,u.created_at FROM customer_sessions s JOIN customer_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?")
    .bind(hash,now).first();
  if (!session || session.status !== "active") return null;
  await env.ORDERS_DB.prepare("UPDATE customer_sessions SET last_seen_at=? WHERE token_hash=?").bind(now,hash).run();
  return { id: session.user_id, email: session.email, displayName: session.display_name, phone: session.phone || "", createdAt: session.created_at, tokenHash: hash };
}
export async function customerLogout(request, env) {
  const token = cookieToken(request);
  if (token && env.ORDERS_DB) await env.ORDERS_DB.prepare("DELETE FROM customer_sessions WHERE token_hash=?").bind(await sha256(token)).run();
}
export async function customerFavorites(env, userId) {
  const result = await env.ORDERS_DB.prepare("SELECT work_slug FROM customer_favorites WHERE user_id=? ORDER BY created_at DESC").bind(userId).all();
  return (result.results || []).map(row => row.work_slug);
}
export async function setCustomerFavorite(env, userId, slug, enabled) {
  const value = cleanText(slug, 120);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(value)) throw new Error("invalid_favorite");
  if (enabled) await env.ORDERS_DB.prepare("INSERT OR IGNORE INTO customer_favorites(user_id,work_slug,created_at) VALUES(?,?,?)").bind(userId,value,nowIso()).run();
  else await env.ORDERS_DB.prepare("DELETE FROM customer_favorites WHERE user_id=? AND work_slug=?").bind(userId,value).run();
  return customerFavorites(env,userId);
}
export async function customerOrders(env, userId) {
  const result = await env.ORDERS_DB.prepare("SELECT id,project_type,format_kind,format_value,description,budget,deadline,status,created_at,updated_at FROM project_orders WHERE user_id=? ORDER BY created_at DESC LIMIT 100").bind(userId).all();
  return result.results || [];
}
export async function listCustomerThreads(env, userId) {
  const result = await env.ORDERS_DB.prepare("SELECT t.id,t.subject,t.status,t.created_at,t.updated_at,t.last_message_at,CASE WHEN t.status='closed' THEN 0 ELSE (SELECT COUNT(*) FROM support_messages m WHERE m.thread_id=t.id AND m.sender_type='admin' AND m.read_at IS NULL) END AS unread_count FROM support_threads t WHERE t.user_id=? ORDER BY t.updated_at DESC LIMIT 100").bind(userId).all();
  return result.results || [];
}
export async function customerThreadMessages(env, userId, threadId) {
  const thread = await env.ORDERS_DB.prepare("SELECT id,subject,status FROM support_threads WHERE id=? AND user_id=?").bind(threadId,userId).first();
  if (!thread) throw new Error("thread_not_found");
  if (thread.status !== "closed") await env.ORDERS_DB.prepare("UPDATE support_messages SET read_at=? WHERE thread_id=? AND sender_type='admin' AND read_at IS NULL").bind(nowIso(),threadId).run();
  const result = await env.ORDERS_DB.prepare("SELECT id,sender_type,sender_label,body,created_at,read_at FROM support_messages WHERE thread_id=? ORDER BY created_at ASC LIMIT 300").bind(threadId).all();
  return { thread, messages: result.results || [] };
}
export async function createCustomerThread(env, user, data) {
  const subject = cleanText(data?.subject, 120), body = cleanText(data?.body, 4000);
  if (subject.length < 3 || body.length < 2) throw new Error("invalid_message");
  const id = randomId(), messageId = randomId(), now = nowIso();
  await env.ORDERS_DB.batch([
    env.ORDERS_DB.prepare("INSERT INTO support_threads(id,user_id,subject,status,created_at,updated_at,last_message_at) VALUES(?,?,?,'open',?,?,?)").bind(id,user.id,subject,now,now,now),
    env.ORDERS_DB.prepare("INSERT INTO support_messages(id,thread_id,sender_type,sender_label,body,created_at) VALUES(?,?,'user',?,?,?)").bind(messageId,id,user.displayName,body,now)
  ]);
  return { id, subject, status:"open", createdAt:now };
}
export async function sendCustomerMessage(env, user, threadId, data) {
  const body = cleanText(data?.body, 4000);
  if (body.length < 1) throw new Error("invalid_message");
  const now=nowIso();
  const results=await env.ORDERS_DB.batch([
    env.ORDERS_DB.prepare("INSERT INTO support_messages(id,thread_id,sender_type,sender_label,body,created_at) SELECT ?,?,'user',?,?,? WHERE EXISTS (SELECT 1 FROM support_threads WHERE id=? AND user_id=? AND status!='closed')").bind(randomId(),threadId,user.displayName,body,now,threadId,user.id),
    env.ORDERS_DB.prepare("UPDATE support_threads SET status='open',updated_at=?,last_message_at=? WHERE id=? AND user_id=? AND status!='closed'").bind(now,now,threadId,user.id)
  ]);
  if (!Number(results?.[0]?.meta?.changes || 0) || !Number(results?.[1]?.meta?.changes || 0)) throw new Error("thread_not_found");
  return customerThreadMessages(env,user.id,threadId);
}
export async function listCustomerUsers(env, query = "", offset = 0, limit = 100) {
  const term = cleanText(query, 100).toLowerCase().replace(/[%_]/g, "");
  const safeOffset = Math.max(0, Math.min(1000000, Number(offset) || 0));
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 100));
  const pattern = "%" + term + "%";
  const result = await env.ORDERS_DB.prepare(
    "SELECT id,email,display_name,created_at FROM customer_users WHERE (? = '' OR LOWER(display_name) LIKE ? OR LOWER(email) LIKE ?) ORDER BY created_at DESC LIMIT ? OFFSET ?"
  ).bind(term, pattern, pattern, safeLimit + 1, safeOffset).all();
  const rows = result.results || [];
  return { users: rows.slice(0, safeLimit), more: rows.length > safeLimit, offset: safeOffset, limit: safeLimit };
}
export async function adminSupportThreads(env, userId = "") {
  const sql = "SELECT t.id,t.user_id,t.subject,t.status,t.created_at,t.updated_at,t.last_message_at,u.display_name,u.email FROM support_threads t JOIN customer_users u ON u.id=t.user_id WHERE t.status!='closed' " +
    (userId ? "AND t.user_id=? " : "") + "ORDER BY t.updated_at DESC LIMIT 200";
  const query = env.ORDERS_DB.prepare(sql);
  const result = userId ? await query.bind(userId).all() : await query.all();
  return result.results || [];
}
export async function adminSupportMessages(env, threadId) {
  const thread = await env.ORDERS_DB.prepare("SELECT id,status FROM support_threads WHERE id=? AND status!='closed'").bind(threadId).first();
  if (!thread) throw new Error("thread_not_found");
  const result = await env.ORDERS_DB.prepare("SELECT id,sender_type,sender_label,body,created_at,read_at FROM support_messages WHERE thread_id=? ORDER BY created_at ASC LIMIT 300").bind(threadId).all();
  return result.results || [];
}
export async function adminReplySupport(env, threadId, data, adminEmail) {
  const body=cleanText(data?.body,4000), status=["open","waiting","closed"].includes(data?.status)?data.status:"waiting";
  if (!body && status !== "closed") throw new Error("invalid_message");
  const now=nowIso(), statements=[];
  if (body) statements.push(env.ORDERS_DB.prepare("INSERT INTO support_messages(id,thread_id,sender_type,sender_label,body,created_at) SELECT ?,?,'admin',?,?,? WHERE EXISTS (SELECT 1 FROM support_threads WHERE id=? AND status!='closed')").bind(randomId(),threadId,cleanText(adminEmail,254),body,now,threadId));
  statements.push(env.ORDERS_DB.prepare("UPDATE support_threads SET status=?,updated_at=?,last_message_at=CASE WHEN ? THEN ? ELSE last_message_at END WHERE id=? AND status!='closed'").bind(status,now,body?1:0,now,threadId));
  if (status === "closed") statements.push(env.ORDERS_DB.prepare("UPDATE support_messages SET read_at=COALESCE(read_at,?) WHERE thread_id=?").bind(now,threadId));
  const results=await env.ORDERS_DB.batch(statements);
  const updateResult=results?.[body?1:0];
  if (!Number(updateResult?.meta?.changes || 0)) throw new Error("thread_not_found");
  return { ok:true, status };
}

export async function deleteCustomerThread(env, userId, threadId) {
  const result = await env.ORDERS_DB.prepare("DELETE FROM support_threads WHERE id=? AND user_id=?").bind(threadId,userId).run();
  if (!Number(result?.meta?.changes || 0)) throw new Error("thread_not_found");
  return { ok:true };
}

export async function deleteAdminSupportThread(env, threadId) {
  const result = await env.ORDERS_DB.prepare("DELETE FROM support_threads WHERE id=?").bind(threadId).run();
  if (!Number(result?.meta?.changes || 0)) throw new Error("thread_not_found");
  return { ok:true };
}


export async function customerUpdateProfile(env, user, data) {
  const displayName = cleanText(data?.displayName, 80);
  const phone = cleanText(data?.phone, 24);
  if (displayName.length < 2) throw new Error("invalid_name");
  if (phone && !/^[+0-9 ()-]{7,24}$/.test(phone)) throw new Error("invalid_phone");
  const now = nowIso();
  await env.ORDERS_DB.prepare("UPDATE customer_users SET display_name=?,phone=?,updated_at=? WHERE id=?")
    .bind(displayName, phone || null, now, user.id).run();
  return { id:user.id, email:user.email, displayName, phone, createdAt:user.createdAt };
}

export async function updateCustomerThreadStatus(env, userId, threadId, status) {
  if (status !== "closed") throw new Error("invalid_thread_status");
  const thread = await env.ORDERS_DB.prepare("SELECT id,status FROM support_threads WHERE id=? AND user_id=?").bind(threadId,userId).first();
  if (!thread || thread.status === "closed") throw new Error("thread_not_found");
  const now = nowIso();
  await env.ORDERS_DB.batch([
    env.ORDERS_DB.prepare("UPDATE support_threads SET status='closed',updated_at=? WHERE id=? AND user_id=?").bind(now,threadId,userId),
    env.ORDERS_DB.prepare("UPDATE support_messages SET read_at=COALESCE(read_at,?) WHERE thread_id=?").bind(now,threadId)
  ]);
  return { ok:true, status:"closed" };
}
