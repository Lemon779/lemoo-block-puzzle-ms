import { track } from './analytics.js';
// Shop: host thuong = billing sandbox (catalog gia chot, restore
// server-only, rewarded cap 5/ngay test ad chi localhost/dev).
// Ban Microsoft: moi goi MS_PRODUCTS + restore luon hien nut. Khi
// MS_IAP_ENABLED=true (29/12, add-on da submit): nhanh unavailable
// chi con khi env khong phai Microsoft-IAP; bam nut bao trung thuc
// chua mo ban, khong goi purchase, khong
// track checkout, khong tru tien. Khi flag bat: gia tu getDetails
// neu co, fallback gia catalog, receipt/grant qua bridge, khong
// rewarded/ads o nhanh MS.
import { PLANS, restorePurchases } from './billing.js';
import { REWARDED_DAILY_CAP, TRIAL_DAYS, rewardedState, watchRewarded } from './monetization.js';
import { TEST_AD_UNITS, loadMsStorePrices, purchaseMs, restoreMs } from './store-bridge.js';
import { MS_PRODUCTS, msIapEnabled, msProduct } from './digital-goods.js';
import { openCollection, playJourneySfx } from './journey.js';
import { formatNumber, formatUsd, localeTag, normalizeLang } from './i18n.js';
import { claimMsDailyPerks, localDayKey } from './meta.js';

const MS_NAMES = {
  hints_small: { vi: 'Gói gợi ý nhỏ', en: 'Small Hints Pack' },
  coins_medium: { vi: 'Gói xu vừa', en: 'Medium Coins Pack' },
  remove_ads_pro: { vi: 'Pro Pack', en: 'Pro Pack' },
  premium_monthly: { vi: 'Premium theo tháng', en: 'Premium Monthly' },
  premium_yearly: { vi: 'Premium theo năm', en: 'Premium Yearly' },
};
function msDesc(p, vi, lang) {
  if (p.id === 'remove_ads_pro')
    return vi ? '+1 Búa miễn phí mỗi ngày, mua một lần' : '+1 free Hammer every day, one-time';
  if (p.id === 'premium_monthly' || p.id === 'premium_yearly')
    return vi ? '+1 Búa, +1 Xoay, +1 Đổi miễn phí mỗi ngày' : '+1 Hammer, +1 Rotate, +1 Swap free every day';
  return vi ? `+${formatNumber(lang, p.coins)} xu` : `+${formatNumber(lang, p.coins)} coins`;
}
// Moi goi MS de hien: gia store (getDetails) neu co, khong thi catalog.
export function msShopItems(storePrices, lang = 'vi') {
  lang = normalizeLang(lang); const vi = lang === 'vi';
  return MS_PRODUCTS.map(p => {
    const d = storePrices?.get?.(p.id);
    // Malformed store detail: NaN value rendered "$NaN", bad currency
    // throws RangeError killing shop render — validate, else catalog.
    const storeValue = Number(d?.price?.value);
    const storeCurrency = String(d?.price?.currency ?? '');
    const storeOk = d && Number.isFinite(storeValue) && /^[A-Za-z]{3}$/.test(storeCurrency);
    const priceLabel = storeOk
      ? new Intl.NumberFormat(localeTag(lang),
          { style: 'currency', currency: storeCurrency }).format(storeValue)
      : formatUsd(lang, p.referencePriceUsd);
    return { id: p.id, kind: p.kind, coins: p.coins || 0,
      name: MS_NAMES[p.id][vi ? 'vi' : 'en'], desc: msDesc(p, vi, lang),
      period: p.id === 'premium_monthly' ? 'month' : p.id === 'premium_yearly' ? 'year' : null,
      priceLabel, priceSource: storeOk ? 'store' : 'catalog' };
  });
}
// Cap quyen sau mua: onGrant da cap xu + ghi hash truoc consume thi
// khong cap lai; durable/subscription mo plus/removeAds theo goi.
export function applyMsGrant(profile, productId, result, grantCoins) {
  if (!profile || result?.status !== 'purchased') return { coins: 0 };
  // Xu/quyen suy tu catalog (r4 29/12): result gia coins=999999 + plus/pro
  // tren goi xu tung cap thang; goi la = 0 xu, khong quyen.
  const p = msProduct(productId);
  if (!p) return { coins: 0 };
  if (p.grantsPlus) profile.plus = true;
  if (p.grantsRemoveAds || p.grantsPlus) profile.removeAds = true;
  claimMsDailyPerks(profile);
  const coins = p.coins || 0;
  if (result.grantedAlready) return { coins };
  if (coins > 0) grantCoins?.(coins);
  return { coins };
}
// Restore tu listPurchases: plus/removeAds theo goi da so huu;
// consumable chua consume claim o restoreMsPurchases (hash dedupe).
export function applyMsRestore(profile, ent) {
  if (!profile || !ent) return { coins: 0 };
  // Co ownedIds thi quyen suy tu catalog, ent gia plus/pro=true +
  // ownedIds=[] khong mo quyen; thieu ownedIds moi tin co cu (=== true
  // chat, chuoi 'false' khong mo).
  if (Array.isArray(ent.ownedIds)) {
    const owned = ent.ownedIds.filter(id => msProduct(id));
    profile.plus = owned.some(id => msProduct(id).grantsPlus);
    profile.removeAds = profile.plus
      || owned.some(id => msProduct(id).grantsRemoveAds);
  } else {
    profile.plus = ent.plus === true;
    profile.removeAds = ent.removeAds === true || ent.pro === true;
  }
  claimMsDailyPerks(profile);
  return { coins: 0 };
}
// Kep xu onGrant theo catalog goi (khong biet goi: tran goi lon nhat),
// hash chi nhan hex 8..128 va danh sach kep 200 ngay trong phien
// (truoc chi kep luc sanitize save, phien dai phinh khong tran).
const MAX_CATALOG_COINS = Math.max(...MS_PRODUCTS.map(p => p.coins || 0));
function clampGrantCoins(coins, productId) {
  const cap = msProduct(productId)?.coins ?? MAX_CATALOG_COINS;
  return typeof coins === 'number' && Number.isFinite(coins) && coins > 0
    ? Math.min(cap, Math.trunc(coins)) : 0;
}
function pushClaimHash(profile, hash) {
  if (!Array.isArray(profile.msClaimedTokenHashes)) profile.msClaimedTokenHashes = [];
  if (typeof hash === 'string' && /^[0-9a-f]{8,128}$/.test(hash))
    profile.msClaimedTokenHashes.push(hash);
  if (profile.msClaimedTokenHashes.length > 200)
    profile.msClaimedTokenHashes.splice(0, profile.msClaimedTokenHashes.length - 200);
}
// onGrant luc mua: multiset hash (27/12) — token trung giua 2 lan
// mua van cap lan 2 + ghi them 1 lan hash, restore khong cap lan 3.
export function msPurchaseGrantOpts(profile, grantCoins, save) {
  return { onGrant: (coins, hash, productId) => {
    pushClaimHash(profile, hash);
    const c = clampGrantCoins(coins, productId);
    if (c > 0) grantCoins?.(c);
    save?.();
  } };
}
// Mutex in-flight: startup+shop+manual chong nhau 1 promise.
let restoreInFlight = null;
export function restoreMsEntitlement(args = {}) {
  if (restoreInFlight) return restoreInFlight;
  restoreInFlight = restoreMsEntitlementOnce(args)
    .finally(() => { restoreInFlight = null; });
  return restoreInFlight;
}
async function restoreMsEntitlementOnce({ profile, save, grantCoins, storeEnv, restore } = {}) {
  const claimed = () => Array.isArray(profile?.msClaimedTokenHashes)
    ? profile.msClaimedTokenHashes : (profile.msClaimedTokenHashes = []);
  const opts = { isClaimed: h => claimed().includes(h),
    claimedCount: h => claimed().filter(x => x === h).length,
    onGrant: (coins, hash, productId) => {
      const c = clampGrantCoins(coins, productId);
      if (c > 0 || !claimed().includes(hash)) pushClaimHash(profile, hash);
      if (c > 0) grantCoins?.(c);
      save?.(); } };
  const ent = await (restore ? restore(opts) : restoreMs(storeEnv, opts));
  if (!ent) return null;
  applyMsRestore(profile, ent);
  save?.();
  return { ...ent, coins: ent.claimedCoins || 0 };
}

// Hop thoai phan hoi mua/restore: moi lan bam nut goi phai thay doi
// trang thai nhin thay ngay (loading/ket qua/loi), ke ca khi IAP tat.
// Dialog nam dau body de nut Dong cua no dong dialog, khong dong sheet
// shop phia sau; dong xong shop van mo, nut goi giu nguyen vi tri.
export function showShopFeedback(message, lang = 'vi') {
  if (typeof document === 'undefined') return null;
  const vi = normalizeLang(lang) === 'vi';
  let dlg = document.querySelector('[data-shop-feedback]');
  if (!dlg) {
    dlg = document.createElement('div');
    dlg.dataset.shopFeedback = '1';
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.style.cssText = 'position:fixed;inset:0;z-index:200;display:flex;'
      + 'align-items:center;justify-content:center;padding:20px;'
      + 'box-sizing:border-box;background:rgba(10,16,26,.52)';
    dlg.innerHTML = '<div style="background:#fff;color:#263238;border-radius:20px;'
      + 'padding:20px;max-width:420px;width:100%;box-shadow:0 18px 50px rgba(0,0,0,.4);text-align:center">'
      + '<p data-shop-feedback-msg role="status" style="margin:0 0 16px;font-size:17px;line-height:1.45"></p>'
      + '<button data-shop-feedback-close style="min-width:140px;min-height:48px;border-radius:14px;'
      + 'border:0;background:#bf360c;color:#fff;font-size:16px;font-weight:700;cursor:pointer"></button></div>';
    dlg.querySelector('[data-shop-feedback-close]').onclick = () => { dlg.style.display = 'none'; };
    dlg.onclick = e => { if (e.target === dlg) dlg.style.display = 'none'; };
    document.body.insertBefore(dlg, document.body.firstChild);
  }
  dlg.querySelector('[data-shop-feedback-msg]').textContent = message;
  dlg.querySelector('[data-shop-feedback-close]').textContent = vi ? 'Đóng' : 'Close';
  dlg.style.display = 'flex';
  return dlg;
}
let msPricesCache = null;
function renderMicrosoftShop(el, { lang, profile, save, grantCoins, storeEnv, ms, unavailable = false }) {
  const vi = lang === 'vi';
  const wrap = document.createElement('div');
  wrap.className = 'billing-shop microsoft-shop';
  const items = msShopItems(null, lang);
  const periodLabel = p => p.period === 'month' ? (vi ? '/tháng' : '/month')
    : p.period === 'year' ? (vi ? '/năm' : '/year') : '';
  wrap.innerHTML = `
    <h3>${vi ? 'Cửa hàng Microsoft' : 'Microsoft Store shop'}</h3>
    <ul style="list-style:none;padding:0;margin:8px 0;display:grid;gap:6px">
      ${items.map(p => `<li style="display:flex;justify-content:space-between;gap:10px;align-items:center;background:rgba(255,255,255,.65);border-radius:14px;padding:6px 10px">
        <span><b>${p.name}</b><br><small>${p.desc} · <span data-price="${p.id}">${p.priceLabel}${periodLabel(p)}</span></small></span>
        <button data-ms-buy="${p.id}">${vi ? 'Mua' : 'Buy'}</button></li>`).join('')}
    </ul>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button data-ms-restore>${vi ? 'Khôi phục giao dịch' : 'Restore purchases'}</button>
      <button data-collection>🧊 ${vi ? 'Bộ sưu tập 3D' : '3D Collection'}</button>
    </div>
    <p data-msg role="status" style="min-height:1.4em;margin:8px 0 0"><small>${unavailable
      ? (vi ? 'Bản Microsoft này miễn phí: Plus đã gồm sẵn, các gói dưới đây chưa mở bán và không trừ tiền.' : 'This Microsoft version is free: Plus is included, the packs below are not on sale yet and nothing is charged.')
      : (vi ? 'Thanh toán qua Microsoft Store. Bản này không có quảng cáo.' : 'Payment via Microsoft Store. This version has no ads.')}</small></p>`;
  el.appendChild(wrap);
  const msg = wrap.querySelector('[data-msg]');
  const buyBtns = [...wrap.querySelectorAll('[data-ms-buy]')];
  const markOwned = ownedIds => {
    for (const b of buyBtns) {
      const p = msProduct(b.dataset.msBuy);
      if (p && p.kind !== 'consumable' && ownedIds?.includes(p.id)) {
        b.disabled = true; b.textContent = vi ? 'Đã có' : 'Owned';
      }
    }
  };
  wrap.querySelector('[data-collection]').onclick = () => openCollection(lang);
  if (!unavailable) (ms?.loadPrices ? ms.loadPrices()
    : (msPricesCache ??= loadMsStorePrices(storeEnv).catch(() => new Map())))
    .then(prices => {
      for (const p of msShopItems(prices, lang)) {
        const span = wrap.querySelector(`[data-price="${p.id}"]`);
        if (span) span.textContent = p.priceLabel + periodLabel(p);
      }
    }).catch(() => {});
  if (!unavailable) restoreMsEntitlement({ profile, save, grantCoins, storeEnv, restore: ms?.restore })
    .then(ent => { if (ent) markOwned(ent.ownedIds); }).catch(() => {});
  for (const btn of buyBtns) btn.onclick = async () => {
    const id = btn.dataset.msBuy;
    const item = items.find(p => p.id === id);
    if (unavailable) {
      const text = vi
        ? `Gói ${item?.name || id} chưa mở bán trong bản Microsoft này. Plus đã gồm miễn phí, bạn không bị trừ tiền.`
        : `${item?.name || id} is not on sale in this Microsoft version yet. Plus is included free and nothing is charged.`;
      msg.textContent = text; showShopFeedback(text, lang); return;
    }
    btn.disabled = true;
    msg.textContent = vi ? 'Đang mở Microsoft Store…' : 'Opening Microsoft Store…';
    showShopFeedback(msg.textContent, lang);
    track('package_click'); track('checkout_start');
    const grantOpts = msPurchaseGrantOpts(profile, grantCoins, save);
    const r = await (ms?.purchase ? ms.purchase(id, grantOpts)
      : purchaseMs(storeEnv, id, undefined, grantOpts)).catch(() => ({ status: 'error' }));
    if (r.status === 'purchased') { track('purchase');
      const { coins } = applyMsGrant(profile, id, r, grantCoins);
      save?.(); markOwned([id]);
      msg.textContent = coins > 0
        ? (vi ? `Đã mua: +${formatNumber(lang, coins)} xu.` : `Purchased: +${formatNumber(lang, coins)} coins.`)
        : (vi ? 'Đã mua, quyền lợi đã mở.' : 'Purchased, perks unlocked.');
      showShopFeedback(msg.textContent, lang);
      playJourneySfx('unlock', 0.4);
    } else {
      btn.disabled = false;
      msg.textContent = r.status === 'cancelled'
        ? (vi ? 'Đã hủy mua, không trừ tiền.' : 'Purchase cancelled, nothing charged.')
        : r.status === 'unavailable'
          ? (vi ? 'Chưa mua được trong bản này (Digital Goods chưa sẵn sàng), không trừ tiền.' : 'Purchases are not available in this version yet (Digital Goods not ready), nothing charged.')
          : (vi ? 'Mua chưa thành công, thử lại sau.' : 'Purchase failed, please retry.');
      showShopFeedback(msg.textContent, lang);
    }
  };
  wrap.querySelector('[data-ms-restore]').onclick = async () => {
    if (unavailable) {
      const text = vi
        ? 'Chưa có giao dịch Microsoft Store để khôi phục trong bản này. Plus đã gồm miễn phí.'
        : 'There is no Microsoft Store purchase to restore in this version. Plus is included free.';
      msg.textContent = text; showShopFeedback(text, lang); return;
    }
    msg.textContent = vi ? 'Đang kiểm tra Microsoft Store…' : 'Checking Microsoft Store…';
    showShopFeedback(msg.textContent, lang);
    const ent = await restoreMsEntitlement(
      { profile, save, grantCoins, storeEnv, restore: ms?.restore }).catch(() => null);
    if (!ent) {
      msg.textContent = vi ? 'Chưa khôi phục được trong bản này (Digital Goods chưa sẵn sàng).' : 'Restore is not available in this version yet (Digital Goods not ready).';
      showShopFeedback(msg.textContent, lang);
      return;
    }
    markOwned(ent.ownedIds);
    msg.textContent = ent.plus || ent.removeAds || ent.coins > 0
      ? (vi ? 'Đã khôi phục quyền lợi.' : 'Purchases restored.')
      : (vi ? 'Chưa thấy giao dịch nào cho tài khoản này.' : 'No previous purchase found.');
    showShopFeedback(msg.textContent, lang);
    playJourneySfx(ent.plus || ent.removeAds ? 'unlock' : 'chime', 0.4);
  };
  return wrap;
}

export function renderBillingShop(el, { lang = 'vi', profile, save, grantCoins, fetchEntitlement, storeEnv, ms } = {}) {
  if (!el) return;
  lang = normalizeLang(lang);
  if (msIapEnabled(storeEnv))
    return renderMicrosoftShop(el, { lang, profile, save, grantCoins, storeEnv, ms });
  if (storeEnv?.VITE_STORE_TARGET === 'microsoft')
    return renderMicrosoftShop(el, { lang, profile, save, grantCoins, storeEnv, ms, unavailable: true });
  const vi = lang === 'vi';
  const day = localDayKey(); // cap rewarded reset nửa đêm giờ máy, không phải UTC
  const rw = rewardedState(day, profile?.billingRewarded);
  const isDev = ['localhost', '127.0.0.1'].includes(location.hostname);
  const names = {
    'remove-ads': vi ? 'Gỡ quảng cáo' : 'Remove Ads',
    monthly: vi ? 'Plus theo tháng' : 'Plus Monthly',
    yearly: vi ? 'Plus theo năm' : 'Plus Yearly',
    lifetime: vi ? 'Plus trọn đời' : 'Plus Lifetime',
  };
  const wrap = document.createElement('div');
  wrap.className = 'billing-shop';
  wrap.innerHTML = `
    <h3>${vi ? 'Cửa hàng' : 'Shop'}</h3>
    <p><small>${vi ? 'Xu kiếm trong game dùng để mở gợi ý và vật phẩm hỗ trợ. Gói mua chỉ hiện trong bản Microsoft Store khi add-on đã sẵn sàng.' : 'Coins earned in game unlock hints and helpers. Purchase packs appear only in the Microsoft Store build when add-ons are ready.'}</small></p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button data-restore>${vi ? 'Khôi phục giao dịch' : 'Restore purchases'}</button>
      ${isDev ? `<button data-rewarded ${rw.remaining <= 0 ? 'disabled' : ''}>🎬 ${vi ? `Xem quảng cáo nhận xu (${formatNumber(lang, rw.remaining)}/${formatNumber(lang, REWARDED_DAILY_CAP)})` : `Rewarded coins (${formatNumber(lang, rw.remaining)}/${formatNumber(lang, REWARDED_DAILY_CAP)})`}</button>` : ''}
      <button data-collection>🧊 ${vi ? 'Bộ sưu tập 3D' : '3D Collection'}</button>
    </div>
    <p data-msg role="status" style="min-height:1.4em;margin:8px 0 0"><small>${isDev ? `Sandbox test ad: ${TEST_AD_UNITS.rewarded}` : ''}</small></p>`;
  el.appendChild(wrap);
  const msg = wrap.querySelector('[data-msg]');
  wrap.querySelector('[data-collection]').onclick = () => openCollection(lang);
  wrap.querySelectorAll('[data-plan]').forEach(btn => btn.onclick = () => {
    const text = vi
      ? `Gói ${names[btn.dataset.plan] || btn.dataset.plan} chưa mở bán — store billing chưa nối, bạn không bị trừ tiền.`
      : `${names[btn.dataset.plan] || btn.dataset.plan} is not on sale yet — store billing is not connected and nothing is charged.`;
    msg.textContent = text; showShopFeedback(text, lang);
  });
  wrap.querySelector('[data-restore]').onclick = async () => {
    msg.textContent = vi ? 'Đang kiểm tra máy chủ…' : 'Checking server…';
    showShopFeedback(msg.textContent, lang);
    const r = await restorePurchases(async () => {
      if (!fetchEntitlement) throw new Error('no-server');
      return fetchEntitlement();
    });
    if (profile) { profile.plus = r.access.plus; profile.removeAds = r.access.removeAds; }
    save?.();
    msg.textContent = r.access.plus || r.access.removeAds
      ? (vi ? 'Đã khôi phục quyền lợi.' : 'Purchases restored.')
      : (vi ? 'Chưa thấy giao dịch nào cho tài khoản này.' : 'No previous purchase found.');
    showShopFeedback(msg.textContent, lang);
    playJourneySfx(r.access.plus ? 'unlock' : 'chime', 0.4);
  };
  const rewardedBtn = wrap.querySelector('[data-rewarded]'); if (rewardedBtn) rewardedBtn.onclick = () => { track('rewarded_test_click');
    if (!isDev) { msg.textContent = vi ? 'Quảng cáo thật chưa nối.' : 'Real ads not connected yet.'; showShopFeedback(msg.textContent, lang); return; }
    const r = watchRewarded(day, profile?.billingRewarded);
    if (!r.ok) { msg.textContent = vi ? 'Đã hết lượt hôm nay.' : 'Daily cap reached.'; showShopFeedback(msg.textContent, lang); return; }
    if (profile) profile.billingRewarded = { day, watched: r.state.watched, credits: r.state.credits };
    grantCoins?.(30); save?.();
    msg.textContent = vi ? `Sandbox: +${formatNumber(lang, 30)} xu (còn ${formatNumber(lang, r.state.remaining)} lượt)` : `Sandbox: +${formatNumber(lang, 30)} coins (${formatNumber(lang, r.state.remaining)} left)`;
    playJourneySfx('coin', 0.5);
    const feedbackText = msg.textContent;
    renderBillingShopRefresh(el, { lang, profile, save, grantCoins, fetchEntitlement, storeEnv, ms });
    showShopFeedback(feedbackText, lang);
  };
  return wrap;
}
function renderBillingShopRefresh(el, opts) {
  el.querySelector('.billing-shop')?.remove();
  renderBillingShop(el, opts);
}
