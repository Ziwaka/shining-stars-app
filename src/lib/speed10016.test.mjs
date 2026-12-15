// v1.00.16 regression locks: speed cache/dedupe, 60s validation
// cache, pending-badge single source, card grid, PWA manifest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gasRead, gasWrite, clearGasCache, ttlFor, cacheKeyFor } from './gasClient.js';
import {
  getCachedValidation, setCachedValidation, invalidateValidation,
  validationIdentity, VALIDATION_TTL_MS,
} from './validationCache.js';
import { countPendingLeaves, pendingLeaves, isPendingLeave } from './leavePending.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
export function normaliseRel(p) {
  return String(p).replace(/\\/g, '/').replace(/^\.\//, '');
}
export function isGasClient(p) {
  return normaliseRel(p).endsWith('src/lib/gasClient.js');
}

test('backslash Windows paths normalise', () => {
  assert.equal(isGasClient('D:\\ShiningStarsApp\\shining-stars-app\\src\\lib\\gasClient.js'), true);
  assert.equal(isGasClient('src/lib/gasClient.js'), true);
  assert.equal(isGasClient('src\\lib\\cache.js'), false);
  assert.equal(isGasClient(path.join(here, 'gasClient.js')), true);
});

function stubFetch(handler) {
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    calls.push(body);
    const out = handler(body, calls.length);
    return {
      ok: out.ok !== false,
      status: out.status || 200,
      text: async () => JSON.stringify(out.body),
    };
  };
  return calls;
}

test('identical concurrent reads share one network call', async () => {
  clearGasCache();
  const calls = stubFetch(() => ({ body: { success: true, data: [1] } }));
  const [a, b] = await Promise.all([
    gasRead({ action: 'getData', sheetName: 'Leave_Records' }),
    gasRead({ action: 'getData', sheetName: 'Leave_Records' }),
  ]);
  assert.equal(calls.length, 1);
  assert.deepEqual(a.data, [1]);
  assert.deepEqual(b.data, [1]);
  a.data.push(99); // caller mutation must not pollute the other copy
  assert.deepEqual(b.data, [1]);
});

test('TTL cache serves repeat reads, write invalidates them', async () => {
  clearGasCache();
  let n = 0;
  const calls = stubFetch((body) => {
    if (body.action === 'recordNote') return { body: { success: true } };
    n += 1;
    return { body: { success: true, leaves: [], n } };
  });
  const first = await gasRead({ action: 'getInitialData' });
  const second = await gasRead({ action: 'getInitialData' });
  assert.equal(calls.length, 1);
  assert.equal(second.n, first.n);
  await gasWrite({ action: 'recordNote', sheetName: 'Leave_Records', data: {} });
  const third = await gasRead({ action: 'getInitialData' });
  assert.equal(third.n, first.n + 1, 'write must invalidate cached initial data');
});

test('volatile reads are never TTL-cached and failures are not cached', async () => {
  clearGasCache();
  assert.equal(ttlFor({ action: 'getData', sheetName: 'Leave_Records' }), 0);
  assert.equal(ttlFor({ action: 'getData', sheetName: 'Student_Directory' }), 60000);
  assert.equal(ttlFor({ action: 'getTimetableConfig' }), 300000);
  let n = 0;
  stubFetch(() => {
    n += 1;
    if (n === 1) return { ok: false, status: 503, body: { success: false } };
    return { body: { success: true, data: [] } };
  });
  await assert.rejects(() => gasRead({ action: 'getInitialData' }));
  const ok = await gasRead({ action: 'getInitialData' });
  assert.equal(ok.success, true);
  assert.equal(n, 2, 'failed read must be retried, not cached');
});

test('cache key separates sheets and params', () => {
  assert.notEqual(
    cacheKeyFor({ action: 'getData', sheetName: 'Leave_Records' }),
    cacheKeyFor({ action: 'getData', sheetName: 'Student_Directory' }));
  assert.equal(
    cacheKeyFor({ action: 'getAttendance', date: '2026-12-15' }),
    cacheKeyFor({ date: '2026-12-15', action: 'getAttendance' }));
});

test('validation cache: 60s, same identity only, invalidate works', () => {
  invalidateValidation();
  const id = validationIdentity({ userRole: 'management', username: 'manager' });
  const other = validationIdentity({ userRole: 'staff', Staff_ID: 'STF-1' });
  assert.equal(getCachedValidation(id, 1000), null);
  setCachedValidation(id, { success: true, user: { username: 'manager' } }, 1000);
  assert.ok(getCachedValidation(id, 1000 + VALIDATION_TTL_MS - 1));
  assert.equal(getCachedValidation(other, 1000), null, 'other identity never inherits');
  assert.equal(getCachedValidation(id, 1000 + VALIDATION_TTL_MS), null, 'expires at TTL');
  setCachedValidation(id, { success: true }, 5000);
  invalidateValidation();
  assert.equal(getCachedValidation(id, 5000), null, 'explicit invalidation clears at once');
});

test('pending count predicate is the single source (badge = list)', () => {
  const leaves = [
    { Status: 'Pending' }, { Status: ' Pending ' }, { Status: 'pending' },
    { Status: 'Approved' }, { Status: 'Rejected' }, { Status: 'Merged' }, {},
  ];
  assert.equal(countPendingLeaves(leaves), 3);
  assert.equal(pendingLeaves(leaves).length, countPendingLeaves(leaves));
  assert.equal(isPendingLeave({ Status: 'AWOL' }), false);
  const layout = fs.readFileSync(path.join(root, 'src/app/management/leave/layout.js'), 'utf8');
  assert.ok(layout.includes('countPendingLeaves'), 'badge uses shared counter');
  assert.ok(layout.includes("sheetName: 'Leave_Records'"), 'badge reads same source as list');
  assert.ok(!layout.includes("action: 'getInitialData'"), 'badge no longer fetches initial data');
  const hook = fs.readFileSync(path.join(root, 'src/hooks/useLeaveData.js'), 'utf8');
  assert.ok(hook.includes('pendingLeaves(formattedLeaves)'), 'list uses shared predicate');
  assert.ok(hook.includes('broadcastPendingCount'), 'list broadcasts fresh count to badge');
});

test('card grid: phone 1, tablet 2, desktop 3, wide 4', () => {
  const css = fs.readFileSync(path.join(root, 'src/app/globals.css'), 'utf8');
  assert.ok(css.includes('.ss-card-grid'));
  assert.ok(css.includes('@media (min-width: 768px)'));
  assert.ok(/repeat\(2, minmax\(0, 1fr\)\)/.test(css));
  assert.ok(/repeat\(3, minmax\(0, 1fr\)\)/.test(css));
  assert.ok(/repeat\(4, minmax\(0, 1fr\)\)/.test(css));
  const approval = fs.readFileSync(
    path.join(root, 'src/features/leave/ManagementLeaveApprovalPage.js'), 'utf8');
  assert.ok(approval.includes('data-leave-review-grid="pending"'));
  assert.ok(approval.includes('data-leave-review-grid="dup"'));
});

test('PWA manifest + icons exist with exact sizes', () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(root, 'public/manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.ok(manifest.name.includes('မသွယ်'));
  assert.ok(!manifest.name.includes('မသွေး'));
  const sizes = manifest.icons.map((i) => i.sizes + ':' + (i.purpose || 'any'));
  assert.ok(sizes.includes('192x192:any'));
  assert.ok(sizes.includes('512x512:any'));
  assert.ok(sizes.includes('512x512:maskable'));
  const pngSize = (file) => {
    const buf = fs.readFileSync(path.join(root, 'public', file));
    assert.equal(buf.toString('ascii', 1, 4), 'PNG');
    return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  };
  assert.deepEqual(pngSize('icon-192.png'), [192, 192]);
  assert.deepEqual(pngSize('icon-512.png'), [512, 512]);
  assert.deepEqual(pngSize('icon-maskable-512.png'), [512, 512]);
  assert.deepEqual(pngSize('apple-touch-icon.png'), [180, 180]);
  const layout = fs.readFileSync(path.join(root, 'src/app/layout.js'), 'utf8');
  assert.ok(layout.includes('rel="manifest" href="/manifest.webmanifest"'));
  assert.ok(layout.includes('apple-touch-icon'));
  assert.ok(layout.includes('theme-color'));
});

test('AuthGate uses the validation cache and invalidates on rejection', () => {
  const gate = fs.readFileSync(
    path.join(root, 'src/features/users/auth/AuthGate.js'), 'utf8');
  assert.ok(gate.includes('getCachedValidation(identity)'));
  assert.ok(gate.includes('setCachedValidation'));
  const rejected = gate.slice(
    gate.indexOf("if (outcome.kind === 'rejected')"),
    gate.indexOf('const result = outcome.result;'));
  assert.ok(rejected.includes('invalidateValidation()'));
  assert.ok(rejected.includes('clearStoredUser()'));
  const storage = fs.readFileSync(
    path.join(root, 'src/features/users/auth/authStorage.js'), 'utf8');
  assert.ok(storage.includes('invalidateValidation()'), 'logout/clear invalidates');
  assert.ok(storage.includes('clearGasCache()'), 'logout/clear drops cached payloads');
});

test('validation TTL is fixed: cache hits never extend expiry', () => {
  invalidateValidation();
  const id = validationIdentity({ userRole: 'management', username: 'manager' });
  const t0 = 1000000;
  setCachedValidation(id, { success: true, user: { username: 'manager' } }, t0);
  // Navigations inside the window are cache hits; AuthGate must not
  // re-stamp on a hit (source lock below), so expiry stays t0 + TTL
  // however often the user navigates.
  for (const offset of [10000, 30000, 45000, VALIDATION_TTL_MS - 1]) {
    assert.ok(getCachedValidation(id, t0 + offset), 'hit at +' + offset);
  }
  assert.equal(getCachedValidation(id, t0 + VALIDATION_TTL_MS), null,
    'expires from the original validation time despite navigations');
  const gate = fs.readFileSync(
    path.join(root, 'src/features/users/auth/AuthGate.js'), 'utf8');
  assert.equal(gate.split('setCachedValidation(').length - 1, 1,
    'exactly one cache-stamp call site');
  assert.ok(gate.includes('let outcomeFromCache = !!cached;'));
  assert.ok(gate.includes('if (!outcomeFromCache) {'),
    'cache stamp is guarded to network outcomes only');
  const stampAt = gate.indexOf('setCachedValidation(');
  const guardAt = gate.indexOf('if (!outcomeFromCache) {');
  assert.ok(guardAt !== -1 && guardAt < stampAt, 'guard wraps the stamp');
});

test('own writes invalidate cached reads (vehicle/inventory/announcement)', async () => {
  clearGasCache();
  let vehicles = 0; let config = 0; let pub = 0;
  stubFetch((body) => {
    if (body.action === 'getVehicles') { vehicles += 1; return { body: { success: true, data: [], n: vehicles } }; }
    if (body.action === 'getInventoryConfig') { config += 1; return { body: { success: true, categories: [], n: config } }; }
    if (body.action === 'getPublicData') { pub += 1; return { body: { success: true, data: [], n: pub } }; }
    return { body: { success: true } };
  });
  const { invalidateForWrite } = await import('./gasClient.js');
  await gasRead({ action: 'getVehicles' });
  await gasRead({ action: 'getVehicles' });
  assert.equal(vehicles, 1, 'vehicle list cached inside TTL');
  invalidateForWrite('saveVehicle');
  await gasRead({ action: 'getVehicles' });
  assert.equal(vehicles, 2, 'own vehicle save visible at once');
  await gasRead({ action: 'getInventoryConfig' });
  await gasRead({ action: 'getInventoryConfig' });
  assert.equal(config, 1, 'inventory config cached inside 5min TTL');
  invalidateForWrite('saveInventoryConfig');
  await gasRead({ action: 'getInventoryConfig' });
  assert.equal(config, 2, 'own inventory config save visible at once');
  await gasRead({ action: 'getPublicData' });
  invalidateForWrite('postAnnouncement');
  await gasRead({ action: 'getPublicData' });
  assert.equal(pub, 2, 'own announcement visible in public data at once');
});

test('gasWrite invalidates even when the response is lost', async () => {
  clearGasCache();
  let n = 0;
  stubFetch((body) => {
    if (body.action === 'saveVehicle') return { ok: false, status: 503, body: { success: false } };
    n += 1;
    return { body: { success: true, data: [], n } };
  });
  const first = await gasRead({ action: 'getVehicles' });
  await assert.rejects(() => gasWrite({ action: 'saveVehicle' }));
  const second = await gasRead({ action: 'getVehicles' });
  assert.equal(second.n, first.n + 1, 'lost-response write still drops cached reads');
});

test('every TTL-affecting write site invalidates (source lock)', () => {
  const sites = [
    ['src/features/registry/ManagementVehiclesPage.js', ['saveVehicle', 'deleteVehicle']],
    ['src/features/registry/StaffVehiclesPage.js', ['saveVehicle', 'deleteVehicle']],
    ['src/features/hostel/HostelInventoryPage.js', ['saveInventoryConfig']],
    ['src/features/inventory/StaffInventoryPage.js', ['saveInventoryConfig']],
    ['src/features/users/ManagementCommunicationPage.js', ['postAnnouncement', 'deleteAnnouncement']],
    ['src/features/users/StaffNotesPage.js', ['recordNote']],
    ['src/features/users/StaffPointsPage.js', ['recordHousePoint']],
    ['src/features/users/PhotoUploadPage.js', ['updatePhotoUrl']],
    ['src/features/registry/StaffPermissionsPage.js', ['updateStaffPermissions']],
    ['src/app/public-zone/shoutbox/page.js', ['postShoutbox']],
    ['src/features/registry/ManagementVendorsPage.js', ['saveVendor', 'deleteVendor']],
    ['src/features/registry/StaffVendorsPage.js', ['saveVendor', 'deleteVendor']],
    ['src/features/registry/StaffLostFoundPage.js', ['submitLostFound', 'updateLostFound']],
    ['src/features/registry/StudentLostFoundPage.js', ['submitLostFound']],
    ['src/features/calendar/ManagementCalendarPage.js',
      ['saveEvent', 'deleteEvent', 'saveTimetable', 'saveTimetableConfig']],
    ['src/features/calendar/StaffCalendarPage.js',
      ['saveEvent', 'deleteEvent', 'saveTimetable', 'saveTimetableConfig']],
    ['src/features/timetable/ManagementTimetablePage.js',
      ['saveEvent', 'deleteEvent', 'saveTimetable', 'saveTimetableConfig']],
    ['src/components/forms/LeaveEntryForm.js', ['recordNote']],
    ['src/components/forms/PointAdjustmentForm.js', ['recordNote']],
  ];
  for (const [rel, actions] of sites) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(src.includes("from '@/lib/gasClient'"), rel + ' imports gasClient');
    for (const a of actions) {
      assert.ok(src.includes("invalidateForWrite('" + a + "'"),
        rel + ' invalidates after ' + a);
    }
  }
  // Helper-centralised writers + the api-service library.
  for (const rel of ['src/features/registry/SeasonalRulesPage.js',
      'src/features/timetable/TimetableExceptionsPage.js',
      'src/lib/api-service.js']) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(src.includes('invalidateForWrite(action') ||
      src.includes('invalidateForWrite(body.action'),
      rel + ' invalidates in its write helper');
  }
  const studentLeave = fs.readFileSync(
    path.join(root, 'src/features/leave/StudentLeavePage.js'), 'utf8');
  assert.ok(studentLeave.split("invalidateForWrite('recordNote'").length - 1 >= 3,
    'student leave submit + cancel sites all invalidate');
});
