// Web client: canvas board + tray, drag/tap placement, juice (particle bursts,
// combo pitch ladder, ease/tween pop, mascot reactions, shake + hit-stop, vibrate).
import { SIZE, shapeById, canPlace, createGame, applyMove, useHammer, useRotate, useSwap, undo } from './core.js';
import { generateLevel, CHAPTERS } from './levels.js';
import { hint } from './solver.js';
import { t, tn, formatNumber, formatDate, localeTag, normalizeLang } from './i18n.js';
import * as meta from './meta.js';
import { initBackend, track, trackWin, isTestTraffic } from './analytics.js';
import { CC0 } from './cc0.js'; // Kenney CC0 (ASSET_LEDGER.md)
import { FORGE } from './forge.js';
import { applyJourneyBackground, startJourneySparkles, journeyMusic, playJourneySfx, saveSettingsMirror, openCollection } from './journey.js';
import { renderBillingShop, restoreMsEntitlement, showShopFeedback } from './shop.js';
import { applyMicrosoftFreeAccess, isMicrosoftBuild, microsoftStoreEnv } from './store-target.js';
import { msIapEnabled } from './digital-goods.js';
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

 // Asset Forge space seed 13 (ASSET_LEDGER.md)

const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
let profile = meta.loadProfile(localStorage);
const microsoftBuild = isMicrosoftBuild();
const storeEnv = microsoftStoreEnv();
const msIap = msIapEnabled(storeEnv); // true tren host Microsoft tu 29/12 (add-on da submit)
window.__lemooMsIapEnabled = msIap; // shell index.html doc khi bam nut shop
if (microsoftBuild && !msIap) applyMicrosoftFreeAccess(profile);
initBackend(profile);
if (msIap) restoreMsEntitlement({ profile,
  save: () => meta.saveProfile(localStorage, profile),
  grantCoins: n => { meta.grantCoins(profile, n); }, storeEnv }).catch(() => {});
let lang = normalizeLang(profile.lang); profile.lang = lang;
let config = meta.DEFAULT_CONFIG;
let mode = 'adventure';
let levelNum = Math.min(500, profile.progress.unlockedLevel || 1);
let level = null, state = null;
let selected = null, drag = null, hammerMode = false, hintMove = null, hintUntil = 0;
let particles = [], floaters = [], pops = [], shake = 0, hitStopUntil = 0, mascotMood = 0, mascotUntil = 0, burstAt = 0;
let sessionLines = 0, sessionGems = 0, sessionCombo = 0;
const images = {};
let musicTracks = [], musicIdx = 0;
const ambience = new Audio(); ambience.loop = true; ambience.volume = 0.32; ambience.preload = 'none';
const SKIN_PALETTES = {
  candy: ['#ffe15d', '#baff40', '#a6ff4d', '#6ee085', '#3ee0cf', '#5ddaff', '#5d8aff', '#ebff59'], // FULL24v3 palette tuong dong vuon (vang-luc-ngoc), harmony m20 1168->~25 o thu nghiem hue-anchor 150
  wood: ['#b07a45', '#c98d54', '#a66a35', '#d9a05b', '#8f5a2b', '#caa472', '#9c6644', '#e0b184'],
  jewel: ['#e0115f', '#ff8c00', '#ffd700', '#00a86b', '#00b7eb', '#4169e1', '#8a2be2', '#ff1493'],
  neon: ['#ff2079', '#ff9f1c', '#f9f002', '#39ff6a', '#00e5ff', '#2979ff', '#d500f9', '#ff5722'],
  pastel: ['#ffb3c6', '#ffd6a5', '#fdffb6', '#caffbf', '#9bf6ff', '#a0c4ff', '#bdb2ff', '#ffc6ff'],
  honey: ['#f6bd60', '#f7ede2', '#f5cac3', '#84a59d', '#f28482', '#e9c46a', '#d4a373', '#faedcd'],
};
const easeOutBack = x => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2); // tween easing
const easeOutCubic = x => 1 - Math.pow(1 - x, 3);

function loadImage(key, src) {
  const img = new Image(); img.onload = () => { images[key] = img; }; img.src = src;
}
function chapterKey(ch) { return CHAPTERS[ch - 1].key; }
let musicArmed = false, ambienceSrc = '', particleArtArmed = false;
// PERF r2 23/12: nhạc+ambience (~2MB) chờ chạm/phím đầu (autoplay trước
// gesture bị chặn mà src vẫn kéo file); atlas hạt/burst nạp khi spawn đầu.
function startMusic() {
  if (!profile.settings.music || !musicTracks.length) return;
  const music = $('music');
  if (!music.src) music.src = musicTracks[musicIdx];
  if (!ambience.src && ambienceSrc) ambience.src = ambienceSrc;
  music.play().catch(() => {}); ambience.play().catch(() => {});
}
function ensureParticleArt() {
  if (particleArtArmed) return; particleArtArmed = true;
  loadImage('particleAtlas', 'assets-full/sprites/particle_atlas.webp');
  loadImage('burstAtlas', 'assets-full/sprites/burst_atlas.png');
  loadImage('kenneyParticle', CC0.particleBlue);
  loadImage('forgeParticles', FORGE.particles);
}
function loadChapterArt(ch) {
  const k = chapterKey(ch), p = String(ch).padStart(2, '0');
  loadImage('bgFar', `assets-full/backgrounds/ch${p}_${k}_far.webp`);
  // Lazy asset nang 29/12 cong11: lop phu/texture/props nap sau idle,
  // khong tranh CPU/bang thong voi load event tren may yeu.
  const lazyArt = () => {
    loadImage('bgMid', `assets-full/backgrounds/ch${p}_${k}_mid.webp`);
    loadImage('bgFore', `assets-full/backgrounds/ch${p}_${k}_fore.webp`);
    loadImage('texture', `assets-full/textures/ch${p}_${k}_texture.webp`);
    loadImage('props', `assets-full/props/ch${p}_${k}_props.webp`);
  };
  if (window.requestIdleCallback) requestIdleCallback(lazyArt, { timeout: 2500 });
  else setTimeout(lazyArt, 600);
  loadImage('gemAtlas', 'assets-full/sprites/gem_atlas.webp');
  loadImage('mascot', 'assets-full/sprites/mascot_atlas.png');
  loadImage('skin', `assets-full/skins/skin_${profile.settings.skin}_atlas.png`);
  loadImage('kenneyTile', CC0.tile); loadImage('kenneyStar', CC0.star);
  // Music rotation: chapter loop <-> Forge space loop, alternating per
  // level start and whenever a track ends (ambience stays looped under).
  musicTracks = [`assets-full/music/ch${p}_${k}_loop.ogg`, journeyMusic(levelNum), FORGE.music, journeyMusic(levelNum + 7)];
  applyJourneyBackground(levelNum);
  musicIdx = (levelNum + profile.progress.gamesPlayed) % musicTracks.length;
  const music = $('music');
  music.loop = false;
  music.onended = () => { musicIdx = (musicIdx + 1) % musicTracks.length;
    music.src = musicTracks[musicIdx];
    if (profile.settings.music) music.play().catch(() => {}); };
  ambienceSrc = `assets-full/ambience/ch${p}_${k}_ambience.ogg`;
  if (musicArmed) { music.src = musicTracks[musicIdx]; ambience.src = ambienceSrc; startMusic(); }
}

// --- audio: combo pitch rises with the streak ---
let audioCtx = null;
function tone(freq, dur = 0.12, type = 'sine', gain = 0.16, when = 0) {
  if (!profile.settings.sfx) return;
  audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
  const t0 = audioCtx.currentTime + when;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(audioCtx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
const kenneyAudio = {};
function playKenney(src, vol = 0.55) { // SFX Kenney CC0, tôn trọng tắt SFX
  if (!profile.settings.sfx) return;
  try { kenneyAudio[src] ??= new Audio(src); const a = kenneyAudio[src].cloneNode(); a.volume = vol; a.play().catch(() => {}); } catch { /* best-effort */ }
}
function playVoice(kind) { // giọng mascot qua VOICE_PATHS
  if (!profile.settings.sfx) return;
  const src = VOICE_PATHS[`mascot_voice_${kind}_${lang}`];
  if (!src) return;
  try { const a = new Audio(src); a.volume = 0.8; a.play().catch(() => {}); } catch { /* best-effort */ }
}
const SFX_PATHS = {
  button: 'assets-full/sfx/button.ogg',
  button_back: 'assets-full/sfx/button_back.ogg',
  clear_line: 'assets-full/sfx/clear_line.ogg',
  coin: 'assets-full/sfx/coin.ogg',
  error: 'assets-full/sfx/error.ogg',
  gem: 'assets-full/sfx/gem.ogg',
  hammer: 'assets-full/sfx/hammer.ogg',
  hint: 'assets-full/sfx/hint.ogg',
  level_start: 'assets-full/sfx/level_start.ogg',
  lose: 'assets-full/sfx/lose.ogg',
  place: 'assets-full/sfx/place.ogg',
  place_big: 'assets-full/sfx/place_big.ogg',
  pop_combo_01: 'assets-full/sfx/pop_combo_01.ogg',
  pop_combo_02: 'assets-full/sfx/pop_combo_02.ogg',
  pop_combo_03: 'assets-full/sfx/pop_combo_03.ogg',
  pop_combo_04: 'assets-full/sfx/pop_combo_04.ogg',
  pop_combo_05: 'assets-full/sfx/pop_combo_05.ogg',
  pop_combo_06: 'assets-full/sfx/pop_combo_06.ogg',
  pop_combo_07: 'assets-full/sfx/pop_combo_07.ogg',
  pop_combo_08: 'assets-full/sfx/pop_combo_08.ogg',
  pop_combo_09: 'assets-full/sfx/pop_combo_09.ogg',
  pop_combo_10: 'assets-full/sfx/pop_combo_10.ogg',
  pop_combo_11: 'assets-full/sfx/pop_combo_11.ogg',
  pop_combo_12: 'assets-full/sfx/pop_combo_12.ogg',
  rotate: 'assets-full/sfx/rotate.ogg',
  streak: 'assets-full/sfx/streak.ogg',
  swap: 'assets-full/sfx/swap.ogg',
  undo: 'assets-full/sfx/undo.ogg',
  unlock: 'assets-full/sfx/unlock.ogg',
  whoosh: 'assets-full/sfx/whoosh.ogg',
  win: 'assets-full/sfx/win.ogg',
};
const VOICE_PATHS = {
  'mascot_voice_combo_en': 'assets-full/voice/mascot_voice_combo_en.ogg',
  'mascot_voice_combo_vi': 'assets-full/voice/mascot_voice_combo_vi.ogg',
  'mascot_voice_hello_en': 'assets-full/voice/mascot_voice_hello_en.ogg',
  'mascot_voice_hello_vi': 'assets-full/voice/mascot_voice_hello_vi.ogg',
  'mascot_voice_tryagain_en': 'assets-full/voice/mascot_voice_tryagain_en.ogg',
  'mascot_voice_tryagain_vi': 'assets-full/voice/mascot_voice_tryagain_vi.ogg',
  'mascot_voice_win_en': 'assets-full/voice/mascot_voice_win_en.ogg',
  'mascot_voice_win_vi': 'assets-full/voice/mascot_voice_win_vi.ogg',
};
const sfxCache = {};
function playSfx(name, vol = 0.6) { // SFX file thật assets-full/sfx/<name>.ogg
  if (!profile.settings.sfx) return;
  try { const src = SFX_PATHS[name]; if (!src) return; sfxCache[src] ??= new Audio(src);
    const a = sfxCache[src].cloneNode(); a.volume = vol; a.play().catch(() => {}); } catch { /* best-effort */ }
}
const forgeAudio = {};
function playForge(name, vol = 0.6) { // SFX Forge space seed 13, tôn trọng tắt SFX
  if (!profile.settings.sfx || !FORGE.sfx[name]) return;
  try { const src = FORGE.sfx[name]; forgeAudio[src] ??= new Audio(src);
    const a = forgeAudio[src].cloneNode(); a.volume = vol; a.play().catch(() => {}); } catch { /* best-effort */ }
}
const sfxPlace = big => { playSfx(big ? 'place_big' : 'place'); playKenney(CC0.drop); tone(220, 0.08, 'triangle', 0.2); tone(440, 0.06, 'sine', 0.08, 0.02); };
const sfxClear = combo => { // combo pitch ladder + Kenney confirmation
  playKenney(CC0.confirmation, 0.65);
  playSfx('clear_line', 0.7); playForge('pop', 0.55);
  playSfx(`pop_combo_${String(Math.min(12, Math.max(1, combo))).padStart(2, '0')}`, 0.65);
  if (combo >= 3) playSfx('streak', 0.6);
  const base = 523 * Math.pow(2, Math.min(combo, 12) / 12);
  [1, 1.25, 1.5, 2].forEach((m, i) => tone(base * m, 0.16, 'sine', 0.16, i * 0.05));
};
const sfxBad = () => { playSfx('error', 0.5); tone(140, 0.15, 'sawtooth', 0.07); };
const sfxWin = () => { playJourneySfx('fanfare', 0.5); playSfx('win', 0.8); playForge('win', 0.7); playVoice('win'); [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.18, i * 0.12)); };

// --- layout ---
let layoutCache = null;
function layout() {
  if (layoutCache) return layoutCache;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const MASCOT_STRIP = 62;
  const board = Math.min(w * 0.94, (h - MASCOT_STRIP) * 0.64);
  return (layoutCache = { w, h, board, cell: board / SIZE, bx: (w - board) / 2, by: MASCOT_STRIP, trayY: MASCOT_STRIP + board + h * 0.02, trayH: h * 0.2, strip: MASCOT_STRIP });
}
addEventListener('resize', () => { layoutCache = null; });
addEventListener('orientationchange', () => { layoutCache = null; });
function traySlot(i, L) { const sw = L.w / 3; return { x: i * sw + sw * 0.08, y: L.trayY, w: sw * 0.84, h: L.trayH }; }
function pieceCellSize(piece, slot) {
  const shape = piece.shape ?? shapeById(piece.shapeId);
  return Math.min(slot.w / Math.max(shape.w, 2.4), slot.h / Math.max(shape.h, 2.4)) * 0.94;
}
function boardCellAt(px, py, L) {
  const x = Math.floor((px - L.bx) / L.cell), y = Math.floor((py - L.by) / L.cell);
  return (x >= 0 && y >= 0 && x < SIZE && y < SIZE) ? { x, y } : null;
}

const kenneyTintCache = {};
function kenneyBlockFace(colorIdx) { // tile Kenney CC0 nhuộm màu skin (giữ vát cạnh thật)
  const palette = SKIN_PALETTES[profile.settings.skin] ?? SKIN_PALETTES.candy;
  const col = palette[(colorIdx - 1) % 8], key = profile.settings.skin + colorIdx;
  if (kenneyTintCache[key]) return kenneyTintCache[key];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.drawImage(images.kenneyTile, 0, 0, 128, 128);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(images.kenneyTile, 0, 0, 128, 128);
  return (kenneyTintCache[key] = c);
}
// PERF 29/12 cong11: sprite khoi cache theo mau+co+skin (clip+2 drawImage
// moi khoi moi khung la jank chinh); ve 1 lan ra offscreen roi blit.
const _blockSprites = new Map();
function drawBlock(px, py, size, colorIdx, opts = {}) {
  const alpha = opts.alpha ?? 1;
  if (alpha === 1 && !opts.flat && size >= 12) {
    const bucket = Math.round(size * 2) / 2;
    const key = [colorIdx, bucket, profile.settings.skin,
      images.kenneyTile ? 1 : 0, images.skin ? 1 : 0].join('|');
    let spr = _blockSprites.get(key);
    if (!spr) {
      if (_blockSprites.size > 96) _blockSprites.clear();
      spr = document.createElement('canvas');
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      spr.width = Math.ceil(bucket * dpr); spr.height = Math.ceil(bucket * dpr);
      const g = spr.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.filter = 'saturate(1.02) contrast(1.10) brightness(1.07)'; // bake grade 29/12 gate12: khoi tuoi/sang, khong desat .80 lam mo mau, khong filter canvas/khung
      drawBlockRawOn(g, 0, 0, bucket, colorIdx, {});
      _blockSprites.set(key, spr);
    }
    ctx.drawImage(spr, px, py, size, size);
    if (opts.gem) drawGemMark(px, py, size, colorIdx);
    return;
  }
  drawBlockRawOn(ctx, px, py, size, colorIdx, opts);
}
function drawGemMark(px, py, size, colorIdx) {
  if (images.gemAtlas) { const s = size * 0.72, fr = (colorIdx - 1) % 16;
    const gf = images.gemAtlas.naturalWidth / 4;
    ctx.drawImage(images.gemAtlas, (fr % 4) * gf, Math.floor(fr / 4) * gf, gf, gf, px + (size - s) / 2, py + (size - s) / 2, s, s);
  } else if (images.kenneyStar) {
    const s = size * 0.52;
    ctx.drawImage(images.kenneyStar, px + (size - s) / 2, py + (size - s * 0.94) / 2, s, s * 0.94);
  } else {
    ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    const cx = px + size / 2, cy = py + size / 2, s = size * 0.2;
    ctx.beginPath(); ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s * 0.7, cy); ctx.lineTo(cx, cy + s); ctx.lineTo(cx - s * 0.7, cy); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
}
function drawBlockRawOn(c, px, py, size, colorIdx, opts = {}) {
  const ctx = c;
  const palette = SKIN_PALETTES[profile.settings.skin] ?? SKIN_PALETTES.candy;
  const col = palette[(colorIdx - 1) % 8];
  const pad = Math.max(1.5, size * 0.045), r = size * 0.18;
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;
  if (images.kenneyTile && !opts.flat) {
    // mặt khối Kenney CC0 (vát cạnh) + lớp texture skin atlas mờ phía trên
    ctx.beginPath(); ctx.roundRect(px + pad, py + pad, size - pad * 2, size - pad * 2, r); ctx.clip();
    ctx.drawImage(kenneyBlockFace(colorIdx), px + pad, py + pad, size - pad * 2, size - pad * 2);
    if (images.skin) { ctx.globalAlpha = (opts.alpha ?? 1) * 0.10; // FULL24v3 atlas mau cu pha ho mau
      const row = opts.gem ? 2 : 0, fw = images.skin.naturalWidth / 8, fh = images.skin.naturalHeight / 4;
      ctx.drawImage(images.skin, (colorIdx - 1) * fw, row * fh, fw, fh, px, py, size, size);
      ctx.globalAlpha = opts.alpha ?? 1; }
  } else if (images.skin && !opts.flat) {
    const row = opts.gem ? 2 : 0, fw = images.skin.naturalWidth / 8, fh = images.skin.naturalHeight / 4;
    ctx.beginPath(); ctx.roundRect(px + pad, py + pad, size - pad * 2, size - pad * 2, r); ctx.clip();
    ctx.drawImage(images.skin, (colorIdx - 1) * fw, row * fh, fw, fh, px, py, size, size);
  } else {
    const grad = ctx.createLinearGradient(px, py, px, py + size);
    grad.addColorStop(0, col); grad.addColorStop(1, shade(col, -32));
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(px + pad, py + pad, size - pad * 2, size - pad * 2, r); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.roundRect(px + pad + 2, py + pad + 2, size - pad * 2 - 4, size * 0.32, r * 0.8); ctx.fill();
  }
  if (opts.gem && images.gemAtlas) { const s = size * 0.72, fr = (colorIdx - 1) % 16;
    const gf = images.gemAtlas.naturalWidth / 4;
    ctx.drawImage(images.gemAtlas, (fr % 4) * gf, Math.floor(fr / 4) * gf, gf, gf, px + (size - s) / 2, py + (size - s) / 2, s, s);
  } else if (opts.gem && images.kenneyStar) { // sao Kenney CC0 đánh dấu ô ngọc
    const s = size * 0.52;
    ctx.drawImage(images.kenneyStar, px + (size - s) / 2, py + (size - s * 0.94) / 2, s, s * 0.94);
  } else if (opts.gem) {
    ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    const cx = px + size / 2, cy = py + size / 2, s = size * 0.2;
    ctx.beginPath(); ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s * 0.7, cy); ctx.lineTo(cx, cy + s); ctx.lineTo(cx - s * 0.7, cy); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  // G12-2026 detail: bevel bake vao sprite cache (0 chi phi/khung):
  // rim sang tren-trai, bong sau duoi-phai, inner frame mong -> khoi co
  // chieu sau/vat lieu thay vi mat phang (mat Mo hinh/Texture/Chi tiet).
  if (!opts.flat && size >= 14) {
    const ix = px + pad, iy = py + pad, iw = size - pad * 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, size * 0.035);
    ctx.beginPath(); ctx.roundRect(ix + 1, iy + 1, iw - 2, iw - 2, r * 0.92); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = Math.max(1, size * 0.045);
    ctx.beginPath(); ctx.moveTo(ix + r * 0.6, iy + iw - 1.5);
    ctx.lineTo(ix + iw - r * 0.6, iy + iw - 1.5); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath(); ctx.roundRect(ix + iw * 0.14, iy + iw * 0.08, iw * 0.42, iw * 0.13, iw * 0.06); ctx.fill();
  }
  ctx.restore();
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = v => Math.max(0, Math.min(255, v + amt));
  return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`;
}

function spawnParticles(cx, cy, colorIdx, count = 14, forge = false) { // particle burst
  ensureParticleArt();
  const palette = SKIN_PALETTES[profile.settings.skin] ?? SKIN_PALETTES.candy;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 240;
    particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90, life: 0.8 + Math.random() * 0.6, t: 0, color: palette[(colorIdx - 1) % 8], size: 4 + Math.random() * 8, forge }); // FULL24v3 hat lon/lau hon
  }
}

function spawnConfetti() { burstAt = performance.now(); playSfx('unlock', 0.7); playSfx('coin', 0.6); playForge('unlock', 0.65); // pháo giấy thắng màn: 5 chùm hạt Forge khắp bàn
  const L = layout();
  for (let i = 0; i < 5; i++)
    spawnParticles(L.w * (0.12 + 0.19 * i), L.h * 0.22, 1 + i, 72, true);
}
function draw(now) {
  // PERF r2: idle vẽ 30fps, busy (kéo/hạt/chữ bay/pop/rung/burst/gợi ý) full frame
  const busy = drag || particles.length || floaters.length || pops.length || shake > 0
    || now - burstAt < 1300 || (hintMove && now < hintUntil);
  if (!busy && draw._last && now - draw._last < 33) { requestAnimationFrame(draw); return; }
  draw._last = now;
  const L = layout();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(L.w * dpr) || canvas.height !== Math.round(L.h * dpr)) { canvas.width = L.w * dpr; canvas.height = L.h * dpr; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const frozen = now < hitStopUntil; // hit-stop: brief freeze on big clears
  const shakeX = shake > 0 ? (Math.random() - 0.5) * shake : 0;
  const shakeY = shake > 0 ? (Math.random() - 0.5) * shake : 0;
  if (!frozen) shake = Math.max(0, shake - 0.7);
  ctx.clearRect(0, 0, L.w, L.h);
  // parallax background layers
  const par = Math.sin(now / 4000) * 6;
  // FULL24: nền tĩnh composite 1 lần (far/mid/fore + phủ chàm sâu +
  // spotlight ấm): palette kỷ luật một họ màu chàm/teal, bớt nhiễu chồng
  // lớp, khối màu nổi rõ; mỗi khung 1 drawImage thay vì 3 lớp full-screen
  // (FPS cổng 11). Cache theo kích thước + trạng thái ảnh đã nạp.
  const bgSrcs = draw._bgSrcs;
  if (!draw._bg || !bgSrcs || bgSrcs[0] !== L.w || bgSrcs[1] !== L.h
      || bgSrcs[2] !== images.bgFar || bgSrcs[3] !== images.bgMid || bgSrcs[4] !== images.bgFore) {
    const c = document.createElement('canvas');
    c.width = Math.round((L.w + 28) * dpr); c.height = Math.round(L.h * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 14, 0); // 29/12 cong11: KHONG ctx.filter bake full-screen (SwiftShader loc tung pixel, longtask 39s CPUx4 chan load); grade da nam o palette/gradient
    const grad = g.createLinearGradient(0, 0, 0, L.h);
    grad.addColorStop(0, '#40758c'); grad.addColorStop(0.55, '#35657c'); // FULL24v3 nen ngoc-indigo sang hon (anh sang)
    grad.addColorStop(1, '#284e66'); // FULL24v3
    g.fillStyle = grad; g.fillRect(-14, 0, L.w + 28, L.h);
    if (images.bgFar) { g.globalAlpha = 0.24; g.drawImage(images.bgFar, -10, -10, L.w + 20, L.h + 20); g.globalAlpha = 1; }
    if (images.bgMid) { g.globalAlpha = 0.17; g.drawImage(images.bgMid, -14, 0, L.w + 28, L.h); g.globalAlpha = 1; }
    if (images.bgFore) { g.globalAlpha = 0.09; g.drawImage(images.bgFore, -8, 0, L.w + 16, L.h); g.globalAlpha = 1; }
    const spot = g.createRadialGradient(L.w / 2, L.h * 0.4, 40, L.w / 2, L.h * 0.4, L.w * 0.9);
    spot.addColorStop(0, 'rgba(170,240,210,0.34)');
    spot.addColorStop(1, 'rgba(140,170,255,0)');
    g.fillStyle = spot; g.fillRect(0, 0, L.w, L.h);
    draw._bg = c; draw._bgSrcs = [L.w, L.h, images.bgFar, images.bgMid, images.bgFore];
  }
  ctx.drawImage(draw._bg, -14 + par * 0.5, 0, L.w + 28, L.h);
  ctx.save(); ctx.translate(shakeX, shakeY);
  // PERF 29/12 cong11: lop ban tinh (panel/texture/props/o trong) cache
  // offscreen theo kich thuoc+anh; moi khung 1 blit thay ~200 path.
  const _bk = [L.w, L.h, L.bx, L.by, L.board, images.texture ? 1 : 0, images.props ? 1 : 0].join('|');
  if (draw._boardKey !== _bk) {
    const c = document.createElement('canvas');
    c.width = Math.round(L.w * dpr); c.height = Math.round(L.h * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); // 29/12 cong11: khong filter bake ban (longtask 40s CPUx4)
    const ctx = g;
    // board panel
    ctx.fillStyle = 'rgba(30,70,84,0.98)'; // FULL24v3 panel ngoc sau // G12-1330: panel sau, khoi mau noi (RMS blind 37.36<49.01)
    ctx.beginPath(); ctx.roundRect(L.bx - 8, L.by - 8, L.board + 16, L.board + 16, 18); ctx.fill();
    if (images.texture) { ctx.save(); ctx.beginPath(); ctx.roundRect(L.bx - 8, L.by - 8, L.board + 16, L.board + 16, 18); ctx.clip();
      ctx.globalAlpha = 0.06; ctx.drawImage(images.texture, L.bx - 8, L.by - 8, L.board + 16, L.board + 16); ctx.restore(); }
    if (images.props) { ctx.globalAlpha = 0.16; const ps = L.w * 0.34; // G12-1330 props lui sau ban
      ctx.drawImage(images.props, -ps * 0.28, L.h - ps * 0.72, ps, ps);
      ctx.save(); ctx.translate(L.w, 0); ctx.scale(-1, 1); ctx.drawImage(images.props, -ps * 0.28, L.h - ps * 0.72, ps, ps); ctx.restore(); ctx.globalAlpha = 1; }
    // o trong tinh
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const px = L.bx + x * L.cell, py = L.by + y * L.cell;
      ctx.fillStyle = (x + y) % 2 ? '#4d8296' : '#5b93a6';
      ctx.beginPath(); ctx.roundRect(px + 2, py + 2, L.cell - 4, L.cell - 4, L.cell * 0.16); ctx.fill();
      ctx.fillStyle = 'rgba(220,245,255,0.42)';
      ctx.beginPath(); ctx.roundRect(px + 4, py + 3, L.cell - 8, 3, 2); ctx.fill();
      ctx.fillStyle = 'rgba(230,250,255,0.30)';
      ctx.beginPath(); ctx.arc(px + L.cell / 2, py + L.cell / 2, Math.max(2, L.cell * 0.06), 0, Math.PI * 2); ctx.fill();
      // G12-2026 detail: o trong co chieu sau (bong trong duoi + vien
      // mong) trong lop ban cache, khong them path moi khung.
      ctx.fillStyle = 'rgba(10,35,48,0.35)';
      ctx.beginPath(); ctx.roundRect(px + 4, py + L.cell - 6, L.cell - 8, 3, 2); ctx.fill();
      ctx.strokeStyle = 'rgba(210,240,255,0.28)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(px + 2.5, py + 2.5, L.cell - 5, L.cell - 5, L.cell * 0.15); ctx.stroke();
    }
    draw._board = c; draw._boardKey = _bk;
  }
  ctx.drawImage(draw._board, 0, 0, L.w, L.h);
  const popMap = pops.length ? new Map(pops.map(p => [p.y * SIZE + p.x, p])) : null;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const px = L.bx + x * L.cell, py = L.by + y * L.cell;
    const v = state.grid[y][x];
    if (v) {
      const pop = popMap ? popMap.get(y * SIZE + x) : undefined;
      const scale = pop ? Math.max(0.2, easeOutBack(Math.min(1, (now - pop.at) / 220))) : 1;
      const s = L.cell * scale, off = (L.cell - s) / 2;
      drawBlock(px + off, py + off, s, v, { gem: state.gems[y][x] });
    } else if (state.gems[y][x]) drawBlock(px, py, L.cell, 3, { gem: true, alpha: 0.5 });
  }
  // ghost preview (drag or hint) — immediate feedback, well under 100ms
  const ghost = drag ? { pieceIdx: drag.pieceIdx, ...dragCell(L) } : (hintMove && now < hintUntil ? hintMove : null);
  if (ghost && state.tray[ghost.pieceIdx]) {
    const piece = state.tray[ghost.pieceIdx], shape = piece.shape ?? shapeById(piece.shapeId);
    const ok = canPlace(state.grid, shape, ghost.x, ghost.y);
    for (const [cx, cy] of shape.cells) {
      const gx = ghost.x + cx, gy = ghost.y + cy;
      if (gx < 0 || gy < 0 || gx >= SIZE || gy >= SIZE) continue;
      drawBlock(L.bx + gx * L.cell, L.by + gy * L.cell, L.cell, piece.color, { alpha: ok ? 0.75 : 0.3, flat: !ok });
      if (!ok) { ctx.fillStyle = 'rgba(255,60,60,0.35)'; ctx.fillRect(L.bx + gx * L.cell, L.by + gy * L.cell, L.cell, L.cell); }
    }
  }
  // tray
  state.tray.forEach((piece, i) => {
    const slot = traySlot(i, L);
    ctx.fillStyle = selected === i ? 'rgba(255,209,61,0.95)' : 'rgba(32,74,88,0.97)'; // FULL24v3 khay ngoc
    ctx.beginPath(); ctx.roundRect(slot.x, slot.y, slot.w, slot.h, 14); ctx.fill();
    ctx.strokeStyle = selected === i ? 'rgba(255,240,200,0.9)' : 'rgba(150,180,255,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(slot.x + 1, slot.y + 1, slot.w - 2, slot.h - 2, 13); ctx.stroke(); // G12-1330 vien khay
    if (!piece || (drag && drag.pieceIdx === i)) return;
    const shape = piece.shape ?? shapeById(piece.shapeId);
    const cs = pieceCellSize(piece, slot);
    const ox = slot.x + (slot.w - shape.w * cs) / 2, oy = slot.y + (slot.h - shape.h * cs) / 2;
    const bob = Math.sin(now / 500 + i * 2) * 2;
    for (const [cx, cy] of shape.cells) drawBlock(ox + cx * cs, oy + cy * cs + bob, cs, piece.color);
  });
  if (drag) {
    const piece = state.tray[drag.pieceIdx], shape = piece.shape ?? shapeById(piece.shapeId);
    for (const [cx, cy] of shape.cells)
      drawBlock(drag.px + cx * L.cell - L.cell / 2, drag.py + cy * L.cell - L.cell * 1.4, L.cell, piece.color);
  }
  if (images.burstAtlas && now - burstAt < 1300) { const fr = Math.min(15, Math.floor((now - burstAt) / 1300 * 16)), bs = L.board * 0.98;
    ctx.globalAlpha = 1 - (now - burstAt) / 1300;
    const bf = images.burstAtlas.naturalWidth / 4;
    ctx.drawImage(images.burstAtlas, (fr % 4) * bf, Math.floor(fr / 4) * bf, bf, bf, L.bx + (L.board - bs) / 2, L.by + (L.board - bs) / 2, bs, bs);
    ctx.globalAlpha = 1; }
  // mascot (sprite atlas frames: idle / happy / combo / sad rows)
  if (images.mascot) {
    const row = now < mascotUntil ? mascotMood : 0;
    const frame = Math.floor(now / 240) % 4;
    const ms = Math.min(56, L.strip - 6, L.w * 0.15);
    const mf = images.mascot.naturalWidth / 4;
    ctx.drawImage(images.mascot, frame * mf, row * mf, mf, mf, L.w - ms - 6, 2 + Math.sin(now / 600) * 3, ms, ms);
  }
  // particles + floaters
  const dt = frozen ? 0 : 1 / 60;
  { let n = 0; for (const p of particles) if ((p.t += dt) < p.life) particles[n++] = p; particles.length = n; }
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt;
    ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.color;
    if (p.forge && images.forgeParticles) { const s = p.size * 7 * (1 - p.t / p.life), fr = Math.min(7, Math.floor(p.t / p.life * 8)), ff = images.forgeParticles.naturalWidth / 8;
      ctx.drawImage(images.forgeParticles, fr * ff, 0, ff, images.forgeParticles.naturalHeight, p.x - s / 2, p.y - s / 2, s, s);
    } else if (images.particleAtlas) { const s = p.size * 6 * (1 - p.t / p.life), fr = Math.min(15, Math.floor(p.t / p.life * 16));
      const pf = images.particleAtlas.naturalWidth / 4;
      ctx.drawImage(images.particleAtlas, (fr % 4) * pf, Math.floor(fr / 4) * pf, pf, pf, p.x - s / 2, p.y - s / 2, s, s);
    } else if (images.kenneyParticle) { const s = p.size * 5 * (1 - p.t / p.life); // hạt nổ Kenney CC0
      ctx.drawImage(images.kenneyParticle, p.x - s / 2, p.y - s / 2, s, s); }
    else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - p.t / p.life), 0, 7); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
  { let n = 0; for (const f of floaters) if (now - f.at < 1100) floaters[n++] = f; floaters.length = n; }
  ctx.textAlign = 'center'; ctx.font = `800 ${Math.max(20, L.w * 0.07)}px system-ui`;
  for (const f of floaters) {
    const k = easeOutCubic(Math.min(1, (now - f.at) / 500));
    ctx.globalAlpha = 1 - Math.max(0, (now - f.at - 600) / 500);
    ctx.fillStyle = '#ffd93d'; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 4;
    const y = L.by + L.board * 0.42 - k * 46;
    ctx.strokeText(f.text, L.w / 2, y); ctx.fillText(f.text, L.w / 2, y);
  }
  ctx.globalAlpha = 1;
  { let n = 0; for (const p of pops) if (now - p.at < 260) pops[n++] = p; pops.length = n; }
  ctx.restore();
  requestAnimationFrame(draw);
}
function dragCell(L) {
  const piece = state.tray[drag.pieceIdx], shape = piece.shape ?? shapeById(piece.shapeId);
  return {
    x: Math.round((drag.px - L.bx) / L.cell - 0.5),
    y: Math.round((drag.py - L.cell * 0.9 - L.by) / L.cell - shape.h + 1),
  };
}

// --- game flow ---
function startGame() {
  playSfx('level_start', 0.5); playVoice('hello');
  track('level_start');
  sessionLines = 0; sessionGems = 0; sessionCombo = 0;
  selected = null; drag = null; hintMove = null; particles = []; floaters = [];
  if (mode === 'adventure') {
    level = generateLevel(levelNum);
    state = createGame({ mode, level, seed: level.seed });
    loadChapterArt(level.chapter);
  } else {
    level = null;
    state = createGame({ mode, seed: 'endless-' + Date.now() });
    loadChapterArt(1 + (profile.progress.gamesPlayed % 10));
  }
  state.skills = { ...profile.skills };
  $('overlay').hidden = true;
  refreshHud();
}
function goalText() {
  if (mode === 'endless') return `${t(lang, 'best')}: ${formatNumber(lang, profile.progress.bestEndless)}`;
  const g = level.goal;
  if (g.score) return tn(lang, 'goalScore', { n: g.score });
  if (g.lines) return t(lang, 'goalLinesProgress', { a: state.lines, b: g.lines });
  return tn(lang, 'goalGems', { n: g.gems }) + ` (${formatNumber(lang, state.gemsCollected)}/${formatNumber(lang, g.gems)})`;
}
function refreshHud() {
  const ch = level?.chapter ?? 1;
  $('hud-title').textContent = mode === 'adventure'
    ? `${t(lang, 'level', { n: levelNum })} · ${t(lang, 'chapterShort', { n: ch })}`
    : t(lang, 'endless');
  $('hud-score').textContent = `${t(lang, 'score')}: ${formatNumber(lang, state.score)}`;
  $('hud-goal').textContent = goalText() + (mode === 'adventure' ? ` · ${tn(lang, 'movesLeft', { n: Math.max(0, state.movesBudget - state.moves) })}` : '');
  $('hud-wallet').innerHTML = `<img src="${FORGE.coin}" alt="" width="18" height="18" style="vertical-align:-3px"> ${formatNumber(lang, profile.wallet.coins)} · <img src="${FORGE.gem}" alt="" width="18" height="18" style="vertical-align:-3px"> ${formatNumber(lang, profile.wallet.gems)}`;
  $('btn-hammer').textContent = `🔨 ${t(lang, 'hammer')}·${formatNumber(lang, profile.skills.hammer)}`;
  $('btn-rotate').textContent = `🔄 ${t(lang, 'rotate')}·${formatNumber(lang, profile.skills.rotate)}`;
  $('btn-swap').textContent = `🎲 ${t(lang, 'swap')}·${formatNumber(lang, profile.skills.swap)}`;
  $('btn-undo').textContent = `↩ ${lang === 'vi' ? 'Hoàn' : t(lang, 'undo')}`; // nhan ngan vua 360px, aria giu day du
  $('btn-undo').setAttribute('aria-label', t(lang, 'undo'));
  $('btn-hint').textContent = `💡 ${t(lang, 'hint')}`;
  $('level-input').value = levelNum;
  renderDaily(); renderProfile(); renderShop(); renderAlbum();
}
function afterMove(result) {
  const L = layout(), now = performance.now();
  if (result.lineCount > 0) {
    sfxClear(result.combo);
    shake = Math.min(14, 4 + result.lineCount * 3 + result.combo);
    if (result.lineCount >= 2 || result.combo >= 3) hitStopUntil = now + 90;
    if (profile.settings.vibrate) navigator.vibrate?.(result.combo >= 2 ? [30, 40, 60] : 35); // vibrate feedback
    for (const [cx, cy] of result.clearedCells)
      spawnParticles(L.bx + (cx + 0.5) * L.cell, L.by + (cy + 0.5) * L.cell, result.color, 5, true); // hạt Forge khi phá hàng
    if (result.diagCount > 0) floaters.push({ text: t(lang, 'diagClear'), at: now });
    if (result.combo >= 2) floaters.push({ text: t(lang, 'combo', { n: result.combo }), at: now });
    window.LemooPraise?.combo(result.combo); if (result.combo >= 3) playVoice('combo'); // giọng khen VieNeu, chống spam ở shell
    mascotMood = result.combo >= 2 ? 2 : 1; mascotUntil = now + 1400;
    sessionLines += result.lineCount; sessionCombo = Math.max(sessionCombo, result.combo);
    meta.progressMission(profile, 'lines', sessionLines);
    meta.progressMission(profile, 'combo', sessionCombo);
  } else sfxPlace((shapeById(result.shapeId)?.cells.length ?? 0) >= 5);
  if (result.gemsCollected) { playSfx('gem', 0.7); playForge('coin', 0.55);
    sessionGems += result.gemsCollected;
    meta.progressMission(profile, 'gems', sessionGems);
    floaters.push({ text: `💎 +${formatNumber(lang, result.gemsCollected)}`, at: now });
  }
  const shape = shapeById(result.shapeId);
  if (shape) for (const [cx, cy] of shape.cells) pops.push({ x: result.x + cx, y: result.y + cy, at: now });
  profile.progress.totalLines += result.lineCount ?? 0;
  profile.progress.totalGems += result.gemsCollected ?? 0;
  if (state.status === 'won') {
    const stars = meta.recordWin(profile, levelNum, state.score, level.goal.score ?? state.score); trackWin(profile);
    sfxWin(); spawnConfetti(); window.LemooPraise?.win(); mascotMood = 1; mascotUntil = now + 3000;
    setTimeout(() => showOverlay(t(lang, 'won') + ' ' + '★'.repeat(stars), true), 1050); // pháo giấy rơi trước, overlay sau
  } else if (state.status === 'lost' || state.status === 'gameover') {
    track('level_fail'); track('level_lose');
    if (mode === 'endless') {
      if (state.score > profile.progress.bestEndless && profile.progress.bestEndless > 0) window.LemooPraise?.record();
      profile.progress.bestEndless = Math.max(profile.progress.bestEndless, state.score);
      profile.progress.gamesPlayed++;
    }
    mascotMood = 3; mascotUntil = now + 3000;
    playSfx('lose', 0.7); playForge('fail', 0.6); playVoice('tryagain'); showOverlay(t(lang, state.status === 'lost' ? 'lost' : 'gameover'), false);
  }
  meta.saveProfile(localStorage, profile);
  refreshHud();
}
function showOverlay(text, won) {
  const icon = $('overlay-icon');
  if (icon) icon.src = won ? FORGE.crown : FORGE.shield;
  $('overlay-text').textContent = text;
  $('btn-next').hidden = !(won && levelNum < 500);
  $('overlay').hidden = false;
  // a11y: dialog nhận focus để bàn phím/SR không kẹt sau overlay
  const focusBtn = !$('btn-next').hidden ? $('btn-next') : $('btn-replay');
  if (focusBtn && focusBtn.focus) focusBtn.focus({ preventScroll: true });
}
function tryPlace(pieceIdx, x, y) {
  const r = applyMove(state, pieceIdx, x, y);
  if (!r.ok) { sfxBad(); shake = Math.max(shake, 3); return false; }
  selected = null; hintMove = null;
  afterMove(r);
  return true;
}

// --- pointer input: drag or tap-tap, immediate ghost feedback ---
function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { px: e.clientX - rect.left, py: e.clientY - rect.top };
}
canvas.addEventListener('pointerdown', e => {
  const { px, py } = pointerPos(e), L = layout();
  canvas.setPointerCapture(e.pointerId);
  if (hammerMode) {
    const cell = boardCellAt(px, py, L);
    hammerMode = false;
    if (cell && state.grid[cell.y][cell.x] && profile.skills.hammer > 0) {
      state.skills.hammer = profile.skills.hammer;
      if (useHammer(state, cell.x, cell.y).ok) {
        meta.spendSkill(profile, 'hammer'); tone(90, 0.2, 'square', 0.2); shake = 8;
        spawnParticles(L.bx + (cell.x + 0.5) * L.cell, L.by + (cell.y + 0.5) * L.cell, 2, 22);
        if (profile.settings.vibrate) navigator.vibrate?.(60);
      }
    } else sfxBad();
    meta.saveProfile(localStorage, profile); refreshHud(); return;
  }
  for (let i = 0; i < 3; i++) {
    const slot = traySlot(i, L);
    if (state.tray[i] && px >= slot.x && px <= slot.x + slot.w && py >= slot.y && py <= slot.y + slot.h) {
      selected = i; drag = { pieceIdx: i, px, py, moved: false }; playSfx('whoosh', 0.35); playForge('whoosh', 0.4);
      tone(660, 0.05, 'sine', 0.06);
      return;
    }
  }
  const cell = boardCellAt(px, py, L);
  if (cell && selected !== null && state.tray[selected]) {
    const shape = state.tray[selected].shape ?? shapeById(state.tray[selected].shapeId);
    // tap-tap: center the piece on the tapped cell as closely as possible
    const x = Math.max(0, Math.min(SIZE - shape.w, cell.x - Math.floor(shape.w / 2)));
    const y = Math.max(0, Math.min(SIZE - shape.h, cell.y - Math.floor(shape.h / 2)));
    if (!tryPlace(selected, x, y)) {
      // fall back to any placement covering the tapped cell
      let done = false;
      for (let yy = 0; yy + shape.h <= SIZE && !done; yy++)
        for (let xx = 0; xx + shape.w <= SIZE && !done; xx++)
          if (shape.cells.some(([cx, cy]) => xx + cx === cell.x && yy + cy === cell.y) && canPlace(state.grid, shape, xx, yy))
            done = tryPlace(selected, xx, yy);
    }
  }
});
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const { px, py } = pointerPos(e);
  if (Math.abs(px - drag.px) + Math.abs(py - drag.py) > 6) drag.moved = true;
  drag.px = px; drag.py = py;
});
canvas.addEventListener('pointerup', () => {
  if (!drag) return;
  const L = layout(), wasDrag = drag.moved, idx = drag.pieceIdx, cell = dragCell(L);
  drag = null;
  if (wasDrag) tryPlace(idx, cell.x, cell.y);
});

// --- buttons & panels ---
$('btn-adventure').onclick = () => { playSfx('button'); playForge('click', 0.5); mode = 'adventure'; startGame(); };
$('btn-endless').onclick = () => { playSfx('button'); playForge('click', 0.5); mode = 'endless'; startGame(); };
$('btn-level-go').onclick = () => {
  levelNum = Math.max(1, Math.min(500, Number($('level-input').value) || 1));
  mode = 'adventure'; startGame();
};
$('btn-replay').onclick = () => { playSfx('button_back'); startGame(); };
$('btn-next').onclick = () => { levelNum = Math.min(500, levelNum + 1); mode = 'adventure'; startGame(); };
$('btn-hammer').onclick = () => { playSfx('hammer'); hammerMode = true; floaters.push({ text: '🔨', at: performance.now() }); };
$('btn-rotate').onclick = () => {
  const idx = selected ?? state.tray.findIndex(Boolean);
  if (idx < 0 || profile.skills.rotate <= 0) return sfxBad();
  state.skills.rotate = profile.skills.rotate;
  if (useRotate(state, idx).ok) { meta.spendSkill(profile, 'rotate'); playSfx('rotate'); tone(880, 0.07); }
  meta.saveProfile(localStorage, profile); refreshHud();
};
$('btn-swap').onclick = () => {
  if (profile.skills.swap <= 0) return sfxBad();
  state.skills.swap = profile.skills.swap;
  if (useSwap(state).ok) { meta.spendSkill(profile, 'swap'); playSfx('swap'); tone(520, 0.1, 'triangle'); }
  meta.saveProfile(localStorage, profile); refreshHud();
};
$('btn-undo').onclick = () => { if (undo(state).ok) { playSfx('undo'); tone(380, 0.08); } else sfxBad(); refreshHud(); };
$('btn-hint').onclick = () => {
  const h = hint(state);
  if (!h) { floaters.push({ text: t(lang, 'noHint'), at: performance.now() }); return sfxBad(); }
  playSfx('hint'); hintMove = h; hintUntil = performance.now() + 2600; selected = h.pieceIdx; tone(990, 0.09);
};
// Shell home/win doc lang mot lan luc tai trang: luu roi tai lai de
// home/gameplay/win cung mot ngon ngu (truoc day doi EN home van VI).
$('btn-lang').onclick = () => {
  lang = lang === 'vi' ? 'en' : 'vi'; profile.lang = lang;
  meta.saveProfile(localStorage, profile); location.reload();
};
$('chk-music').onchange = e => {
  profile.settings.music = e.target.checked;
  if (e.target.checked) { musicArmed = true; startMusic(); } else { $('music').pause(); ambience.pause(); }
  meta.saveProfile(localStorage, profile);
};
$('chk-sfx').onchange = e => { profile.settings.sfx = e.target.checked; meta.saveProfile(localStorage, profile); };
$('sel-skin').onchange = e => {
  profile.settings.skin = e.target.value;
  loadImage('skin', `assets-full/skins/skin_${e.target.value}_atlas.png`);
  meta.saveProfile(localStorage, profile);
};
$('btn-claim').onclick = () => {
  const r = meta.claimDaily(profile);
  if (r.ok) { tone(784, 0.15); playForge('coin', 0.6); floaters.push({ text: `🪙 +${r.reward}`, at: performance.now() }); }
  meta.saveProfile(localStorage, profile); refreshHud();
};
$('btn-email').onclick = () => {
  const r = meta.linkEmail(profile, $('email-input').value.trim());
  $('profile-msg').textContent = r.ok ? t(lang, 'linked') : t(lang, 'invalidEmail');
  meta.saveProfile(localStorage, profile); renderProfile();
};
$('btn-bug').onclick = () => {
  const text = $('bug-input').value.trim();
  if (!text) return;
  meta.queueBugReport(profile, text, { level: levelNum, mode, score: state?.score, online: navigator.onLine });
  $('bug-input').value = '';
  $('bug-msg').textContent = t(lang, 'bugQueued');
  meta.saveProfile(localStorage, profile);
};
function renderDaily() {
  const missions = meta.dailyMissions(profile);
  const names = { lines: FORGE.star, combo: FORGE.bolt, gems: FORGE.gem };
  $('daily-list').innerHTML = missions.map(m =>
    `<li><img src="${names[m.id]}" alt="" width="18" height="18" style="vertical-align:-3px"> ${t(lang, 'mission' + m.id[0].toUpperCase() + m.id.slice(1))} ${formatNumber(lang, m.progress)}/${formatNumber(lang, m.target)} ${m.done ? '✅' : ''} <small>+${formatNumber(lang, m.reward)} <img src="${m.rewardKind === 'gems' ? FORGE.gem : FORGE.coin}" alt="" width="14" height="14" style="vertical-align:-2px"></small></li>`).join('');
  $('daily-streak').textContent = t(lang, 'streak', { n: profile.daily.streak });
  $('btn-claim').innerHTML = `<img src="${FORGE.star}" alt="" width="18" height="18" style="vertical-align:-3px"> ` +
    (profile.daily.lastClaimDate === meta.localDayKey() ? t(lang, 'claimed') : t(lang, 'claim'));
}
function renderProfile() {
  $('profile-kind').textContent = profile.kind === 'email' ? `📧 ${profile.email}` : `👤 ${t(lang, 'guest')} · ${profile.displayName}`;
  $('offline-note').textContent = navigator.onLine ? '' : t(lang, 'offline');
}
function renderShop() {
  if (microsoftBuild && !msIap) { // Free, IAP tat: hien moi goi MS +
    // restore, bam bao chua mo ban/Plus da gom (khong track checkout).
    const panel = $('shop-title')?.closest('.panel');
    if (panel) panel.hidden = false;
    $('shop-note').textContent = '';
    $('shop-items').innerHTML = '';
    renderBillingShop($('shop-items'), { lang, profile, storeEnv,
      save: () => meta.saveProfile(localStorage, profile),
      grantCoins: n => { meta.grantCoins(profile, n); refreshHud(); } });
    return;
  }
  track('shop_view'); track('pro_view'); track('paywall_view');
  const pw = meta.paywallState(config);
  // Ban Microsoft: shop MS hien duoi, chu 'Purchases are not available'
  // mau thuan (screenshot sale 29/12) -> note rong, gia/Buy/Restore tu shop MS.
  $('shop-note').textContent = (microsoftBuild || pw.available) ? '' : t(lang, 'paywallUnavailable');
  $('shop-items').innerHTML = ['hammer', 'rotate', 'swap'].map(s =>
    `<button data-buy="${s}">+1 ${t(lang, s)} · <img src="${FORGE.coin}" alt="" width="16" height="16" style="vertical-align:-3px"> ${t(lang, 'buyWithCoins', { n: 60 })}</button>`).join('');
  $('shop-items').querySelectorAll('[data-buy]').forEach(btn => btn.onclick = () => {
    const r = meta.buySkillWithCoins(profile, btn.dataset.buy, 60);
    const text = r.ok
      ? `+1 ${t(lang, btn.dataset.buy)} · ${t(lang, 'buyWithCoins', { n: 60 })} · ${tn(lang, 'walletCoins', { n: profile.wallet.coins })}`
      : t(lang, 'notEnough');
    $('shop-note').textContent = text;
    meta.saveProfile(localStorage, profile); refreshHud();
    showShopFeedback(text, lang);
  });
  renderBillingShop($('shop-items'), { lang, profile, storeEnv,
    save: () => meta.saveProfile(localStorage, profile),
    grantCoins: n => { meta.grantCoins(profile, n); refreshHud(); },
    fetchEntitlement: async () => { if (isTestTraffic()) throw new Error('test'); const r = await fetch('https://lemoo-block-backend.ptptptptc.workers.dev/entitlement?app=block-puzzle'); if (!r.ok) throw new Error('server'); return r.json(); } });
}
function renderAlbum() {
  const ch = level?.chapter ?? 1, key = chapterKey(ch), p = String(ch).padStart(2, '0');
  $('album-row').innerHTML = `<img loading="lazy" alt="keyart" src="assets-full/keyart/ch${p}_${key}_keyart.webp">` + [1,2,3,4,5].map(v => {
    const unlockAt = (ch - 1) * 50 + v * 10;
    const locked = profile.progress.unlockedLevel < unlockAt;
    return `<img loading="lazy" class="${locked ? 'locked' : ''}" alt="${t(lang,'album')} ${formatNumber(lang, v)}${locked ? ' — ' + t(lang,'locked') + ' · ' + t(lang,'level',{n:unlockAt}) : ''}" src="assets-full/album/ch${p}_${key}_album_${v}.webp">`;
  }).join('');
}
function applyLang() {
  document.documentElement.lang = localeTag(lang);
  $('btn-adventure').textContent = `🗺 ${t(lang, 'adventure')}`;
  $('btn-endless').textContent = `♾ ${t(lang, 'endless')}`;
  $('btn-lang').textContent = t(lang, 'language');
  $('btn-replay').textContent = t(lang, 'playAgain');
  $('btn-next').textContent = t(lang, 'next');
  $('tap-hint').textContent = t(lang, 'tapPiece');
  $('daily-title').textContent = `📅 ${t(lang, 'daily')} · ${t(lang, 'missions')} · ${formatDate(lang)}`;
  $('shop-title').textContent = `🛒 ${t(lang, 'paywallTitle')}`;
  $('album-title').textContent = `🖼 ${t(lang, 'album')}`;
  $('album-hint').textContent = t(lang, 'albumHint');
  $('bug-title').textContent = `🐞 ${t(lang, 'bugReport')}`;
  $('bug-input').placeholder = t(lang, 'bugPlaceholder');
  $('btn-bug').textContent = t(lang, 'send');
  $('email-input').placeholder = t(lang, 'emailPlaceholder');
  $('btn-email').textContent = t(lang, 'linkEmail');
  $('lbl-music').textContent = t(lang, 'music');
  $('lbl-sfx').textContent = t(lang, 'sfx');
  $('lbl-skin').textContent = t(lang, 'skin');
  canvas.setAttribute('aria-label', t(lang, 'boardLabel'));
  $('level-input').setAttribute('aria-label', t(lang, 'levelInputLabel'));
  for (const opt of $('sel-skin').options)
    opt.textContent = t(lang, 'skin' + opt.value[0].toUpperCase() + opt.value.slice(1));
}
// Backend riêng của game (backend/README.md): remote config/kill switch
// best-effort, game chơi offline hoàn toàn khi mạng lỗi.
const BACKEND_URL = 'https://lemoo-block-backend.ptptptptc.workers.dev';
(isTestTraffic() ? Promise.resolve(null) : fetch(BACKEND_URL + '/config').then(r => r.ok ? r.json() : null).catch(() => null)).then(remote => {
    if (!remote) return;
    config = meta.applyRemoteConfig(config, {
      adsEnabled: !microsoftBuild && remote.ads_enabled !== false,
      killSwitch: {
        ads: !microsoftBuild && remote.ads_enabled !== false,
        leaderboard: remote.leaderboard_enabled !== false,
        daily: remote.daily_enabled !== false,
      },
    });
    renderShop();
  })
  .catch(() => {});
window.addEventListener('online', renderProfile);
window.addEventListener('offline', renderProfile);

$('chk-music').checked = profile.settings.music;
$('chk-sfx').checked = profile.settings.sfx;
$('sel-skin').value = profile.settings.skin;
for (const ev of ['pointerdown', 'keydown']) // PERF r2: chạm đầu mới nạp nhạc
  document.addEventListener(ev, () => { if (!musicArmed) { musicArmed = true; startMusic(); } }, { passive: true });
applyLang();
startGame();
if (window.requestIdleCallback) requestIdleCallback(() => startJourneySparkles(), { timeout: 2000 }); else setTimeout(startJourneySparkles, 500); // lazy sparkles cong11
saveSettingsMirror(profile.settings);
requestAnimationFrame(draw);
try{document.body.dataset.lemooReady='1'}catch(e){}
