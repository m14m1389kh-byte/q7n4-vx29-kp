import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../../../", import.meta.url);
const worker = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const admin = readFileSync(new URL("public/admin/index.html", root), "utf8");
const base = readFileSync(new URL("src/layouts/Base.astro", root), "utf8");
const editor = readFileSync(new URL("src/scripts/content-editor.ts", root), "utf8");
const store = JSON.parse(readFileSync(new URL("public/data/content-overrides.json", root), "utf8"));

test("visual editor is available only through the authorized admin content permission", () => {
  assert.match(admin, /data-view="content"/);
  assert.match(admin, /id="contentView"/);
  assert.match(admin, /view==="content"&&!can\("content:update"\)/);
  assert.ok(admin.includes("window.location.assign(\"../fa/?asfiyae-edit=1\")"));
  assert.match(worker, /path === "\/api\/site\/content" && request\.method === "PUT"/);
  assert.match(worker, /permitted\("content:update"\)/);
  assert.match(worker, /permitted\("content:read"\) && !permitted\("content:update"\)/);
});

test("visual editor publishes bounded text-only changes through GitHub Pages", () => {
  assert.match(worker, /data\.changes\.length > 300/);
  assert.match(worker, /totalLength > 100000/);
  assert.match(worker, /text\.length > 5000/);
  assert.match(worker, /createPortfolioCommit\(/);
  assert.match(worker, /site_content_updated/);
  assert.match(editor, /contentEditable = 'plaintext-only'/);
  assert.ok(editor.includes("API + '/api/me'"));
  assert.ok(editor.includes("access.permissions?.includes('content:update')"));
  assert.match(editor, /\/api\/site\/content/);
  assert.match(editor, /\/api\/publish-status\?sha=/);
  assert.match(editor, /data\/content-overrides\.json/);
  assert.match(base, /\.\.\/scripts\/content-editor/);
  assert.equal(store.version, 1);
  assert.ok(store.updatedAt === null || (typeof store.updatedAt === 'string' && !Number.isNaN(Date.parse(store.updatedAt))));
  assert.ok(store.entries && typeof store.entries === 'object' && !Array.isArray(store.entries));
  for (const [key, value] of Object.entries(store.entries)) {
    assert.equal(typeof key, 'string');
    assert.equal(typeof value, 'string');
  }
});

test("public pages apply saved text overrides without enabling edit controls", () => {
  assert.match(editor, /applyOverrides\(\)/);
  assert.match(editor, /if \(EDIT_MODE\)/);
  assert.match(editor, /elementKey\(element\)/);
  assert.match(editor, /element\.textContent = overrides\[key\]/);
  assert.match(admin, /openContentEditor/);
});
