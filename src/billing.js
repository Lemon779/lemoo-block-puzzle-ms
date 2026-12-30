// GENERATED from src/logic/billing.ts by scripts/build.mjs - do not edit.
// Billing catalog + entitlement (sandbox/store-ready). Gia chot theo chuan
// LEMOO (IQ/Goods); mua that chi mo khi store billing noi (paywallEnabled),
// entitlement chi mo tu server/store receipt, local flag khong co gia tri.
export const ENTITLEMENT_PLUS = "plus";
export const ENTITLEMENT_REMOVE_ADS = "remove_ads";
export const PLANS = [
  { id: "remove-ads", productId: "lemoo_remove_ads", priceUsd: 4.99, period: "lifetime", trialDays: 0, autoRenews: false, entitlement: ENTITLEMENT_REMOVE_ADS },
  { id: "monthly", productId: "lemoo_plus_monthly", priceUsd: 2.49, period: "month", trialDays: 0, autoRenews: true, entitlement: ENTITLEMENT_PLUS },
  { id: "yearly", productId: "lemoo_plus_yearly", priceUsd: 19.99, period: "year", trialDays: 7, autoRenews: true, entitlement: ENTITLEMENT_PLUS },
  { id: "lifetime", productId: "lemoo_plus_lifetime", priceUsd: 24.99, period: "lifetime", trialDays: 0, autoRenews: false, entitlement: ENTITLEMENT_PLUS },
];
export function planById(id) { return PLANS.find(p => p.id === id) || null; }
// Chi server/store entitlement con han + co nguon moi mo quyen; forged/local
// flag/het han -> khoa (restore sandbox kiem chung dieu nay).
export function resolveAccess(serverEntitlement, now = Date.now()) {
  // Strict types (r4 24/12/2026): plus:"false"/expires_at:"999..."/object
  // valueOf tung mo Plus qua type-confusion. Chi boolean true that, source
  // chuoi khong rong, expires_at null hoac so huu han con han moi mo quyen.
  const e = (typeof serverEntitlement === "object" && serverEntitlement !== null
    && !Array.isArray(serverEntitlement)) ? serverEntitlement : {};
  const plus = e.plus === true, removeAds = e.remove_ads === true;
  const at = (typeof now === "number" && Number.isFinite(now)) ? now : Date.now();
  const valid = (plus || removeAds)
    && typeof e.source === "string" && e.source.trim().length > 0
    && (e.expires_at == null
      || (typeof e.expires_at === "number" && Number.isFinite(e.expires_at) && e.expires_at > at));
  if (!valid) return { plus: false, removeAds: false, valid: false };
  return { plus, removeAds: plus || removeAds, valid: true };
}
export async function restorePurchases(fetchServerEntitlement, now = Date.now()) {
  // Restore: hoi server/store, khong doc local flag.
  try {
    const ent = await fetchServerEntitlement();
    return { ok: true, access: resolveAccess(ent, now) };
  } catch (err) {
    return { ok: false, access: resolveAccess(null, now), error: String(err && err.message || err) };
  }
}
