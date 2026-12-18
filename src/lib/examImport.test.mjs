// Exam-import pure-lib tests (v1.00.18). SYNTHETIC fixtures only —
// this repo is public, so no real student name or mark may ever
// appear here. The shapes copy the school workbooks (title rows, twin
// Bio/Eco tables, fail separators, header typos); the people do not
// exist.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";

const HERE = path.dirname(fileURLToPath(import.meta.url));

// Same loader convention as the other src/lib tests (the package is not
// type:module), with examImport's one import satisfied by inlining the
// real gradeKey.js above it — the canonical grade rule under test is
// the shipped one, not a copy.
async function loadExamImport() {
  const strip = (src) => src.replace(/^export function /gm, "function ").replace(/^export const /gm, "const ");
  const gradeKey = strip(readFileSync(path.join(HERE, "gradeKey.js"), "utf8"));
  const body = strip(readFileSync(path.join(HERE, "examImport.js"), "utf8"))
    .replace(/^import \{[^}]*\} from '\.\/gradeKey';$/m, "");
  const names = ["EXAM_IMPORT_EXAMS", "subjectGradeLetter", "overallGradeLetter", "parseExamWorkbooks", "matchExamRecords", "buildImportPayload", "buildImportChunks", "buildDryRunChunks", "importDirectory", "manualResolveKey", "resolveUnmatchedRecords"];
  const url = "data:text/javascript," + encodeURIComponent(gradeKey + "\n" + body + "\nexport { " + names.join(", ") + " };");
  return import(url);
}

const { EXAM_IMPORT_EXAMS, subjectGradeLetter, overallGradeLetter, parseExamWorkbooks, matchExamRecords, buildImportPayload, buildImportChunks, buildDryRunChunks, importDirectory, manualResolveKey, resolveUnmatchedRecords } = await loadExamImport();

// ------------------------------------------------------------- fixtures

const blank = (n) => Array(n).fill(null);

// One school exam sheet: 5 title rows, then a table per block with a
// ရမှတ်/Grade sub-header, optional "၁ ဘာသာကျ" separators and a footer.
// marks are [Myan, Eng, Maths, Chem, Phys, Bio|Eco, Social?].
function examSheet({ grade = 12, title, blocks, rank = false, social = true }) {
  const rows = [
    ["၂၀၂၆ - ၂၀၂၇ ပညာသင်နှစ်"],
    ["Shining Stars - မသွယ် ကိုယ်ပိုင်အထက်တန်းကျောင်း"],
    [title],
    ["ဘာသာရပ်အလိုက် ရမှတ် နှင့် Grade များ"],
    [`Grade - ${grade}`],
  ];
  for (const block of blocks) {
    const labels = ["မြန်မာ", "အင်္ဂလိပ်", "သင်္ချာ", "ဓာတု", "ရူပ", block.stream === "Eco" ? "ဘောဂ" : "ဇီဝ"];
    if (social) labels.push(block.typoSocial ? "ဘောဂ" : "လူမှုရေး");
    const totalCol = 6 + labels.length * 2;
    const header = blank(totalCol + 3);
    header[0] = "စဉ်"; header[1] = "ခုံအမှတ်"; header[2] = "အမည်"; header[3] = "Class";
    if (!block.omitMetaHeaders) { header[4] = "S/H"; header[5] = "Previous School"; }
    labels.forEach((l, i) => { header[6 + i * 2] = l; });
    header[totalCol] = "စုစုပေါင်း"; header[totalCol + 1] = "Grade";
    if (rank) header[totalCol + 2] = "Rank";
    rows.push(header);
    const sub = blank(totalCol + 3);
    labels.forEach((_, i) => { sub[6 + i * 2] = "ရမှတ်"; sub[7 + i * 2] = "Grade"; });
    rows.push(sub);
    block.students.forEach((s, si) => {
      if (block.separatorBefore === si) rows.push(["၁ ဘာသာကျ"]);
      const row = blank(totalCol + 3);
      row[0] = si + 1; row[1] = s.seat; row[2] = s.name;
      row[3] = s.cls ?? null; row[4] = s.sh ?? null; row[5] = s.prev ?? null;
      s.marks.forEach((m, i) => { row[6 + i * 2] = m; row[7 + i * 2] = "C"; });
      row[totalCol] = s.total ?? s.marks.reduce((a, b) => a + (b || 0), 0);
      row[totalCol + 1] = s.overall ?? false; // the files really carry FALSE here
      if (rank) row[totalCol + 2] = s.rank ?? null;
      rows.push(row);
    });
  }
  rows.push(["မှတ်ချက် - စမ်းသပ်ဖိုင်"]);
  return rows;
}

function comparisonSheet(students, grade = 12) {
  const rows = [
    ["၂၀၂၆ - 2027 ပညာသင်နှစ်"],
    ["Shining Stars - မသွယ် ကိုယ်ပိုင်အထက်တန်းကျောင်း"],
    [`Grade ${grade} ကျောင်းသား/သူများ၏ လအလိုက် အမှတ်ယှဉ်ဇယား`],
    ["30 November 2026 (MONDAY)"],
    ["စဉ်", "အမည်", "Class", "အုပ်စု", "School/Hostel", "Previous School", "လ", "မြန်မာ", "အင်္ဂလိပ်", "သင်္ချာ", "ဓာတု", "ရူပ", "ဇီဝ / ဘောဂ", "လူမှုရေး", "စုစုပေါင်း", "Grade", "Rank", "ကျဘာသာ"],
    ["ဇီဝ (Bio) — စမ်းသပ်"],
  ];
  students.forEach((s, i) => {
    const first = blank(18);
    first[0] = i + 1; first[1] = s.name; first[2] = s.cls ?? null;
    first[3] = s.stream === "Eco" ? "ဘောဂ" : "ဇီဝ"; first[4] = s.sh ?? null; first[5] = s.prev ?? null;
    first[6] = "အောက်တိုဘာ";
    s.oct.forEach((m, j) => { first[7 + j] = m; });
    first[14] = s.oct.reduce((a, b) => a + b, 0); first[15] = "C"; first[16] = s.rank ?? null;
    first[17] = s.oct.filter((m) => m < 40).length;
    rows.push(first);
    const jul = blank(18); jul[6] = "ဇူလိုင်"; jul[14] = "—"; rows.push(jul);
    const may = blank(18); may[6] = "မေ"; may[14] = "—"; rows.push(may);
  });
  return rows;
}

const OCT_TITLE = "အောက်တိုဘာလ နှစ်ဝက်ဆုံး စစ်ဆေးခြင်း";
const JUL_TITLE = "ဇူလိုင်လ အခန်းဆုံး စစ်ဆေးခြင်း";
const MAY_TITLE = "မေလ အခန်းဆုံး စစ်ဆေးခြင်း";

// ---------------------------------------------------------------- tests

test("canonical exams carry the month the display engine needs", () => {
  assert.deepEqual(EXAM_IMPORT_EXAMS.map((e) => e.month), ["MAY", "JUL", "OCT"]);
  for (const e of EXAM_IMPORT_EXAMS) assert.ok(e.examName.toUpperCase().includes(e.month), e.examName);
});

test("letters: A80 B60 C40 D below, same percentage for 600 and 700, never FALSE", () => {
  assert.equal(subjectGradeLetter(80), "A");
  assert.equal(subjectGradeLetter(79.9), "B");
  assert.equal(subjectGradeLetter(60), "B");
  assert.equal(subjectGradeLetter(59.9), "C");
  assert.equal(subjectGradeLetter(40), "C");
  assert.equal(subjectGradeLetter(39.9), "D");
  assert.equal(subjectGradeLetter(0), "D");
  assert.equal(subjectGradeLetter(40, 50), "A");
  assert.equal(overallGradeLetter(480, 600), "A");
  assert.equal(overallGradeLetter(560, 700), "A");
  assert.equal(overallGradeLetter(360, 600), "B");
  assert.equal(overallGradeLetter(420, 700), "B");
  assert.equal(overallGradeLetter(240, 600), "C");
  assert.equal(overallGradeLetter(280, 700), "C");
  assert.equal(overallGradeLetter(239, 600), "D");
  assert.equal(overallGradeLetter(279, 700), "D");
  assert.equal(overallGradeLetter(0, 700), "D");
});

test("twin Bio/Eco tables, separators, footer, Eco header typo + inherited meta columns", () => {
  const sheet = examSheet({
    grade: 11, title: JUL_TITLE, blocks: [
      { stream: "Bio", separatorBefore: 1, students: [
        { seat: 1, name: "စမ်းသပ်ဇီဝတစ်", cls: "A", sh: "School", prev: "ယခင်ကျောင်း က", marks: [70, 70, 70, 70, 70, 70, 70] },
        { seat: 2, name: "စမ်းသပ်ဇီဝနှစ်", cls: "#N/A", sh: "#N/A", marks: [50, 50, 50, 50, 50, 50, 30] },
      ] },
      // Eco block: Social column mislabelled ဘောဂ, S/H + Previous headers omitted.
      { stream: "Eco", typoSocial: true, omitMetaHeaders: true, students: [
        { seat: 1, name: "စမ်းသပ်ဘောဂတစ်", cls: "C", sh: "Hostel", prev: "ယခင်ကျောင်း ခ", marks: [60, 60, 60, 60, 60, 65, 55] },
      ] },
    ],
  });
  const { records, warnings } = parseExamWorkbooks([{ fileName: "whatever.xlsx", sheets: { "July (Grade)": sheet } }]);
  assert.equal(records.length, 3);
  const eco = records.find((r) => r.stream === "Eco");
  assert.equal(eco.subjects.Eco.score, 65);
  assert.equal(eco.subjects.Social.score, 55); // typo read by position
  assert.equal(eco.subjects.Bio, undefined);
  assert.equal(eco.schoolHostel, "Hostel"); // inherited column positions
  assert.equal(eco.previousSchool, "ယခင်ကျောင်း ခ");
  assert.ok(warnings.some((w) => w.code === "HEADER_TYPO_SOCIAL_BY_POSITION"));
  const bio2 = records.find((r) => r.name === "စမ်းသပ်ဇီဝနှစ်");
  assert.equal(bio2.classSection, null); // #N/A is not a class
  assert.equal(bio2.schoolHostel, null);
  assert.equal(bio2.failCount, 1);
  assert.equal(bio2.overallGrade, "C"); // recomputed; the file said FALSE
  assert.equal(bio2.grade, "11");
  assert.equal(bio2.month, "JUL");
  assert.equal(bio2.examName, "July Chapter End Test");
  assert.equal(bio2.maxTotal, 700);
  assert.equal(bio2.seatNo, 2); // display only
});

test("May: 6 subjects, no Social, fails-first computed rank with competition ties", () => {
  const sheet = examSheet({
    grade: 10, title: MAY_TITLE, social: false, blocks: [
      { stream: "Bio", students: [
        { seat: 1, name: "စမ်းသပ်က", marks: [50, 50, 50, 50, 50, 50] },        // 0 fails, 300
        { seat: 2, name: "စမ်းသပ်ခ", marks: [100, 100, 100, 100, 60, 30] },    // 1 fail, 490
        { seat: 3, name: "စမ်းသပ်ဂ", marks: [50, 50, 50, 50, 50, 50] },        // tie with က
        { seat: 4, name: "စမ်းသပ်ဃ", marks: [40, 40, 40, 40, 40, 40] },        // 0 fails, 240
      ] },
    ],
  });
  const { records } = parseExamWorkbooks([{ fileName: "m.xlsx", sheets: { "May (Grade)": sheet } }]);
  assert.equal(records.length, 4);
  for (const r of records) {
    assert.equal(r.subjects.Social, undefined);
    assert.equal(r.maxTotal, 600);
    assert.equal(r.rankSource, "computed");
    assert.equal(r.examName, "May YKH Summer Classes Test");
  }
  const rank = Object.fromEntries(records.map((r) => [r.name, r.rank]));
  assert.deepEqual(rank, { "စမ်းသပ်က": 1, "စမ်းသပ်ဂ": 1, "စမ်းသပ်ဃ": 3, "စမ်းသပ်ခ": 4 });
});

test("October official rank, base all-zero + comparison supplements, repeats and variants refused", () => {
  const bio = [
    { seat: 1, name: "စမ်းသပ်တစ်", cls: "A", sh: "School", marks: [80, 80, 80, 80, 80, 80, 80], rank: 2 },
    { seat: 2, name: "စမ်းသပ်နှစ်", cls: "A", marks: [70, 70, 70, 70, 70, 70, 70], rank: 1 }, // official beats computed
    { seat: 3, name: "စမ်းသပ်သုံး", cls: "B", marks: [45, 45, 45, 45, 45, 45, 45], rank: 4 },
  ];
  const gradeSheet = examSheet({ grade: 12, title: OCT_TITLE, rank: true, blocks: [
    { stream: "Bio", students: bio },
    { stream: "Eco", students: [{ seat: 1, name: "စမ်းသပ်ဘောဂ", cls: "C", marks: [60, 60, 60, 60, 60, 60, 60], rank: 1 }] },
  ] });
  const baseSheet = examSheet({ grade: 12, title: OCT_TITLE, blocks: [
    { stream: "Bio", students: [
      ...bio.map(({ rank, ...s }) => s),
      { seat: 9, name: "စမ်းသပ်မဖြေက", cls: "B", marks: [0, 0, 0, 0, 0, 0, 0] },
      { seat: 10, name: "စမ်းသပ်မဖြေခ", cls: "C", marks: [0, 0, 0, 0, 0, 0, 0] },
      { seat: 11, name: "စမ်းသပ်စာလုံးကွဲ", cls: "A", marks: [50, 50, 50, 50, 50, 50, 50] }, // non-zero base-only: refused
    ] },
  ] });
  const comparison = comparisonSheet([
    { name: "စမ်းသပ်တစ်", cls: "AA", oct: [80, 80, 80, 80, 80, 80, 80], rank: 2 }, // existing: class must stay A
    { name: "စမ်းသပ်နှစ်", cls: "A", oct: [70, 70, 70, 70, 70, 70, 70], rank: 1 },
    { name: "စမ်းသပ်ပျောက်", cls: "B", sh: "Hostel", oct: [50, 50, 50, 50, 50, 50, 50], rank: 3 }, // the missing student
  ]);
  const repeat = comparisonSheet([{ name: "စမ်းသပ်ပျောက်", cls: "B", oct: [50, 50, 50, 50, 50, 50, 50], rank: 3 }]);

  const { records, warnings, files } = parseExamWorkbooks([
    { fileName: "g12.xlsx", sheets: { Oct: baseSheet, "Oct (Grade)": gradeSheet } },
    { fileName: "comparison.xlsx", sheets: { "နှိုင်းယှဉ်": comparison, A: repeat } },
  ]);
  assert.equal(records.length, 7); // 4 grade + 2 all-zero + 1 comparison, nobody twice
  assert.equal(new Set(records.map((r) => r.name)).size, 7);
  const byName = Object.fromEntries(records.map((r) => [r.name, r]));
  assert.equal(byName["စမ်းသပ်နှစ်"].rank, 1);
  assert.equal(byName["စမ်းသပ်နှစ်"].rankSource, "official");
  assert.equal(byName["စမ်းသပ်တစ်"].classSection, "A"); // comparison AA did not overwrite
  assert.equal(byName["စမ်းသပ်ပျောက်"].rank, 3); // its own stated October rank
  assert.equal(byName["စမ်းသပ်ပျောက်"].rankSource, "supplement");
  assert.ok(byName["စမ်းသပ်ပျောက်"].flags.includes("SUPPLEMENT_COMPARISON"));
  assert.equal(byName["စမ်းသပ်ပျောက်"].seatNo, null);
  for (const n of ["စမ်းသပ်မဖြေက", "စမ်းသပ်မဖြေခ"]) {
    assert.ok(byName[n].flags.includes("SUPPLEMENT_BASE_ALL_ZERO"));
    assert.ok(byName[n].flags.includes("ALL_ZERO_ABSENT"));
    assert.ok(byName[n].flags.includes("RANK_COMPUTED_SUPPLEMENT"));
    assert.equal(byName[n].rankSource, "supplement");
    assert.equal(byName[n].rank, 5); // shared last rank of the 6-strong Bio cohort
    assert.equal(byName[n].failCount, 7);
    assert.ok(Object.values(byName[n].subjects).every((s) => s.absent));
  }
  assert.equal(byName["စမ်းသပ်စာလုံးကွဲ"], undefined);
  assert.ok(warnings.some((w) => w.code === "BASE_ONLY_NONZERO_IGNORED"));
  assert.ok(warnings.some((w) => w.code === "COMPARISON_REPEAT_SHEETS_IGNORED"));
  assert.equal(files.find((f) => f.fileName === "comparison.xlsx").kind, "comparison");
});

test("checksum mismatch, partial zero, duplicate name, blank and out-of-range are flagged, not dropped", () => {
  const sheet = examSheet({ grade: 12, title: JUL_TITLE, blocks: [
    { stream: "Bio", students: [
      { seat: 1, name: "စမ်းသပ်တူ", cls: "A", marks: [50, 50, 50, 50, 50, 50, 50], total: 999 },
      { seat: 2, name: "စမ်းသပ်တူ", cls: "B", marks: [50, 0, 50, 50, 50, 50, 50] },
      { seat: 3, name: "စမ်းသပ်အလွတ်", cls: "A", marks: [50, null, 50, 50, 50, 50, 120] },
    ] },
  ] });
  const { records } = parseExamWorkbooks([{ fileName: "j.xlsx", sheets: { "July (Grade)": sheet } }]);
  assert.equal(records.length, 3);
  assert.ok(records[0].flags.includes("CHECKSUM_MISMATCH") || records[1].flags.includes("CHECKSUM_MISMATCH"));
  assert.equal(records.filter((r) => r.flags.includes("DUPLICATE_NAME")).length, 2);
  const partial = records.find((r) => r.flags.includes("PARTIAL_ZERO_ABSENT"));
  assert.equal(partial.subjects.Eng.absent, true);
  assert.equal(partial.subjects.Myan.absent, false);
  const blankRec = records.find((r) => r.name === "စမ်းသပ်အလွတ်");
  assert.ok(blankRec.flags.includes("MISSING_SUBJECT_SCORE"));
  assert.ok(blankRec.flags.includes("SCORE_OUT_OF_RANGE"));
  assert.equal(blankRec.subjects.Eng, undefined); // blank is not a 0
});

test("grade and month come from titles, not a misleading file name; Windows backslash name still reads", () => {
  const sheet = examSheet({ grade: 11, title: OCT_TITLE, rank: true, blocks: [
    { stream: "Bio", students: [{ seat: 1, name: "စမ်းသပ်ခေါင်းစဉ်", cls: "A", marks: [60, 60, 60, 60, 60, 60, 60], rank: 1 }] },
  ] });
  const { records } = parseExamWorkbooks([{ fileName: "G10-july-final.xlsx", sheets: { "Sheet1 (Grade)": sheet } }]);
  assert.equal(records[0].grade, "11");
  assert.equal(records[0].month, "OCT");

  // No grade in the title: the file name is the last resort, including
  // a Windows-style backslash path (the lib has no other path logic —
  // the browser hands it a File name, never a filesystem path).
  const noGrade = examSheet({ grade: 12, title: JUL_TITLE, blocks: [
    { stream: "Bio", students: [{ seat: 1, name: "စမ်းသပ်လမ်းကြောင်း", marks: [60, 60, 60, 60, 60, 60, 60] }] },
  ] });
  noGrade[4] = [null];
  const win = parseExamWorkbooks([{ fileName: "C:\\Users\\school\\Downloads\\G12-exam.xlsx", sheets: { "July (Grade)": noGrade } }]);
  assert.equal(win.records[0].grade, "12");
});

test("a comparison file alone never becomes the exam", () => {
  const { records, warnings } = parseExamWorkbooks([
    { fileName: "c.xlsx", sheets: { "နှိုင်းယှဉ်": comparisonSheet([{ name: "စမ်းသပ်တစ်ဦး", oct: [50, 50, 50, 50, 50, 50, 50], rank: 1 }]) } },
  ]);
  assert.equal(records.length, 0);
  assert.ok(warnings.some((w) => w.code === "COMPARISON_WITHOUT_EXAM"));
});

// ------------------------------------------------------------- matching

const rec = (over = {}) => ({
  key: "k" + Math.random(), academicYear: "2026-2027", grade: "12", month: "OCT",
  examName: "October Midterm Test", stream: "Bio", name: "စမ်းသပ်အောင်",
  classSection: "B", schoolHostel: "Hostel", previousSchool: "ယခင်ကျောင်း က",
  seatNo: 7, subjects: { Myan: { score: 50, max: 100, absent: false } },
  statedTotal: 50, total: 50, maxTotal: 700, failCount: 0, rank: 3,
  rankSource: "official", flags: [], source: { fileName: "f", sheet: "s", row: 1 }, ...over,
});

test("matching: Myanmar name field, spaces, grade suffix, enrollment only", () => {
  const students = [
    { "Enrollment No.": "26/G12/001", "အမည်": "စမ်းသပ် အောင်", "Name (ALL CAPITAL)": "SYNTHETIC ONE", Grade: "Grade 12B", "School/Hostel": "Hostel", "Transferred from": "ယခင်ကျောင်း က", Steam: "Bio", "Registration No.": "REG-9" },
    { "Enrollment No.": "26/G11/001", "အမည်": "စမ်းသပ်အောင်", Grade: "11", Section: "B" }, // same name, wrong grade
  ];
  const [m] = matchExamRecords([rec()], students);
  assert.equal(m.match.status, "matched");
  assert.equal(m.match.studentId, "26/G12/001"); // never the Registration No.
  assert.deepEqual(m.match.corroboration, { grade: true, section: true, previousSchool: true, schoolHostel: true, stream: true });
});

test("matching: tone marks are never stripped, seat is never a key", () => {
  const students = [{ "Enrollment No.": "26/G12/007", "အမည်": "စမ်းသပ်အောင့်", Grade: "12", Section: "B" }];
  const [m] = matchExamRecords([rec({ seatNo: 7 })], students);
  assert.equal(m.match.status, "unmatched"); // အောင် ≠ အောင့်, even with seat 7 = seq 007
  assert.equal(m.match.studentId, null);
});

test("matching: ambiguous narrows only on exactly one pointer", () => {
  const students = [
    { "Enrollment No.": "26/G12/001", "အမည်": "စမ်းသပ်အောင်", Grade: "12", Section: "A", "Transferred from": "ယခင်ကျောင်း က" },
    { "Enrollment No.": "26/G12/002", "အမည်": "စမ်းသပ်အောင်", Grade: "12", Section: "B", "Transferred from": "ယခင်ကျောင်း ခ" },
  ];
  // Section B and previous school ခ both point at 002.
  const [ok] = matchExamRecords([rec({ previousSchool: "ယခင်ကျောင်း ခ" })], students);
  assert.equal(ok.match.status, "matched");
  assert.equal(ok.match.studentId, "26/G12/002");
  assert.equal(ok.match.candidates.length, 2);
  // Section B points at 002, previous school က at 001: a human decides.
  const [conflict] = matchExamRecords([rec()], students);
  assert.equal(conflict.match.status, "ambiguous");
  assert.equal(conflict.match.studentId, null);
  assert.equal(conflict.match.candidates.length, 2);
  // May sheets carry no class or previous school: stays ambiguous.
  const [bare] = matchExamRecords([rec({ classSection: null, previousSchool: null, schoolHostel: null })], students);
  assert.equal(bare.match.status, "ambiguous");
});

// -------------------------------------------------------------- payload

test("payload: matched only, consumer fields, absent row, section fallback, new/update counts", () => {
  const matched = (over, id, section) => ({
    ...rec(over),
    match: { status: "matched", studentId: id, studentName: "စမ်းသပ်အောင်", candidates: [{ studentId: id, name: "စမ်းသပ်အောင်", grade: "12", section, previousSchool: null }], corroboration: {} },
  });
  const may = matched({
    month: "MAY", examName: "May YKH Summer Classes Test", classSection: null, rank: 5,
    subjects: {
      Myan: { score: 78, max: 100, absent: false },
      Eng: { score: 0, max: 100, absent: true },
      Maths: { score: 85, max: 100, absent: false },
      Chem: { score: 35, max: 100, absent: false },
      Phys: { score: 60, max: 100, absent: false },
      Eco: { score: 62.5, max: 100, absent: false },
    },
    stream: "Eco",
  }, "26/G12/001", "C");
  const ambiguous = { ...rec({ name: "စမ်းသပ်တူ" }), match: { status: "ambiguous", studentId: null, studentName: null, candidates: [], corroboration: {} } };
  const unmatched = { ...rec({ name: "စမ်းသပ်မရှိ", flags: ["CHECKSUM_MISMATCH"] }), match: { status: "unmatched", studentId: null, studentName: null, candidates: [], corroboration: {} } };

  const existingKeys = new Set(["2026-2027|May YKH Summer Classes Test|12|26/G12/001|Myan"]);
  const { rows, counts } = buildImportPayload([may, ambiguous, unmatched], { existingKeys });
  assert.equal(rows.length, 6);
  assert.deepEqual(
    { ...counts },
    { records: 3, rows: 6, matched: 1, ambiguous: 1, unmatched: 1, duplicate: 0, checksumMismatch: 1, scoreOutOfRange: 0, blocked: 0, absentSubjects: 1, missingStudentId: 0, duplicateRowsSkipped: 0, newRows: 5, updateRows: 1 },
  );
  const bySubject = Object.fromEntries(rows.map((r) => [r.Subject, r]));
  assert.equal(bySubject.Myan.Section, "C"); // May has no class: directory snapshot
  assert.equal(bySubject.Myan.Term, bySubject.Myan.Exam_Name);
  assert.equal(bySubject.Myan.Letter_Grade, "B");
  assert.equal(bySubject.Myan.Distinction, true); // Myan distinction at 75
  assert.equal(bySubject.Maths.Distinction, true);
  assert.equal(bySubject.Chem.Result, "Fail");
  assert.equal(bySubject.Chem.Letter_Grade, "D");
  assert.equal(bySubject.Eco.Score, 62.5);
  assert.equal(bySubject.Eco.Stream, "Eco");
  assert.deepEqual(
    { Score: bySubject.Eng.Score, Absent: bySubject.Eng.Absent, Result: bySubject.Eng.Result, Remark: bySubject.Eng.Remark },
    { Score: 0, Absent: true, Result: "Absent", Remark: "မဖြေ" },
  );
  // Corroboration data never reaches the sheet student sessions read.
  for (const r of rows) {
    for (const k of ["Previous School", "Transferred from", "School/Hostel", "Seat", "seatNo", "ခုံအမှတ်"]) assert.equal(r[k], undefined);
  }
  assert.equal(buildImportPayload([may]).counts.newRows, null);
});

test("payload: a duplicate matched student cannot send the same key twice", () => {
  const one = {
    ...rec({ flags: ["DUPLICATE_NAME"] }),
    match: { status: "matched", studentId: "26/G12/001", studentName: "စမ်းသပ်အောင်", candidates: [{ studentId: "26/G12/001", section: "B" }], corroboration: {} },
  };
  const { rows, counts } = buildImportPayload([one, { ...one, key: "other" }], {});
  assert.equal(rows.length, 1);
  assert.equal(counts.duplicate, 2);
  assert.equal(counts.duplicateRowsSkipped, 1);
});

test("blocked: checksum mismatch and out-of-range matched records are never sent", () => {
  const mk = (over, id) => ({ ...rec(over), match: { status: "matched", studentId: id, studentName: "စမ်းသပ်", candidates: [{ studentId: id, section: "A" }], corroboration: {} } });
  const ok = mk({}, "S-OK");
  const bad1 = mk({ name: "စမ်းသပ်မကိုက်", flags: ["CHECKSUM_MISMATCH"] }, "S-BAD1");
  const bad2 = mk({ name: "စမ်းသပ်လွန်", flags: ["SCORE_OUT_OF_RANGE"], subjects: { Myan: { score: 105, max: 100, absent: false } } }, "S-BAD2");
  const { rows, counts } = buildImportPayload([ok, bad1, bad2], {});
  assert.equal(counts.blocked, 2);
  assert.equal(counts.scoreOutOfRange, 1);
  assert.ok(rows.length > 0 && rows.every((r) => r.Student_ID === "S-OK"));
});

test("chunks: one year+exam+grade per chunk, <=400, exact GAS fields", () => {
  const row = (grade, exam, i, over = {}) => ({ Academic_Year: "2026-2027", Exam_Name: exam, Grade: grade,
    Section: "A", Student_ID: "S" + i, Name: "Student " + i, Subject: "Myan", Score: 50, Max_Score: 100,
    Rank: 3, Absent: false, Stream: "Bio", Term: exam, Percentage: 50, ...over });
  const rows = [
    ...Array.from({ length: 401 }, (_, i) => row("12", "October Midterm Test", i)),
    row("11", "October Midterm Test", 900, { Absent: true, Score: 0 }),
    row("12", "July Chapter End Test", 901, { Rank: 2.5, Stream: "Arts" }),
  ];
  const chunks = buildImportChunks(rows, { importId: "imp-x", fileName: "f.xlsx" });
  assert.equal(chunks.length, 4);
  chunks.forEach((c, i) => {
    assert.equal(c.action, "importExamRecords"); assert.equal(c.chunkIndex, i);
    assert.equal(c.totalChunks, 4); assert.ok(c.records.length <= 400);
    assert.equal(c.rows, undefined); assert.equal(c.chunkCount, undefined); assert.equal(c.Recorded_By, undefined);
  });
  assert.deepEqual(chunks.map((c) => c.Grade + "|" + c.Exam_Name + "|" + c.records.length),
    ["12|October Midterm Test|400", "12|October Midterm Test|1", "11|October Midterm Test|1", "12|July Chapter End Test|1"]);
  assert.deepEqual(Object.keys(chunks[0].records[0]).sort(),
    ["Absent", "Max_Score", "Name", "Rank", "Score", "Section", "Stream", "Student_ID", "Subject"]);
  assert.equal(chunks[2].records[0].Score, ""); assert.equal(chunks[2].records[0].Absent, true);
  assert.equal(chunks[3].records[0].Rank, ""); assert.equal(chunks[3].records[0].Stream, "");
});

test("replaceScope: EVERY chunk, server-derived scope, no client name list", () => {
  const row = (grade, exam, i) => ({ Academic_Year: "2026-2027", Exam_Name: exam, Grade: grade,
    Section: "A", Student_ID: "S" + i, Name: "Student " + i, Subject: "Myan", Score: 50, Max_Score: 100,
    Rank: 1, Absent: false, Stream: "Bio" });
  const rows = [
    ...Array.from({ length: 401 }, (_, i) => row("10", "May YKH Summer Classes Test", i)),
    row("10", "July Chapter End Test", 900),
    row("12", "October Midterm Test", 901),
  ];
  const c = buildImportChunks(rows, { importId: "imp-r", replaceScope: true });
  assert.equal(c.length, 4);
  // ONE contract with 13_Exam_Import: every chunk carries the flag, the
  // GAS marker (not client bookkeeping) skips re-delete; scope names and
  // backup are server-derived, so the client must not send them.
  assert.deepEqual(c.map((x) => x.replaceScope), [true, true, true, true]);
  assert.ok(c.every((x) => x.backupFirst === undefined && x.replaceExamNames === undefined && x.dryRun === undefined));
  assert.ok(c.every((x) => x.importId === "imp-r"));
  assert.ok(buildImportChunks(rows, { importId: "i" }).every((x) => x.replaceScope === undefined));
  // Dry run: one call per group (never per chunk — wouldDelete is whole-scope)
  const d = buildDryRunChunks(c);
  assert.equal(d.length, 3);
  assert.deepEqual(d.map((x) => x.Grade + "|" + x.Exam_Name),
    ["10|May YKH Summer Classes Test", "10|July Chapter End Test", "12|October Midterm Test"]);
  assert.ok(d.every((x) => x.dryRun === true && x.replaceScope === true && x.importId === "imp-r" && x.records.length > 0 && x.records.length <= 400));
  assert.deepEqual(buildDryRunChunks([]), []);
});

test("manual resolve: one choice fixes all exams, inactive choosable, duplicate blocked", () => {
  const dir = importDirectory([
    { "အမည်": "Synthetic Alpha", "Enrollment No.": "26/G12/001", Grade: "Grade 12", Section: "A", Status: true },
    { "အမည်": "Synthetic Beta", "Enrollment No.": "26/G12/002", Grade: "12", Section: "C", Status: false },
    { "အမည်": "Synthetic Gamma", "Enrollment No.": "26/G10/003", Grade: "10", Section: "B", Status: "TRUE" },
  ]);
  assert.equal(dir.length, 3);
  assert.equal(dir.find((x) => x.studentId === "26/G12/002").inactive, true);
  const rec = (exam, name, status="unmatched", id=null) => ({ key: exam+name, grade: "12", examName: exam, name,
    subjects: { Myan: { score: 50, max: 100 } }, flags: [],
    match: { status, studentId: id, studentName: id ? "Synthetic Alpha" : null, candidates: [] } });
  const records = [
    rec("July Chapter End Test", "Synthetic Alph"),   // spelling variant
    rec("October Midterm Test", "Synthetic Alph"),
    rec("July Chapter End Test", "Synthetic Bet"),
    rec("October Midterm Test", "Synthetic Alpha", "matched", "26/G12/001"),
  ];
  // October Alpha already matched automatically -> manual October variant blocked
  const choices = { [manualResolveKey(records[0])]: "26/G12/001", [manualResolveKey(records[2])]: "26/G12/002" };
  const out = resolveUnmatchedRecords(records, choices, dir);
  assert.equal(out[0].match.status, "matched"); assert.equal(out[0].match.manual, true);
  assert.equal(out[1].match.status, "unmatched"); assert.equal(out[1].manualDuplicate, true);
  assert.equal(out[2].match.status, "matched"); assert.equal(out[2].match.studentId, "26/G12/002");
  // unchoose restores unmatched; wrong-grade choice ignored
  assert.equal(resolveUnmatchedRecords(records, {}, dir)[0].match.status, "unmatched");
  assert.equal(resolveUnmatchedRecords(records, { [manualResolveKey(records[0])]: "26/G10/003" }, dir)[0].match.status, "unmatched");
  // clean case: one choice, two exams, payload counts move
  const clean = resolveUnmatchedRecords(records.slice(0,2), { [manualResolveKey(records[0])]: "26/G12/001" }, dir);
  assert.deepEqual(clean.map((r)=>r.match.status), ["matched","matched"]);
});
