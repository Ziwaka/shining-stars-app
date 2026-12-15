// v1.00.15 component polish + compact + page transition CSS gates.
// Reads globals.css / template.js as text; path handling normalises
// Windows backslash separators before comparing (Windows-only user).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export function normaliseRel(p) {
  return String(p).replace(/\\/g, '/').replace(/^\.\//, '');
}
export function isGlobalsCss(p) {
  return normaliseRel(p).endsWith('src/app/globals.css');
}
const cssPath = path.join(here, '..', 'app', 'globals.css');
const css = fs.readFileSync(cssPath, 'utf8');
const template = fs.readFileSync(path.join(here, '..', 'app', 'template.js'), 'utf8');

test('backslash Windows paths normalise', () => {
  assert.equal(normaliseRel('src\\app\\globals.css'), 'src/app/globals.css');
  assert.equal(isGlobalsCss('D:\\ShiningStarsApp\\shining-stars-app\\src\\app\\globals.css'), true);
  assert.equal(isGlobalsCss('src/app/globals.css'), true);
  assert.equal(isGlobalsCss('src\\app\\layout.js'), false);
  assert.equal(isGlobalsCss(cssPath), true);
});

test('compact spacing remap present', () => {
  assert.ok(css.includes('COMPONENT POLISH + COMPACT (v1.00.15)'));
  assert.ok(css.includes('main .p-6  { padding: 14px !important; }'));
  assert.ok(css.includes('main .p-8  { padding: 18px !important; }'));
  assert.ok(css.includes('main .gap-6 { gap: 14px !important; }'));
  assert.ok(css.includes('[style*="padding: 60px 0px"]'));
  assert.ok(css.includes('padding: 28px 0 !important;'));
});

test('component system present (buttons/inputs/tables/badges/modals)', () => {
  assert.ok(css.includes('main button:active:not(:disabled) { transform: scale(0.97); }'));
  assert.ok(css.includes('main input:focus, main select:focus, main textarea:focus'));
  assert.ok(css.includes('main table thead th'));
  assert.ok(css.includes('font-variant-numeric: tabular-nums;'));
  assert.ok(css.includes('main span.rounded-full:not([class*="w-"])'));
  assert.ok(css.includes('@keyframes ss-modal-pop'));
  assert.ok(css.includes('accent-color: #d97706;'));
});

test('page transition: template wrapper + keyframes + reduced motion', () => {
  assert.ok(template.includes('className="ss-page-enter"'));
  assert.ok(css.includes('.ss-page-enter'));
  assert.ok(css.includes('@keyframes ss-page-in'));
  assert.ok(css.includes('animation: ss-page-in 0.24s var(--ss-ease) backwards;'));
  // fill backwards only: a forwards fill would trap fixed FAB/dock
  assert.ok(!css.includes('ss-page-in 0.24s var(--ss-ease) both'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
});

test('no bare > div hide regression (student nav icons stay visible)', () => {
  assert.ok(!/\.ss-nav-link > div\s*\{[^}]*display:\s*none/.test(css));
  assert.ok(css.includes('.ss-nav-link > .ss-nav-indicator { display: none !important; }'));
});

test('FAB and dock rules survive the polish layer', () => {
  assert.ok(css.includes('.ss-fab {'));
  assert.ok(css.includes('@media (max-width: 767px) { .ss-fab { bottom: 104px !important; } }'));
  assert.ok(css.includes('.ss-shell > header { padding: 8px 14px !important; }'));
});
