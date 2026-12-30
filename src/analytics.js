// Backend + analytics SDK — Block Puzzle (Worker + D1 riêng, 0 vốn).
// Sự kiện ẩn danh {app,event,day,install_hash} gửi thật về backend;
// không dữ liệu cá nhân, không level id, không free text trong events.
// Đồng bộ profile: guest token tự tạo (lưu local), sync khi thắng màn /
// mở app; email code qua /auth/request-code (provider chưa cấu hình thì
// backend trả delivery=pending_provider trung thực, không bịa mã).
export const APP_ID = "block-puzzle";
export const BACKEND_URL = "https://lemoo-block-backend.ptptptptc.workers.dev";
export const ANALYTICS_EVENTS = [
  "app_open", "first_open", "session_start", "session_end", "session_duration_0_1m", "session_duration_1_3m", "session_duration_3_10m", "session_duration_10m_plus", "return_d1", "return_d7", "rewarded_click", "rewarded_complete", "rewarded_reward", "rewarded_test_click", "package_click", "checkout_start", "level_start", "level_win", "level_fail", "booster_use",
  "rewarded_view", "paywall_view", "purchase", "bug_report",
  "order_complete", "daily_claim", "level_lose", "pro_view",
  "pro_buy", "shop_view", "purchase_sandbox", "crash",
];
// Funnel/retention cohorts: app_open -> level_start -> level_win/lose
// -> shop_view/pro_view -> pro_buy; d1_retention/d7_retention are read
// from install_hash first-seen day in the backend summary, no PII.
export const ANALYTICS_FUNNEL = ["app_open","first_open","session_start","level_start","level_win","level_lose","paywall_view","package_click","checkout_start","purchase"];
export function funnelStage(event) { return ANALYTICS_FUNNEL.indexOf(event); }
const HASH_KEY = "lemoo-block-puzzle-install-hash";
const TOKEN_KEY = "lemoo-block-puzzle-backend-token";
const VERSION_KEY = "lemoo-block-puzzle-sync-version";
function store() { try { return globalThis.localStorage ?? null; } catch { return null; } }
function randomHash() {
  try {
    const b = new Uint8Array(32); crypto.getRandomValues(b);
    return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  } catch {
    let out = ""; while (out.length < 64) out += Math.random().toString(16).slice(2);
    return out.slice(0, 64);
  }
}
export function installHash() {
  const s = store(), saved = s?.getItem(HASH_KEY);
  if (saved && /^[0-9a-f]{64}$/.test(saved)) return saved;
  const hash = randomHash(); try { s?.setItem(HASH_KEY, hash); } catch {}
  return hash;
}
export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function buildPayload(event, day = todayKey(), hash = installHash()) {
  return { app: APP_ID, event, day, install_hash: hash };
}
export function isTestTraffic() { try { const h=globalThis.location?.hostname||""; const q=globalThis.location?.search||""; return h==="localhost"||h==="127.0.0.1"||globalThis.navigator?.webdriver===true||/[?&](test|persona|bot)=1/.test(q); } catch { return false; } }
export function track(event) {
  if (!ANALYTICS_EVENTS.includes(event) || isTestTraffic()) return;
  try {
    const body = JSON.stringify(buildPayload(event));
    if (typeof navigator !== "undefined" && navigator.sendBeacon?.(
        `${BACKEND_URL}/events`, new Blob([body], { type: "text/plain" }))) return;
    void fetch(`${BACKEND_URL}/events`, { method: "POST", body, keepalive: true,
      headers: { "Content-Type": "application/json" } }).catch(() => {});
  } catch { /* đo lường không bao giờ chặn gameplay */ }
}
export async function fetchRemoteConfig() {
  if (isTestTraffic()) return null;
  try {
    const r = await fetch(`${BACKEND_URL}/config`);
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
async function api(path, { method = "GET", body, auth = false } = {}) {
  if (isTestTraffic()) return { status: 0, data: null };
  const headers = { "Content-Type": "application/json" };
  const token = store()?.getItem(TOKEN_KEY);
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`${BACKEND_URL}${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => null);
  return { status: r.status, data };
}
export async function ensureGuestToken() {
  const s = store();
  if (s?.getItem(TOKEN_KEY)) return s.getItem(TOKEN_KEY);
  try {
    const { status, data } = await api("/auth/guest", { method: "POST", body: {} });
    if (status === 200 && data?.token) { s?.setItem(TOKEN_KEY, data.token); return data.token; }
  } catch {}
  return null;
}
export async function requestEmailCode(email) {
  return api("/auth/request-code", { method: "POST", body: { email } });
}
export async function verifyEmailCode(email, code) {
  const res = await api("/auth/verify", { method: "POST", body: { email, code } });
  if (res.status === 200 && res.data?.token) store()?.setItem(TOKEN_KEY, res.data.token);
  return res;
}
export async function pullSync() { return api("/sync", { auth: true }); }
export async function syncProfile(profile) {
  if (!profile) return null;
  try {
    if (!(await ensureGuestToken())) return null;
    const s = store();
    let base = Number(s?.getItem(VERSION_KEY) || 0);
    const payload = () => ({ data: profile, base_version: base,
      client_updated_at: new Date().toISOString() });
    let res = await api("/sync", { method: "PUT", body: payload(), auth: true });
    if (res.status === 409 && typeof res.data?.version === "number") {
      base = res.data.version;
      res = await api("/sync", { method: "PUT", body: payload(), auth: true });
    }
    if (res.status === 200 && typeof res.data?.version === "number")
      s?.setItem(VERSION_KEY, String(res.data.version));
    return res;
  } catch { return null; }
}
let funnelStartedAt=0;
export function initFunnelSession() {
  try {
    const s=store(), today=todayKey(), firstKey=HASH_KEY+"-first-day";
    const first=s?.getItem(firstKey);
    if (!first) { s?.setItem(firstKey,today); track("first_open"); }
    else {
      const age=Math.round((Date.parse(today)-Date.parse(first))/86400000);
      if (age===1) track("return_d1"); if (age===7) track("return_d7");
    }
    funnelStartedAt=Date.now(); track("session_start");
    const end=()=>{ if(!funnelStartedAt)return; const sec=(Date.now()-funnelStartedAt)/1000; funnelStartedAt=0;
      track("session_end"); track(sec<60?"session_duration_0_1m":sec<180?"session_duration_1_3m":sec<600?"session_duration_3_10m":"session_duration_10m_plus"); };
    globalThis.addEventListener?.("pagehide",end); globalThis.document?.addEventListener?.("visibilitychange",()=>{if(globalThis.document.visibilityState==="hidden")end();});
  } catch {}
}
// Crash log an danh: chi gui ten su kien "crash" (khong message/stack/PII),
// toi da 3 lan/phien, cung mot loi chi gui 1 lan de tranh spam backend.
let crashCount = 0; const crashSeen = new Set();
export function reportCrash(kind = "error") {
  const key = String(kind).slice(0, 40);
  if (crashCount >= 3 || crashSeen.has(key)) return false;
  crashSeen.add(key); crashCount++;
  track("crash");
  return true;
}
export function initCrashLog(target = globalThis) {
  try {
    target.addEventListener?.("error", (e) => reportCrash(e?.message || "error"));
    target.addEventListener?.("unhandledrejection", (e) => reportCrash(e?.reason?.message || "unhandledrejection"));
    return true;
  } catch { return false; }
}
let inited = false;
export function initBackend(profile = null) {
  if (inited) return; inited = true;
  initCrashLog(); track("app_open"); initFunnelSession();
  void fetchRemoteConfig();
  if (profile) void syncProfile(profile);
}
export function trackWin(profile = null) {
  track("level_win");
  if (profile) void syncProfile(profile);
}
