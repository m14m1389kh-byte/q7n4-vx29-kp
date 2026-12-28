import test from "node:test";
import assert from "node:assert/strict";
import { cleanSocialLinks, validateSocialIcon } from "../src/social-policy.js";

test("cleanSocialLinks accepts legacy and uploaded icon paths", () => {
  const links = cleanSocialLinks([
    { id: "telegram", title: { fa: "تلگرام", en: "Telegram" }, url: "https://t.me/example", icon: "telegram.png" },
    { id: "custom", title: { fa: "شبکه دلخواه", en: "Custom" }, url: "", icon: "media/social-icons/custom.webp" },
  ]);
  assert.equal(links.length, 2);
  assert.equal(links[1].icon, "media/social-icons/custom.webp");
});

test("cleanSocialLinks rejects duplicate ids and unsafe icon paths", () => {
  assert.equal(cleanSocialLinks([
    { id: "same", title: { fa: "اول" } },
    { id: "same", title: { fa: "دوم" } },
  ]), null);
  assert.equal(cleanSocialLinks([{ id: "x", title: { fa: "شبکه" }, icon: "media/../secret.png" }]), null);
});

test("validateSocialIcon validates MIME, signature, size and deterministic path", () => {
  const png = Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0,0,0,0,0]);
  assert.deepEqual(validateSocialIcon({ id: "my-network", mime: "image/png", bytes: png }), {
    path: "media/social-icons/my-network.png", extension: "png", mime: "image/png", bytes: 16,
  });
  assert.throws(() => validateSocialIcon({ id: "my-network", mime: "image/jpeg", bytes: png }), /invalid_social_icon_file/);
  assert.throws(() => validateSocialIcon({ id: "../bad", mime: "image/png", bytes: png }), /invalid_social_icon_id/);
});
