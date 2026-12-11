// Version-update helpers for the login screen (v1.00.11).
// Contract: public/version.json is deployed with every release and its
// "version" + change lists MUST match the newest VERSION_HISTORY entry.
// Every future version's fix script MUST update public/version.json
// (version + bullets) together with the VERSION_HISTORY entry.
// There is no service worker and no PWA update flow: the login screen
// fetches version.json and reloads the page to load the new bundle.
// Zero imports: no import cycle is possible.

export function compareVersions(a, b) {
  const pa = String(a || '').split('.');
  const pb = String(b || '').split('.');
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = parseInt(pa[i], 10);
    const y = parseInt(pb[i], 10);
    const xv = Number.isNaN(x) ? 0 : x;
    const yv = Number.isNaN(y) ? 0 : y;
    if (xv !== yv) return xv < yv ? -1 : 1;
  }
  return 0;
}

const VERSION_URL = '/version.json';
const FETCH_TIMEOUT_MS = 5000;

export async function fetchVersionInfo() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(VERSION_URL, { cache: 'no-store', signal: controller.signal });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || typeof data.version !== 'string' || !data.version) return null;
      return {
        version: data.version,
        changesMy: Array.isArray(data.changesMy) ? data.changesMy.filter((c) => typeof c === 'string') : [],
        changesEn: Array.isArray(data.changesEn) ? data.changesEn.filter((c) => typeof c === 'string') : [],
      };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}
