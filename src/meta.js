// Meta systems (MD defaults, slim): guest/email profile on-device, progress that
// never regresses, daily missions + streak, wallet, honest paywall, kill switch,
// offline sync queue, bug reports. Pure logic; storage is injected.
import { ECONOMY, winRewardCoins, dailyRewardCoins } from './economy-balance.js';
//
// Security/anti-cheat (deep r4 23/12/2026): save local la du lieu khong tin cay
// (hong, cu, hoac bi sua tay). loadProfile phai sanitize whitelist + clamp
// khop tran backend (backend/src/index.js: level 1..500, sao 0..3,
// coins/gems 0..1_000_000, unlocked khong vuot man da thang + 1) thay vi
// spread thang — ban cu de wallet am/chuoi, unlocked 99999, syncQueue
// khong-phai-mang lam recordWin crash. Local tamper khong the chan tuyet doi
// o client; backend /sync la noi quyet dinh cuoi, client chi dam bao khong
// crash, khong gia tri vo ly, khong tu duc tien qua gia am/skill la.
export const DEFAULT_CONFIG = {
  killSwitch: { ads: false, paywall: false, leaderboard: true, daily: true, skills: true },
  adsEnabled: false, // no ad SDK wired yet: never claim otherwise in UI
  paywallEnabled: false, // store billing not connected: paywall shows honest state
  minVersion: '0.1.0', message: '',
};
export const MAX_LEVEL = 500;
export const MAX_WALLET = 1_000_000; // khop MAX_COINS/MAX_SEEDS backend
const SKILLS = ['hammer', 'rotate', 'swap'];
const SKINS = ['candy', 'wood', 'jewel', 'neon', 'pastel', 'honey'];
const MISSION_IDS = ['lines', 'combo', 'gems'];
const isRec = v => typeof v === 'object' && v !== null && !Array.isArray(v);
// So nguyen trong [min,max]; khong phai so huu han -> fallback.
const intClamp = (v, min, max, fallback = min) =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.min(max, Math.max(min, Math.trunc(v))) : fallback;
const dayOk = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  && !Number.isNaN(Date.parse(v + 'T00:00:00'));
const queueOf = p => (Array.isArray(p.syncQueue) ? p.syncQueue : (p.syncQueue = []));
function pushSync(profile, entry) {
  const q = queueOf(profile);
  q.push(entry);
  if (q.length > 50) q.splice(0, q.length - 50); // khop backend slice(-50)
}

export function applyRemoteConfig(local, remote) {
  const base = { ...DEFAULT_CONFIG, ...(isRec(local) ? local : {}) };
  if (!isRec(remote)) return base;
  const merged = {
    ...base, ...remote,
    killSwitch: { ...DEFAULT_CONFIG.killSwitch, ...(isRec(local?.killSwitch) ? local.killSwitch : {}),
      ...(isRec(remote.killSwitch) ? remote.killSwitch : {}) },
  };
  // Chi true that moi bat ads/paywall; chuoi/object tu config hong khong bat duoc.
  merged.adsEnabled = merged.adsEnabled === true;
  merged.paywallEnabled = merged.paywallEnabled === true;
  merged.minVersion = typeof merged.minVersion === 'string' ? merged.minVersion.slice(0, 32) : DEFAULT_CONFIG.minVersion;
  merged.message = typeof merged.message === 'string' ? merged.message.slice(0, 500) : '';
  for (const k of Object.keys(merged.killSwitch))
    if (typeof merged.killSwitch[k] !== 'boolean') delete merged.killSwitch[k];
  return merged;
}
export const featureOn = (config, name) => config?.killSwitch?.[name] !== false;

export function newProfile(now = Date.now()) {
  return {
    id: 'guest-' + Math.random().toString(36).slice(2, 10), kind: 'guest', email: null,
    displayName: 'Hoa', createdAt: now, lang: 'vi',
    progress: { unlockedLevel: 1, stars: {}, bestEndless: 0, totalLines: 0, totalGems: 0, gamesPlayed: 0 },
    wallet: { coins: ECONOMY.startCoins, gems: 5 },
    skills: { hammer: 3, rotate: 3, swap: 2 },
    daily: { lastClaimDate: null, streak: 0, missionsDate: null, missions: [], msPerkDate: null, msPerkTier: 0 },
    settings: { music: true, sfx: true, vibrate: true, skin: 'candy' },
    syncQueue: [], bugReports: [],
  };
}

function sanitizeStars(raw) {
  const stars = {};
  if (!isRec(raw)) return stars;
  for (const [k, v] of Object.entries(raw)) {
    const id = Number(k);
    if (!Number.isInteger(id) || id < 1 || id > MAX_LEVEL) continue;
    const s = intClamp(v, 0, 3, 0);
    if (s > 0) stars[id] = s;
  }
  return stars;
}
// capUnlock=false chi cho mergeProgress: hop nhat 2 profile hop le khong duoc
// tut cap (stars map co the thieu); load/save/sync van clamp highest+1.
function sanitizeProgress(raw, capUnlock = true) {
  const p = isRec(raw) ? raw : {};
  const stars = sanitizeStars(p.stars);
  const highest = Object.keys(stars).reduce((m, k) => Math.max(m, Number(k)), 0);
  return {
    // Khop backend: unlocked khong vuot man da thang cao nhat + 1.
    unlockedLevel: capUnlock
      ? Math.min(intClamp(p.unlockedLevel, 1, MAX_LEVEL, 1), highest + 1, MAX_LEVEL)
      : intClamp(p.unlockedLevel, 1, MAX_LEVEL, 1),
    stars,
    bestEndless: intClamp(p.bestEndless, 0, 100_000_000, 0),
    totalLines: intClamp(p.totalLines, 0, 10_000_000, 0),
    totalGems: intClamp(p.totalGems, 0, 10_000_000, 0),
    gamesPlayed: intClamp(p.gamesPlayed, 0, 1_000_000, 0),
  };
}
function sanitizeMissions(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw) {
    if (!isRec(m) || !MISSION_IDS.includes(m.id) || out.some(x => x.id === m.id)) continue;
    const target = intClamp(m.target, 1, 100_000, 1);
    out.push({
      id: m.id, target,
      progress: intClamp(m.progress, 0, target, 0),
      reward: intClamp(m.reward, 0, 10_000, 0),
      ...(m.rewardKind === 'gems' ? { rewardKind: 'gems' } : {}),
      done: m.done === true,
    });
  }
  return out;
}
// syncQueue/bugReports: whitelist + cap kich thuoc tung entry (r4 24/12/2026).
// Ban cu giu nguyen record: save sua tay 50 entry x 200KB + 20 bug x 400KB =
// 18MB > quota localStorage ~5MB -> moi saveProfile fail, tien trinh khong
// bao gio luu duoc; context circular cung lam JSON.stringify nem -> save false.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function sanitizeSyncEntry(e) {
  if (!isRec(e)) return null;
  const at = intClamp(e.at, 0, Number.MAX_SAFE_INTEGER, 0);
  if (e.type === 'win') {
    const levelId = intClamp(e.levelId, 0, MAX_LEVEL, 0);
    if (levelId < 1) return null;
    return { type: 'win', levelId, score: intClamp(e.score, 0, 100_000_000, 0),
      stars: intClamp(e.stars, 0, 3, 0), at };
  }
  if (e.type === 'link-email')
    return typeof e.email === 'string' && EMAIL_RE.test(e.email)
      ? { type: 'link-email', email: e.email.slice(0, 254), at } : null;
  if (e.type === 'bug-report')
    return { type: 'bug-report',
      id: typeof e.id === 'string' ? e.id.slice(0, 64) : '', at };
  return null; // type la khong gui len backend
}
function sanitizeBugContext(raw) {
  const out = {};
  if (!isRec(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (Object.keys(out).length >= 8) break;
    if (typeof v === 'string') out[k.slice(0, 32)] = v.slice(0, 200);
    else if (typeof v === 'number' && Number.isFinite(v)) out[k.slice(0, 32)] = v;
    else if (typeof v === 'boolean') out[k.slice(0, 32)] = v;
    // object/mang/circular bi bo: khong phinh save, khong crash stringify
  }
  return out;
}
function sanitizeBugReport(r) {
  if (!isRec(r)) return null;
  return {
    id: typeof r.id === 'string' && r.id ? r.id.slice(0, 64) : 'bug-unknown',
    text: typeof r.text === 'string' ? r.text.slice(0, 1000) : '',
    context: sanitizeBugContext(r.context),
    at: intClamp(r.at, 0, Number.MAX_SAFE_INTEGER, 0),
    sent: r.sent === true,
  };
}
// Chuan hoa moi profile doc tu storage/sync; truong la bi bo, kieu sai ve mac dinh.
export function sanitizeProfile(saved) {
  const base = newProfile();
  if (!isRec(saved)) return base;
  const email = typeof saved.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(saved.email)
    ? saved.email.slice(0, 254) : null;
  const daily = isRec(saved.daily) ? saved.daily : {};
  const settings = isRec(saved.settings) ? saved.settings : {};
  const wallet = isRec(saved.wallet) ? saved.wallet : {};
  const skills = isRec(saved.skills) ? saved.skills : {};
  return {
    id: typeof saved.id === 'string' && saved.id ? saved.id.slice(0, 64) : base.id,
    kind: email ? 'email' : 'guest',
    email,
    displayName: typeof saved.displayName === 'string' && saved.displayName
      ? saved.displayName.slice(0, 40) : base.displayName,
    createdAt: intClamp(saved.createdAt, 0, Number.MAX_SAFE_INTEGER, base.createdAt),
    lang: String(saved.lang ?? '').trim().toLowerCase().split(/[-_]/)[0] === 'en' ? 'en' : 'vi',
    progress: sanitizeProgress(saved.progress),
    wallet: {
      coins: intClamp(wallet.coins, 0, MAX_WALLET, base.wallet.coins),
      gems: intClamp(wallet.gems, 0, MAX_WALLET, base.wallet.gems),
    },
    skills: Object.fromEntries(SKILLS.map(s => [s, intClamp(skills[s], 0, 9_999, base.skills[s])])),
    daily: {
      lastClaimDate: dayOk(daily.lastClaimDate) ? daily.lastClaimDate : null,
      streak: intClamp(daily.streak, 0, 3_650, 0),
      missionsDate: dayOk(daily.missionsDate) ? daily.missionsDate : null,
      missions: sanitizeMissions(daily.missions),
      msPerkDate: dayOk(daily.msPerkDate) ? daily.msPerkDate : null,
      // Save cu co msPerkDate ma chua co tier: coi da cap du, khong cap doi.
      msPerkTier: Number.isInteger(daily.msPerkTier)
        ? intClamp(daily.msPerkTier, 0, 2, 0)
        : (dayOk(daily.msPerkDate) ? 2 : 0),
    },
    settings: {
      music: settings.music !== false, sfx: settings.sfx !== false,
      vibrate: settings.vibrate !== false,
      // Whitelist: skin bi noi thang vao duong dan anh o main.js.
      skin: SKINS.includes(settings.skin) ? settings.skin : 'candy',
    },
    // billingRewarded giu de cap rewarded 5/ngay khong reset khi reload.
    // plus/removeAds CO Y khong luu/doc tu save: chi restore tu server/store
    // (backend cung strip quyen tu client), sua localStorage khong mo Plus.
    ...(isRec(saved.billingRewarded) && dayOk(saved.billingRewarded.day) ? {
      billingRewarded: {
        day: saved.billingRewarded.day,
        watched: intClamp(saved.billingRewarded.watched, 0, 5, 0),
        credits: intClamp(saved.billingRewarded.credits, 0, 5, 0),
      },
    } : {}),
    // Hash token consumable da claim: giu qua save de restore khong
    // cap trung; plus/removeAds van khong luu (chi tu store/server).
    ...(Array.isArray(saved.msClaimedTokenHashes) ? {
      msClaimedTokenHashes: saved.msClaimedTokenHashes
        .filter(h => typeof h === 'string' && /^[0-9a-f]{8,128}$/.test(h)).slice(-200),
    } : {}),
    syncQueue: Array.isArray(saved.syncQueue)
      ? saved.syncQueue.map(sanitizeSyncEntry).filter(Boolean).slice(-50) : [],
    bugReports: Array.isArray(saved.bugReports)
      ? saved.bugReports.map(sanitizeBugReport).filter(Boolean).slice(-20) : [],
  };
}

// Attach email to the same on-device profile (no progress loss, no password stored).
export function linkEmail(profile, email) {
  if (typeof email !== 'string' || email.length > 254 || !EMAIL_RE.test(email))
    return { ok: false, reason: 'invalid-email' };
  profile.kind = 'email'; profile.email = email;
  pushSync(profile, { type: 'link-email', email, at: Date.now() });
  return { ok: true };
}
// Merge two progress objects; level/stars/best can only go up (cấp không tụt).
export function mergeProgress(a, b) {
  const pa = sanitizeProgress(a, false), pb = sanitizeProgress(b, false);
  const stars = { ...pa.stars };
  for (const [k, v] of Object.entries(pb.stars)) stars[k] = Math.max(stars[k] ?? 0, v);
  return {
    unlockedLevel: Math.min(Math.max(pa.unlockedLevel, pb.unlockedLevel), MAX_LEVEL),
    stars,
    bestEndless: Math.max(pa.bestEndless, pb.bestEndless),
    totalLines: Math.max(pa.totalLines, pb.totalLines),
    totalGems: Math.max(pa.totalGems, pb.totalGems),
    gamesPlayed: Math.max(pa.gamesPlayed, pb.gamesPlayed),
  };
}
// Cong cap xu duy nhat trong phien (r4 29/12): main tung wallet.coins += n
// thang 3 cho — n am tru xu, NaN doc vi ca phien, n lon vuot tran backend.
// Chi so duong huu han, trunc, tran MAX_WALLET; tra so that da cap.
export function grantCoins(profile, n) {
  if (!isRec(profile)) return 0;
  if (!isRec(profile.wallet)) profile.wallet = { coins: 0, gems: 0 };
  const cur = intClamp(profile.wallet.coins, 0, MAX_WALLET, 0);
  const add = typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
  profile.wallet.coins = Math.min(MAX_WALLET, cur + add);
  return profile.wallet.coins - cur;
}
// Sao theo score/goalScore; levelId ngoai 1..500 -> 0, khong ghi gi.
export function recordWin(profile, levelId, score, goalScore) {
  if (!Number.isInteger(levelId) || levelId < 1 || levelId > MAX_LEVEL) return 0;
  const p = profile.progress;
  const sc = typeof score === 'number' && Number.isFinite(score) ? Math.max(0, score) : 0;
  const goal = typeof goalScore === 'number' && Number.isFinite(goalScore) && goalScore > 0
    ? goalScore : 0;
  const stars = goal && sc >= goal * 1.6 ? 3 : goal && sc >= goal * 1.25 ? 2 : 1;
  p.stars[levelId] = Math.max(intClamp(p.stars[levelId], 0, 3, 0), stars);
  p.unlockedLevel = Math.max(intClamp(p.unlockedLevel, 1, MAX_LEVEL, 1),
    Math.min(MAX_LEVEL, levelId + 1));
  p.gamesPlayed = intClamp(p.gamesPlayed, 0, 1_000_000, 0) + 1;
  profile.wallet.coins = Math.min(MAX_WALLET,
    intClamp(profile.wallet.coins, 0, MAX_WALLET, 0) + winRewardCoins(stars));
  pushSync(profile, { type: 'win', levelId, score: sc, stars, at: Date.now() });
  return stars;
}
// Local calendar day (not UTC): daily missions/streak roll at local
// midnight, matching analytics.todayKey; UTC rolled at 07:00 in Vietnam.
export function localDayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const dayKey = localDayKey;
export function dailyMissions(profile, today = dayKey()) {
  if (!isRec(profile.daily)) profile.daily = newProfile().daily;
  if (!Array.isArray(profile.daily.missions)) profile.daily.missions = [];
  if (profile.daily.missionsDate === today && profile.daily.missions.length) return profile.daily.missions;
  profile.daily.missionsDate = today;
  profile.daily.missions = [
    { id: 'lines', target: 12, progress: 0, reward: ECONOMY.missionCoins.lines, done: false },
    { id: 'combo', target: 3, progress: 0, reward: ECONOMY.missionCoins.combo, done: false },
    { id: 'gems', target: 3, progress: 0, reward: 1, rewardKind: 'gems', done: false },
  ];
  return profile.daily.missions;
}
export function progressMission(profile, id, amount, today = dayKey()) {
  const m = dailyMissions(profile, today).find(x => x.id === id);
  if (!m || m.done || typeof amount !== 'number' || !Number.isFinite(amount)) return null;
  m.progress = Math.min(m.target, Math.max(intClamp(m.progress, 0, m.target, 0), Math.trunc(amount)));
  if (m.progress >= m.target) {
    m.done = true;
    const kind = m.rewardKind === 'gems' ? 'gems' : 'coins';
    profile.wallet[kind] = Math.min(MAX_WALLET,
      intClamp(profile.wallet[kind], 0, MAX_WALLET, 0) + intClamp(m.reward, 0, 10_000, 0));
    return m;
  }
  return null;
}
export function claimDaily(profile, today = dayKey()) {
  if (!dayOk(today)) return { ok: false, reason: 'invalid-day' };
  if (!isRec(profile.daily)) profile.daily = newProfile().daily;
  const d = profile.daily;
  if (d.lastClaimDate === today) return { ok: false, reason: 'already-claimed' };
  const [yy, mm, dd] = today.split('-').map(Number);
  const yesterday = dayKey(new Date(yy, mm - 1, dd - 1));
  d.streak = d.lastClaimDate === yesterday ? intClamp(d.streak, 0, 3_650, 0) + 1 : 1;
  d.lastClaimDate = today;
  const reward = dailyRewardCoins(d.streak);
  profile.wallet.coins = Math.min(MAX_WALLET,
    intClamp(profile.wallet.coins, 0, MAX_WALLET, 0) + reward);
  return { ok: true, streak: d.streak, reward };
}
// Quyen loi that goi MS (28/12, mau Arrow/Bee): plus/removeAds truoc
// day chi la co khong reader gameplay; MS_IAP con false + ban MS cap
// Plus mien phi nen chua ban rong, nhung bat co sau nay phai co quyen
// loi that. Pro (remove_ads_pro) +1 Bua/ngay; Premium (plus) +1 Bua
// +1 Xoay +1 Doi/ngay. Chi nhan qua mua/restore that (khong qua
// applyMicrosoftFreeAccess), 1 lan/ngay local, msPerkDate luu,
// plus/removeAds khong luu; khong quyen khong dong dau ngay.
export function claimMsDailyPerks(profile, today = dayKey()) {
  const none = { hammer: 0, rotate: 0, swap: 0 };
  if (!profile || !dayOk(today)) return none;
  if (profile.removeAds !== true && profile.plus !== true) return none;
  if (!isRec(profile.daily)) profile.daily = newProfile().daily;
  // Nang cap Pro->Premium cung ngay (29/12): msPerkDate mot minh nuot
  // +1 Xoay/Doi cua Premium. Luu tier da cap hom nay (1 Pro, 2 Premium)
  // chi cap phan chenh; save cu co ngay ma chua co tier coi nhu da cap
  // du (khong cap doi, chi mot ngay chuyen doi).
  const tier = profile.plus === true ? 2 : 1;
  const grantedTier = profile.daily.msPerkDate === today
    ? (Number.isInteger(profile.daily.msPerkTier)
      ? intClamp(profile.daily.msPerkTier, 0, 2, 0) : 2)
    : 0;
  if (grantedTier >= tier) return none;
  if (!isRec(profile.skills)) profile.skills = {};
  const grant = { hammer: grantedTier < 1 ? 1 : 0,
    rotate: tier === 2 ? 1 : 0, swap: tier === 2 ? 1 : 0 };
  for (const k of SKILLS)
    profile.skills[k] = Math.min(9_999, intClamp(profile.skills[k], 0, 9_999, 0) + grant[k]);
  profile.daily.msPerkDate = today;
  profile.daily.msPerkTier = tier;
  return grant;
}
export function spendSkill(profile, skill) {
  if (!SKILLS.includes(skill)) return { ok: false, reason: 'unknown-skill' };
  const left = intClamp(profile.skills?.[skill], 0, 9_999, 0);
  if (left <= 0) return { ok: false, reason: 'empty' };
  profile.skills[skill] = left - 1;
  return { ok: true, left: profile.skills[skill] };
}
export function buySkillWithCoins(profile, skill, price = ECONOMY.skillPriceCoins) {
  if (!SKILLS.includes(skill)) return { ok: false, reason: 'unknown-skill' };
  // Gia am/0/chuoi tung duc them xu; chi nhan gia nguyen duong co tran.
  if (!Number.isInteger(price) || price <= 0 || price > MAX_WALLET)
    return { ok: false, reason: 'invalid-price' };
  const coins = intClamp(profile.wallet?.coins, 0, MAX_WALLET, 0);
  if (coins < price) return { ok: false, reason: 'not-enough-coins' };
  profile.wallet.coins = coins - price;
  profile.skills[skill] = Math.min(9_999, intClamp(profile.skills?.[skill], 0, 9_999, 0) + 1);
  return { ok: true };
}
// Honest paywall: until store billing is connected, purchases are unavailable and
// the UI must say so. No fake prices, no fake discounts, no dark patterns.
export function paywallState(config) {
  return config?.paywallEnabled === true && featureOn(config, 'paywall')
    ? { available: true, products: [{ id: 'coins_small' }, { id: 'remove_ads' }] }
    : { available: false, reason: 'store-not-connected', products: [] };
}
export function queueBugReport(profile, text, context = {}) {
  if (!Array.isArray(profile.bugReports)) profile.bugReports = [];
  const report = { id: 'bug-' + Date.now().toString(36), text: String(text).slice(0, 1000),
    context: sanitizeBugContext(context), at: Date.now(), sent: false };
  profile.bugReports.push(report);
  if (profile.bugReports.length > 20) profile.bugReports.splice(0, profile.bugReports.length - 20);
  pushSync(profile, { type: 'bug-report', id: report.id, at: report.at });
  return report;
}
export function loadProfile(storage, key = 'lemoo-block-profile') {
  try {
    const raw = storage?.getItem(key);
    if (raw) return sanitizeProfile(JSON.parse(raw));
  } catch { /* corrupted/old save falls back to a fresh guest profile */ }
  return newProfile();
}
export function saveProfile(storage, profile, key = 'lemoo-block-profile') {
  try { storage?.setItem(key, JSON.stringify(sanitizeProfile(profile))); return true; }
  catch { return false; }
}
