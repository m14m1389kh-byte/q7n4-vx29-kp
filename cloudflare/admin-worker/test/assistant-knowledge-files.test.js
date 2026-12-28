import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../../../", import.meta.url);
const worker = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const admin = readFileSync(new URL("public/admin/index.html", root), "utf8");
const assistant = readFileSync(new URL("src/scripts/assistant.ts", root), "utf8");

test("assistant knowledge API preserves legacy content and aggregates managed files for the public assistant", () => {
  assert.match(worker, /assistant:knowledge:files/);
  assert.match(worker, /assistant:knowledge:file:/);
  assert.match(worker, /contents\.filter\(Boolean\).*join/);
  assert.match(assistant, /api\/assistant\/knowledge/);
});

test("multi-file knowledge management is restricted to the assistant knowledge permission", () => {
  const route = worker.slice(worker.indexOf('path === "/api/assistant/knowledge/files"'), worker.indexOf('path === "/api/site/theme" && request.method === "PUT"'));
  assert.equal((route.match(/permitted\("assistant:knowledge"\)/g) || []).length, 3);
  assert.match(route, /knowledge_file_limit_reached/);
  assert.match(route, /300 \* 1024/);
  assert.match(route, /knowledge_file_not_found/);
  assert.match(route, /recordSecurityEvent/);
});

test("knowledge manager supports multiple Markdown files, preview, and confirmed deletion", () => {
  assert.match(admin, /id="knowledgeFile"[^>]*multiple/);
  assert.match(admin, /id="knowledgeFiles"/);
  assert.match(admin, /api\/assistant\/knowledge\/files/);
  assert.match(admin, /preview\.textContent=file\.markdown/);
  assert.match(admin, /confirm\("فایل/);
  assert.match(admin, /method:"DELETE"/);
});
