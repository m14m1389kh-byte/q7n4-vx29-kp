import test from "node:test";
import assert from "node:assert/strict";
import { createMatcher } from "../../../src/utils/assistant-engine.ts";

const matcher = createMatcher([
  { id: "price", phrases: ["هزینه کار چقدر است؟", "قیمت ساخت ویدیو چقدر است؟"] },
  { id: "video", phrases: ["ویدیو هم می‌سازید؟", "تولید فیلم و کلیپ"] },
  { id: "time", phrases: ["تحویل کار چقدر طول می‌کشد؟", "مدت انجام پروژه"] },
  { id: "contact", phrases: ["چطور با شما تماس بگیرم؟", "راه ارتباطی"] },
]);

test("recognizes Persian paraphrases through concept synonyms", () => {
  assert.deepEqual(matcher("برای تولید فیلم چقدر باید پرداخت کنم؟"), { type: "answer", id: "price" });
  assert.deepEqual(matcher("کلیپ هم درست می‌کنید؟"), { type: "answer", id: "video" });
  assert.deepEqual(matcher("مدت آماده شدن پروژه چقدره؟"), { type: "answer", id: "time" });
  assert.deepEqual(matcher("از چه راهی می‌تونم باهاتون ارتباط داشته باشم؟"), { type: "answer", id: "contact" });
});

test("recognizes English synonyms without weakening language normalization", () => {
  const english = createMatcher([{ id: "price", phrases: ["How much does it cost?"] }]);
  assert.deepEqual(english("What is the price?"), { type: "answer", id: "price" });
});

test("does not force a low-confidence or ambiguous answer", () => {
  assert.deepEqual(matcher("آب و هوا امروز چطور است؟"), { type: "none" });
  const ambiguous = createMatcher([
    { id: "price", phrases: ["هزینه سفارش ویدیو چقدر است؟"] },
    { id: "time", phrases: ["زمان تحویل ویدیو چقدر است؟"] },
  ]);
  const result = ambiguous("هزینه و زمان تحویل ویدیو چقدر است؟");
  assert.notEqual(result.type, "answer");
});
