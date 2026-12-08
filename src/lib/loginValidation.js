// Empty-credential validation (v1.00.00). Pure function, unit tested.
// The login page has no <form>, so the `required` attributes never block;
// this check runs before ANY fetch. Both fields empty -> both errors.
export function validateLoginFields(username, password) {
  const u = String(username == null ? '' : username).trim();
  const p = String(password == null ? '' : password).trim();
  const usernameError = u ? '' : 'သုံးစွဲသူအမည် ထည့်ပါ';
  const passwordError = p ? '' : 'စကားဝှက် ထည့်ပါ';
  return { usernameError: usernameError, passwordError: passwordError, valid: Boolean(u && p) };
}
