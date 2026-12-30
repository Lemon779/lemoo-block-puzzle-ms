// Journey pack 21/12/2026: nen hi-res, nhac suite, SFX bien the, prop 3D +
// PBR procedural nguyen ban LEMOO (scripts/generate_journey_pack.py, ledger
// ASSET_LEDGER.md). Moi asset duoc nap/xoay vong that theo man/chuong/ngay;
// trang thai xoay vong + cai dat luu khoa rieng (save ben sau reload).
export const JOURNEY = {"game": "block-puzzle", "bg": 32, "music": 14, "props": ["cube", "gem", "star", "bolt", "crown", "shield", "rocket", "tower", "orb", "key", "heart", "coin"], "base": "", "colors": ["#38bdf8", "#facc15", "#fb7185", "#4ade80"]};
const pad = n => String(n).padStart(2, '0');
export const journeyBg = i => `${JOURNEY.base||''}assets-full/journey/bg-${pad((Math.abs(i) % JOURNEY.bg) + 1)}.webp`;
export const journeyMusic = i => `${JOURNEY.base||''}assets-full/music/journey${pad((Math.abs(i) % JOURNEY.music) + 1)}_loop.ogg`;
export const journeySfx = (name, i = 0) =>
  `${JOURNEY.base||''}assets-full/sfx/journey-${name}-${pad((Math.abs(i) % 3) + 1)}.ogg`;
export const journeyProp = i => JOURNEY.props[Math.abs(i) % JOURNEY.props.length];
export const journeyPropGlb = i => `${JOURNEY.base||''}assets-full/models3d/${journeyProp(i)}.glb`;
export const journeyPbr = (i, map) => `${JOURNEY.base||''}assets-full/textures-pbr/${journeyProp(i)}-${map}.webp`;
// Tham chieu duong dan day du de build/gate38 thay file duoc dung that:
export const JOURNEY_PATHS = [
  ...Array.from({ length: JOURNEY.bg }, (_, i) => journeyBg(i)),
  ...Array.from({ length: JOURNEY.music }, (_, i) => journeyMusic(i)),
  ...['pop','coin','win','unlock','whoosh','sparkle','bounce','chime','fanfare','splash']
    .flatMap(n => [0,1,2].map(v => journeySfx(n, v))),
  ...JOURNEY.props.map((_, i) => journeyPropGlb(i)),
  ...JOURNEY.props.map((_, i) => journeyPbr(i, 'diffuse')), // runtime chi fetch diffuse; map khac + manifest khong ship dist (perf r2 26/12)
];

const STATE_KEY = `lemoo-${JOURNEY.game}-journey-v1`;
const SETTINGS_KEY = `lemoo-${JOURNEY.game}-settings-v2`;
// Save journey la du lieu khong tin cay: clamp dung mien xoay vong, kieu sai ve 0.
const jInt = (v, max) => typeof v === 'number' && Number.isFinite(v)
  ? Math.min(max, Math.max(0, Math.trunc(v))) : 0;
export function sanitizeJourneyState(raw) {
  const s = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    bg: jInt(s.bg, JOURNEY.bg - 1), music: jInt(s.music, JOURNEY.music - 1),
    sfx: jInt(s.sfx, 1_000_000), prop: jInt(s.prop, JOURNEY.props.length - 1),
    plays: jInt(s.plays, 1_000_000),
  };
}
export function loadJourneyState(storage = globalThis.localStorage) {
  try { return sanitizeJourneyState(JSON.parse(storage?.getItem(STATE_KEY) || '{}')); }
  catch { return sanitizeJourneyState(null); }
}
export function saveJourneyState(s, storage = globalThis.localStorage) {
  try { storage?.setItem(STATE_KEY, JSON.stringify(sanitizeJourneyState(s))); return true; }
  catch { return false; }
}
export function saveSettingsMirror(settings, storage = globalThis.localStorage) {
  const s = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {};
  const skins = ['candy', 'wood', 'jewel', 'neon', 'pastel', 'honey'];
  const mirror = {
    music: s.music !== false, sfx: s.sfx !== false, vibrate: s.vibrate !== false,
    skin: skins.includes(s.skin) ? s.skin : 'candy',
  };
  try { storage?.setItem(SETTINGS_KEY, JSON.stringify(mirror)); return true; } catch { return false; }
}

// Nen journey theo man: gan vao body + bien CSS de shell/canvas dung chung.
export function applyJourneyBackground(level = 1, storage) {
  const s = loadJourneyState(storage);
  s.bg = Math.abs(level - 1) % JOURNEY.bg; s.plays = (s.plays || 0) + 1;
  saveJourneyState(s, storage);
  if (typeof document !== 'undefined') {
    const url = journeyBg(s.bg);
    document.documentElement.style.setProperty('--journey-bg', `url("${url}")`);
    document.body.style.backgroundImage =
      `linear-gradient(rgba(8,10,48,.05),rgba(8,10,48,.14)),url("${url}")`;
    document.body.style.backgroundSize = 'cover';
    document.body.style.backgroundPosition = 'center';
    document.body.dataset.journeyBg = String(s.bg + 1);
  }
  return s;
}

const sfxCache = {};
export function playJourneySfx(name, vol = 0.55, storage) {
  const s = loadJourneyState(storage); s.sfx = (s.sfx || 0) + 1;
  saveJourneyState(s, storage);
  const src = journeySfx(name, s.sfx);
  try {
    sfxCache[src] ??= new Audio(src);
    const a = sfxCache[src].cloneNode(); a.volume = vol; a.play().catch(() => {});
  } catch { /* audio trang tri */ }
  return src;
}

// Sparkle idle + burst khi cham: chuyen dong ambient nhe, tat khi
// prefers-reduced-motion / tab an; cap hat de khong lag (cong 11).
export function startJourneySparkles() {
  if (typeof document === 'undefined' || document.getElementById('journey-sparkles')) return null;
  if (matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  const cv = document.createElement('canvas');
  cv.id = 'journey-sparkles'; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:90';
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0;
  const resize = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
  resize(); addEventListener('resize', resize);
  const cols = JOURNEY.colors;
  const motes = Array.from({ length: 8 }, (_, i) => ({
    x: Math.random(), y: Math.random(), r: 1.5 + Math.random() * 2.4,
    vx: (Math.random() - .5) * .045, vy: -.025 - Math.random() * .04,
    ph: Math.random() * 6.28, c: cols[i % cols.length],
  }));
  let bursts = [], confetti = [], winArmed = true;
  const burstAt = (x, y, n, power) => {
    for (let i = 0; i < n && bursts.length < 420; i++) {
      const a = Math.random() * 6.28, v = power * (.35 + Math.random());
      bursts.push({ x, y, vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 90, life: 1.45, t: 0, c: ['#7dd3c8', '#f6d365', '#a7e8d8'][i % 3], // 29/12 blind36 harmony: burst 1 ho teal/vang
        r: 2.5 + Math.random() * 4 });
    }
  };
  // FULL24 an mung thang that: 3 diem no + mua confetti 3.4s khi overlay
  // thang / toast giao don hien that (khong gia nhan win, phan ung DOM that;
  // tat khi reduced-motion vi ham nay khong chay). Giong mau Bee/Room/IQ.
  const celebrate = () => {
    burstAt(W * .22, H * .38, 70, 380); burstAt(W * .78, H * .38, 70, 380);
    burstAt(W * .5, H * .55, 90, 460);
    const vivid = ['#ff2e88', '#ffb300', '#00c2ff', '#00e676', '#7c4dff', '#ff5722'];
    for (let i = 0; i < 180; i++) confetti.push({
      x: Math.random() * W, y: -30 - Math.random() * H * .55,
      vx: (Math.random() - .5) * 130, vy: 150 + Math.random() * 230,
      w: 7 + Math.random() * 8, h: 11 + Math.random() * 11,
      rot: Math.random() * 6.28, vr: (Math.random() - .5) * 11,
      life: 3.4, t: 0, c: vivid[i % vivid.length] });
  };
  globalThis.__lemooCelebrateWin = celebrate;
  // Perf r2 25/12: 220ms + innerText/rect moi tick -> 500ms, textContent
  // truoc (khong layout), rect chi khi text khop thang/giao don.
  setInterval(() => {
    if (document.hidden) return;
    const ov = document.querySelector('#overlay, #overlayCard');
    const txt = ov && !ov.hidden ? (ov.textContent || '') : '';
    const toastEl = document.querySelector('#toast');
    const toastTxt = toastEl ? (toastEl.textContent || '') : '';
    const wonText = /thắng|won|hoàn thành|hoàn hảo|qua màn|dọn sạch|perfect|giỏi|xuất sắc|complete|★/i.test(txt)
      && getComputedStyle(ov).display !== 'none' && ov.getBoundingClientRect().width > 0;
    const won = wonText
      || (/đã giao đơn|delivered/i.test(toastTxt) && toastEl.getBoundingClientRect().width > 0);
    if (won && winArmed) { winArmed = false; celebrate(); }
    if (!won) winArmed = true;
  }, 500);
  addEventListener('pointerdown', e => burstAt(e.clientX, e.clientY, 26, 300), // 29/12 harmony+FPS
    { passive: true });
  let last = performance.now(), raf = 0;
  const frame = now => {
    raf = requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    // FULL24 cong 11: idle sparkles 30fps, burst cham van full frame
    if (!bursts.length && !confetti.length && now - last < 66) return; // 29/12 cong11 idle sparkles 15fps
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, W, H);
    for (const m of motes) {
      m.x += m.vx * dt; m.y += m.vy * dt; m.ph += dt * 2.4;
      if (m.y < -.02) { m.y = 1.02; m.x = Math.random(); }
      if (m.x < -.02) m.x = 1.02; if (m.x > 1.02) m.x = -.02;
      const tw = .45 + .55 * Math.abs(Math.sin(m.ph));
      ctx.globalAlpha = .26 * tw; ctx.fillStyle = m.c;
      ctx.beginPath(); ctx.arc(m.x * W, m.y * H, m.r * tw + .6, 0, 6.29); ctx.fill();
    }
    bursts = bursts.filter(b => (b.t += dt) < b.life);
    for (const b of bursts) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 300 * dt;
      b.vx *= (1 - .55 * dt);
      ctx.globalAlpha = .55 * (1 - b.t / b.life); ctx.fillStyle = b.c;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.29); ctx.fill();
    }
    confetti = confetti.filter(b => (b.t += dt) < b.life && b.y < H + 40);
    for (const b of confetti) {
      b.x += (b.vx + Math.sin(b.rot * 2) * 55) * dt; b.y += b.vy * dt;
      b.rot += b.vr * dt;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      ctx.globalAlpha = .96 * Math.min(1, (b.life - b.t) / .7);
      ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };
  raf = requestAnimationFrame(frame);
  return { stop: () => cancelAnimationFrame(raf), canvas: cv };
}

// ---- Collection 3D: render GLB prop that bang WebGL (diffuse PBR) ----
async function loadGlb(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not glb');
  const jsonLen = dv.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const binOff = 20 + jsonLen + 8;
  const acc = i => {
    const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType];
    return new T(buf, binOff + (v.byteOffset || 0) + (a.byteOffset || 0), a.count * n);
  };
  return gltf.meshes[0].primitives.map(p => ({
    pos: acc(p.attributes.POSITION), nor: acc(p.attributes.NORMAL),
    uv: acc(p.attributes.TEXCOORD_0), idx: acc(p.indices),
    color: gltf.materials[p.material].pbrMetallicRoughness.baseColorFactor,
  }));
}

export async function renderProp(canvas, propIdx, t = 0) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true });
  if (!gl) return false;
  const prims = await loadGlb(journeyPropGlb(propIdx));
  const texImg = new Image();
  await new Promise(res => { texImg.onload = res; texImg.onerror = res; texImg.src = journeyPbr(propIdx, 'diffuse'); });
  const vs = `attribute vec3 p;attribute vec3 n;attribute vec2 uv;
    uniform mat4 m;varying vec3 vn;varying vec2 vu;
    void main(){gl_Position=m*vec4(p,1.);vn=mat3(m)*n;vu=uv;}`;
  const fs = `precision mediump float;uniform vec4 col;uniform sampler2D tx;
    varying vec3 vn;varying vec2 vu;
    void main(){vec3 N=normalize(vn);vec3 L=normalize(vec3(.5,.8,.6));
    float d=max(dot(N,L),0.);float rim=pow(1.-abs(N.z),2.)*.35;
    vec4 tex=texture2D(tx,vu);
    gl_FragColor=vec4(col.rgb*(.38+.72*d)*(.72+.5*tex.rgb)+rim*vec3(.7,.85,1.),1.);}`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src);
    gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog); gl.useProgram(prog);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  if (texImg.width) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texImg);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255,255,255,255]));
  gl.enable(gl.DEPTH_TEST);
  // Perf r2 25/12: buffer/location tao 1 lan, khong createBuffer moi khung.
  const loc = { m: gl.getUniformLocation(prog, 'm'), col: gl.getUniformLocation(prog, 'col'),
    p: gl.getAttribLocation(prog, 'p'), n: gl.getAttribLocation(prog, 'n'),
    uv: gl.getAttribLocation(prog, 'uv') };
  const gpuPrims = prims.map(pr => {
    const mk = (data, target = gl.ARRAY_BUFFER) => { const b = gl.createBuffer();
      gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
    return { ...pr, bp: mk(pr.pos), bn: mk(pr.nor), buv: mk(pr.uv),
      bi: mk(pr.idx, gl.ELEMENT_ARRAY_BUFFER) };
  });
  const draw = now => {
    if (!canvas.isConnected) return;
    const a = now / 1400 + t, ca = Math.cos(a), sa = Math.sin(a);
    const m = new Float32Array([ca*.72,0,-sa*.72,0, 0,.72,0,-.08, sa*.72,0,ca*.72,0, 0,0,0,1]);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(loc.m, false, m);
    for (const pr of gpuPrims) {
      const bind = (buf, at, size) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0); };
      bind(pr.bp, loc.p, 3); bind(pr.bn, loc.n, 3); bind(pr.buv, loc.uv, 2);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, pr.bi);
      gl.uniform4fv(loc.col, pr.color);
      gl.drawElements(gl.TRIANGLES, pr.idx.length, gl.UNSIGNED_INT, 0);
    }
    canvas._journeyRaf = requestAnimationFrame(draw);
  };
  cancelAnimationFrame(canvas._journeyRaf || 0);
  canvas._journeyRaf = requestAnimationFrame(draw);
  return true;
}

export function openCollection(lang = 'vi', storage) {
  lang = String(lang ?? '').trim().toLowerCase().split(/[-_]/)[0] === 'en' ? 'en' : 'vi'; // BCP-47: en-US khong roi ve VI
  document.getElementById('journey-collection')?.remove();
  const s = loadJourneyState(storage);
  const wrap = document.createElement('div');
  wrap.id = 'journey-collection'; wrap.setAttribute('role', 'dialog');
  wrap.style.cssText = 'position:fixed;inset:0;z-index:95;background:rgba(8,12,32,.78);display:flex;align-items:center;justify-content:center;padding:18px';
  wrap.innerHTML = `<div style="background:linear-gradient(160deg,#fff8ec,#ffe9f2);border-radius:28px;padding:20px;width:min(420px,100%);text-align:center;color:#33241a;box-shadow:0 24px 60px rgba(0,0,0,.5)">
    <h2 style="margin:4px 0 2px">${lang === 'vi' ? 'Bộ sưu tập 3D' : '3D Collection'}</h2>
    <p style="margin:2px 0 8px;font-size:14px">${lang === 'vi' ? 'Prop 3D + texture PBR, xoay để ngắm' : '3D props + PBR textures'}</p>
    <canvas width="360" height="360" style="width:min(320px,80vw);height:auto;border-radius:20px;background:var(--journey-bg) center/cover"></canvas>
    <div style="font-weight:800;font-size:18px;margin:8px 0" data-name></div>
    <div style="display:flex;gap:10px;justify-content:center">
      <button data-prev style="min-height:52px;min-width:64px;border-radius:16px;font-size:20px">◀</button>
      <button data-close style="min-height:52px;padding:0 26px;border-radius:16px;font-weight:800">${lang === 'vi' ? 'Đóng' : 'Close'}</button>
      <button data-next style="min-height:52px;min-width:64px;border-radius:16px;font-size:20px">▶</button>
    </div></div>`;
  document.body.appendChild(wrap);
  const cv = wrap.querySelector('canvas'), nameEl = wrap.querySelector('[data-name]');
  const show = () => {
    nameEl.textContent = `${journeyProp(s.prop)} · ${new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US').format((s.prop % JOURNEY.props.length) + 1)}/${new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US').format(JOURNEY.props.length)}`;
    saveJourneyState(s, storage);
    renderProp(cv, s.prop).catch(() => { nameEl.textContent += ' (3D unavailable)'; });
  };
  wrap.querySelector('[data-prev]').onclick = () => { s.prop = (s.prop + JOURNEY.props.length - 1) % JOURNEY.props.length; show(); };
  wrap.querySelector('[data-next]').onclick = () => { s.prop = (s.prop + 1) % JOURNEY.props.length; show(); };
  wrap.querySelector('[data-close]').onclick = () => { cancelAnimationFrame(cv._journeyRaf || 0); wrap.remove(); };
  wrap.addEventListener('click', e => { if (e.target === wrap) wrap.querySelector('[data-close]').click(); });
  show();
  return wrap;
}
