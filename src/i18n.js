// Bilingual EN/VI strings. Keys must stay in parity (tested).
export const STRINGS = {
  en: {
    title: 'Block Puzzle: Lemoo Blast', adventure: 'Adventure', endless: 'Endless',
    level: 'Level {n}', chapter: 'Chapter {n}: {name}', score: 'Score', best: 'Best',
    goalScoreOne: 'Reach {n} point', goalScoreOther: 'Reach {n} points', goalLines: 'Lines {n}', goalGemsOne: 'Collect {n} gem', goalGemsOther: 'Collect {n} gems', walletCoinsOne: '{n} coin', walletCoinsOther: '{n} coins',
    hammer: 'Hammer', rotate: 'Rotate', swap: 'Swap', undo: 'Undo', hint: 'Hint',
    won: 'Level complete!', lost: 'Out of moves', gameover: 'No moves left',
    playAgain: 'Play again', next: 'Next level', combo: 'Combo x{n}!', diagClear: 'Diagonal blast!',
    daily: 'Daily', streak: '{n}-day streak', claim: 'Claim', claimed: 'Claimed today',
    missions: 'Daily missions', coins: 'Coins', gems: 'Gems',
    guest: 'Guest profile', linkEmail: 'Link email', emailPlaceholder: 'you@example.com',
    linked: 'Email linked on this device', invalidEmail: 'Invalid email',
    bugReport: 'Report a bug', bugPlaceholder: 'What happened?', send: 'Send',
    bugQueued: 'Saved — will send when online', offline: 'Offline: progress saved on device',
    paywallTitle: 'Shop', paywallUnavailable: 'Purchases are not available yet. Everything here is earned by playing.',
    buyWithCoins: 'Buy with {n} coins', notEnough: 'Not enough coins',
    music: 'Music', sfx: 'Sound', language: 'Tiếng Việt', skin: 'Block skin',
    movesLeftOne: '{n} move', movesLeftOther: '{n} moves', noHint: 'No placement available — try a skill!',
    tapPiece: 'Drag a block, or tap it then tap the board',
    album: 'Chapter album', albumHint: 'Unlock art every 10 levels', locked: 'Locked',
    chapterShort: 'Ch. {n}', boardLabel: 'Block Puzzle board', levelInputLabel: 'Level',
    missionLines: 'Clear lines', missionCombo: 'Best combo', missionGems: 'Collect gems',
    goalLinesProgress: 'Lines {a}/{b}', skinCandy: 'Candy', skinWood: 'Wood', skinJewel: 'Jewel', skinNeon: 'Neon', skinPastel: 'Pastel', skinHoney: 'Honey',
  },
  vi: {
    title: 'Block Puzzle: Lemoo Blast', adventure: 'Phiêu lưu', endless: 'Vô tận',
    level: 'Màn {n}', chapter: 'Chương {n}: {name}', score: 'Điểm', best: 'Kỷ lục',
    goalScoreOne: 'Đạt {n} điểm', goalScoreOther: 'Đạt {n} điểm', goalLines: 'Dòng {n}', goalGemsOne: 'Thu {n} ngọc', goalGemsOther: 'Thu {n} ngọc', walletCoinsOne: '{n} xu', walletCoinsOther: '{n} xu',
    hammer: 'Búa', rotate: 'Xoay', swap: 'Đổi', undo: 'Hoàn tác', hint: 'Gợi ý',
    won: 'Qua màn!', lost: 'Hết lượt đi', gameover: 'Không còn nước đi',
    playAgain: 'Chơi lại', next: 'Màn tiếp', combo: 'Combo x{n}!', diagClear: 'Phá đường chéo!',
    daily: 'Hằng ngày', streak: 'Chuỗi {n} ngày', claim: 'Nhận', claimed: 'Đã nhận hôm nay',
    missions: 'Nhiệm vụ ngày', coins: 'Xu', gems: 'Ngọc',
    guest: 'Hồ sơ khách', linkEmail: 'Gắn email', emailPlaceholder: 'ban@example.com',
    linked: 'Đã gắn email trên máy này', invalidEmail: 'Email không hợp lệ',
    bugReport: 'Báo lỗi', bugPlaceholder: 'Đã xảy ra chuyện gì?', send: 'Gửi',
    bugQueued: 'Đã lưu — sẽ gửi khi có mạng', offline: 'Ngoại tuyến: tiến trình lưu trên máy',
    paywallTitle: 'Cửa hàng', paywallUnavailable: 'Chưa mở mua hàng. Mọi thứ ở đây kiếm được bằng cách chơi.',
    buyWithCoins: 'Mua bằng {n} xu', notEnough: 'Không đủ xu',
    music: 'Nhạc', sfx: 'Âm thanh', language: 'English', skin: 'Skin khối',
    movesLeftOne: '{n} lượt', movesLeftOther: '{n} lượt', noHint: 'Không đặt được nữa — thử dùng kỹ năng!',
    tapPiece: 'Kéo khối, hoặc chạm khối rồi chạm bàn',
    album: 'Album chương', albumHint: 'Mở tranh mỗi 10 màn', locked: 'Chưa mở',
    chapterShort: 'Chương {n}', boardLabel: 'Bàn chơi Block Puzzle', levelInputLabel: 'Màn',
    missionLines: 'Xóa dòng', missionCombo: 'Combo cao nhất', missionGems: 'Thu ngọc',
    goalLinesProgress: 'Dòng {a}/{b}', skinCandy: 'Kẹo', skinWood: 'Gỗ', skinJewel: 'Ngọc', skinNeon: 'Neon', skinPastel: 'Pastel', skinHoney: 'Mật ong',
  },
};
// BCP-47 tags ('en-US', 'vi_VN', 'EN') must not fall through to Vietnamese.
export const normalizeLang = lang =>
  (String(lang ?? '').trim().toLowerCase().split(/[-_]/)[0] === 'en' ? 'en' : 'vi');
export const localeTag = lang => (normalizeLang(lang) === 'vi' ? 'vi-VN' : 'en-US');
// Số hiển thị theo locale: VI 1.234.567 / 4,99 US$, EN 1,234,567 / $4.99.
export function formatNumber(lang, value) {
  // Non-finite must not leak "NaN"/"Infinity" into the UI (r3 27/12).
  const n = Number(value);
  return new Intl.NumberFormat(localeTag(lang)).format(Number.isFinite(n) ? n : 0);
}
export function formatUsd(lang, value) {
  // Missing/NaN price must not render as "$0.00" (looks free) — r3 27/12.
  if (value == null || value === '') return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return new Intl.NumberFormat(localeTag(lang), { style: 'currency', currency: 'USD' }).format(n);
}
export function formatDate(lang, date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat(localeTag(lang), { dateStyle: 'medium' }).format(d);
}
export function t(lang, key, vars = {}) {
  const normalized = normalizeLang(lang);
  let s = STRINGS[normalized]?.[key] ?? STRINGS.en[key] ?? key;
  for (const [k, v] of Object.entries(vars))
    s = s.replaceAll(`{${k}}`, typeof v === 'number' ? formatNumber(normalized, v) : String(v));
  return s;
}

const pluralFmt = {};
export function tn(lang, key, vars = {}) {
  const locale = localeTag(lang);
  pluralFmt[locale] ??= new Intl.PluralRules(locale);
  const cat = pluralFmt[locale].select(Number(vars.n) || 0) === 'one' ? 'One' : 'Other';
  return t(lang, key + cat, vars);
}
