// GENERATED from src/logic/monetization.ts by scripts/build.mjs - do not edit.
// Monetization sandbox: rewarded cap/ngay + trial minh bach (huy giu quyen
// toi het ky, khong thu tien khi huy trial). Xem billing.ts cho catalog.
export const REWARDED_DAILY_CAP = 5;
export const TRIAL_DAYS = 7;
// Clamp tai logic layer (r4 24/12/2026): watched am/chuoi/NaN tung vuot cap
// 5/ngay (watched=-100 xem them 105 luot, "x" -> remaining NaN khong chan).
const capInt = (v) => (typeof v === "number" && Number.isFinite(v))
  ? Math.min(REWARDED_DAILY_CAP, Math.max(0, Math.trunc(v))) : 0;
export function rewardedState(dayKey, saved) {
  const s = (saved && typeof saved === "object" && saved.day === dayKey)
    ? saved : { day: dayKey, watched: 0, credits: 0 };
  const watched = capInt(s.watched), credits = capInt(s.credits);
  return { day: dayKey, watched, credits, remaining: REWARDED_DAILY_CAP - watched };
}
export function watchRewarded(dayKey, saved) {
  const s = rewardedState(dayKey, saved);
  if (s.watched >= REWARDED_DAILY_CAP) return { ok: false, reason: "daily-cap", state: s };
  const next = { day: dayKey, watched: s.watched + 1, credits: s.credits + 1 };
  return { ok: true, state: { ...next, remaining: REWARDED_DAILY_CAP - next.watched } };
}
export function trialInfo(plan, startDay, today) {
  const trialDays = (plan && typeof plan.trialDays === "number"
    && Number.isFinite(plan.trialDays)) ? Math.trunc(plan.trialDays) : 0;
  if (trialDays <= 0 || !Number.isFinite(startDay) || !Number.isFinite(today))
    return { inTrial: false, daysLeft: 0 };
  const left = trialDays - (today - startDay);
  return { inTrial: left > 0, daysLeft: Math.max(0, left),
           cancelNote: "Cancel anytime; access stays until trial ends, no charge if cancelled in trial." };
}
