// Shared GAS read cache + in-flight dedupe (v1.00.16).
//
// Why: most views hand-rolled `fetch(WEB_APP_URL, ...)` per mount,
// so the same heavy payloads were fetched again and again —
// getInitialData (announcements + every student + every leave +
// every staff row) alone was re-fetched by the leave layout, staff
// leave, student leave, performance, notes and both vehicle pages,
// and Student_Directory / Staff_Login were re-fetched by registry,
// leave, directory and dashboard paths on every visit. Each GAS
// round-trip is the slow part, so repeats are pure waiting.
//
// Rules (deliberately conservative):
//   - Reads only. Writes go through gasWrite(), are never cached,
//     and invalidate every cached read they could affect.
//   - Identical concurrent reads share ONE network call (dedupe),
//     even at TTL 0 (volatile data like Leave_Records).
//   - TTLs are short and per action (see ttlFor): config-like data
//     5 min, directory/initial/public data 60 s, dashboard 30 s,
//     everything else 0 (dedupe only, always fresh otherwise).
//   - A write bumps a generation counter, so a read started after
//     the write can never join a pre-write in-flight request, and
//     cached entries the write affects are dropped immediately.
//   - Failures are never cached: a rejected/failed read is removed
//     so the next caller retries the network.
//   - clearGasCache() on logout / identity change, so one user's
//     cached payloads are never served to the next user.
import { WEB_APP_URL } from './api.js';

const CONFIG_ACTIONS = new Set([
  'getTimetableConfig', 'getExamConfig', 'getFeeConfig',
  'getHouseConfig', 'getRegistryConfig', 'getInventoryConfig',
  'getConfig', 'getSeasonalRules', 'getStaffLeaveConfig',
]);
const MINUTE_ACTIONS = new Set([
  'getInitialData', 'getPublicData', 'getAnnouncements', 'getEvents',
  'getVehicles', 'getVendors', 'getLostFound',
]);
const DIRECTORY_SHEETS = new Set(['Student_Directory', 'Staff_Login', 'Announcements']);

export function ttlFor(payload) {
  const action = payload && payload.action;
  if (CONFIG_ACTIONS.has(action)) return 5 * 60 * 1000;
  if (MINUTE_ACTIONS.has(action)) return 60 * 1000;
  if (action === 'getDashboardData') return 30 * 1000;
  if (action === 'getData' && DIRECTORY_SHEETS.has(payload.sheetName)) return 60 * 1000;
  return 0;
}

// Which cached reads a write can make stale. Matched against the
// cache key, which starts with the action (and sheet for getData).
const WRITE_INVALIDATES = [
  [/leave/i, ['getData:Leave_Records', 'getInitialData', 'getDashboardData', 'getAttendance', 'getAnalytics']],
  [/announcement/i, ['getAnnouncements', 'getPublicData', 'getInitialData', 'getData:Announcements']],
  [/vehicle/i, ['getVehicles', 'getInitialData']],
  [/vendor/i, ['getVendors']],
  [/lostfound/i, ['getLostFound']],
  [/student|staff/i, ['getData:Student_Directory', 'getData:Staff_Login', 'getInitialData', 'getDashboardData']],
  [/timetable|event|exception|seasonal/i, ['getTimetable', 'getTimetableConfig', 'getEvents', 'getExceptions', 'getSeasonalRules']],
  [/inventory|hostel/i, ['getInventory', 'getHostelInventory', 'getInventoryConfig', 'getInventoryLog', 'getHostelInventoryLog', 'getPurchaseRequests']],
  [/exam|score/i, ['getExamResults', 'getExamConfig']],
  [/fee/i, ['getFeeConfig', 'getData:Fees_Management']],
  [/house|point/i, ['getHouseConfig', 'getHousePoints', 'getDashboardData']],
  [/shoutbox/i, ['getShoutbox', 'getPublicData']],
  [/note/i, ['getData:Student_Notes_Log', 'getAnalytics', 'getInitialData']],
  [/permission/i, ['getStaffPermissions', 'getMyStaffPermissions']],
  [/photo/i, ['getData:Student_Directory', 'getData:Staff_Login', 'getInitialData', 'getDashboardData']],
];

export function cacheKeyFor(payload) {
  const p = payload || {};
  const rest = {};
  // userRole is not part of the key: the proxy session is
  // authoritative and GAS reads ignore the field (Code.gs getData),
  // so {action,sheetName} and {action,sheetName,userRole} are the
  // same read and must share one cache entry.
  Object.keys(p).sort().forEach((k) => { if (k !== 'action' && k !== 'userRole') rest[k] = p[k]; });
  const head = p.action === 'getData' && p.sheetName
    ? 'getData:' + p.sheetName
    : String(p.action || '');
  return head + '|' + JSON.stringify(rest);
}

const cache = new Map();    // key -> { at, ttl, data }
const inflight = new Map(); // key -> Promise<data>
let generation = 0;

async function rawGas(payload) {
  const res = await fetch(WEB_APP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = null; }
  if (!res.ok || !data || typeof data !== 'object') {
    const err = new Error('GAS request failed (' + res.status + ')');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// gasRead(payload, { ttlMs, force }) -> parsed JSON body.
// Throws on HTTP failure / non-JSON (callers already catch), and
// never caches a failure or a success:false body.
export function gasRead(payload, opts = {}) {
  const key = cacheKeyFor(payload);
  const ttl = opts.ttlMs !== undefined ? opts.ttlMs : ttlFor(payload);
  if (!opts.force && ttl > 0) {
    const hit = cache.get(key);
    // Clone on the way out: callers mutate results (reverse(), key
    // cleanup), and that must never pollute the cached payload.
    if (hit && Date.now() - hit.at < ttl) return Promise.resolve(structuredClone(hit.data));
    if (hit) cache.delete(key);
  }
  const flightKey = generation + '|' + key;
  if (!opts.force && inflight.has(flightKey)) return inflight.get(flightKey).then((d) => structuredClone(d));
  const promise = rawGas(payload).then((data) => {
    inflight.delete(flightKey);
    if (ttl > 0 && data && data.success !== false) {
      cache.set(key, { at: Date.now(), ttl, data: structuredClone(data) });
    }
    return data;
  }, (err) => {
    inflight.delete(flightKey);
    throw err;
  });
  if (!opts.force) inflight.set(flightKey, promise);
  return promise;
}

// gasWrite(payload) -> parsed JSON body. Never cached; invalidates
// affected reads and bumps the generation so later reads cannot
// join a pre-write in-flight request.
export async function gasWrite(payload) {
  try {
    return await rawGas(payload);
  } finally {
    // Invalidate even when the response is lost: the write may
    // have landed server-side, and dropping cached reads after a
    // failed write only costs one refetch.
    invalidateForWrite(payload && payload.action, payload);
  }
}

export function invalidateForWrite(action, payload = {}) {
  generation += 1;
  const probe = String(action || '') + ' '
    + String(payload.sheetName || payload.targetSheet || '');
  const prefixes = new Set();
  for (const [re, list] of WRITE_INVALIDATES) {
    if (re.test(probe)) list.forEach((p) => prefixes.add(p));
  }
  // Unknown write: drop everything rather than serve stale data.
  if (prefixes.size === 0) { cache.clear(); return; }
  for (const key of [...cache.keys()]) {
    for (const prefix of prefixes) {
      if (key.startsWith(prefix)) { cache.delete(key); break; }
    }
  }
}

export function clearGasCache() {
  cache.clear();
  inflight.clear();
  generation += 1;
}
