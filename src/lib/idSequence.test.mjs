import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
async function loadHelpers(file, names) {
  const src = readFileSync(path.join(HERE, file), "utf8");
  const body = src.replace(/^export function /gm, "function ").replace(/^export const /gm, "const ");
  const url = "data:text/javascript," + encodeURIComponent(body + "\nexport { " + names.join(", ") + " };");
  return import(url);
}

import { test } from "node:test";
import assert from "node:assert/strict";

const { parseStudentId, findSequenceGaps, formatSeq } = await loadHelpers("idSequence.js", ["parseStudentId", "findSequenceGaps", "formatSeq"]);

test("parses Grade 1 and KG ids", () => {
  assert.deepEqual(parseStudentId("26/G1/009"), { year: "26", gradeKey: "1", seq: 9, raw: "26/G1/009" });
  assert.deepEqual(parseStudentId("26/KG/020"), { year: "26", gradeKey: "KG", seq: 20, raw: "26/KG/020" });
  assert.equal(parseStudentId("26/G12A/001").gradeKey, "12");
  assert.equal(parseStudentId("bad"), null);
  assert.equal(parseStudentId("26/G13/001"), null);
});
test("finds the 009 gap with archived rows included", () => {
  const rows = [
    { "Enrollment No.": "26/G1/007", Status: true },
    { "Enrollment No.": "26/G1/008", Status: true },
    { "Enrollment No.": "26/G1/010", Status: false },
    { "Enrollment No.": "26/G1/011", Status: true },
    { "Enrollment No.": "26/G2/001", Status: true }
  ];
  const g = findSequenceGaps(rows, "1");
  assert.deepEqual(g.missing, [9]);
  assert.equal(g.min, 7);
  assert.equal(g.max, 11);
  assert.deepEqual(g.duplicates, []);
});
test("duplicates are reported, not hidden", () => {
  const rows = [
    { "Enrollment No.": "26/G1/001" },
    { "Enrollment No.": "26/G1/001" },
    { "Enrollment No.": "26/G1/002" }
  ];
  assert.deepEqual(findSequenceGaps(rows, "1").duplicates, [1]);
});
test("formats sequence numbers", () => {
  assert.equal(formatSeq(9), "009");
  assert.equal(formatSeq(20), "020");
});
