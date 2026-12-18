// v1.00.17 universal person search — unit proof.
// Run: node --test src/lib/search10017.test.mjs
// English-only terminal output (Windows PowerShell mojibake rule).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  personMatchRow, personMatchFields, personSearchFields,
  directoryPersonFields, nameIdFields, universalRowFields,
  digitsOf, isPhoneLikeQuery, isSearchExcludedKey,
} from './personSearch.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// Windows paths use backslashes; normalise separators before any
// path comparison, otherwise checks silently miss on Windows.
const normalizeSep = (p) => String(p).split('\\').join('/');
const read = (rel) => fs.readFileSync(path.join(ROOT, ...normalizeSep(rel).split('/')), 'utf8');

const student = {
  'အမည်': 'မောင်အောင်ခန့်',
  'Name (ALL CAPITAL)': 'AUNG KHANT',
  'Enrollment No.': 'ENR-2001',
  'Registration No.': 'REG-9988',
  Student_ID: 'STU1001',
  Grade: '7', Section: 'B', Class: '7B', House: 'Ruby', Steam: 'Bio',
  'School/Hostel': 'Hostel', Sex: 'Male', Status: true,
  "Father's Name": 'U Than Shwe',
  "Mother's Name": 'Daw May Thu',
  "Guardian's Name": 'U Ba Hla',
  'Transferred from': 'BEHS No.2 Taunggyi',
  'Previous School': 'BEHS No.2 Taunggyi',
  Phone: '09-777-123-456',
  "Father's Phone": '09 444 555 666',
  "Parents' Phone": '+959250001111',
  Address: 'No.12, Cherry Street',
  'Town/City': 'Taunggyi',
  'Date of Birth': '2012-03-04',
  Religion: 'Buddhist',
  Photo_URL: 'https://res.cloudinary.com/demo/secretphoto.jpg',
  Password: 'hunter2secret',
  _rowIndex: 42,
};
const staff = {
  Staff_ID: 'STF-9', Username: 'daw.may', Name: 'Daw May Thu',
  'အမည်': 'ဒေါ်မေသူ', Position: 'Senior Teacher', Department: 'Science',
  Phone: '09-888-222-333', Viber_Phone: '09-888-222-333',
  Email: 'may.thu@example.com', Address: 'Ward 5, Taunggyi',
  Qualification: 'B.Ed', Basic_Salary: 450000, Password: 'staffsecret',
  Status: true,
};

test('universal: father/mother/guardian name finds the student', () => {
  assert.equal(personMatchRow(student, 'Than Shwe'), true);
  assert.equal(personMatchRow(student, 'may thu'), true);
  assert.equal(personMatchRow(student, 'Ba Hla'), true);
  assert.equal(personMatchRow(student, 'အောင်ခန့်'), true); // Myanmar name
  assert.equal(personMatchRow(student, 'aung khant'), true); // English name
});

test('universal: previous school, address, town, registration, class', () => {
  assert.equal(personMatchRow(student, 'BEHS No.2'), true);
  assert.equal(personMatchRow(student, 'Cherry Street'), true);
  assert.equal(personMatchRow(student, 'Taunggyi'), true);
  assert.equal(personMatchRow(student, 'REG-9988'), true);
  assert.equal(personMatchRow(student, '9988'), true);
  assert.equal(personMatchRow(student, 'Ruby'), true);
  assert.equal(personMatchRow(student, 'Bio'), true);
  assert.equal(personMatchRow(student, 'Hostel'), true);
  assert.equal(personMatchRow(student, '2012-03'), true);
});

test('universal: phone partial in any format incl Myanmar digits', () => {
  assert.equal(personMatchRow(student, '777123'), true);
  assert.equal(personMatchRow(student, '09 777 123'), true);
  assert.equal(personMatchRow(student, '09777123456'), true);
  assert.equal(personMatchRow(student, '၀၉၇၇၇'), true);
  assert.equal(personMatchRow(student, '444555'), true); // father's phone
  assert.equal(personMatchRow(student, '9250001111'), true); // parents +95
  assert.equal(digitsOf('၀၉-၇၇၇'), '09777');
  assert.equal(isPhoneLikeQuery('09-777'), true);
  assert.equal(isPhoneLikeQuery('ENR-2001'), false); // ID path unchanged
  assert.equal(personMatchRow(student, 'ENR-2001'), true);
  assert.equal(personMatchRow(student, 'enr-20'), true);
});

test('universal: staff any-field; salary/password never searchable', () => {
  assert.equal(personMatchRow(staff, 'Senior Teacher'), true);
  assert.equal(personMatchRow(staff, 'Science'), true);
  assert.equal(personMatchRow(staff, 'may.thu@example'), true);
  assert.equal(personMatchRow(staff, 'Ward 5'), true);
  assert.equal(personMatchRow(staff, 'မေသူ'), true);
  assert.equal(personMatchRow(staff, '450000'), false); // salary excluded
  assert.equal(personMatchRow(staff, 'staffsecret'), false);
  assert.equal(personMatchRow(student, 'hunter2secret'), false);
  assert.equal(personMatchRow(student, 'cloudinary'), false); // photo URL excluded
  assert.equal(personMatchRow(student, '42'), false); // _rowIndex excluded
});

test('empty query matches all; no-match and multi-word behaviour', () => {
  assert.equal(personMatchRow(student, ''), true);
  assert.equal(personMatchRow(student, '   '), true);
  assert.equal(personMatchRow(student, 'zzzznope'), false);
  assert.equal(personMatchRow(student, 'Aung Taunggyi'), true); // words across fields
  assert.equal(personMatchRow(student, 'Aung Naypyidaw'), false);
  assert.equal(personMatchFields([], 'x'), false);
  assert.equal(personMatchRow(null, 'x'), false);
  assert.equal(personMatchRow(undefined, ''), true);
});

test('student-role boundary: nameIdFields stays name/ID only', () => {
  const fields = nameIdFields(student);
  assert.equal(personMatchFields(fields, 'Aung Khant'), true);
  assert.equal(personMatchFields(fields, 'Than Shwe'), false); // father NOT searchable
  assert.equal(personMatchFields(fields, '777123'), false); // phone NOT searchable
  assert.equal(personMatchFields(fields, 'Cherry'), false);
  const src = read('src/features/leave/StudentLeavePage.js');
  assert.ok(src.includes('nameIdFields(s)'), 'StudentLeave must use nameIdFields');
  assert.ok(!src.includes('personSearchFields'), 'StudentLeave must not use universal fields');
});

test('excludePII option strips PII keys (defence in depth)', () => {
  assert.equal(isSearchExcludedKey("Father's Name", { excludePII: true }), true);
  assert.equal(isSearchExcludedKey('Phone', { excludePII: true }), true);
  assert.equal(isSearchExcludedKey('Grade', { excludePII: true }), false);
  assert.equal(personMatchRow(student, 'Than Shwe', { excludePII: true }), false);
  assert.equal(personMatchRow(student, 'Aung Khant', { excludePII: true }), true);
});

test('helpers agree: directory/person fields are the universal set', () => {
  assert.deepEqual(directoryPersonFields(student), universalRowFields(student));
  assert.deepEqual(personSearchFields(student), universalRowFields(student));
  assert.ok(!universalRowFields(student).includes(true)); // booleans not search text
});

test('every person-search surface is wired to the universal matcher', () => {
  const surfaces = [
    'src/features/registry/ManagementRegistryPage.js',
    'src/features/registry/StaffStudentDirectoryPage.js',
    'src/features/registry/StaffDirectoryPage.js',
    'src/features/registry/StaffPermissionsPage.js',
    'src/features/users/StaffContactsPage.js',
    'src/features/hostel/HostelDirectoryPage.js',
    'src/features/fees/StaffFeesPage.js',
    'src/features/users/StaffPointsPage.js',
    'src/features/users/StaffProfilePage.js',
    'src/features/registry/ManagementVehiclesPage.js',
    'src/features/registry/StaffVehiclesPage.js',
    'src/features/leave/ManagementLeaveSubmitPage.js',
    'src/features/users/StaffNotesPage.js',
  ];
  for (const f of surfaces) {
    assert.ok(read(f).includes('personMatchRow('), f + ' not universal');
  }
  // joined-row surfaces inherit universal via directoryPersonFields
  for (const f of [
    'src/features/leave/ManagementLeaveHistoryPage.js',
    'src/features/leave/ManagementLeaveAnalysisPage.js',
    'src/features/leave/ManagementLeaveApprovalPage.js',
    'src/features/users/ManagementPerformancePage.js',
  ]) {
    assert.ok(read(f).includes('directoryPersonFields('), f + ' join missing');
  }
  // leave projection carries the universal fields
  const hook = read('src/hooks/useLeaveData.js');
  for (const k of ["Father's Name", "Mother's Name", 'Transferred from', 'Registration No.', 'Town/City', 'Viber_Phone']) {
    assert.ok(hook.includes(k), 'useLeaveData projection missing ' + k);
  }
  // no local drifted field lists remain
  for (const f of ['src/features/leave/ManagementLeaveSubmitPage.js', 'src/features/users/StaffNotesPage.js']) {
    assert.ok(!read(f).includes('buildSearchFields') && !read(f).includes('buildSearchIndex'), f + ' local list remains');
  }
});

test('chip rows wrap instead of horizontal scroll (source lock)', () => {
  const files = [
    'src/features/calendar/ManagementCalendarPage.js',
    'src/features/calendar/StaffCalendarPage.js',
    'src/features/calendar/StudentCalendarPage.js',
    'src/features/fees/StaffFeesPage.js',
    'src/features/hostel/HostelDirectoryPage.js',
    'src/features/inventory/StaffInventoryPage.js',
    'src/features/leave/StaffLeavePage.js',
    'src/features/leave/StudentLeavePage.js',
    'src/features/registry/StaffLostFoundPage.js',
    'src/features/registry/StudentLostFoundPage.js',
    'src/features/registry/StaffVendorsPage.js',
    'src/features/timetable/ManagementTimetablePage.js',
    'src/features/timetable/StaffTimetablePage.js',
    'src/features/users/StaffAccessHubPage.js',
    'src/features/users/StaffPointsPage.js',
  ];
  for (const f of files) {
    const s = read(f);
    assert.ok(s.includes("flexWrap:'wrap'") || s.includes('flex-wrap'), f + ' has no wrap row');
  }
});

test('normalizeSep handles Windows backslash paths', () => {
  assert.equal(normalizeSep('src\\lib\\personSearch.js'), 'src/lib/personSearch.js');
  assert.equal(normalizeSep('src/lib/personSearch.js'), 'src/lib/personSearch.js');
  assert.ok(normalizeSep('D:\\ShiningStarsApp\\shining-stars-app\\src\\lib\\search10017.test.mjs')
    .endsWith('src/lib/search10017.test.mjs'));
});

test('performance sanity: 700 students x universal match per keystroke', () => {
  const rows = Array.from({ length: 700 }, (_, i) => ({
    ...student,
    'Enrollment No.': 'ENR-' + (2000 + i),
    "Father's Name": 'Father Number ' + i,
    Phone: '09-777-' + String(100000 + i),
  }));
  const t0 = Date.now();
  let hits = 0;
  for (const q of ['Father Number 699', '777100699', 'Taunggyi', 'zzzz']) {
    hits += rows.filter((r) => personMatchRow(r, q)).length;
  }
  const ms = Date.now() - t0;
  assert.ok(hits >= 700, 'expected town query to hit all rows, hits=' + hits);
  assert.ok(ms < 2000, '700-row universal filter too slow: ' + ms + 'ms');
});
