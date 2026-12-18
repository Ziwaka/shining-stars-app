import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";

const HERE = path.dirname(fileURLToPath(import.meta.url));

// Windows paths must be normalised before any comparison: a path
// predicate fed backslash separators must behave exactly like the
// same path with forward slashes.
function normalizePath(p) {
  return String(p).replace(/\\/g, "/");
}
function isLayoutCssPath(p) {
  return normalizePath(p).endsWith("src/app/globals.css");
}

test("backslash Windows paths normalise before comparison", () => {
  assert.equal(isLayoutCssPath("src\\app\\globals.css"), true);
  assert.equal(isLayoutCssPath("D:\\school\\src\\app\\globals.css"), true);
  assert.equal(isLayoutCssPath("src/app/globals.css"), true);
  assert.equal(isLayoutCssPath("src\\app\\layout.js"), false);
  assert.equal(normalizePath("a\\b\\c"), "a/b/c");
});

const css = readFileSync(path.join(HERE, "..", "app", "globals.css"), "utf8");
const layoutSection = css.slice(css.indexOf("BIG-SCREEN COLUMN LAYOUT"));

test("breakpoints and rail widths match the approved spec", () => {
  assert.match(layoutSection, /@media \(min-width: 768px\)/);
  assert.match(layoutSection, /@media \(min-width: 1024px\)/);
  assert.match(layoutSection, /@media \(min-width: 1280px\)/);
  assert.match(layoutSection, /grid-template-columns: 200px/);
  assert.match(layoutSection, /grid-template-columns: 220px/);
  assert.match(layoutSection, /grid-template-columns: 248px/);
  assert.match(layoutSection, /minmax\(0, 880px\) 300px/);
  assert.match(layoutSection, /minmax\(0, 880px\) 320px/);
  assert.match(layoutSection, /\.ss-feed \{ max-width: 680px/);
  assert.match(layoutSection, /\.ss-form-col \{ max-width: 640px/);
});

test("phone layout is untouched by the column rules", () => {
  // Every shell/rail geometry rule must sit inside a min-width
  // media query; the only phone rules hide new elements.
  const phoneBlock = layoutSection.match(/@media \(max-width: 767px\) \{([\s\S]*?)\n\}/);
  assert.ok(phoneBlock, "phone media block exists");
  assert.match(phoneBlock[1], /\.ss-staff-rail \{ display: none; \}/);
  assert.doesNotMatch(phoneBlock[1], /grid-template-columns/);
  assert.match(layoutSection, /\.ss-person-detail \{ display: none; \}/);
  assert.match(layoutSection, /\.ss-comms-pinned \{ display: none !important; \}/);
  assert.match(layoutSection, /@media \(min-width: 768px\) \{ \.ss-person-card\[data-selected="true"\]/);
});

test("FAB stays floating and rails never print", () => {
  assert.match(layoutSection, /\.ss-fab \{ right: 28px !important; bottom: 28px !important; \}/);
  const printBlock = layoutSection.slice(layoutSection.indexOf("@media print"));
  assert.match(printBlock, /\.ss-nav, \.ss-rail-r, \.ss-fab, \.ss-staff-rail, \.ss-person-detail, \.ss-detail-overlay, \.ss-comms-pinned, \.ss-version-sheet-wrap, \.ss-version-toast \{ display: none !important; \}/);
  assert.match(printBlock, /table \{ width: 100% !important; \}/);
});

test("no root overflow is added by the layout section", () => {
  // v1.00.22: overflow-x: clip ONLY (stops the phone sideways pan
  // the user saw, keeps position:sticky working); never hidden/
  // auto/scroll and never overflow-y on the root.
  for (const m of layoutSection.matchAll(/(^|\n)\s*(html|body)\s*\{([^}]*)\}/g)) {
    assert.doesNotMatch(m[3], /overflow(-y)?\s*:/);
    assert.doesNotMatch(m[3], /overflow-x\s*:\s*(hidden|auto|scroll)/);
  }
  assert.match(css, /overflow-x: clip/);
});

test("fresh modern UI shapes and version bottom sheet exist", () => {
  assert.match(css, /FRESH MODERN UI/);
  assert.match(css, /\.ss-version-sheet-wrap \{[\s\S]*?align-items: flex-end/);
  assert.match(css, /\.ss-version-toast \{[\s\S]*?position: fixed/);
  assert.match(css, /border-radius: 26px/); // floating pill dock
  assert.match(css, /prefers-color-scheme: dark/);
  assert.doesNotMatch(css, /align-items: center; justify-content: center; padding: 1rem/);
});

test("nav hide rule is scoped to the management indicator, student icons stay visible", () => {
  // Regression guard (audit FAIL): a bare `.ss-nav-link > div` hide
  // rule also hid the student nav icon bubble (student/layout.js,
  // icon inside a direct-child div) on phone and rail. The rule
  // must target only the management active-indicator class.
  assert.doesNotMatch(css, /\.ss-nav-link > div\s*\{/);
  const scoped = css.match(/\.ss-nav-link > \.ss-nav-indicator \{ display: none !important; \}/g) || [];
  assert.equal(scoped.length, 2); // phone pill dock + big-screen rail
  const mgmt = readFileSync(path.join(HERE, "..", "app", "management", "layout.js"), "utf8");
  assert.match(mgmt, /className="ss-nav-indicator"/);
  const student = readFileSync(path.join(HERE, "..", "app", "student", "layout.js"), "utf8");
  assert.doesNotMatch(student, /ss-nav-indicator/);
  assert.match(student, /className="ss-nav-link"[\s\S]*?\{item\.icon\}/);
});
