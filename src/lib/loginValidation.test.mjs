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

const { validateLoginFields } = await loadHelpers("loginValidation.js", ["validateLoginFields"]);

test("both empty is rejected (validation is role-independent)", () => {
  const r = validateLoginFields("", "");
  assert.equal(r.valid, false);
  assert.equal(r.usernameError, "သုံးစွဲသူအမည် ထည့်ပါ");
  assert.equal(r.passwordError, "စကားဝှက် ထည့်ပါ");
});
test("empty username only", () => {
  const r = validateLoginFields("", "secret");
  assert.equal(r.valid, false);
  assert.equal(r.usernameError, "သုံးစွဲသူအမည် ထည့်ပါ");
  assert.equal(r.passwordError, "");
});
test("empty password only", () => {
  const r = validateLoginFields("user1", "");
  assert.equal(r.valid, false);
  assert.equal(r.usernameError, "");
  assert.equal(r.passwordError, "စကားဝှက် ထည့်ပါ");
});
test("whitespace-only counts as empty", () => {
  const r = validateLoginFields("   ", "   ");
  assert.equal(r.valid, false);
});
test("valid credentials pass", () => {
  const r = validateLoginFields("user1", "pw");
  assert.equal(r.valid, true);
  assert.equal(r.usernameError, "");
  assert.equal(r.passwordError, "");
});
test("surrounding spaces are trimmed", () => {
  const r = validateLoginFields("  user1  ", "  pw  ");
  assert.equal(r.valid, true);
});
