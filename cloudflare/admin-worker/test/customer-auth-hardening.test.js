import test from "node:test";
import assert from "node:assert/strict";
import { customerLogin } from "../src/customers.js";

function makeDb() {
  const counts = new Map();
  const statements = [];
  const keyOf = (attemptKey, kind) => attemptKey + "|" + kind;
  function statement(sql, values) {
    return {
      sql,
      values,
      async first() {
        if (sql.includes("COUNT(*)") && sql.includes("kind='login'")) return { total: counts.get(keyOf(values[0], "login")) || 0 };
        if (sql.includes("COUNT(*)") && sql.includes("kind='login-ip'")) return { total: counts.get(keyOf(values[0], "login-ip")) || 0 };
        if (sql.includes("FROM customer_users")) return null;
        throw new Error("unexpected_first_query");
      },
      async run() {
        statements.push({ sql, values });
        return { meta: { changes: 0 } };
      }
    };
  }
  return {
    statements,
    counts,
    prepare(sql) {
      return { bind(...values) { return statement(sql, values); } };
    },
    async batch(items) {
      for (const item of items) {
        statements.push({ sql: item.sql, values: item.values });
        if (item.sql.startsWith("INSERT INTO customer_auth_attempts")) {
          const kind = item.sql.includes("'login-ip'") ? "login-ip" : "login";
          const key = keyOf(item.values[0], kind);
          counts.set(key, (counts.get(key) || 0) + 1);
        }
      }
      return items.map(() => ({ meta: { changes: 1 } }));
    }
  };
}

test("customer login enforces an IP-wide limit across different email addresses", async () => {
  const db = makeDb();
  const env = { ORDERS_DB: db, SESSION_SECRET: "test-session-secret" };
  for (let i = 0; i < 30; i++) {
    await assert.rejects(
      customerLogin({ email: `person-${i}@example.test`, password: "wrong-password" }, env, "203.0.113.10"),
      { message: "invalid_credentials" }
    );
  }
  await assert.rejects(
    customerLogin({ email: "different-address@example.test", password: "wrong-password" }, env, "203.0.113.10"),
    { message: "rate_limited" }
  );
  const ipKeys = db.statements
    .filter(item => item.sql.includes("'login-ip'"))
    .map(item => item.values[0]);
  assert.equal(new Set(ipKeys).size, 1);
  assert.equal(ipKeys.length, 30);
});

test("customer login rejects oversized passwords before querying user hashes", async () => {
  const db = makeDb();
  const env = { ORDERS_DB: db, SESSION_SECRET: "test-session-secret" };
  await assert.rejects(
    customerLogin({ email: "person@example.test", password: "x".repeat(257) }, env, "203.0.113.11"),
    { message: "invalid_credentials" }
  );
  assert.equal(db.statements.some(item => item.sql.includes("FROM customer_users")), false);
  assert.equal(db.statements.filter(item => item.sql.includes("'login-ip'")).length, 1);
});
