import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const root = new URL("../../../", import.meta.url);
const customers = readFileSync(new URL("../src/customers.js", import.meta.url), "utf8");
const worker = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const admin = readFileSync(new URL("public/admin/index.html", root), "utf8");
const account = readFileSync(new URL("src/scripts/customer-account.ts", root), "utf8");
const accountPanel = readFileSync(new URL("src/components/AccountPanel.astro", root), "utf8");

test("closing a customer ticket clears unread messages and cannot be reversed", () => {
  assert.match(customers, /CASE WHEN t\.status='closed' THEN 0 ELSE/);
  assert.match(customers, /if \(thread\.status !== "closed"\) await env\.ORDERS_DB\.prepare\("UPDATE support_messages SET read_at=/);
  assert.match(customers, /if \(status !== "closed"\) throw new Error\("invalid_thread_status"\)/);
  assert.match(customers, /UPDATE support_messages SET read_at=COALESCE\(read_at,\?\) WHERE thread_id=\?/);
  assert.match(customers, /if \(!thread \|\| thread\.status === "closed"\) throw new Error\("thread_not_found"\)/);
});

test("closed tickets are excluded from admin queues and message retrieval", () => {
  assert.match(customers, /WHERE t\.status!='closed'/);
  assert.match(customers, /WHERE id=\? AND status!='closed'/);
  assert.match(customers, /if \(!thread \|\| thread\.status === "closed"\) throw new Error\("thread_not_found"\)/);
  assert.match(customers, /if \(status === "closed"\) statements\.push\(env\.ORDERS_DB\.prepare\("UPDATE support_messages SET read_at=COALESCE/);
});

test("ticket deletion is owner-scoped for customers and permission-gated for admins", () => {
  assert.match(customers, /DELETE FROM support_threads WHERE id=\? AND user_id=\?/);
  assert.match(customers, /DELETE FROM support_threads WHERE id=\?/);
  assert.match(worker, /deleteCustomerThread\(env,user\.id,threadMatch\[1\]\)/);
  assert.match(worker, /if \(!permitted\("orders:delete"\)\) return json\(\{ error: "forbidden" \}, 403, headers\)/);
  assert.match(worker, /deleteAdminSupportThread\(env,supportMatch\[1\]\)/);
});

test("customer UI keeps a closed-ticket archive with deletion and no reopen action", () => {
  assert.match(account, /item\.status==='closed'\)\{const remove=/);
  assert.match(account, /method:'DELETE'/);
  assert.match(account, /activeThreadStatus==='closed'/);
  assert.doesNotMatch(account, /data-ticket-reopen|changeTicketStatus\('open'\)/);
  assert.match(accountPanel, /data-ticket-delete/);
  assert.doesNotMatch(accountPanel, /data-ticket-reopen/);
});

test("admin UI provides a close-without-reply path and deletion controls", () => {
  assert.match(admin, /بسته و خروج از چرخه پشتیبانی/);
  assert.match(admin, /status!=="closed"/);
  assert.match(admin, /deleteAdminTicket\(id,"support"\)/);
  assert.match(admin, /deleteAdminTicket\(id,"customer"\)/);
  const scripts = admin.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  for (const [index, script] of scripts.entries()) {
    assert.doesNotThrow(() => new Script(script, { filename: "admin.html#" + index }));
  }
});
