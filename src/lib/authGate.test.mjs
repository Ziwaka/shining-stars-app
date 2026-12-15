// Regression lock (v1.00.15): tapping Leave Hub bounced to Log in
// because AuthGate revalidated the session on every navigation and
// destroyed it on ANY validateSession failure, including transient
// network/GAS-timeout failures. Transient failures must retry once
// and then keep the session; only explicit rejection clears it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export function normaliseRel(p) {
  return String(p).replace(/\\/g, '/').replace(/^\.\//, '');
}
export function isAuthGate(p) {
  return normaliseRel(p).endsWith('src/features/users/auth/AuthGate.js');
}
const gatePath = path.join(here, '..', 'features', 'users', 'auth', 'AuthGate.js');
const src = fs.readFileSync(gatePath, 'utf8');

test('backslash Windows paths normalise', () => {
  assert.equal(isAuthGate('D:\\ShiningStarsApp\\shining-stars-app\\src\\features\\users\\auth\\AuthGate.js'), true);
  assert.equal(isAuthGate('src/features/users/auth/AuthGate.js'), true);
  assert.equal(isAuthGate('src\\features\\users\\auth\\authStorage.js'), false);
  assert.equal(isAuthGate(gatePath), true);
});

test('transient validate failure retries and never clears the session', () => {
  assert.ok(src.includes("kind: 'transient'"));
  assert.ok(src.includes("outcome.kind === 'transient'"));
  // one retry before deciding
  assert.ok(src.includes('setTimeout(resolve, 800)'));
  const transientBranch = src.slice(
    src.indexOf("if (outcome.kind === 'transient')"),
    src.indexOf("if (outcome.kind === 'rejected')"));
  assert.ok(transientBranch.length > 0);
  assert.ok(!transientBranch.includes('clearStoredUser'),
    'transient branch must not clear the stored session');
  assert.ok(transientBranch.includes('setReady(true)'),
    'transient branch renders with the stored profile');
});

test('explicit rejection still clears and redirects to login', () => {
  assert.ok(src.includes("kind: 'rejected'"));
  const rejectedBranch = src.slice(
    src.indexOf("if (outcome.kind === 'rejected')"),
    src.indexOf('const result = outcome.result;'));
  assert.ok(rejectedBranch.includes('clearStoredUser()'));
  assert.ok(rejectedBranch.includes('router.replace(redirectTo)'));
});

test('network throw is transient, not a logout', () => {
  const attempt = src.slice(src.indexOf('const attemptOnce = async'), src.indexOf('const validate = async'));
  assert.ok(attempt.includes('catch (err)'));
  assert.ok(attempt.includes("return { kind: 'transient', result: null };"));
  assert.ok(!attempt.includes('clearStoredUser'));
});
