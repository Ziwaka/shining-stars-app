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

const { calcLeaveDays, displayLeaveDays, parseLeaveDate, clampStoredDays } = await loadHelpers("duration.js", ["calcLeaveDays", "displayLeaveDays", "parseLeaveDate", "clampStoredDays"]);

test("normal range is inclusive", () => {
  assert.equal(calcLeaveDays("2026-01-01", "2026-01-03", "FULL"), 3);
  assert.equal(calcLeaveDays("2026-01-01", "2026-01-01", "FULL"), 1);
});
test("end before start is rejected", () => {
  assert.equal(calcLeaveDays("2026-01-03", "2026-01-01", "FULL"), null);
});
test("invalid dates are rejected", () => {
  assert.equal(calcLeaveDays("not-a-date", "2026-01-01", "FULL"), null);
  assert.equal(calcLeaveDays("2026-02-30", "2026-03-01", "FULL"), null);
  assert.equal(parseLeaveDate(""), null);
  assert.equal(parseLeaveDate("26/01/26"), null);
  assert.equal(parseLeaveDate("01/02/26"), null);
  assert.equal(parseLeaveDate("26 Jan 2026"), null);
});
test("DD/MM/YYYY is day-first", () => {
  assert.equal(calcLeaveDays("01/02/2026", "03/02/2026", "FULL"), 3);
  assert.equal(parseLeaveDate("03/02/2026"), Date.UTC(2026, 1, 3));
});
test("half-day and period modes", () => {
  assert.equal(calcLeaveDays("2026-01-01", "2026-01-01", "HALF"), 0.5);
  assert.equal(calcLeaveDays("2026-01-01", "2026-01-05", "HALF"), 0.5);
  assert.equal(calcLeaveDays("2026-01-01", "2026-01-05", "PERIOD"), 0);
  assert.equal(calcLeaveDays("2026-01-01", "2026-01-05", "Half Day"), 0.5);
});
test("730486 regression: a stored value is never trusted", () => {
  assert.equal(displayLeaveDays({ Start_Date: "2026-01-01", End_Date: "2026-01-03", Total_Days: 730486 }), 3);
  assert.equal(displayLeaveDays({ Start_Date: "bad", End_Date: "", Total_Days: 730486 }), 365);
  assert.equal(clampStoredDays(730486), 365);
  assert.equal(clampStoredDays(0.5), 0.5);
});
test("clamp caps long ranges", () => {
  assert.equal(calcLeaveDays("2025-01-01", "2026-12-31", "FULL"), 365);
});
