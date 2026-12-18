export const dynamic = "force-dynamic";

// NOTE: Next.js middleware does NOT protect /api/gas. The middleware matcher
// only matches /api/gas/:path* (a sub-path), so POST /api/gas itself never
// passes through middleware. This proxy is the session boundary for GAS calls.
// Enforcement lives here plus in GAS; client-side gates are UX only.
const GAS = process.env.GOOGLE_APPS_SCRIPT_URL || process.env.NEXT_PUBLIC_WEB_APP_URL;
const MAX_BODY_BYTES = 1024 * 1024;
const REQUEST_TIMEOUT_MS = 25000;
const SESSION_COOKIE = "ssmt_session";
const SESSION_MAX_AGE = 43200;

// ALLOWLIST-BEGIN: exactly the 94 live doPost labels plus validateSession,
// changePassword (Builder 1 GAS actions) and importExamRecords (v1.00.18
// exam import; GAS handler deploys separately — until then GAS answers
// unknown-action and the import tab says so). Unknown actions are rejected
// here and never forwarded to GAS.
const ACTION_ALLOWLIST = ["login", "getData", "getInitialData", "getConfig", "getFeeConfig", "recordFeesBulk", "getHouseConfig", "debugConfig", "recordHousePoint", "getHousePoints", "getDashboardData", "submitData", "postAnnouncement", "deleteAnnouncement", "getAnnouncements", "getExamConfig", "getShoutbox", "postShoutbox", "getPublicData", "getAnalytics", "getTimetableConfig", "saveTimetableConfig", "getTimetable", "saveTimetable", "getEvents", "saveEvent", "deleteEvent", "recordExamBulk", "recordExamSingle", "getExamResults", "updateExamRecord", "recordNote", "recordData", "updateLeave", "updateLeaveRecord", "uploadPhoto", "updatePhotoUrl", "getStaffPermissions", "getMyStaffPermissions", "getStaffLeaveConfig", "getStaffLeaveBalance", "submitStaffLeave", "getAttendance", "updateStaffPermissions", "getInventoryConfig", "getInventory", "addInventoryItem", "addInventoryItemsBulk", "updateInventoryItem", "logInventoryUsage", "saveInventoryConfig", "transferInventoryItem", "getItemHistory", "submitPurchaseRequest", "getPurchaseRequests", "getInventoryLog", "getLostFound", "submitLostFound", "updateLostFound", "getAttendanceTrend", "getVehicles", "saveVehicle", "deleteVehicle", "getVendors", "saveVendor", "deleteVendor", "getEffectiveTimetable", "getExceptions", "saveException", "deleteException", "getSeasonalRules", "saveSeasonalRule", "deleteSeasonalRule", "migrateHostelInventoryToIndividualItems", "getHostelInventory", "addHostelItem", "addHostelItemsBulk", "updateHostelItem", "logHostelUsage", "getHostelAssetHistory", "getHostelInventorySummary", "getHostelInventoryLog", "getRegistryConfig", "addStudent", "updateStudent", "deleteStudent", "getStudentById", "addStaff", "updateStaff", "deleteStaff", "getStaffById", "getStaffDirectory", "updateStaffDirectory", "deleteStaffDirectory", "validateSession", "changePassword", "getStudentSnapshot", "getIdSequenceCheck", "importExamRecords"];
// ALLOWLIST-END
const ALLOWLIST_SET = new Set(ACTION_ALLOWLIST);
const PUBLIC_ACTIONS = new Set(["login", "getPublicData"]);

function baseHeaders() {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const origin = process.env.NEXT_PUBLIC_APP_ORIGIN;
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
  }
  return headers;
}

function sessionCookieAttributes() {
  return "Path=/; Max-Age=" + SESSION_MAX_AGE + "; HttpOnly; SameSite=Lax" + (process.env.NODE_ENV === "production" ? "; Secure" : "");
}

function clearSessionCookieValue() {
  return SESSION_COOKIE + "=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax" + (process.env.NODE_ENV === "production" ? "; Secure" : "");
}

function json(payload, status) {
  return new Response(JSON.stringify(payload), { status, headers: baseHeaders() });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: baseHeaders() });
}

export async function GET() {
  return json({ success: false, message: "Method not allowed" }, 405);
}

export async function POST(request) {
  if (!GAS) {
    return json({ success: false, message: "GAS URL not configured" }, 500);
  }

  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
      return json({ success: false, message: "Request payload too large" }, 413);
    }

    let body;
    try {
      body = JSON.parse(raw);
    } catch (err) {
      return json({ success: false, message: "Invalid JSON body" }, 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ success: false, message: "Invalid JSON body" }, 400);
    }

    const action = body.action;

    // Logout is intercepted here and never forwarded: GAS has no logout action.
    if (action === "logout") {
      const res = json({ success: true }, 200);
      res.headers.set("Set-Cookie", clearSessionCookieValue());
      return res;
    }

    if (typeof action !== "string" || !ALLOWLIST_SET.has(action)) {
      return json({ success: false, message: "Unknown action" }, 400);
    }

    const sessionToken = request.cookies.get(SESSION_COOKIE) ? request.cookies.get(SESSION_COOKIE).value : "";
    if (!PUBLIC_ACTIONS.has(action) && !sessionToken) {
      return json({ success: false, code: "SESSION_REQUIRED", message: "Session required" }, 401);
    }

    const forwardBody = Object.assign({}, body);
    delete forwardBody.sessionToken;
    delete forwardBody.token;
    if (sessionToken) forwardBody.sessionToken = sessionToken;

    const controller = new AbortController();
    const timeout = setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT_MS);
    let upstream;
    try {
      upstream = await fetch(GAS, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(forwardBody),
        cache: "no-store",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    const text = await upstream.text();
    const status = upstream.ok ? 200 : upstream.status;
    let payload = null;
    try { payload = JSON.parse(text); } catch (err) { payload = null; }
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      let loginToken = "";
      if (action === "login" && payload.success && typeof payload.sessionToken === "string") {
        loginToken = payload.sessionToken;
      }
      delete payload.sessionToken;
      delete payload.token;
      const response = json(payload, status);
      if (loginToken) {
        response.headers.set("Set-Cookie", SESSION_COOKIE + "=" + encodeURIComponent(loginToken) + "; " + sessionCookieAttributes());
      }
      return response;
    }
    return new Response(text, { status: status, headers: baseHeaders() });
  } catch (e) {
    const isTimeout = e.name === "AbortError";
    return json(
      { success: false, message: isTimeout ? "GAS request timed out" : e.message },
      isTimeout ? 504 : 500
    );
  }
}
