import { NextResponse } from 'next/server';
import { countPendingLeaves } from '@/lib/leavePending';

// DECISION (recorded): this server route is NOT exempt from the proxy 401.
// It forwards the caller's Cookie header to /api/gas, so the proxy injects
// the session token and GAS validates the session server-side. Without a
// session the proxy returns 401 and the badge shows 0; nothing breaks.
export async function GET(request) {
  try {
    const origin = new URL(request.url).origin;
    const cookie = request.headers.get('cookie') || '';
    const headers = { 'Content-Type': 'text/plain;charset=utf-8' };
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(new URL('/api/gas', origin), {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ action: 'getInitialData' }),
      cache: 'no-store',
    });

    const data = await res.json();

    if (data.success) {
      const pendingCount = countPendingLeaves(data.leaves || []);
      return NextResponse.json({ count: pendingCount });
    } else {
      return NextResponse.json({ count: 0 });
    }
  } catch (error) {
    console.error('Error fetching pending count:', error);
    return NextResponse.json({ count: 0 });
  }
}