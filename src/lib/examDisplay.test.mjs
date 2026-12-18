// Canonical exam-name reconciliation (v1.00.18). Synthetic only.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const strip = (s) => s.replace(/^export function /gm, "function ").replace(/^export const /gm, "const ");
const names = ["EXAM_CANONICAL_NAMES","canonicalExamName","examDropdownOptions","normalizeExamSubject","normalizeExamSubjects","normalizeExamResultSubjects","examLetterFromPct"];
const src = strip(readFileSync(path.join(HERE, "examDisplay.js"), "utf8"));
const m = await import("data:text/javascript," + encodeURIComponent(src + "\nexport { " + names.join(", ") + " };"));
const imp = readFileSync(path.join(HERE, "examImport.js"), "utf8");

test("old sheet subjects fold to the exact set month tables match", () => {
  const old = ["Myanmar","English","Maths","Chemistry","Physics","Biology","Economics","လူမှု","လူမှုရေး","Social Studies","SS","မြန်မာ","ဘောဂ"];
  assert.deepEqual(old.map(m.normalizeExamSubject),
    ["Myan","Eng","Maths","Chem","Phys","Bio","Eco","Social","Social","Social","Social","Myan","Eco"]);
  assert.equal(m.normalizeExamSubject("ကျဘာသာ အရေအတွက်"), "");
  assert.equal(m.normalizeExamSubject("History"), "History");
  assert.deepEqual(m.normalizeExamSubjects(["Myanmar","Myan","Biology","ကျဘာသာ အရေအတွက်","လူမှု"]), ["Myan","Bio","Social"]);
});

test("May alias folds; dropdown always has May+October, never both Mays", () => {
  assert.equal(m.canonicalExamName("May Chapter End Test"), "May YKH Summer Classes Test");
  for (const cfg of [[], ["First Term Exam"], ["May Chapter End Test","July Chapter End Test"], null]) {
    const o = m.examDropdownOptions(cfg);
    assert.ok(o.includes("May YKH Summer Classes Test") && o.includes("October Midterm Test"));
    assert.ok(!o.includes("May Chapter End Test"));
    assert.equal(new Set(o).size, o.length);
  }
  assert.ok(m.examDropdownOptions(["First Term Exam"]).includes("First Term Exam"));
});

test("importer writes only canonical exam names, bare grade, canonical subjects", () => {
  for (const n of m.EXAM_CANONICAL_NAMES.slice(0, 3)) assert.ok(imp.includes(`examName: '${n}'`), n);
  assert.ok(imp.includes("const SUBJECT_ORDER = ['Myan', 'Eng', 'Maths', 'Chem', 'Phys', 'Bio', 'Eco', 'Social']"));
  // month tables key on MAY/JUL/OCT substrings
  assert.deepEqual(m.EXAM_CANONICAL_NAMES.slice(0,3).map((n) => ["MAY","JUL","OCT"].find((k) => n.toUpperCase().includes(k))), ["MAY","JUL","OCT"]);
});

test("results subjects dedupe by canonical key, pseudo-subject dropped", () => {
  const [s] = m.normalizeExamResultSubjects([{ Student_ID: "S1", subjects: { Myanmar: {score:1}, Myan: {score:2}, "လူမှု": {score:3}, "ကျဘာသာ အရေအတွက်": {score:0} } }]);
  assert.deepEqual(Object.keys(s.subjects).sort(), ["Myan","Social"]);
  assert.equal(s.subjects.Myan.score, 2);
});
