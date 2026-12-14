// Guard tests: paired MY-EN labels -> MY only; small explanations -> InfoTip.
// Run: node --test tests/labels.test.cjs
// English-only terminal output (Windows PowerShell renders Burmese as mojibake).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Windows paths use backslashes; normalize separators before comparing
// or joining, otherwise every check below silently misses on Windows.
const normalizeSep = (p) => String(p).split('\\').join('/');
const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, ...normalizeSep(rel).split('/')), 'utf8');

test('normalizeSep handles Windows backslash paths', () => {
  assert.equal(normalizeSep('src\\app\\login\\page.js'), 'src/app/login/page.js');
  assert.equal(normalizeSep('src/app/login/page.js'), 'src/app/login/page.js');
  assert.ok(normalizeSep('D:\\repo\\src\\components\\common\\InfoTip.js')
    .endsWith('src/components/common/InfoTip.js'));
});

test('InfoTip exists, is a tap toggle, and does not trigger card/link clicks', () => {
  const s = read('src/components/common/InfoTip.js');
  assert.match(s, /aria-expanded/);
  assert.match(s, /stopPropagation/);
  assert.match(s, /preventDefault/);
  assert.match(s, /role="note"/);
});

test('paired labels removed (MY only remains)', () => {
  const gone = [
    ['src/app/login/page.js', "label: 'Student'"],
    ['src/app/login/page.js', 'r.sub'],
    ['src/features/users/StudentHomePage.js', 'sublabel'],
    ['src/features/exam-records/StudentScoresPage.js', 'sublabel'],
    ['src/app/public-zone/page.js', '/ Shoutbox'],
    ['src/features/users/StaffNotesPage.js', 'Submit Record'],
    ['src/features/users/StudentProfilePage.js', '(Stream)'],
    ['src/features/hostel/HostelDirectoryPage.js', 'Male ('],
    ['src/features/timetable/TimetableExceptionsPage.js', '(All Classes)'],
    ['src/features/users/StaffPointsPage.js', 'Event / '],
    ['src/features/registry/StaffStudentDetailPage.js', 'Leave History ('],
    ['src/features/registry/ManagementRegistryPage.js', 'Myanmar Name ('],
    ['src/features/leave/StudentLeavePage.js', 'Reporter ('],
    ['src/features/leave/ManagementLeaveApprovalPage.js', '(Status)'],
    ['src/features/leave/ManagementLeaveApprovalPage.js', '(Mode)'],
    ['src/components/common/CacheControl.js', '(Full Refresh)'],
  ];
  for (const [file, needle] of gone) {
    assert.ok(!read(file).includes(needle), `${file} still contains paired label: ${needle}`);
  }
});

test('stored values preserved exactly (display text only changed)', () => {
  const leave = read('src/components/forms/LeaveEntryForm.js');
  assert.ok(leave.includes('value="Funeral ('));
  assert.ok(leave.includes('value="Personal Affair ('));
  assert.ok(leave.includes('value="Home Visit ('));
  const reg = read('src/features/registry/ManagementRegistryPage.js');
  assert.ok(reg.includes('<option value="ALL">'));
  assert.ok(reg.includes('<option value="School">'));
  assert.ok(reg.includes('<option value="Hostel">'));
  assert.ok(reg.includes('fkey='));
});

test('inline explanations moved under InfoTip at render sites', () => {
  const sites = [
    'src/app/public-zone/page.js',
    'src/features/users/ManagementDashboardPage.js',
    'src/features/registry/StaffPermissionsPage.js',
    'src/features/inventory/StaffInventoryPage.js',
    'src/features/fees/StaffFeesPage.js',
    'src/features/leave/components/StatCard.js',
    'src/features/hostel/HostelDashboardPage.js',
    'src/features/registry/SeasonalRulesPage.js',
  ];
  for (const file of sites) {
    assert.ok(read(file).includes('<InfoTip'), `${file} has no InfoTip`);
  }
  // desc text itself is kept (inside the tip), not deleted
  assert.ok(read('src/features/users/ManagementDashboardPage.js').includes('desc:'));
  assert.ok(read('src/features/registry/StaffPermissionsPage.js').includes('desc:'));
});

test('FAB (CacheControl floating button) still present', () => {
  assert.ok(read('src/components/common/CacheControl.js').includes('Floating Button'));
  assert.ok(read('src/app/management/layout.js').includes('components/common/'));
});
