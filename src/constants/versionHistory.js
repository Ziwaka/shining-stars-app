// Shining Stars - Version History data.
// Display version "1.00.00" is the user-facing form. package.json uses
// the semver form "1.0.0". Both forms name the same release; do not
// write the two forms inconsistently elsewhere.
//
// Numbering basis: 1.00.00 was chosen because there are zero releases
// or tags on record, 0.1.0 is the untouched scaffold default, and the
// 5.x numbers are contradictory per-file counters (v73.0, v68.0,
// v53.0, v9.0, Code.gs v3/v2.5) with no single app version behind
// them. No "v5.02" string exists in the frontend code. If a 5.x
// number is ever ordered instead, record that order as the basis,
// never as evidence.
//
// HISTORY NOTE (comment only, NOT a user-visible change line):
// All 98 commits were re-read from the GitHub commit list pages on
// 2026-12-08 by the repair worker, in 4 paginated windows
// (35 + 35 + 2 + 26 = 98, no hash repeated, dates continuous,
// last window ending at the root commit add2973, the next cursor
// returning an empty page). The repository page reported 98, so
// the counts AGREE: the earlier 63-vs-98 discrepancy is RESOLVED.
// The earlier 63 was an incomplete pagination read that missed the
// 35-commit window of Mar 20 - Mar 10, 2026. Entry page reached
// from the repository URL supplied in the build order; later pages
// followed with position cursors built from the last-seen commit
// full hash (read from its own commit page) plus the count already
// read. No clone was made, the zip .git directory was never read,
// and commit bodies and commit times were not read: only the list
// date group, the message title and the short hash per commit.
// The historical entries below are grouped by the list date, in
// newest-first order, with the message titles copied verbatim
// (vague titles stay vague, spellings stay as written) and no
// token promoted into a version number: "Updating App V1.2" is
// only a message title, never a version. Five message titles name
// permission or CVE mechanics and are WITHHELD from the rendered
// lines under the standing rule that no admin, permission, session
// or token wording appears in the public list; their full verbatim
// titles are preserved in the table below, their hashes stay in
// the hash lists, and in those three date groups the rendered
// lines and the hash list do not pair one-to-one - exact pairing
// is in this table. Withheld hashes: 8d2cf20, 47b8a3c, 5f977b5,
// b88e10c, 15da867. The zip tree was NOT proven equal to GitHub
// HEAD 1abb9e4 (text-only reading, .git excluded), so this file
// keeps its existing guard and adds no base-commit SHA guard.
//
// VERBATIM COMMIT TABLE (date, short hash, message title):
// 2026-09-11 1abb9e4 Update ManagementLeaveAnalysisPage.js
// 2026-09-11 cca68c8 Update ManagementLeaveSubmitPage.js
// 2026-09-11 ce15a99 Update StaffNotesPage.js
// 2026-09-11 599d04b Update StaffNotesPage.js
// 2026-09-10 90764de Update StaffStudentDetailPage.js
// 2026-09-10 394a8a2 Update StudentPerformancePage.js
// 2026-09-10 9a790b3 Update StudentPerformancePage.js
// 2026-06-20 c937d6d Analytic Change
// 2026-06-20 b210be4 update student performace page for staff
// 2026-06-20 07b76c5 mgt performance
// 2026-06-20 495bebe Student Performance Upgrade
// 2026-06-20 041a208 Exam Record and Student Detail Changes
// 2026-06-19 7e3d663 Total Change
// 2026-04-28 92f0938 Fixed Date Helper
// 2026-04-28 be2af01 fix i think
// 2026-04-28 d44afb8 Update
// 2026-04-27 8d787d8 Update page.js
// 2026-04-20 a974175 Warning Features
// 2026-04-20 d8266aa Staff Leave Page Update
// 2026-04-20 9ebe68a Mgt Leave Page Update
// 2026-04-20 4aac61d major update
// 2026-04-20 4617d73 Update leave page.js
// 2026-03-21 813cee1 Update
// 2026-03-20 3311e7f ၁၁
// 2026-03-20 b1b540a ၁၀
// 2026-03-20 83af72e 7
// 2026-03-20 cbe01f1 Vercel Update again
// 2026-03-20 5caf4b0 inv push
// 2026-03-20 15a9454 Inv
// 2026-03-20 d1bd81c Update page.js
// 2026-03-20 5a63f8c Version Fix
// 2026-03-20 8d2cf20 V5 Permission Fix
// 2026-03-20 fe6550b Inventory Update
// 2026-03-20 de95351 Leave Dashboard
// 2026-03-20 47b8a3c Permission Fixed
// 2026-03-20 9b0967c V4
// 2026-03-20 d4e8da9 Major Update 4
// 2026-03-19 81754c4 Version 3 Update
// 2026-03-19 316537e Major Update 4
// 2026-03-19 f41bd67 Update page.js
// 2026-03-19 1a97105 Function Update
// 2026-03-18 86a9ac1 major update
// 2026-03-17 2acb447 17326
// 2026-03-17 b4dd5ec staff vehicle
// 2026-03-17 009a131 vendor update
// 2026-03-17 b285f68 Major Update
// 2026-03-16 d2e9b91 Major Update
// 2026-03-13 d17d71a Update page.js
// 2026-03-13 e2456b5 Update page.js
// 2026-03-13 73483fb Update page.js
// 2026-03-13 032ad5a Update page.js
// 2026-03-13 a725030 Update page.js
// 2026-03-13 5f977b5 timetable, inventory, permission update
// 2026-03-12 4284a0f 1232026 Update
// 2026-03-12 e19a28e UI Change
// 2026-03-11 1099a73 update layout
// 2026-03-11 91e96e5 Update page.js
// 2026-03-11 873930f Update page.js
// 2026-03-11 dd86f4c Update page.js
// 2026-03-11 f05a487 Update page.js
// 2026-03-11 4b7e21d Update page.js
// 2026-03-11 aa13260 Update page.js
// 2026-03-11 f9bc938 Update page.js
// 2026-03-11 1fec9a3 Update page.js
// 2026-03-11 df55f66 Major Update
// 2026-03-10 ef16333 Update page.js
// 2026-03-10 de855dd Update page.js
// 2026-03-10 f559beb Update page.js
// 2026-03-10 00e19a6 Update page.js
// 2026-03-10 f0d7dee Update page.js
// 2026-03-10 6a75485 Major Update
// 2026-03-08 a143ab2 changes
// 2026-03-07 53bd974 Update page.js
// 2026-03-07 aa80ae9 Update page.js
// 2026-03-07 c62c399 Update page.js
// 2026-03-07 19027ff Create photo upload page.js
// 2026-03-07 68f7577 Major Update 3
// 2026-03-07 9d8edbc Update layout.js
// 2026-03-07 25acc22 major update 2
// 2026-03-07 1000c24 major update
// 2026-03-01 840fa05 layout fix
// 2026-03-01 b88e10c Merge pull request #1 from Ziwaka/vercel/react-server-components-cve-vu-lrvcfp
// 2026-03-01 15da867 Fix React Server Components CVE vulnerabilities
// 2026-03-01 bbc8bc0 Update page.js
// 2026-03-01 dc291e6 Update page.js
// 2026-03-01 90eab34 Updating App V1.2
// 2026-02-26 6185bf9 Update layout.js
// 2026-02-26 999e499 Update page.js
// 2026-02-26 5aae571 page.js
// 2026-02-26 bea14c4 layout.js
// 2026-02-26 1ecc6af page.js
// 2026-02-26 bda7689 layout.js
// 2026-02-26 fec7373 logo.jpg
// 2026-02-26 ac2c582 layout.js
// 2026-02-26 7049c07 layout.js
// 2026-02-26 7926609 layout.js
// 2026-02-26 0e127e7 page.js
// 2026-02-26 add2973 Add files via upload
//
// NEW-ENTRY NOTE (comment only): the change lines of the 1.00.00
// entry below state the final revised scope of splits 1 and 2 in
// neutral user-facing wording only, as ordered in the urgent
// update of 2026-12-08, with all admin items removed and no
// mechanics detail. If splits 1 and 2 revise their scope after
// this file was built, re-check this list one-to-one against
// their final verified scope before delivery. The Leave UI/UX
// line is PROVISIONAL pending the same one-to-one re-check
// against Builder 2's final verified Leave redesign scope.

export const CURRENT_APP_VERSION = '1.00.24';

export const VERSION_HISTORY = [
  {
    version: null,
    date: '2026-09-11',
    changes: [
      'Update ManagementLeaveAnalysisPage.js',
      'Update ManagementLeaveSubmitPage.js',
      'Update StaffNotesPage.js',
      'Update StaffNotesPage.js',
    ],
    commits: ['1abb9e4', 'cca68c8', 'ce15a99', '599d04b'],
  },
  {
    version: null,
    date: '2026-09-10',
    changes: [
      'Update StaffStudentDetailPage.js',
      'Update StudentPerformancePage.js',
      'Update StudentPerformancePage.js',
    ],
    commits: ['90764de', '394a8a2', '9a790b3'],
  },
  {
    version: null,
    date: '2026-06-20',
    changes: [
      'Analytic Change',
      'update student performace page for staff',
      'mgt performance',
      'Student Performance Upgrade',
      'Exam Record and Student Detail Changes',
    ],
    commits: ['c937d6d', 'b210be4', '07b76c5', '495bebe', '041a208'],
  },
  {
    version: null,
    date: '2026-06-19',
    changes: [
      'Total Change',
    ],
    commits: ['7e3d663'],
  },
  {
    version: null,
    date: '2026-04-28',
    changes: [
      'Fixed Date Helper',
      'fix i think',
      'Update',
    ],
    commits: ['92f0938', 'be2af01', 'd44afb8'],
  },
  {
    version: null,
    date: '2026-04-27',
    changes: [
      'Update page.js',
    ],
    commits: ['8d787d8'],
  },
  {
    version: null,
    date: '2026-04-20',
    changes: [
      'Warning Features',
      'Staff Leave Page Update',
      'Mgt Leave Page Update',
      'major update',
      'Update leave page.js',
    ],
    commits: ['a974175', 'd8266aa', '9ebe68a', '4aac61d', '4617d73'],
  },
  {
    version: null,
    date: '2026-03-21',
    changes: [
      'Update',
    ],
    commits: ['813cee1'],
  },
  {
    version: null,
    date: '2026-03-20',
    changes: [
      '၁၁',
      '၁၀',
      '7',
      'Vercel Update again',
      'inv push',
      'Inv',
      'Update page.js',
      'Version Fix',
      'Inventory Update',
      'Leave Dashboard',
      'V4',
      'Major Update 4',
    ],
    commits: ['3311e7f', 'b1b540a', '83af72e', 'cbe01f1', '5caf4b0', '15a9454', 'd1bd81c', '5a63f8c', '8d2cf20', 'fe6550b', 'de95351', '47b8a3c', '9b0967c', 'd4e8da9'],
  },
  {
    version: null,
    date: '2026-03-19',
    changes: [
      'Version 3 Update',
      'Major Update 4',
      'Update page.js',
      'Function Update',
    ],
    commits: ['81754c4', '316537e', 'f41bd67', '1a97105'],
  },
  {
    version: null,
    date: '2026-03-18',
    changes: [
      'major update',
    ],
    commits: ['86a9ac1'],
  },
  {
    version: null,
    date: '2026-03-17',
    changes: [
      '17326',
      'staff vehicle',
      'vendor update',
      'Major Update',
    ],
    commits: ['2acb447', 'b4dd5ec', '009a131', 'b285f68'],
  },
  {
    version: null,
    date: '2026-03-16',
    changes: [
      'Major Update',
    ],
    commits: ['d2e9b91'],
  },
  {
    version: null,
    date: '2026-03-13',
    changes: [
      'Update page.js',
      'Update page.js',
      'Update page.js',
      'Update page.js',
      'Update page.js',
    ],
    commits: ['d17d71a', 'e2456b5', '73483fb', '032ad5a', 'a725030', '5f977b5'],
  },
  {
    version: null,
    date: '2026-03-12',
    changes: [
      '1232026 Update',
      'UI Change',
    ],
    commits: ['4284a0f', 'e19a28e'],
  },
  {
    version: null,
    date: '2026-03-11',
    changes: [
      'update layout',
      'Update page.js',
      'Update page.js',
      'Update page.js',
      'Update page.js',
      'Update page.js',
      'Update page.js',
      'Update page.js',
      'Update page.js',
      'Major Update',
    ],
    commits: ['1099a73', '91e96e5', '873930f', 'dd86f4c', 'f05a487', '4b7e21d', 'aa13260', 'f9bc938', '1fec9a3', 'df55f66'],
  },
  {
    version: null,
    date: '2026-03-10',
    changes: [
      'Update page.js',
      'Update page.js',
      'Update page.js',
      'Update page.js',
      'Update page.js',
      'Major Update',
    ],
    commits: ['ef16333', 'de855dd', 'f559beb', '00e19a6', 'f0d7dee', '6a75485'],
  },
  {
    version: null,
    date: '2026-03-08',
    changes: [
      'changes',
    ],
    commits: ['a143ab2'],
  },
  {
    version: null,
    date: '2026-03-07',
    changes: [
      'Update page.js',
      'Update page.js',
      'Update page.js',
      'Create photo upload page.js',
      'Major Update 3',
      'Update layout.js',
      'major update 2',
      'major update',
    ],
    commits: ['53bd974', 'aa80ae9', 'c62c399', '19027ff', '68f7577', '9d8edbc', '25acc22', '1000c24'],
  },
  {
    version: null,
    date: '2026-03-01',
    changes: [
      'layout fix',
      'Update page.js',
      'Update page.js',
      'Updating App V1.2',
    ],
    commits: ['840fa05', 'b88e10c', '15da867', 'bbc8bc0', 'dc291e6', '90eab34'],
  },
  {
    version: null,
    date: '2026-02-26',
    changes: [
      'Update layout.js',
      'Update page.js',
      'page.js',
      'layout.js',
      'page.js',
      'layout.js',
      'logo.jpg',
      'layout.js',
      'layout.js',
      'layout.js',
      'page.js',
      'Add files via upload',
    ],
    commits: ['6185bf9', '999e499', '5aae571', 'bea14c4', '1ecc6af', 'bda7689', 'fec7373', 'ac2c582', '7049c07', '7926609', '0e127e7', 'add2973'],
  },
  {
    version: '1.00.24',
    date: '2026-12-19',
    changes: [
      "အမှတ်တူရင် အဆင့်တူ ဖြစ်ပါပြီ — စုစုပေါင်းနှင့် ကျဘာသာအရေအတွက် တူသူများ အဆင့်တစ်ခုတည်း ရပြီး နောက်အဆင့်ကို ကျော်ပါမည် (ဥပမာ ၁၊ ၂၊ ၂၊ ၄)",
      "Rankings နှင့် Compare အဆင့်များ တူညီသွားပါပြီ — စာမေးပွဲတစ်ပွဲချင်း၊ ဇီဝဗေဒ/ဘောဂဗေဒ ခွဲ၍၊ ကျဘာသာ နည်းသူ အရင်၊ ပြီးမှ စုစုပေါင်း အများဆုံး အစဉ်ဖြင့် နေရာတိုင်း စည်းမျဉ်းတစ်ခုတည်း သုံးပါမည်",
      "Rankings ရှိ % ကို ရှင်းအောင် ပြင်ထားပါသည် — ယခင်က စာမေးပွဲအားလုံး ရောတွက်ထားသော ပျမ်းမျှဖြစ်ပြီး ယခုအခါ ရွေးထားသော စာမေးပွဲ၏ ရမှတ် % ကို စုစုပေါင်း/အမှတ်ပြည့်နှင့်အတူ ပြပါမည်",
      "Rankings တွင် စာမေးပွဲနှင့် ဘာသာတွဲ Dropdown ဖြင့် ရွေးကြည့်နိုင်ပြီး Compare ၏ ထိပ်ဆုံး 5 သည် Rankings ၏ ပထမ ၅ ဦးနှင့် အတိအကျ တူညီပါမည်",
      "စာမေးပွဲတစ်ပွဲ မဖြေထားသူသည် ထိုပွဲအတွက် အဆင့် မရဘဲ — သာ ပြပါမည်၊ မဖြေသော ဘာသာကို မဖြေ ဟုသာ ပြပါမည်",
      "Tied marks now share a rank: the same total and fail count get the same rank and the next rank is skipped (1, 2, 2, 4).",
      "Rankings and Compare now agree everywhere: one exam at a time, Biology and Economics separate, fewer failed subjects first, then total.",
      "The Rankings percentage is clear now: it was an average mixed across all exams; it now shows the selected exam's score percentage beside the total.",
      "Rankings has exam and stream dropdowns, and Compare's Top 5 is exactly the first five rows of Rankings.",
      "A student who did not sit an exam has no rank for it, and an absent subject shows as absent.",
    ],
    commits: [],
  },
  {
    version: '1.00.23',
    date: '2026-12-19',
    changes: [
      "ဖုန်းတွင် အချိန်စာရင်းကို နေ့ရွေး Dropdown ဖြင့် တစ်နေ့ချင်း ကြီးကြီးရှင်းရှင်း ကြည့်နိုင်ပါပြီ — တစ်ပတ်လုံး ကြပ်ညပ်မနေတော့ပါ၊ ကွန်ပျူတာနှင့် ပုံနှိပ်တွင် တစ်ပတ်လုံး အပြည့်ပဲ ဖြစ်ပါသည်",
      "ကျောင်းလခ သွင်းရန်နှင့် စာမေးပွဲအမှတ် ထည့်ရန် ဖုန်းတွင် ကျောင်းသားတစ်ဦး ကတ်တစ်ခုစီ ဖြစ်သွားပါပြီ — ထည့်ရန်နေရာများ ကြီးပြီး နှိပ်ရလွယ်ပါသည်",
      "စာမေးပွဲမှတ်တမ်းနှင့် စွမ်းဆောင်ရည် ဇယားများ ဖုန်းတွင် ဘာသာရပ်ကတ်များဖြင့် လအလိုက် အမှတ်၊ စုစုပေါင်းနှင့် အဆင့်ကို ရှင်းရှင်းလင်းလင်း ပြပါမည်",
      "ကျောင်းသားအရေအတွက် အပိုင်းကို ဖုန်းတွင် အကျဉ်းချုပ်သာ အရင်ပြပြီး ဇယားနှင့် အတန်းလိုက် အသေးစိတ်ကို လိုမှသာ ဖွင့်ကြည့်နိုင်ပါမည်",
      "အောက်ခြေ ခလုတ်တန်းမှ LEAVE HUB နှစ်တန်း ကျိုးနေခြင်းကို ပြင်ထားပါသည် — ခလုတ်အားလုံး တစ်တန်းတည်း ဖြစ်ပါမည်",
      "ဘေးတိုက် ရွှေ့ကြည့်ရခြင်း မရှိဘဲ စာလုံးအရွယ်များလည်း သေးသေးလေး မဟုတ်တော့ပါ",
      "Timetables on a phone now show one day at a time through a day dropdown, large and clear; desktop and printing still show the full week.",
      "Fee entry and exam mark entry on a phone are one card per student, with large easy-to-tap fields.",
      "Exam records and performance tables on a phone are subject cards showing monthly marks, total and rank clearly.",
      "The student population section on a phone shows the summary first; charts and the class breakdown open only when tapped.",
      "LEAVE HUB in the bottom bar no longer wraps onto two lines.",
      "No sideways scrolling, and no more tiny crammed text.",
    ],
    commits: [],
  },
  {
    version: '1.00.22',
    date: '2026-12-18',
    changes: [
      "စာမေးပွဲ Countdown ကို Dashboard တိုင်း၏ အပေါ်ဆုံးသို့ ရွှေ့ထားပါသည် — ဖွင့်လိုက်သည်နှင့် တန်းမြင်ရပါမည်",
      "ကျောင်းတွင်းစာမေးပွဲ (၃–၁၁ ဖေဖော်ဝါရီ ၂၀၂၇) Countdown အသစ် ထည့်ထားပါသည် — ကျန်ရက်၊ ယနေ့ဘာသာရပ်၊ တရုတ်နှစ်သစ်ကူး ပိတ်ရက်နှင့် အချိန်စာရင်း အပြည့်အစုံ ပြပါမည်",
      "ကျောင်းတွင်းစာမေးပွဲနှင့် တက္ကသိုလ်ဝင်စာမေးပွဲ Countdown နှစ်ခုကို ကတ်တစ်ခုတည်းတွင် ကျစ်ကျစ်လျစ်လျစ် ပြထားပါသည်",
      "ဖုန်းတွင် ကတ်များ နေရာတိုင်း ကြီးနေခြင်းကို ပြင်ထားပါသည် — Tools တစ်တန်း ၃ ခု၊ ကတ်အကွာအဝေးနှင့် အရွယ်အစားများ ကျစ်လျစ်ပြီး တစ်မျက်နှာတည်း ပိုမြင်ရပါမည်",
      "ⓘ ခလုတ် ဘဲဥပုံ ရှည်နေခြင်း၊ ခေါင်းစဉ်တန်း ကြပ်နေခြင်းနှင့် ခလုတ် အပြင်ထွက်နေခြင်းများ ပြင်ထားပါသည်",
      "ဇယားများ ဖုန်းမျက်နှာပြင်အတွင်း ဆန့်အောင် ပြင်ထားပါသည် — ဘေးတိုက် ရွှေ့ကြည့်စရာ မလိုတော့ပါ",
      "The exam countdown now sits at the very top of every dashboard, visible the moment it opens.",
      "A new school internal-exam countdown (3-11 February 2027) shows days left, today's subject, the Chinese New Year holiday and the full timetable.",
      "Both countdowns share one compact card.",
      "Oversized phone cards are fixed everywhere: three tools per row, tighter padding and spacing, so more fits on one screen.",
      "The stretched info button, crowded header and off-screen buttons are fixed.",
      "Tables now fit the phone screen with no sideways scrolling.",
    ],
    commits: [],
  },
  {
    version: '1.00.21',
    date: '2026-12-18',
    changes: [
      "Performance Hub ၏ Compare တွင် ကျောင်းသားအားလုံး အမည်များ အပြည့်ပြထားခြင်းကို ဖယ်ပြီး ရှာဖွေ၍ ရွေးသည့်ပုံစံ ပြောင်းထားပါသည် — အမည်၊ မိဘ၊ ဖုန်း၊ ID တစ်မျိုးမျိုး ရိုက်ရှာနိုင်ပါသည်",
      "အခန်းအလိုက် ရွေးရှာနိုင်ပြီး ရှာတွေ့သူကို တစ်ချက်နှိပ်ရုံ ထည့်နိုင်ပါသည်",
      "ရွေးထားသူများကို အမည်ကတ်လေးများဖြင့် ပြပြီး ✕ နှိပ်၍ ဖယ်နိုင်သည်၊ အများဆုံး ၁၀ ဦးအထိ နှိုင်းနိုင်ပါသည်",
      "“ထိပ်ဆုံး 5” ခလုတ်ဖြင့် နောက်ဆုံးစာမေးပွဲ အမှတ်အများဆုံး ၅ ဦးကို ချက်ချင်း ရွေးနိုင်ပြီး “ရှင်းမည်” ဖြင့် အားလုံး ဖယ်နိုင်ပါသည်",
      "ကျောင်းသားတိုင်းကို ကတ်တစ်ခုစီဖြင့် ဘာသာရပ်၊ လအလိုက် အမှတ်၊ စုစုပေါင်းနှင့် အဆင့် ပြထားပြီး ဖုန်းတွင်လည်း ဘေးတိုက် မရွှေ့ရဘဲ အကုန်မြင်ရပါမည်",
      "၂၀၂၇ တက္ကသိုလ်ဝင်စာမေးပွဲ Countdown ကို Dashboard တိုင်းတွင် ထည့်ထားပါသည် — ကျန်ရက်၊ နာရီ၊ မိနစ်၊ စက္ကန့်နှင့် နောက်ဘာသာရပ်ကို ပြပြီး “အချိန်စာရင်း” နှိပ်လျှင် တရားဝင်အချိန်စာရင်း အပြည့်အစုံ မြင်ရပါမည်",
      "Compare in the Performance Hub no longer lists every student's name — type a name, parent, phone or ID to find and choose students instead.",
      "The search can be narrowed by section, and a found student is added with one tap.",
      "Chosen students show as name chips that can be removed with ✕, up to 10 students at a time.",
      "The Top 5 button picks the five highest totals of the latest exam at once, and Clear removes everyone.",
      "Each student is one compact card with subjects, monthly marks, total and rank, fitting a phone with no sideways scrolling.",
      "A 2027 matriculation exam countdown is now on every dashboard — days, hours, minutes and seconds left with the next subject, and the full official timetable behind one tap.",
    ],
    commits: [],
  },
  {
    version: '1.00.20',
    date: '2026-12-18',
    changes: [
      "စာမေးပွဲမှတ်တမ်းတွင် “နှိုင်းယှဉ်” စာမျက်နှာ အသစ် ထည့်ထားပါသည် — အတန်းအလိုက် ကျောင်းသားအားလုံးကို မေ၊ ဇူလိုင်၊ အောက်တိုဘာ စာမေးပွဲများအကြား တစ်နေရာတည်းတွင် နှိုင်းကြည့်နိုင်ပါမည်",
      "ကျောင်းသားတိုင်းအတွက် စုစုပေါင်း၊ ရာခိုင်နှုန်း၊ တရားဝင်အဆင့်၊ ကျဘာသာနှင့် မဖြေဘာသာ အရေအတွက်အပြင် ယခင်စာမေးပွဲထက် တက်/ကျကိုပါ ပြသပါမည်",
      "မေလ အမှတ်ပြည့် ၆၀၀ နှင့် ကျန်လ ၇၀၀ မတူသောကြောင့် ပြောင်းလဲမှုကို ရာခိုင်နှုန်းဖြင့်သာ မှန်ကန်စွာ နှိုင်းထားပါသည်",
      "ဘာသာရပ်တစ်ခုတည်းကိုလည်း လအလိုက် အမှတ်၊ Grade နှင့် အမှတ်ပြောင်းလဲမှုဖြင့် ခွဲကြည့်နိုင်ပါသည်",
      "အခန်း၊ စာမေးပွဲ၊ စဉ်ပုံအလိုက် ရွေးနိုင်ပြီး အမည်အပါအဝင် အချက်အလက် တစ်မျိုးမျိုး ရိုက်ရှာနိုင်ပါသည်",
      "ပြထားသည့်အတိုင်း Excel (.xlsx) ဖိုင် ထုတ်ယူနိုင်ပါမည်",
      "A new Compare page in Exam Records shows every student of a class across the May, July and October exams in one place.",
      "Each student shows total, percentage, official rank, failed and not-sat subjects, and the rise or fall since the previous exam.",
      "Because May is out of 600 and the other months out of 700, changes are compared honestly in percentage only.",
      "One subject can also be followed month by month with its mark, grade and marks change.",
      "Section, exams and sort order can be chosen, and any student information can be typed to find them.",
      "The shown compare can be exported as an Excel (.xlsx) file.",
    ],
    commits: [],
  },
  {
    version: '1.00.19',
    date: '2026-12-18',
    changes: [
      "စာမေးပွဲဖိုင်ထဲက အမည်စာလုံးပေါင်း အနည်းငယ် ကွဲနေပါက ကျောင်းသားစာရင်းထဲက လူမှန်ကို ကိုယ်တိုင် ရွေးချိတ်နိုင်ပါမည်",
      "တစ်ခါ ရွေးလိုက်ရုံဖြင့် ထိုကျောင်းသား၏ လတိုင်း မှတ်တမ်းများ အကုန် ကိုက်ညီသွားပါမည်",
      "ကျောင်းထွက်သွားပြီးသူ၏ ဖြေခဲ့သော စာမေးပွဲ အမှတ်များကိုလည်း ချိတ်သွင်းနိုင်ပါမည်",
      "လူတစ်ယောက်တည်းကို စာမေးပွဲတစ်ခုတွင် နှစ်ခါ မသွင်းမိစေရန် အလိုအလျောက် ကာကွယ်ထားပါသည်",
      "If a name is spelled slightly differently in an exam file, the right student can now be chosen by hand from the student list.",
      "One choice matches that student's records for every month at once.",
      "Marks for an exam a student sat before leaving can still be matched and kept.",
      "The same student can never be entered twice for one exam.",
    ],
    commits: [],
  },
  {
    version: '1.00.18',
    date: '2026-12-18',
    changes: [
      "စာမေးပွဲအမှတ်များကို မေလ နွေရာသီစာမေးပွဲ အပါအဝင် လအလိုက် ဘာသာရပ်တိုင်း ကြည့်နိုင်ပါမည်",
      "ကျောင်းက တရားဝင်ထုတ်ပြန်ထားသော အဆင့်ကို ရှိသည့်လတိုင်းတွင် ထိုအဆင့်အတိုင်း ပြသပါမည်",
      "မဖြေဆိုသော ဘာသာရပ်ကို ၀ အမှတ်ဟု မပြဘဲ “မဖြေ” ဟု ရှင်းလင်းစွာ ပြသပါမည်",
      "အမှတ် Grade ကို ကျောင်းစည်းမျဉ်းအတိုင်း A (၈၀ နှင့်အထက်)၊ B (၆၀ နှင့်အထက်)၊ C (၄၀ နှင့်အထက်)၊ D (၄၀ အောက်) ဟု ပြသပါမည်",
      "အဆင့်စဉ်ရာတွင် ကျဘာသာ နည်းသူကို အရင်ထားပြီး စုစုပေါင်းအမှတ်ဖြင့် ဆက်လက်စဉ်ပါမည်",
      "Exam marks can now be seen month by month for every subject, including the May summer classes test.",
      "Where the school has published an official rank for a month, that official rank is the one shown.",
      "A subject a student did not sit is shown clearly as မဖြေ, not as a mark of 0.",
      "Mark grades follow the school rule: A (80 and above), B (60 and above), C (40 and above), D (below 40).",
      "Ranking puts fewer failed subjects first, then the higher total.",
    ],
    commits: [],
  },
  {
    version: '1.00.17',
    date: '2026-12-18',
    changes: [
      "ကျောင်းသားရှာရာတွင် အမည်၊ ID သာမက အဖေအမည်၊ အမေအမည်၊ အုပ်ထိန်းသူ၊ ပြောင်းလာသည့်ကျောင်း၊ ဖုန်း၊ လိပ်စာ၊ မြို့၊ ကျောင်းဝင်အမှတ် စသည့် ဘာအချက်အလက်ရိုက်ရိုက် ချက်ချင်းပေါ်လာပါမည်",
      "ဝန်ထမ်းရှာရာတွင်လည်း အမည်၊ ရာထူး၊ ဌာန၊ ဖုန်း၊ လိပ်စာ စသည့် ဘာအချက်အလက်ရိုက်ရိုက် ရှာနိုင်ပါမည်",
      "ဖုန်းနံပါတ်ကို အကွာအဝေးနှင့် မျဉ်းတို မပါဘဲ တစ်စိတ်တစ်ပိုင်း ရိုက်ရုံဖြင့်လည်း ရှာနိုင်ပါမည် (မြန်မာဂဏန်းဖြင့်လည်း ရပါသည်)",
      "ခွင့်၊ အမှတ်၊ အဆောင်စသည့် စာမျက်နှာအားလုံးရှိ လူရှာခြင်းများတွင် ဤရှာဖွေမှု အလုပ်လုပ်ပါမည်",
      "ရှာရန်အကွက်များတွင် ဘာရိုက်ရိုက်ရှာနိုင်ကြောင်း ညွှန်ပြစာသား ပြင်ထားပါသည်",
      "ရွေးချယ်ရန် ခလုတ်တန်းများကို ဘေးတိုက်ဆွဲစရာမလိုဘဲ နောက်တစ်တန်းသို့ အလိုအလျောက် ဆင်းပြသပါမည်",
      "Student search now matches anything you type — father or mother name, guardian, previous school, phone, address, town, Registration No. — not only name and ID, and results appear as you type.",
      "Staff search works the same way: name, position, department, phone, address or any other detail finds the person.",
      "Phone numbers match by partial digits in any format, including Myanmar digits, with or without spaces and dashes.",
      "The same any-information search now works on every page that searches people, including leave, points and hostel pages.",
      "Search boxes now say that anything can be typed to search.",
      "Choice button rows now wrap to the next line instead of needing a sideways swipe.",
    ],
    commits: [],
  },
  {
    version: '1.00.16',
    date: '2026-12-15',
    changes: [
      "အချက်အလက်များ ပိုမိုမြန်ဆန်စွာ တက်လာပါမည် — စာမျက်နှာကူးပြောင်းတိုင်း စောင့်ဆိုင်းရမှု လျော့နည်းသွားပါမည်",
      "ယခင်ဖွင့်ပြီးသား အချက်အလက်များကို ပြန်လည်အသုံးပြုသောကြောင့် စာမျက်နှာများ ချက်ချင်းပေါ်လာပါမည်",
      "ဖုန်းတွင် App ကို Home Screen ပေါ်တင်ထားပါက ကျောင်း Logo ပုံ မှန်ကန်စွာ ပေါ်လာပါမည်",
      "ခွင့်တောင်းဆိုမှု စစ်ဆေးရန် ကတ်များကို Tablet တွင် ၂ ကော်လံ၊ Computer တွင် ၃–၄ ကော်လံဖြင့် ပြသပါမည်",
      "အခြားကတ်စာရင်းများကိုလည်း မျက်နှာပြင်အကျယ်အလိုက် ကော်လံများ ခွဲ၍ ပြသပါမည်",
      "Review ခလုတ်ပေါ်ရှိ အရေအတွက်နှင့် စောင့်ဆိုင်းနေသော ခွင့်စာရင်း အရေအတွက် ကိုက်ညီသွားပါမည်",
      "Data now loads much faster — moving between pages no longer waits on a fresh server check every tap.",
      "Information you just opened is reused, so pages you return to appear at once.",
      "Installing the app to your phone home screen now shows the school logo correctly.",
      "Leave review cards now use 2 columns on tablet and 3–4 columns on computer screens.",
      "Other card lists also split into columns to match the screen width.",
      "The number on the Review tab now matches the pending leave list count.",
    ],
    commits: [],
  },
  {
    version: '1.00.15',
    date: '2026-12-15',
    changes: [
      "ကတ်၊ ခလုတ်၊ ဖြည့်ရန်အကွက်၊ ဇယား၊ အမှတ်အသားလေးများနှင့် စာရင်းများကို တစ်ပုံစံတည်း လှပသပ်ရပ်စွာ ပြင်ထားပါသည်",
      "ကတ်များ ကျစ်ကျစ်လစ်လစ် ဖြစ်လာပြီး မျက်နှာပြင်တစ်ချပ်တွင် အချက်အလက် ပိုမိုမြင်နိုင်ပါမည်",
      "စာမျက်နှာတစ်ခုမှ တစ်ခုသို့ ကူးပြောင်းရာတွင် နူးညံ့ချောမွေ့စွာ ရွေ့လျားပြသပါမည်",
      "ပေါ်လာသော Pop-up များလည်း နူးညံ့စွာ ပေါ်လာပါမည်",
      "အချက်အလက်မရှိသေးသော နေရာများတွင် နေရာလွတ်ကြီးများ လျော့နည်းသွားပါမည်",
      "ဖုန်းတွင် ဖြည့်ရန်အကွက်ကို နှိပ်လိုက်လျှင် မျက်နှာပြင် အလိုအလျောက် ကြီးမသွားတော့ပါ",
      "စာမျက်နှာကူးပြောင်းစဉ် လိုင်းနှေးသွားပါက Log in သို့ ပြန်ရောက်သွားခြင်းမျိုး မဖြစ်တော့ပါ",
      "Cards, buttons, input fields, tables, badges and lists now share one polished design on every screen.",
      "Cards are compact, so more information fits on each screen.",
      "Moving from page to page now glides smoothly instead of jumping.",
      "Pop-ups now appear with a soft, smooth motion.",
      "Empty areas no longer leave large blank spaces.",
      "Tapping an input field on a phone no longer zooms the screen in.",
      "A slow connection while moving between pages no longer sends you back to the login screen.",
    ],
    commits: [],
  },
  {
    version: '1.00.14',
    date: '2026-12-15',
    changes: [
      "မျက်နှာပြင်ပုံစံ အသစ်ပြင်ထားပါသည် — ကတ်များ၊ Menu နှင့် ခေါင်းစဉ်များကို ခေတ်မီပုံစံဖြင့် ပြသပါမည်",
      "Tablet နှင့် Computer မျက်နှာပြင်ကြီးများတွင် ဘယ်ဘက် Menu၊ အလယ် အလုပ်နေရာ၊ ညာဘက် အချက်အလက်နေရာ ဟူ၍ ကော်လံများခွဲ၍ ပြသပါမည်",
      "Dashboard တွင် စောင့်ဆိုင်းနေသော ခွင့်တောင်းဆိုမှုများကို ညာဘက်ကော်လံတွင် ပြသပါမည်",
      "Registry တွင် လူတစ်ဦးကို ရွေးလိုက်ပါက အသေးစိတ်အချက်အလက်ကို ညာဘက်ကော်လံတွင် ပြသပါမည်",
      "ဗားရှင်းမှတ်တမ်းကို မျက်နှာပြင်အောက်ခြေမှ တက်လာသော ပုံစံဖြင့် ပြသပြီး ပိတ်ရန် လွယ်ကူပါသည်",
      "အမည်များကို မြန်မာတစ်မျိုးတည်းဖြင့် ပြသပြီး ရှင်းလင်းချက်များကို ⓘ အောက်တွင် စုထားပါသည်",
      "ဖုန်းမျက်နှာပြင်တွင် အစီအစဉ်နှင့် နေရာများ ယခင်အတိုင်း ထားရှိပါသည်",
      "A fresh modern look: cards, menus and headers have new shapes throughout the app.",
      "On tablet and computer screens the app now uses columns: a left menu, a centre work area, and a right information column.",
      "Pending leave requests now appear in the right column on the dashboard.",
      "Selecting a person in the registry now shows their details in the right column.",
      "Version History now slides up from the bottom of the screen and is easy to dismiss.",
      "Labels are shown in Myanmar only, with explanations collected under the ⓘ icon.",
      "On phones the order and placement of everything stays as before.",
    ],
    commits: [],
  },
  {
    version: '1.00.13',
    date: '2026-12-11',
    changes: [
      'Login စာမျက်နှာတွင် စာသားများ ပိုမိုရှင်းလင်းစွာ မြင်နိုင်ပါပြီ',
      'Version History စာမျက်နှာကို ကျစ်လစ်ပြီး ခေါက်သိမ်းနိုင်အောင် ပြင်ဆင်ထားသည်',
      'Login စာမျက်နှာတွင် စကားဝှက်အကူအညီ လင့်ခ် ထည့်သွင်းထားသည်',
      'ကြေညာချက်များ ဖွင့်နေစဉ် အခြေအနေစာသား ပြသပါမည်',
      'Shoutbox တွင် ဖုန်းနံပါတ် ကိုယ်ရေးကိုယ်တာ မှတ်ချက် ထည့်သွင်းထားသည်',
      'Login input and placeholder text is now easier to read.',
      'The Version History page is now compact with collapsible older versions.',
      'The login screen now has a password help link.',
      'Announcements now show a loading message while opening.',
      'The shoutbox now shows a privacy note under the phone field.',
    ],
    commits: [],
  },
  {
    version: '1.00.12',
    date: '2026-12-11',
    changes: [
      'Review ကတ်များတွင် ကျောင်းသား၏ အတန်း နှင့် Enrollment Number ကို ပြသပါပြီ',
      'Review cards now show the student grade and enrollment number.',
    ],
    commits: [],
  },
  {
    version: '1.00.11',
    date: '2026-12-10',
    changes: [
      'Login စာမျက်နှာတွင် လက်ရှိဗားရှင်းကို မြင်နိုင်ပါပြီ',
      'Login စာမျက်နှာမှ ဗားရှင်းမှတ်တမ်းကို တိုက်ရိုက်ကြည့်နိုင်ပါပြီ',
      'ဗားရှင်းအသစ် ရရှိပါက အသိပေးပြီး အလိုအလျောက် အသစ်ဖွင့်ပေးပါမည်',
      'ဗားရှင်းအသစ် တက်သွားပါက ပြောင်းလဲချက်များကို တစ်ခါ အသိပေးပါမည်',
      'The login screen now shows the current version.',
      'The version history can now be opened directly from the login screen.',
      'A new version is announced and opened automatically when available.',
      'Changes are announced once after a version update.',
    ],
    commits: [],
  },
  {
    version: '1.00.10',
    date: '2026-12-10',
    changes: [
      'Leave History တွင် မြန်မာအမည် / English အမည် / ID နဲ့ ရှာနိုင်ပါပြီ',
      'Leave History card ကို နှိပ်လျှင် ခွင့်မှတ်တမ်းအသေးစိတ်ကို ဖွင့်၍ ပြင်နိုင်ပါပြီ',
      'နေရာတိုင်းတွင် မြန်မာအမည် / English အမည် / ID နဲ့ ရှာနိုင်ပါပြီ',
      'Review စာရင်းတွင် မြန်မာ / English / ID နဲ့ ရှာနိုင်ပါပြီ',
      'Analysis watchlist ကို ကျစ်လစ်ပြီး ဖုန်း/ကွန်ပျူတာ နှစ်မျိုးလုံးတွင် အဆင်ပြေအောင် ပြင်ဆင်ထားသည်',
      'ဝန်ထမ်းအသစ်/ပြင်ဆင်ခြင်း form တွင် မြန်မာအမည် (အမည်) ထည့်သွင်းနိုင်ပါပြီ',
      'Attendance အတန်းကတ်တွင် ပျက်ကွက်စာရင်း မရှိလျှင်လည်း ပုံမှန်ပြသပါပြီ',
      'Leave History can now be searched by Myanmar name, English name, or ID.',
      'Tapping a Leave History card now opens the leave detail so it can be corrected.',
      'Search everywhere now works by Myanmar name, English name, or ID.',
      'The Review list can now be searched by Myanmar name, English name, or ID.',
      'The Analysis watchlist is now compact and fits phone and computer screens.',
      'The staff add/edit form now accepts a Myanmar name.',
      'Attendance class cards now display normally when the absent list is missing.',
    ],
    commits: [],
  },
  {
    version: '1.00.09',
    date: '2026-12-10',
    changes: [
      'Dashboard တွင် အတန်းအလိုက် ကျား/မ နှင့် Hostel ဂဏန်းများ တန်ဖိုးအမှန်အတိုင်း ပြသပါပြီ',
      'Dashboard grade-wise gender and hostel breakdowns now show true values.',
    ],
    commits: [],
  },
  {
    version: '1.00.08',
    date: '2026-12-09',
    changes: [
      'editor သတိပေးချက် ပျောက်အောင် jsconfig ပြင်ဆင်ခဲ့သည်',
      'ထပ်နေသော ခွင့်အဖွဲ့အားလုံးကို ကြည့်ပြီး တခါတည်း ပေါင်းစည်းနိုင်ပါပြီ',
      'Updated jsconfig so the editor deprecation warning no longer appears.',
      'All overlapping leave groups can now be reviewed and merged at once.',
    ],
    commits: [],
  },
  {
    version: '1.00.07',
    date: '2026-12-09',
    changes: [
      'အတည်ပြုပြီးသား ထပ်နေသော ခွင့်များကို ထပ်နေသောစာရင်းတွင် ရှာ၍ ပေါင်းစည်း/ပြင်ဆင်နိုင်ပါပြီ',
      'Approved overlapping leave records can now be found in the duplicates list and merged or corrected.',
    ],
    commits: [],
  },
  {
    version: '1.00.06',
    date: '2026-12-09',
    changes: [
      'ခွင့်တင်ရာတွင် ရွေးထားသူ၏ နာမည် မှန်ကန်စွာ သိမ်းဆည်းပါပြီ',
      'အပိုင်းအလိုက် ခွင့်အသေးစိတ် ယခု သိမ်းဆည်းပါပြီ။ ယခင်တင်ပြီးသော အသေးစိတ်ကို ပြန်ရယူ၍ မရပါ',
      'ခွင့်သုံးသပ်ချက်ကို အတန်းအလိုက် အုပ်စုခွဲ၍ ပြသပါပြီ',
      'ရက်ထပ်နေသော ခွင့်များကို အမှတ်အသားပြ၍ ရွေးချယ်ထားသည့် မှတ်တမ်းများကို အကြိုကြည့်ရှုပြီးမှ ပေါင်းစည်းနိုင်ပါပြီ',
      'ခွင့်မှတ်တမ်းများ၏ ရက်၊ အမျိုးအစားနှင့် အကြောင်းပြချက်ကို အသေးစိတ်မျက်နှာပြင်မှ ပြင်ဆင်နိုင်ပါပြီ',
      'Leave submissions now store the name of the selected person correctly',
      'Period-wise leave details are now stored. Previously submitted period details cannot be recovered from the records and must be re-entered.',
      'Leave analysis is now grouped by class',
      'Overlapping leave records are marked, and selected records can be merged after a preview.',
      'Leave records can now be corrected from the detail view, including dates, type, and reason.',
    ],
    commits: [],
  },
  {
    version: '1.00.05',
    date: '2026-12-09',
    changes: [
      'အကောင့်ဝင်ပြီးနောက် Password ပြောင်းရန် အတင်းအကျပ် တောင်းဆိုခြင်း ဖြုတ်လိုက်ပါပြီ',
      'မှတ်ပုံတင်စာရင်းမှ Password ပြန်သတ်မှတ်နိုင်ပါပြီ',
      'Password ပြောင်းသည့် စာမျက်နှာတွင် ပြောင်းလဲရန် မလိုအပ်တော့ကြောင်း ပြသထားသည်',
      'Removed the forced password-change step after sign-in',
      'Added password reset in the registry',
      'The change-password page no longer presents the change as required',
    ],
    commits: [],
  },
  {
    version: '1.00.04',
    date: '2026-12-09',
    changes: [
      'ခွင့်အတည်ပြုရာတွင် အကောင့်ဝင်ထားမှု သက်တမ်းကုန်သွားပြီဟု မှားပြခြင်း ပြင်ဆင်ထားသည်',
      'ခွင့်ကတ်တွင် တင်ထားသူ၏ ယခင်ခွင့်မှတ်တမ်း အကျဉ်းနှင့် အသေးစိတ်ကြည့်ရန် ခလုတ် ထည့်ထားသည်',
      'ခွင့်ကတ်တွင် သတင်းပို့သူကို ပြသထားသည်',
      'ခွင့်အကြောင်းပြချက်ကို ကတ်တွင် အပြည့်အစုံ ပြသထားသည်',
      'ခွင့်အသေးစိတ်တွင် တင်ထားသူ၏ ခွင့် History ကို အပေါ်ဆုံးတွင် တစ်ခါတည်း ပြသထားသည်',
      'ခွင့်များစွာကို တစ်ခါတည်း အတည်ပြုနိုင်ပြီး ထပ်နေသော ခွင့်များကို အမှတ်အသားပြသထားသည်',
      'စာသားအရွယ်အစားနှင့် အရောင်များကို ဖုန်းတွင် ဖတ်ရလွယ်အောင် ပြင်ဆင်ထားသည်',
      'ခလုတ်များကို နှိပ်ရလွယ်အောင် အရွယ်အစား ပြင်ဆင်ထားသည်',
      'မှတ်ပုံတင်စာရင်းနှင့် ကျောင်းသားအချိန်ဇယား စာမျက်နှာများ ဖွင့်မရခြင်း ပြင်ဆင်ထားသည်',
      'Fixed the false expired sign-in message when approving leave',
      'Leave cards now show a previous-leave summary and a detail link',
      'Leave cards now show the reporter',
      'Leave cards now show the full reason',
      'Leave detail now shows the submitter history at the top at once',
      'Added bulk approval for many leave requests, with overlapping leave marked',
      'Made text sizes and colours easier to read on phones',
      'Made buttons easier to tap on phones',
      'Fixed the registry and student timetable pages failing to open',
    ],
    commits: [],
  },
  {
    version: '1.00.03',
    date: '2026-12-08',
    changes: [
      'ကုဒ်စစ်ဆေးမှု သတိပေးချက် အများစုကို ပြင်ဆင်ထားသည် (ဓာတ်ပုံပြသမှု နှစ်ခုသာ ကျန်သည်)',
      'အချိန်ဇယား မရှိသေးသည့်အခါ အသိပေးစာကို ပြသထားသည်',
      'ဝန်ထမ်းစာရင်း ရယူ၍ မရသည့်အခါ အကြောင်းရင်းကို ပြသထားသည်',
      'ခွင့်ခွဲခြမ်းစိတ်ဖြာမှုတွင် ခွင့်ရက်အရေအတွက်နှင့် အမည်များကို ပိုမိုတိကျစွာ ပြသထားသည်',
      'ခွင့်မဟုတ်သော စာမျက်နှာများ၏ အပြင်အဆင်ကို ဖုန်းတွင် ကြည့်ရလွယ်အောင် ပြင်ဆင်ထားသည်',
      'Fixed most lint warnings (two photo-preview warnings remain).',
      'Added a message when no timetable has been published yet.',
      'Added a message explaining when the staff list cannot be loaded.',
      'Made the leave analysis counts and names more accurate and clearer.',
      'Tidied up the non-leave screens so they are easier to read on phones.',
    ],
    commits: [],
  },
  {
    version: '1.00.02',
    date: '2026-12-08',
    changes: [
      'ခွင့်စာမျက်နှာများ၏ အပြင်အဆင်ကို ဖုန်းတွင် ကြည့်ရလွယ်ကူပြီး နှိပ်ရလွယ်ကူအောင် ပြင်ဆင်ထားသည်',
      'ဝန်ထမ်းရွေးချယ်သောအခါ စာမျက်နှာပျက်သွားသော အမှားကို ပြင်ဆင်ထားသည်',
      'ခွင့်စာတစ်စောင်ကို ကြည့်သည့်အခါ တင်ထားသူ၏ ယခင်ခွင့်မှတ်တမ်းများကို အကျဉ်းချုပ် တစ်ခါတည်း မြင်ရအောင် ပြင်ဆင်ထားသည်',
      'ခွင့်ခွဲခြမ်းစိတ်ဖြာမှုစာမျက်နှာကို Leave တဘ်များတွင် "Analysis" အမည်ဖြင့် ရှာရလွယ်အောင် ပြင်ဆင်ထားသည်',
      'Tidied up the leave screens so they are easier to read and tap on phones.',
      'Fixed a crash when selecting a staff member on the leave submit screen.',
      'The leave detail view now shows the previous leave history of the person who submitted it, in compact form at once.',
      'The leave analysis page is now easy to find as the Analysis tab in the Leave Hub.',
    ],
    commits: [],
  },
  {
    version: '1.00.01',
    date: '2026-12-08',
    changes: [
      'ကုဒ်စစ်ဆေးမှု (ESLint) အလုပ်လုပ်အောင် config ကို ပြင်ဆင်ထားသည်',
      'ဒက်ရှ်ဘုတ် စာမျက်နှာ ဖွင့်မရသော အမှားကို ပြင်ဆင်ထားသည်',
      'စကားဝှက်ကို ပြသ/ဖျောက် လုပ်နိုင်သော ခလုတ် ထည့်ထားသည်',
      'ကုဒ်အမှားများကို ပြင်ဆင်ပြီး သန့်ရှင်းထားသည်',
      'Fixed the ESLint configuration so lint checks run.',
      'Fixed a crash when opening the dashboard page.',
      'Added show/hide buttons for password fields.',
      'Cleaned up lint errors in the code.',
    ],
    commits: [],
  },
  {
    version: '1.00.00',
    date: '2026-12-08',
    changes: [
      'ဗားရှင်းမှတ်တမ်း စာမျက်နှာ အသစ် — အများပြည်သူ ဇုန်မှ ကြည့်နိုင်သည်',
      'ဤဗားရှင်းမှ စ၍ ဗားရှင်းနံပါတ်ကို 1.00.00 အဖြစ် သတ်မှတ်ထားသည်',
      'Login မဝင်ဘဲ အချက်အလက်များ ကြည့်နိုင်ခြင်းကို ပိတ်ထားသည်',
      'မလိုအပ်သော ကိုယ်ရေးအချက်အလက်များကို စာမျက်နှာများတွင် မပြတော့ပါ',
      'ခွင့်ရက်တွက်ချက်မှု မှန်ကန်အောင် ပြင်ဆင်ထားသည်',
      'ခွင့်စာမျက်နှာများကို ပိုမိုရှင်းလင်းပြီး ဖတ်ရလွယ်ကူအောင် ပြင်ဆင်ထားသည်',
      'အရေအတွက်ပြချက်များ တစ်ခုနှင့်တစ်ခု ကိုက်ညီအောင် ပြင်ဆင်ထားသည်',
      'ID နံပါတ်စဉ်တွင် ကွာဟချက်ရှိလျှင် အမှန်အတိုင်း ပြသထားသည်',
      'ထပ်နေသော အညွှန်းစာသားများကို ဖယ်ရှားထားသည်',
      'ကျောင်းသားပရိုဖိုင်း စာမျက်နှာတွင် အချက်အလက် ပြသမှု မှန်ကန်အောင် ပြင်ဆင်ထားသည်',
      'အချိန်ဇယားတွင် အတန်းအလိုက် ပြသမှု မှန်ကန်အောင် ပြင်ဆင်ထားသည်',
      'အချက်အလက် မရှိသော စာမျက်နှာများတွင် ရှင်းလင်းသော အသိပေးချက် ပြသထားသည်',
      'စာမျက်နှာများ ဖွင့်နေစဉ် တင်နေကြောင်း အရိပ်ပြသမှု ထည့်သွင်းထားသည်',
    ],
    commits: [],
  },
];
