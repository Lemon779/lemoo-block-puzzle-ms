// GENERATED from src/app/billing.ts by scripts/build.mjs - do not edit.
import { msIapEnabled, openDigitalGoodsService, fetchStorePrices,
  purchaseMsProduct, restoreMsPurchases } from "./digital-goods.js";
// Store bridge: RevenueCat/AdMob chi noi khi store san sang. Test ad unit
// Google CHI dung o dev/localhost (sandbox), production bat buoc ID that
// qua env, khong fallback test ID.
export const TEST_AD_UNITS = {
  rewarded: "ca-app-pub-3940256099942544/5224354917",
  interstitial: "ca-app-pub-3940256099942544/1033173712",
};
export function adUnit(kind, env, isDev) {
  const real = env && (kind === "rewarded" ? env.VITE_ADMOB_REWARDED_ID : env.VITE_ADMOB_INTERSTITIAL_ID);
  if (real) return real;
  return isDev ? TEST_AD_UNITS[kind] : null;
}
export function admobConfig(env, isDev) {
  return { initializeForTesting: Boolean(isDev),
           rewarded: adUnit("rewarded", env, isDev),
           interstitial: adUnit("interstitial", env, isDev) };
}
export async function restoreFromStore(fetchServerEntitlement) {
  // restore: delegate to server entitlement check in logic/billing.
  const { restorePurchases } = await import("./billing.js").catch(() => ({}));
  if (restorePurchases) return restorePurchases(fetchServerEntitlement);
  return { ok: false, access: { plus: false, removeAds: false, valid: false } };
}

// Microsoft Digital Goods bridge: co MS_IAP_ENABLED=false + env chua
// bat thi moi duong mua/restore/gia deu unavailable, khong mo quyen.

export const DEFAULT_ENTITLEMENT_API_URL = "https://lemoo-entitlement.ptptptptc.workers.dev";
export function billingAppUserId(storage) {
  const store = storage || (typeof localStorage !== "undefined" ? localStorage : null);
  try {
    const raw = store && store.getItem("blockpuzzle-billingAppUserId");
    const saved = raw ? JSON.parse(raw) : null;
    if (typeof saved === "string" && /^bp_[0-9a-f]{12,24}$/.test(saved)) return saved;
  } catch {}
  let id;
  try { const b = new Uint8Array(12); crypto.getRandomValues(b);
    id = "bp_" + Array.from(b, x => x.toString(16).padStart(2, "0")).join("");
  } catch { id = "bp_" + Math.random().toString(16).slice(2, 14).padEnd(12, "0"); }
  try { if (store) store.setItem("blockpuzzle-billingAppUserId", JSON.stringify(id)); } catch {}
  return id;
}
export async function sendMsReceipt(env, productId, purchaseToken, deps = {}) {
  const base = ((env && env.VITE_ENTITLEMENT_API_URL) || DEFAULT_ENTITLEMENT_API_URL).replace(/\/+$/, "");
  const doFetch = deps.fetch || (typeof fetch !== "undefined" ? fetch : null);
  if (!doFetch || !productId || !purchaseToken) return false;
  try {
    const res = await doFetch(`${base}/microsoft/receipt`, { method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app: "block-puzzle",
        app_user_id: deps.appUserId || billingAppUserId(deps.storage), productId, purchaseToken }) });
    return Boolean(res && res.ok);
  } catch { return false; }
}

// Bao da cap xu/quyen de doi chieu receipt<->grant tu dong (26/12).
// Chi gui hash token; loi bao cao khong chan cap xu.
export async function reportMsGrant(env, productId, purchaseTokenHash, coins, deps = {}) {
  try {
    const base = (deps.apiUrl || env?.VITE_ENTITLEMENT_API_URL || DEFAULT_ENTITLEMENT_API_URL).replace(/\/$/, "");
    const doFetch = deps.fetch || (typeof fetch !== "undefined" ? fetch : null);
    if (!doFetch || !purchaseTokenHash) return false;
    const res = await doFetch(`${base}/microsoft/grant`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app: "block-puzzle", app_user_id: deps.appUserId || billingAppUserId(deps.storage),
        productId, purchaseTokenHash, coins: coins || 0 }),
    });
    return Boolean(res && res.ok);
  } catch { return false; }
}
function wrapGrant(env, productId, onGrant) {
  return async (coins, hash, pid) => {
    await onGrant?.(coins, hash, pid);
    reportMsGrant(env, pid || productId, hash, coins);
  };
}

export async function loadMsStorePrices(env) {
  if (!msIapEnabled(env)) return new Map();
  return fetchStorePrices(await openDigitalGoodsService());
}
export async function purchaseMs(env, productId, sendReceipt, opts = {}) {
  if (!msIapEnabled(env)) return { status: "unavailable" };
  const receipt = typeof sendReceipt === "function" ? sendReceipt : (pid, token) => sendMsReceipt(env, pid, token);
  return purchaseMsProduct(await openDigitalGoodsService(), productId, { sendReceipt: receipt, onGrant: wrapGrant(env, productId, opts.onGrant) });
}
export async function restoreMs(env, opts = {}) {
  if (!msIapEnabled(env)) return null;
  return restoreMsPurchases(await openDigitalGoodsService(), { sendReceipt: (pid, token) => sendMsReceipt(env, pid, token), isClaimed: opts.isClaimed, claimedCount: opts.claimedCount, onGrant: wrapGrant(env, null, opts.onGrant) });
}
