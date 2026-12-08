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

const { normalizeGradeKey } = await loadHelpers("gradeKey.js", ["normalizeGradeKey"]);
const { isActiveStudent, classifyResidence, coerceSnapshotCounts } = await loadHelpers("studentCounts.js", ["isActiveStudent", "classifyResidence", "coerceSnapshotCounts"]);
const { parseLeaveDate, calcLeaveDays, displayLeaveDays } = await loadHelpers("duration.js", ["parseLeaveDate", "calcLeaveDays", "displayLeaveDays"]);
const { isPIIField } = await loadHelpers("pii.js", ["isPIIField"]);

// (a) GRADE KEY - shared cases with GAS _normGradeKey.
test("grade keys: canonical rule", () => {
  assert.equal(normalizeGradeKey("Grade 1"), "1");
  assert.equal(normalizeGradeKey("G1"), "1");
  assert.equal(normalizeGradeKey("1"), "1");
  assert.equal(normalizeGradeKey("၁"), "1");
  assert.equal(normalizeGradeKey("G12A"), "12A");
  assert.equal(normalizeGradeKey("Grade 12A"), "12A");
  assert.equal(normalizeGradeKey("KG"), "KG");
  assert.equal(normalizeGradeKey("kg"), "KG");
  assert.equal(normalizeGradeKey("  Grade 2  "), "2");
  assert.equal(normalizeGradeKey("GRADE1"), "1");
  assert.equal(normalizeGradeKey("ABC"), "");
  assert.equal(normalizeGradeKey(""), "");
});

// (b) COUNTS - shared rule with GAS _isActiveStatus / _hostelBucket.
test("active status and residence: canonical rule", () => {
  assert.equal(isActiveStudent({ Status: true }), true);
  assert.equal(isActiveStudent({ Status: "TRUE " }), true);
  assert.equal(isActiveStudent({ Status: "active" }), true);
  assert.equal(isActiveStudent({ Status: "1" }), true);
  assert.equal(isActiveStudent({ Status: 1 }), true);
  assert.equal(isActiveStudent({ Status: "YES" }), true);
  assert.equal(isActiveStudent({ Status: "FALSE" }), false);
  assert.equal(isActiveStudent({ Status: "" }), false);
  assert.equal(isActiveStudent({}), false);
  assert.equal(classifyResidence({ "School/Hostel": "Hostel " }), "hostel");
  assert.equal(classifyResidence({ "School/Hostel": "Boarding House" }), "hostel");
  assert.equal(classifyResidence({ "School/Hostel": "SCHOOL" }), "day");
  assert.equal(classifyResidence({ "School/Hostel": "Day Scholar" }), "day");
  assert.equal(classifyResidence({ "School/Hostel": "" }), "day");
  assert.equal(classifyResidence({ "School/Hostel": "Other" }), "day");
  assert.equal(classifyResidence({}), "day");
});
test("snapshot coercion fails closed on malformed payloads", () => {
  assert.equal(coerceSnapshotCounts(null), null);
  assert.equal(coerceSnapshotCounts({}), null);
  assert.equal(coerceSnapshotCounts({ total: 4, active: 3 }), null);
  const ok = coerceSnapshotCounts({ total: 6, active: 4, archived: 2, male: 1, female: 2, unknownSex: 1, hostel: 2, school: 2, unknownHostel: 0, gradeCounts: { "1": 2 } });
  assert.equal(ok.day, 2);
  assert.equal(ok.unknownHostel, 0);
  assert.deepEqual(ok.gradeCounts, { "1": 2 });
});

// (c) DURATION - shared rule with GAS _toISODate / _computeLeaveDays.
test("duration: 2-digit years and month names rejected, half/period gated", () => {
  assert.equal(parseLeaveDate("26/01/26"), null);
  assert.equal(parseLeaveDate("01/02/26"), null);
  assert.equal(parseLeaveDate("26 Jan 2026"), null);
  assert.equal(parseLeaveDate("2026-01-26T05:00:00"), Date.UTC(2026, 0, 26));
  assert.equal(parseLeaveDate("26/01/2026"), Date.UTC(2026, 0, 26));
  assert.equal(calcLeaveDays("", "2026-01-26", "HALF"), null);
  assert.equal(calcLeaveDays("", "2026-01-26", "PERIOD"), null);
  assert.equal(calcLeaveDays("2026-01-26", "2026-01-26", "HALF"), 0.5);
  assert.equal(calcLeaveDays("2026-01-26", "2026-01-26", "PERIOD"), 0);
  assert.equal(calcLeaveDays("2026-01-26", "2026-01-25", "HALF"), null);
  assert.equal(displayLeaveDays({ Start_Date: "2026-01-26", End_Date: "2026-01-28", Total_Days: 730486, Leave_Mode: "Full" }), 3);
});

// (d) PII - exact GAS _scrubStudentPII patterns.
test("PII fields mirror the GAS deny list", () => {
  assert.equal(isPIIField("Father's Phone"), true);
  assert.equal(isPIIField("Mother's Phone"), true);
  assert.equal(isPIIField("Guardian's Phone"), true);
  assert.equal(isPIIField("Student's Phone"), true);
  assert.equal(isPIIField("Full Address"), true);
  assert.equal(isPIIField("Address & Street"), true);
  assert.equal(isPIIField("Township"), true);
  assert.equal(isPIIField("Town/City"), true);
  assert.equal(isPIIField("NRC Identity"), true);
  assert.equal(isPIIField("Date of Birth"), true);
  assert.equal(isPIIField("DOB"), true);
  assert.equal(isPIIField("Nationality"), true);
  assert.equal(isPIIField("Religion"), true);
  assert.equal(isPIIField("Father's Occupation"), true);
  assert.equal(isPIIField("Emergency Contact"), true);
  assert.equal(isPIIField("မိဘဖုန်း"), true);
  assert.equal(isPIIField("Ward / Quarter"), false);
  assert.equal(isPIIField("Name"), false);
  assert.equal(isPIIField("Email"), false);
  assert.equal(isPIIField("Grade"), false);
});
