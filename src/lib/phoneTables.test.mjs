import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";

// v1.00.23 locks: dense tables are phone cards / day dropdowns,
// never sideways scroll and never 11px crammed; print keeps the
// full week; the bottom bar labels stay on one line.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (...p) => readFileSync(path.join(HERE, "..", ...p), "utf8");
const css = read("app", "globals.css");
const section = css.slice(css.indexOf("DENSE TABLES, PROPER PHONE DESIGN"));

test("card/day rules are phone screen only, print untouched", () => {
  assert.match(section, /@media screen and \(max-width: 767px\)/);
  assert.doesNotMatch(section, /@media print/);
  assert.match(section, /\.ss-phone-only \{ display: none; \}/);
  assert.match(section, /td\.ss-day-off \{ display: none !important; \}/);
  assert.match(section, /content: attr\(data-label\)/);
  assert.match(section, /font-size: 14px !important/);
  assert.doesNotMatch(section, /overflow-x:\s*(auto|scroll)/);
});

test("bottom bar labels cannot wrap", () => {
  assert.match(section, /\.ss-nav-link span \{\s*\n\s*white-space: nowrap/);
  assert.match(section, /flex: 1 1 0; min-width: 0/);
  // icon span inside a div must not be shrunk to label size
  assert.match(section, /\.ss-nav-link > span:last-of-type/);
});

test("every dense table carries its phone design", () => {
  const cards = [
    ["features", "fees", "StaffFeesPage.js"],
    ["features", "exam-records", "ManagementExamRecordsPage.js"],
    ["features", "exam-records", "StaffExamRecordsPage.js"],
    ["features", "users", "ManagementPerformancePage.js"],
    ["features", "users", "StudentPerformancePage.js"],
    ["features", "users", "StaffAccessHubPage.js"],
    ["features", "registry", "StaffStudentDetailPage.js"],
  ];
  for (const f of cards) {
    const s = read(...f);
    assert.match(s, /ss-card-table/, f.join("/"));
    assert.match(s, /data-label=/, f.join("/"));
  }
  const days = [
    ["features", "timetable", "ManagementTimetablePage.js"],
    ["features", "timetable", "StaffTimetablePage.js"],
    ["features", "timetable", "StudentTimetablePage.js"],
    ["features", "calendar", "ManagementCalendarPage.js"],
    ["features", "calendar", "StaffCalendarPage.js"],
    ["features", "calendar", "StudentCalendarPage.js"],
  ];
  for (const f of days) {
    const s = read(...f);
    assert.match(s, /<PhoneDaySelect/, f.join("/"));
    assert.match(s, /ss-day-table/, f.join("/"));
    assert.match(s, /phoneDayClass\(day,/, f.join("/"));
  }
  // management print tables keep no day hiding class on their table
  const cal = read("features", "calendar", "ManagementCalendarPage.js");
  assert.equal((cal.match(/ss-day-table/g) || []).length, 2);
  assert.match(read("features", "users", "StaffAccessHubPage.js"), /data-testid="pop-toggle"/);
});

test("effectivePhoneDay picks a real day", async () => {
  // The component is JSX; test the same contract from its source
  // shape plus a local copy of the pure rule.
  const src = read("components", "common", "PhoneDaySelect.js");
  assert.match(src, /list\.includes\(picked\)/);
  assert.match(src, /list\.includes\(today\) \? today : list\[0\]/);
  const eff = (days, picked) => {
    const list = (days || []).filter(Boolean);
    if (!list.length) return "";
    if (picked && list.includes(picked)) return picked;
    const today = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][new Date().getDay()];
    return list.includes(today) ? today : list[0];
  };
  assert.equal(eff(["Monday", "Tuesday"], "Tuesday"), "Tuesday");
  assert.equal(eff(["Monday", "Tuesday"], "Nope") === "Nope", false);
  assert.equal(eff([], ""), "");
  assert.equal(eff(null, ""), "");
});

// Windows: path comparisons normalise backslashes first.
test("backslash paths normalise", () => {
  const norm = p => String(p).replace(/\\/g, "/");
  assert.equal(norm("src\\app\\globals.css").endsWith("src/app/globals.css"), true);
  assert.equal(norm("D:\\school\\src\\lib\\x.js"), "D:/school/src/lib/x.js");
});
