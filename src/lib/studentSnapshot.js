// Student snapshot fetcher (v1.00.00). Headline student totals come ONLY
// from the GAS getStudentSnapshot action (one pass, one Status rule, one
// residence rule - see GAS _studentSnapshotRows). This helper never counts
// rows. It fails closed: any HTTP failure, success:false, or malformed
// payload returns null, and callers show an honest unavailable message
// with totals rendered as "-" - never a local recount. GAS returns
// { success, studentCounts, generatedAt } (no data wrapper).
import { WEB_APP_URL } from '@/lib/api';
import { coerceSnapshotCounts } from './studentCounts';

export async function fetchStudentSnapshot() {
  try {
    const res = await fetch(WEB_APP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'getStudentSnapshot' }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || data.success !== true) return null;
    return coerceSnapshotCounts(data.studentCounts || null);
  } catch (e) {
    return null;
  }
}
