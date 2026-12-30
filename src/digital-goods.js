// GENERATED from src/logic/digitalGoods.ts by scripts/build.mjs - do not edit.
// Microsoft Store IAP bridge (Digital Goods API + Payment Request,
// Edge 134+, PWA/MSIX cai tu Microsoft Store). Model hoc doi thu Block
// (competitor-tables/block-puzzle-microsoft.json, kiem 24/12/2026 neo App Store US):
// Free + hints/coins/remove-ads/premium, gia reference re hon doi thu
// ~30% gia da sale/niem yet. CUNG luat trung thuc nhu Goods/Screw/Care:
// - Gia hien cho nguoi choi CHI tu getDetails() (gia add-on Partner
//   Center that); referencePriceUsd chi de tao add-on/checklist.
// - MS_IAP_ENABLED=true tu 29/12/2026: 5 add-on da submit Partner
//   Center (hints_small/coins_medium In Store, remove_ads_pro In
//   certification, premium Waiting to be released luc bat). Goi chua
//   In Store: getDetails khong tra -> purchase unavailable, khong tru
//   tien, khong mo quyen; gia hien fallback catalog nhu shop.js.
// - Entitlement chi tu listPurchases() + bien lai may chu
//   (sendReceipt), khong bao gio tu local flag.
export const MS_BILLING_SERVICE = "https://store.microsoft.com/billing";
export const MS_IAP_ENABLED = true;
export function msIapEnabled(env) {
  return MS_IAP_ENABLED && Boolean(env) && env.VITE_STORE_TARGET === "microsoft"
    && env.VITE_MS_IAP_ENABLED === "true";
}
export const MS_PRODUCTS = [
  // hints_small: bac gia Microsoft toi thieu $0.99 (khong co $0.69,
  // kiem Bee/Fish 24/12) -> $0.99 + tang 30% coins 20->26.
  { id: "hints_small", kind: "consumable", referencePriceUsd: 0.99, coins: 26 },
  { id: "coins_medium", kind: "consumable", referencePriceUsd: 3.49, coins: 1000 },
  { id: "remove_ads_pro", kind: "durable", referencePriceUsd: 1.39, grantsRemoveAds: true },
  { id: "premium_monthly", kind: "subscription", referencePriceUsd: 1.39, grantsPlus: true, grantsRemoveAds: true },
  { id: "premium_yearly", kind: "subscription", referencePriceUsd: 6.99, grantsPlus: true, grantsRemoveAds: true },
];
export const MS_PRODUCT_IDS = MS_PRODUCTS.map(p => p.id);
export function msProduct(id) { return MS_PRODUCTS.find(p => p.id === id) || null; }
export function detectDigitalGoods(win = globalThis) {
  const fn = win && win.getDigitalGoodsService;
  return typeof fn === "function" ? fn.bind(win) : null;
}
export async function openDigitalGoodsService(getService = detectDigitalGoods()) {
  if (!getService) return null;
  try { return await getService(MS_BILLING_SERVICE); } catch { return null; }
}
export function validStoreDetail(d) {
  return Boolean(d && typeof d.itemId === "string" && msProduct(d.itemId)
    && d.price && /^[A-Z]{3}$/.test(String(d.price.currency || ""))
    && Number.isFinite(Number(d.price.value)) && Number(d.price.value) > 0);
}
export async function fetchStorePrices(service, ids = MS_PRODUCT_IDS) {
  const out = new Map();
  if (!service) return out;
  try {
    for (const d of await service.getDetails(ids))
      if (validStoreDetail(d) && ids.includes(d.itemId)) out.set(d.itemId, d);
  } catch { return out; }
  return out;
}
export function entitlementFromPurchases(purchases) {
  const owned = [...new Set((purchases || []).map(p => p && p.itemId).filter(id => msProduct(id)))];
  const plus = owned.some(id => msProduct(id).grantsPlus);
  const removeAds = plus || owned.some(id => msProduct(id).grantsRemoveAds);
  const pendingConsumables = (purchases || [])
    .filter(x => x && msProduct(x.itemId)?.kind === "consumable"
      && typeof x.purchaseToken === "string" && x.purchaseToken)
    .map(x => ({ itemId: x.itemId, purchaseToken: x.purchaseToken,
                 coins: msProduct(x.itemId).coins || 0 }));
  return { plus, pro: removeAds, removeAds, ownedIds: owned, pendingConsumables };
}
export async function purchaseTokenHash(token) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(token)));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
  } catch {
    let h = 0x811c9dc5; const s = String(token);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, "0").repeat(8);
  }
}
// Restore claim consumable chua consume (26/12, bai hoc Arrow): Store
// listPurchases la bang chung da tra tien; receipt loi khong chan cap xu.
// Cap + ghi hash claimed truoc consume; hash da claimed khong cap trung.
export async function restoreMsPurchases(service, opts = {}) {
  if (!service) return null;
  let ent;
  let purchases; try { purchases = await service.listPurchases(); ent = entitlementFromPurchases(purchases); }
  catch { return null; }
  let claimedCoins = 0, claimedCount = 0, receiptPending = 0;
  // Bao grant MOI loai goi (26/12 reconcile): consumable chua claimed cap
  // xu that; durable/subscription + consumable da claimed goi onGrant(0)
  // de billing bao POST /microsoft/grant (Worker idempotent theo hash,
  // bao lai khong tang grant_count). Durable co xu (starter) chua claimed
  // thi cap xu bu o restore. Receipt gui lai moi item de reconcile co dong
  // doi chieu ke ca khi lan mua truoc receipt/grant loi.
  // Multiset claimed (27/12, port Arrow/Bee): purchaseToken
  // Microsoft co the trung giua 2 lan mua cung goi; dedupe boolean
  // nuot giao dich thu 2. Entry thu n chi da claimed khi
  // claimedCount(hash) >= n.
  const occurrence = new Map();
  let foundCount = 0, alreadyClaimedCount = 0;
  for (const item of purchases || []) {
    const product = item && msProduct(item.itemId);
    if (!product || typeof item.purchaseToken !== "string" || !item.purchaseToken) continue;
    foundCount++;
    const hash = await purchaseTokenHash(item.purchaseToken);
    const n = (occurrence.get(hash) || 0) + 1;
    occurrence.set(hash, n);
    const consumable = product.kind === "consumable";
    const claimedBefore = typeof opts.claimedCount === "function"
      ? Number(opts.claimedCount(hash)) || 0
      : (opts.isClaimed?.(hash) ? 1 : 0);
    const alreadyClaimed = claimedBefore >= n;
    if (alreadyClaimed) alreadyClaimedCount++;
    if (typeof opts.sendReceipt === "function") {
      let ok = false;
      try { ok = await opts.sendReceipt(item.itemId, item.purchaseToken); } catch { ok = false; }
      if (!ok) receiptPending++;
    }
    const grantCoins = alreadyClaimed ? 0
      : consumable ? (product.coins || 0)
      : (typeof opts.isClaimed === "function" ? (product.coins || 0) : 0);
    try { await opts.onGrant?.(grantCoins, hash, item.itemId); }
    catch { continue; } // chua cap duoc thi khong consume, lan sau claim lai
    if (grantCoins > 0) { claimedCoins += grantCoins; claimedCount++; }
    if (consumable) {
      try { await service.consume(item.purchaseToken); } catch { /* hash da claimed, khong cap trung */ }
    }
  }
  return { ...ent, claimedCoins, claimedCount, receiptPending,
           foundCount, alreadyClaimedCount };
}
export async function purchaseMsProduct(service, productId, opts = {}) {
  const product = msProduct(productId);
  if (!service || !product || typeof opts.sendReceipt !== "function")
    return { status: "unavailable" };
  const detail = (await fetchStorePrices(service, [productId])).get(productId);
  if (!detail) return { status: "unavailable" }; // add-on chua tao o Partner Center
  const Ctor = opts.paymentRequestCtor
    || (typeof PaymentRequest !== "undefined" ? PaymentRequest : null);
  if (!Ctor) return { status: "unavailable" };
  try {
    const request = new Ctor(
      [{ supportedMethods: MS_BILLING_SERVICE, data: { sku: productId } }],
      { total: { label: detail.title, amount: { currency: detail.price.currency, value: detail.price.value } } });
    const response = await request.show();
    const token = (response.details && response.details.purchaseToken) || "";
    if (!token) { await response.complete("fail"); return { status: "error" }; }
    let receiptOk = false;
    try { receiptOk = await opts.sendReceipt(productId, token); } catch { receiptOk = false; }
    await response.complete("success");
    const hash = await purchaseTokenHash(token);
    let grantedAlready = false, grantFailed = false;
    if (typeof opts.onGrant === "function") { // moi loai goi, ke ca coins=0 (bao grant)
      try { await opts.onGrant(product.coins || 0, hash, productId); grantedAlready = true; }
      catch { grantFailed = true; } // Store da thu tien: khong bao error, restore claim lai
    }
    let consumePending = grantFailed && product.kind === "consumable";
    if (product.kind === "consumable" && !grantFailed) {
      try { await service.consume(token); } catch { consumePending = true; }
    }
    return { status: "purchased", purchaseToken: token,
             coins: product.coins || 0, plus: Boolean(product.grantsPlus),
             pro: Boolean(product.grantsRemoveAds || product.grantsPlus),
             removeAds: Boolean(product.grantsRemoveAds || product.grantsPlus),
             consumePending, receiptPending: !receiptOk, grantedAlready, purchaseTokenHash: hash };
  } catch (err) {
    return { status: err && err.name === "AbortError" ? "cancelled" : "error" };
  }
}
