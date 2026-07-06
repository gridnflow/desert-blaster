// ============================================================
// DESERT BLASTER — wave survival run & gun
// Kenney Desert Shooter Pack (CC0) / pure JS + Canvas 2D
// ============================================================
'use strict';

// ---------- constants ----------
const VIEW_W = 480, VIEW_H = 270, SCALE = 2;
const TILE = 16;
const GROUND_Y = VIEW_H - 32;            // top of the ground
const GRAVITY = 900;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

// ---------- assets ----------
const IMGS = {};
const IMG_SRC = {
  players: 'assets/players.png',
  enemies: 'assets/enemies.png',
  weapons: 'assets/weapons.png',
  tiles: 'assets/tiles.png',
  iface: 'assets/interface.png',
};

const SOUNDS = {};
const SOUND_SRC = {
  shootA: 'shoot-a', shootB: 'shoot-b', shootC: 'shoot-c', shootD: 'shoot-d', shootE: 'shoot-e',
  jump: 'jump-a', hop: 'jump-c',
  hurtA: 'hurt-a', hurtB: 'hurt-b', hurtC: 'hurt-c',
  boomA: 'explosion-a', boomB: 'explosion-b',
  coin: 'coin-a', heal: 'coin-b',
  select: 'select-a', lose: 'lose-a', empty: 'error-a', fall: 'fall-a',
};

function loadAll(done) {
  let left = Object.keys(IMG_SRC).length;
  for (const k in IMG_SRC) {
    const im = new Image();
    im.onload = () => { if (--left === 0) done(); };
    im.src = IMG_SRC[k];
    IMGS[k] = im;
  }
  for (const k in SOUND_SRC) {
    const pool = [];
    for (let i = 0; i < 4; i++) {
      const a = new Audio(`assets/sounds/${SOUND_SRC[k]}.m4a`);
      a.preload = 'auto';
      pool.push(a);
    }
    SOUNDS[k] = { pool, i: 0 };
  }
}

let muted = false;
function sfx(name, vol = 0.5) {
  if (muted) return;
  const s = SOUNDS[name];
  if (!s) return;
  const a = s.pool[s.i = (s.i + 1) % s.pool.length];
  a.volume = vol;
  a.currentTime = 0;
  a.play().catch(() => {});
}

// ---------- sprite helpers ----------
// draw tile (c,r) from a packed sheet with square cells
function tileDraw(img, cell, c, r, x, y, w = cell, h = cell) {
  ctx.drawImage(img, c * cell, r * cell, cell, cell, Math.round(x), Math.round(y), w, h);
}

// ---------- sprite font (interface sheet, plain white set) ----------
// digits 0-9 at (3,8)..(12,8), A-M at (0,9).., N-Z at (0,10).., '+'(1,8) '-'(2,8)
const FONT_ADV = 11;
function glyphPos(ch) {
  if (ch >= '0' && ch <= '9') return [3 + (ch.charCodeAt(0) - 48), 8];
  const c = ch.toUpperCase().charCodeAt(0);
  if (c >= 65 && c <= 77) return [c - 65, 9];   // A-M
  if (c >= 78 && c <= 90) return [c - 78, 10];  // N-Z
  if (ch === '+') return [1, 8];
  if (ch === '-') return [2, 8];
  return null;
}
function textW(str, sc = 1) { return str.length * FONT_ADV * sc; }
function drawText(str, x, y, sc = 1) {
  let cx = x;
  for (const ch of str) {
    const g = glyphPos(ch);
    if (g) tileDraw(IMGS.iface, TILE, g[0], g[1], cx, y, TILE * sc, TILE * sc);
    cx += FONT_ADV * sc;
  }
}
function drawTextC(str, cx, y, sc = 1) { drawText(str, cx - textW(str, sc) / 2, y, sc); }

// ---------- input ----------
const keys = {};
const mouse = { x: VIEW_W / 2, y: VIEW_H / 2, down: false, clicked: false };

addEventListener('keydown', e => {
  if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyW','KeyA','KeyS','KeyD'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'KeyM') muted = !muted;
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
});
addEventListener('keyup', e => { keys[e.code] = false; });

canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) / r.width * VIEW_W;
  mouse.y = (e.clientY - r.top) / r.height * VIEW_H;
});
canvas.addEventListener('mousedown', e => { if (e.button === 0) { mouse.down = true; mouse.clicked = true; } });
addEventListener('mouseup', () => { mouse.down = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------- rng (seeded, for decor) ----------
function mulberry(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------- level geometry: stages ----------
// arena presets — one-way platforms {x, y, w}; jump reach is ~58px vertical
const ARENAS = [
  [ // 0 classic
    { x: 44,  y: 182, w: 96 }, { x: 340, y: 182, w: 96 }, { x: 192, y: 126, w: 96 },
  ],
  [ // 1 steps
    { x: 16,  y: 190, w: 80 }, { x: 128, y: 150, w: 80 },
    { x: 240, y: 110, w: 80 }, { x: 368, y: 166, w: 96 },
  ],
  [ // 2 twin towers
    { x: 60,  y: 186, w: 64 }, { x: 60,  y: 132, w: 64 },
    { x: 356, y: 186, w: 64 }, { x: 356, y: 132, w: 64 }, { x: 192, y: 96, w: 96 },
  ],
  [ // 3 valley
    { x: 0,   y: 158, w: 80 }, { x: 400, y: 158, w: 80 },
    { x: 160, y: 190, w: 160 }, { x: 208, y: 120, w: 64 },
  ],
  [ // 4 bridge
    { x: 96,  y: 166, w: 288 }, { x: 16, y: 110, w: 64 }, { x: 400, y: 110, w: 64 },
  ],
  [ // 5 scatter
    { x: 32,  y: 192, w: 64 }, { x: 160, y: 168, w: 64 }, { x: 288, y: 192, w: 64 },
    { x: 400, y: 160, w: 64 }, { x: 96,  y: 120, w: 64 }, { x: 224, y: 112, w: 64 },
    { x: 352, y: 104, w: 64 },
  ],
];

// visual themes — ground/platform tiles (col,row in tiles.png) + palette
const THEMES = [
  { // sunset / green
    gTop: [6, 0], gFill: [6, 1], plat: [[10, 0], [11, 0], [12, 0]],
    sky: ['#3d2f63', '#8a5f8f', '#d9926f', '#e8b07a'],
    dunes: ['#a5719b', '#c08579'], night: false,
    decor: [[9,3],[9,4],[8,2],[10,4],[11,4],[12,4],[8,3],[9,4],[8,2],[13,2],[14,2]],
  },
  { // night / purple
    gTop: [1, 0], gFill: [1, 1], plat: [[10, 0], [11, 0], [12, 0]],
    sky: ['#141128', '#251d42', '#3d2f5e', '#4d3c70'],
    dunes: ['#332a52', '#4a3a66'], night: true,
    decor: [[3,2],[3,3],[4,3],[4,4],[10,4],[3,2],[12,4],[3,3],[4,4]],
  },
  { // dawn / grey
    gTop: [11, 0], gFill: [11, 1], plat: [[3, 8], [4, 8], [5, 8]],
    sky: ['#2e3550', '#5a6a8a', '#a8a0b0', '#d0c4b8'],
    dunes: ['#6a6a8a', '#8a8098'], night: false,
    decor: [[9,4],[10,4],[11,4],[12,4],[13,2],[14,2],[8,2],[12,4],[11,4]],
  },
];

const STARS = (() => {
  const rnd = mulberry(777);
  return Array.from({ length: 70 }, () => ({ x: rnd() * VIEW_W, y: rnd() * 170, tw: rnd() * 6.28 }));
})();

let PLATFORMS = ARENAS[0];
let DECOR = [];
let stageIdx = 0;

function setStage(i) {
  stageIdx = i;
  PLATFORMS = ARENAS[i % ARENAS.length];
  const th = THEMES[i % THEMES.length];
  // dense ground decor, re-seeded per stage
  const rnd = mulberry(20260706 + i * 991);
  DECOR = [];
  for (let x = 4; x < VIEW_W - 16; x += 13 + Math.floor(rnd() * 26)) {
    const o = th.decor[Math.floor(rnd() * th.decor.length)];
    DECOR.push({ c: o[0], r: o[1], x });
  }
}
setStage(0);
function theme() { return THEMES[stageIdx % THEMES.length]; }

// ---------- weapons ----------
const WEAPONS = {
  pistol:  { name: 'PISTOL',  tile: [1,0], rate: 0.26, dmg: 1, spd: 340, pellets: 1, spread: 0.03, ammo: Infinity, auto: false, snd: 'shootA', color: '#ffd678', kick: 0 },
  smg:     { name: 'SMG',     tile: [5,0], rate: 0.09, dmg: 1, spd: 380, pellets: 1, spread: 0.10, ammo: 130, auto: true,  snd: 'shootB', color: '#ffd678', kick: 0 },
  shotgun: { name: 'SHOTGUN', tile: [6,0], rate: 0.65, dmg: 1, spd: 330, pellets: 5, spread: 0.30, ammo: 30,  auto: false, snd: 'shootD', color: '#ffb46b', kick: 2 },
  rifle:   { name: 'RIFLE',   tile: [3,0], rate: 0.42, dmg: 3, spd: 560, pellets: 1, spread: 0.01, ammo: 40,  auto: false, snd: 'shootC', color: '#b7f0e0', kick: 1.5, pierce: 3 },
  raygun:  { name: 'RAY GUN', tile: [2,0], rate: 0.14, dmg: 2, spd: 300, pellets: 1, spread: 0.05, ammo: 70,  auto: true,  snd: 'shootE', color: '#c9a6ff', kick: 0, ray: true },
};
const DROP_WEAPONS = ['smg', 'shotgun', 'rifle', 'raygun'];

// ---------- enemy types ----------
// sheet rows: 0 crawler, 1 moth, 2 hopper, 3 brute — frames 0..2, dead 3
const ENEMY_TYPES = {
  crawler: { row: 0, hp: 3,  speed: 26,  score: 100, dmg: 1, w: 18, h: 12, fly: false, animP: 0.22 },
  moth:    { row: 1, hp: 3,  speed: 52,  score: 200, dmg: 1, w: 16, h: 12, fly: true,  animP: 0.10 },
  hopper:  { row: 2, hp: 2,  speed: 90,  score: 150, dmg: 1, w: 13, h: 13, fly: false, animP: 0.15 },
  brute:   { row: 3, hp: 14, speed: 15,  score: 500, dmg: 2, w: 18, h: 20, fly: false, animP: 0.30 },
};

// ---------- game state ----------
const CHAR_NAMES = ['FOX', 'BEAR', 'MOUSE', 'RABBIT'];
let state = 'title';          // title | play | gameover | pause
let player, enemies, bullets, particles, pickups, popups, spawnQueue, warnings;
let wave, waveState, waveTimer, spawnTimer, aliveTarget;
let score, hiscore = +(localStorage.getItem('db_hiscore') || 0);
let charIdx = +(localStorage.getItem('db_char') || 0);
let shake = 0, shakeX = 0, shakeY = 0, freezeT = 0;
let combo = 0, comboT = 0;
let time = 0;
let pausePrev = null;

function togglePause() {
  if (state === 'play') { pausePrev = state; state = 'pause'; }
  else if (state === 'pause') state = pausePrev;
}

function newPlayer() {
  return {
    x: VIEW_W / 2 - 7, y: GROUND_Y - 22, w: 14, h: 20,
    vx: 0, vy: 0, onGround: false, dropT: 0, coyote: 0,
    hp: 6, maxHp: 6, invuln: 0, facing: 1,
    weapon: 'pistol', ammo: Infinity, cooldown: 0,
    buffPower: 0, buffRapid: 0,
    anim: 0, animT: 0, dead: false, deadT: 0,
    gunRecoil: 0,
  };
}

function startGame() {
  player = newPlayer();
  enemies = []; bullets = []; particles = []; pickups = []; popups = [];
  spawnQueue = []; warnings = [];
  wave = 0; score = 0; combo = 0; comboT = 0;
  nextWave();
  state = 'play';
}

// ---------- waves ----------
let stageChanged = false;
function nextWave() {
  wave++;
  const s = Math.floor((wave - 1) / 3);
  stageChanged = s !== stageIdx || wave === 1;
  if (s !== stageIdx) setStage(s);
  waveState = 'banner'; waveTimer = stageChanged && wave > 1 ? 2.6 : 2.0;
  spawnQueue = buildWave(wave);
  spawnTimer = 0.5;
  mouse.clicked = false;
}

function buildWave(n) {
  const q = [];
  const count = Math.min(4 + n * 2, 26);
  for (let i = 0; i < count; i++) {
    let pool = ['crawler'];
    if (n >= 2) pool.push('hopper', 'hopper');
    if (n >= 3) pool.push('moth', 'moth');
    if (n >= 4) pool.push('crawler', 'moth', 'hopper');
    q.push(pool[Math.floor(Math.random() * pool.length)]);
  }
  if (n >= 4 && n % 2 === 0) {
    const brutes = Math.min(1 + Math.floor((n - 4) / 3), 4);
    for (let i = 0; i < brutes; i++) q.push('brute');
  }
  return q;
}

function spawnEnemy(kind) {
  const t = ENEMY_TYPES[kind];
  const side = Math.random() < 0.5 ? -1 : 1;
  let x, y;
  if (t.fly) {
    x = 40 + Math.random() * (VIEW_W - 80);
    y = -20;
  } else {
    x = side < 0 ? -24 : VIEW_W + 8;
    y = GROUND_Y - t.h - 2;
  }
  const hpMul = 1 + (wave - 1) * 0.09;
  const e = {
    kind, ...t, x, y, vx: 0, vy: 0,
    hp: Math.round(t.hp * hpMul), maxHp: Math.round(t.hp * hpMul),
    anim: 0, animT: 0, hopT: 0.4 + Math.random() * 0.5, phase: Math.random() * 6.28,
    dying: 0, hitFlash: 0, onGround: false, face: -side,
  };
  enemies.push(e);
  warnings.push({ x: t.fly ? x : (side < 0 ? 8 : VIEW_W - 24), y: t.fly ? 8 : GROUND_Y - 40, t: 0.9 });
}

// ---------- physics helpers ----------
function moveEntity(e, dt, oneWay = true) {
  e.x += e.vx * dt;
  const prevBottom = e.y + e.h;
  e.vy += GRAVITY * dt;
  if (e.vy > 420) e.vy = 420;
  e.y += e.vy * dt;
  e.onGround = false;
  // ground
  if (e.y + e.h >= GROUND_Y) { e.y = GROUND_Y - e.h; e.vy = 0; e.onGround = true; }
  // one-way platforms
  if (oneWay && e.vy >= 0 && (!e.dropT || e.dropT <= 0)) {
    for (const p of PLATFORMS) {
      if (e.x + e.w > p.x && e.x < p.x + p.w &&
          prevBottom <= p.y + 0.01 && e.y + e.h >= p.y) {
        e.y = p.y - e.h; e.vy = 0; e.onGround = true;
      }
    }
  }
}

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// ---------- effects ----------
function burst(x, y, color, n = 8, spd = 90) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = spd * (0.4 + Math.random() * 0.8);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0.35 + Math.random() * 0.3, color, size: 1 + Math.random() * 2 });
  }
}
function popup(x, y, str) { popups.push({ x, y, str, t: 0.9 }); }

// ---------- shooting ----------
function tryShoot(dt) {
  const w = WEAPONS[player.weapon];
  player.cooldown -= dt;
  const rapid = player.buffRapid > 0, power = player.buffPower > 0;
  const wantFire = (w.auto || rapid) ? mouse.down : mouse.clicked;
  if (!wantFire || player.cooldown > 0 || player.dead) return;
  if (player.ammo <= 0) {
    sfx('empty', 0.4);
    player.weapon = 'pistol'; player.ammo = Infinity;
    popup(player.x + 7, player.y - 8, 'PISTOL');
    return;
  }
  player.cooldown = w.rate * (rapid ? 0.55 : 1);
  if (player.ammo !== Infinity) player.ammo--;
  const px = player.x + player.w / 2, py = player.y + player.h / 2 + 4;
  const ang = Math.atan2(mouse.y - py, mouse.x - px);
  for (let i = 0; i < w.pellets; i++) {
    const a = ang + (Math.random() - 0.5) * w.spread * 2;
    bullets.push({
      x: px + Math.cos(ang) * 13, y: py + Math.sin(ang) * 13 - 1,
      vx: Math.cos(a) * w.spd, vy: Math.sin(a) * w.spd,
      dmg: w.dmg * (power ? 2 : 1), t: 1.1,
      color: power ? '#ff8a5a' : w.color, ray: !!w.ray, power,
      pierce: (w.pierce || 0) + (power ? 1 : 0), w: 4, h: 2,
    });
  }
  player.gunRecoil = 3;
  player.vx -= Math.cos(ang) * (w.kick || 0) * 18;
  shake = Math.max(shake, w.kick ? 1.5 : 0.5);
  sfx(w.snd, 0.35);
  burst(px + Math.cos(ang) * 15, py + Math.sin(ang) * 15 - 1, '#fff3b0', 3, 40);
}

// ---------- update ----------
let demoMode = false;
function demoDrive() {
  // simple bot for testing / attract mode (?demo)
  const p = player;
  if (p.dead) return;
  let near = null, nd = 1e9;
  for (const e of enemies) {
    if (e.dying > 0) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < nd) { nd = d; near = e; }
  }
  keys.KeyA = keys.KeyD = false;
  if (near) {
    mouse.x = near.x + near.w / 2; mouse.y = near.y + near.h / 2;
    mouse.down = true; mouse.clicked = true;
    if (nd < 60) { if (near.x > p.x) keys.KeyA = true; else keys.KeyD = true; }
  } else {
    mouse.down = false;
  }
  for (const k of pickups) {
    if (k.onGround) { if (k.x > p.x + 4) keys.KeyD = true; else if (k.x < p.x - 4) keys.KeyA = true; break; }
  }
}

function update(dt) {
  time += dt;
  if (demoMode) demoDrive();
  if (freezeT > 0) { freezeT -= dt; return; }

  // --- player ---
  const p = player;
  if (!p.dead) {
    const acc = p.onGround ? 1300 : 900;
    let dir = 0;
    if (keys.KeyA || keys.ArrowLeft) dir -= 1;
    if (keys.KeyD || keys.ArrowRight) dir += 1;
    p.vx += dir * acc * dt;
    if (dir === 0) p.vx *= p.onGround ? Math.pow(0.0001, dt) : Math.pow(0.02, dt);
    p.vx = Math.max(-150, Math.min(150, p.vx));

    const jumpKey = keys.Space || keys.KeyW || keys.ArrowUp;
    if (p.onGround) p.coyote = 0.1; else p.coyote -= dt;
    if (jumpKey && !p.jumpHeld && p.coyote > 0) {
      if ((keys.KeyS || keys.ArrowDown) && !isOnRealGround(p)) {
        p.dropT = 0.22; p.y += 2;
      } else {
        p.vy = -330; p.coyote = 0; sfx('jump', 0.35);
      }
    }
    if (!jumpKey && p.vy < -100) p.vy = -100; // jump cut
    p.jumpHeld = jumpKey;
    p.dropT -= dt;

    moveEntity(p, dt);
    p.x = Math.max(-2, Math.min(VIEW_W - p.w + 2, p.x));

    p.facing = mouse.x > p.x + p.w / 2 ? 1 : -1;
    p.animT += dt * (Math.abs(p.vx) > 20 ? 1 : 0);
    if (p.animT > 0.14) { p.animT = 0; p.anim = (p.anim + 1) % 2; }
    p.invuln -= dt;
    p.gunRecoil = Math.max(0, p.gunRecoil - dt * 20);
    p.buffPower = Math.max(0, p.buffPower - dt);
    p.buffRapid = Math.max(0, p.buffRapid - dt);
    tryShoot(dt);
  } else {
    p.deadT += dt;
    moveEntity(p, dt);
    if (p.deadT > 2.2 && state === 'play') state = 'gameover';
  }

  // --- waves ---
  if (waveState === 'banner') {
    waveTimer -= dt;
    if (waveTimer <= 0) waveState = 'spawning';
  } else if (waveState === 'spawning') {
    spawnTimer -= dt;
    if (spawnTimer <= 0 && spawnQueue.length) {
      spawnEnemy(spawnQueue.shift());
      spawnTimer = Math.max(0.45, 1.4 - wave * 0.06);
    }
    if (!spawnQueue.length && enemies.length === 0) {
      waveState = 'clear'; waveTimer = 2.6;
      sfx('select', 0.5);
      score += wave * 50;
      popup(VIEW_W / 2, 90, '+' + wave * 50);
      dropCrate(VIEW_W / 2 - 8 + (Math.random() * 120 - 60));
    }
  } else if (waveState === 'clear') {
    waveTimer -= dt;
    if (waveTimer <= 0) nextWave();
  }

  // --- warnings ---
  for (const w of warnings) w.t -= dt;
  warnings = warnings.filter(w => w.t > 0);

  // --- enemies ---
  for (const e of enemies) {
    e.hitFlash -= dt;
    if (e.dying > 0) {
      e.dying -= dt;
      if (!e.fly) moveEntity(e, dt);
      continue;
    }
    const pcx = p.x + p.w / 2, ecx = e.x + e.w / 2;
    e.face = pcx > ecx ? 1 : -1;

    if (e.kind === 'crawler' || e.kind === 'brute') {
      e.vx += e.face * e.speed * 4 * dt;
      e.vx = Math.max(-e.speed, Math.min(e.speed, e.vx));
      moveEntity(e, dt, false);
    } else if (e.kind === 'hopper') {
      if (e.onGround) {
        e.vx *= 0.8;
        e.hopT -= dt;
        if (e.hopT <= 0) {
          e.hopT = 0.7 + Math.random() * 0.6;
          e.vy = -240 - Math.random() * 60;
          e.vx = e.face * e.speed * (0.7 + Math.random() * 0.5);
          if (Math.abs(ecx - pcx) < 130) sfx('hop', 0.12);
        }
      }
      moveEntity(e, dt, false);
    } else if (e.kind === 'moth') {
      const ty = p.y - 10 + Math.sin(time * 3 + e.phase) * 24;
      const dx = pcx - ecx, dy = ty - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.vx += (dx / d) * 160 * dt; e.vy += (dy / d) * 160 * dt;
      const sp = Math.hypot(e.vx, e.vy);
      if (sp > e.speed) { e.vx *= e.speed / sp; e.vy *= e.speed / sp; }
      e.x += e.vx * dt; e.y += e.vy * dt;
    }

    e.animT += dt;
    if (e.animT > e.animP) { e.animT = 0; e.anim = (e.anim + 1) % 3; }

    // contact damage
    if (!p.dead && p.invuln <= 0 && overlap(p, e)) hurtPlayer(e.dmg, ecx);
  }
  enemies = enemies.filter(e => !(e.dying !== 0 && e.dying <= 0));

  // --- bullets ---
  for (const b of bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.t -= dt;
    if (b.y > GROUND_Y - 1) { b.t = 0; burst(b.x, b.y, '#d8b58a', 3, 40); }
    for (const e of enemies) {
      if (e.dying > 0) continue;
      if (b.x > e.x - 2 && b.x < e.x + e.w + 2 && b.y > e.y - 2 && b.y < e.y + e.h + 2) {
        e.hp -= b.dmg; e.hitFlash = 0.08;
        e.vx += Math.sign(b.vx) * 30;
        burst(b.x, b.y, '#ffffff', 4, 60);
        if (b.pierce > 0) { b.pierce--; b.dmg = Math.max(1, b.dmg - 1); } else b.t = 0;
        if (e.hp <= 0) killEnemy(e);
        break;
      }
    }
  }
  bullets = bullets.filter(b => b.t > 0 && b.x > -10 && b.x < VIEW_W + 10 && b.y > -10);

  // --- pickups ---
  for (const k of pickups) {
    k.t += dt;
    moveEntity(k, dt);
    if (!p.dead && overlap(p, k)) {
      k.taken = true;
      if (k.kind === 'med') {
        p.hp = Math.min(p.maxHp, p.hp + 2);
        sfx('heal', 0.5); popup(k.x + 8, k.y - 6, '+HP');
        burst(k.x + 8, k.y + 8, '#8ee6b0', 8);
      } else if (k.kind === 'power') {
        p.buffPower = 12;
        sfx('coin', 0.5); popup(k.x + 8, k.y - 6, 'POWER UP');
        burst(k.x + 8, k.y + 8, '#ff8a5a', 10);
      } else if (k.kind === 'rapid') {
        p.buffRapid = 12;
        sfx('coin', 0.5); popup(k.x + 8, k.y - 6, 'RAPID FIRE');
        burst(k.x + 8, k.y + 8, '#ffe97a', 10);
      } else {
        const w = WEAPONS[k.kind];
        player.weapon = k.kind; player.ammo = w.ammo;
        sfx('coin', 0.5); popup(k.x + 8, k.y - 6, w.name);
        burst(k.x + 8, k.y + 8, '#ffd678', 8);
      }
    }
    if (k.t > 12 && !k.taken) k.taken = true; // despawn
  }
  pickups = pickups.filter(k => !k.taken);

  // --- particles / popups / combo / shake ---
  for (const pa of particles) {
    pa.x += pa.vx * dt; pa.y += pa.vy * dt; pa.vy += 300 * dt; pa.t -= dt;
    if (pa.y > GROUND_Y + 20) pa.t = 0;
  }
  particles = particles.filter(pa => pa.t > 0);
  for (const po of popups) { po.y -= 22 * dt; po.t -= dt; }
  popups = popups.filter(po => po.t > 0);

  comboT -= dt;
  if (comboT <= 0) combo = 0;

  shake = Math.max(0, shake - dt * 12);
  shakeX = (Math.random() * 2 - 1) * shake;
  shakeY = (Math.random() * 2 - 1) * shake;

  mouse.clicked = false;
}

function isOnRealGround(e) { return e.y + e.h >= GROUND_Y - 0.5; }

function killEnemy(e) {
  e.dying = 0.45;
  e.vx = 0; e.vy = e.fly ? 60 : -80;
  combo++; comboT = 2.0;
  const mult = Math.min(combo, 8);
  const pts = e.score * mult;
  score += pts;
  popup(e.x + e.w / 2, e.y - 4, '+' + pts + (mult > 1 ? ' X' + mult : ''));
  burst(e.x + e.w / 2, e.y + e.h / 2, e.kind === 'brute' ? '#7fa7e8' : '#ffe9b0', e.kind === 'brute' ? 16 : 8);
  if (e.kind === 'brute') {
    sfx('boomB', 0.55); shake = Math.max(shake, 4);
    dropCrate(e.x);
  } else {
    sfx('boomA', 0.3); shake = Math.max(shake, 1);
  }
  const r = Math.random();
  if (r < 0.08) dropMed(e.x);
  else if (wave >= 3 && r < 0.14) dropBuff('power', e.x);
  else if (wave >= 3 && r < 0.20) dropBuff('rapid', e.x);
}

function dropCrate(x) {
  const choices = DROP_WEAPONS.filter(w => w !== player.weapon);
  const kind = choices[Math.floor(Math.random() * choices.length)];
  pickups.push({ kind, x: Math.max(8, Math.min(VIEW_W - 24, x)), y: -18, w: 16, h: 16, vx: 0, vy: 0, t: 0 });
}
function dropMed(x) {
  pickups.push({ kind: 'med', x: Math.max(8, Math.min(VIEW_W - 24, x)), y: -18, w: 16, h: 16, vx: 0, vy: 0, t: 0 });
}
function dropBuff(kind, x) {
  pickups.push({ kind, x: Math.max(8, Math.min(VIEW_W - 24, x)), y: -18, w: 16, h: 16, vx: 0, vy: 0, t: 0 });
}

function hurtPlayer(dmg, fromX) {
  const p = player;
  p.hp -= dmg;
  p.invuln = 1.1;
  p.vx = (p.x + p.w / 2 < fromX ? -1 : 1) * 160;
  p.vy = -160;
  shake = Math.max(shake, 4); freezeT = 0.06;
  burst(p.x + p.w / 2, p.y + p.h / 2, '#ff9c8a', 10);
  if (p.hp <= 0) {
    p.dead = true; p.deadT = 0; p.vy = -220;
    sfx('lose', 0.6);
    if (score > hiscore) { hiscore = score; localStorage.setItem('db_hiscore', hiscore); }
  } else {
    sfx(['hurtA', 'hurtB', 'hurtC'][Math.floor(Math.random() * 3)], 0.5);
  }
}
// ---------- render ----------
function render() {
  ctx.setTransform(SCALE, 0, 0, SCALE, shakeX * SCALE, shakeY * SCALE);

  drawBackground();
  drawLevel(state !== 'title');

  if (state === 'title') { drawTitle(); finishFrame(); return; }

  // pickups
  for (const k of pickups) {
    const bob = k.onGround ? Math.sin(time * 4 + k.x) * 1.5 : 0;
    if (k.kind === 'power' || k.kind === 'rapid') {
      // pulsing glow behind buff items
      ctx.globalAlpha = 0.25 + Math.sin(time * 5 + k.x) * 0.1;
      ctx.fillStyle = k.kind === 'power' ? '#ff8a5a' : '#ffe97a';
      ctx.beginPath();
      ctx.arc(k.x + 8, k.y + 8 + bob, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (k.kind === 'med') {
      tileDraw(IMGS.tiles, TILE, 6, 12, k.x, k.y + bob); // medkit box
    } else if (k.kind === 'power') {
      tileDraw(IMGS.iface, TILE, 4, 3, k.x, k.y + bob); // gold bullet icon
    } else if (k.kind === 'rapid') {
      ctx.drawImage(IMGS.weapons, 8 * 24, 0, 24, 24, k.x - 4, k.y + bob - 4, 24, 24); // magazine
    } else {
      tileDraw(IMGS.tiles, TILE, 2, 12, k.x, k.y + bob); // gold chest
    }
    if (k.onGround) {
      ctx.globalAlpha = 0.5 + Math.sin(time * 6) * 0.3;
      tileDraw(IMGS.iface, TILE, 6, 4, k.x, k.y - 14 + bob); // up arrow
      ctx.globalAlpha = 1;
    }
  }

  // enemies
  for (const e of enemies) drawEnemy(e);

  // player
  drawPlayer();

  // bullets
  for (const b of bullets) {
    ctx.fillStyle = b.color;
    const len = b.power ? 6 : (b.ray ? 5 : 4);
    const th = b.power ? 3 : 2;
    const ang = Math.atan2(b.vy, b.vx);
    ctx.save();
    ctx.translate(b.x, b.y); ctx.rotate(ang);
    ctx.fillRect(-len, -th / 2, len * 2, th);
    if (b.ray || b.power) { ctx.globalAlpha = 0.4; ctx.fillRect(-len - 2, -th / 2 - 1, len * 2 + 4, th + 2); }
    ctx.restore();
  }

  // particles
  for (const pa of particles) {
    ctx.globalAlpha = Math.min(1, pa.t * 3);
    ctx.fillStyle = pa.color;
    ctx.fillRect(pa.x, pa.y, pa.size, pa.size);
  }
  ctx.globalAlpha = 1;

  // spawn warnings
  for (const w of warnings) {
    if (Math.floor(w.t * 8) % 2 === 0) tileDraw(IMGS.iface, TILE, 6, 3, w.x, w.y);
  }

  // popups
  for (const po of popups) {
    ctx.globalAlpha = Math.min(1, po.t * 2);
    drawTextC(po.str, po.x, po.y, 0.5);
    ctx.globalAlpha = 1;
  }

  drawHUD();

  if (state === 'pause') {
    dim(0.55);
    drawTextC('PAUSED', VIEW_W / 2, 110);
    drawTextC('P TO RESUME - M TO MUTE', VIEW_W / 2, 136, 0.5);
  }
  if (state === 'gameover') drawGameover();

  finishFrame();
}

function finishFrame() {
  // crosshair (screen-space, unaffected by shake)
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  if (state === 'play' || state === 'pause') {
    tileDraw(IMGS.weapons, 24, 5, 2, mouse.x - 12, mouse.y - 12);
  } else {
    tileDraw(IMGS.iface, TILE, 5, 4, mouse.x - 4, mouse.y - 4); // hand cursor
  }
}

function dim(a) {
  ctx.fillStyle = `rgba(24,18,38,${a})`;
  ctx.fillRect(-8, -8, VIEW_W + 16, VIEW_H + 16);
}

function drawBackground() {
  const th = theme();
  // sky
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, th.sky[0]);
  g.addColorStop(0.45, th.sky[1]);
  g.addColorStop(0.75, th.sky[2]);
  g.addColorStop(1, th.sky[3]);
  ctx.fillStyle = g;
  ctx.fillRect(-8, -8, VIEW_W + 16, VIEW_H + 16);

  if (th.night) {
    // stars + moon
    for (const s of STARS) {
      ctx.globalAlpha = 0.4 + Math.sin(time * 2 + s.tw) * 0.3;
      ctx.fillStyle = '#e8e4ff';
      ctx.fillRect(s.x, s.y, 1, 1);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#efeadf';
    ctx.beginPath(); ctx.arc(VIEW_W - 106, 58, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = th.sky[0];
    ctx.beginPath(); ctx.arc(VIEW_W - 113, 52, 14, 0, Math.PI * 2); ctx.fill();
  } else {
    // sun (interface orange circle panel, rows 0-2 cols 0-2 = 48px)
    ctx.drawImage(IMGS.iface, 0, 0, 48, 48, VIEW_W - 130, 34, 48, 48);
  }

  // far dunes
  drawDunes(th.dunes[0], 0.75, 46, 190);
  drawDunes(th.dunes[1], 0.55, 30, 214);
}

function drawDunes(color, sc, amp, base) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-8, VIEW_H);
  for (let x = -8; x <= VIEW_W + 8; x += 8) {
    const y = base - Math.abs(Math.sin(x * 0.011 * sc + sc * 9)) * amp - Math.sin(x * 0.03 * sc) * 6;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VIEW_W + 8, VIEW_H);
  ctx.closePath();
  ctx.fill();
}

function drawLevel(withPlatforms = true) {
  const th = theme();
  // decor behind ground top
  for (const d of DECOR) tileDraw(IMGS.tiles, TILE, d.c, d.r, d.x, GROUND_Y - TILE);
  // ground: themed top row + fill row
  for (let x = 0; x < VIEW_W; x += TILE) {
    tileDraw(IMGS.tiles, TILE, th.gTop[0], th.gTop[1], x, GROUND_Y);
    tileDraw(IMGS.tiles, TILE, th.gFill[0], th.gFill[1], x, GROUND_Y + TILE);
  }
  if (!withPlatforms) return;
  // platforms: themed slabs
  for (const p of PLATFORMS) {
    const n = Math.round(p.w / TILE);
    for (let i = 0; i < n; i++) {
      const t = i === 0 ? th.plat[0] : (i === n - 1 ? th.plat[2] : th.plat[1]);
      tileDraw(IMGS.tiles, TILE, t[0], t[1], p.x + i * TILE, p.y);
    }
  }
}

function drawPlayer() {
  const p = player;
  if (p.invuln > 0 && !p.dead && Math.floor(p.invuln * 14) % 2 === 0) return;
  const row = charIdx;
  let frame;
  if (p.dead) frame = 3;
  else if (!p.onGround) frame = 2;
  else if (Math.abs(p.vx) > 20) frame = p.anim === 0 ? 1 : 2;
  else frame = 0;

  const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  if (p.facing < 0 && !p.dead) ctx.scale(-1, 1);
  ctx.drawImage(IMGS.players, frame * 24, row * 24, 24, 24, -12, -12 - 2, 24, 24);
  ctx.restore();

  // gun — anchored at hand height so it doesn't cover the face
  if (!p.dead) {
    const w = WEAPONS[p.weapon];
    const gy = cy + 4;
    const ang = Math.atan2(mouse.y - gy, mouse.x - cx);
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(gy));
    ctx.rotate(ang);
    if (Math.abs(ang) > Math.PI / 2) ctx.scale(1, -1);
    ctx.drawImage(IMGS.weapons, w.tile[0] * 24, w.tile[1] * 24, 24, 24, -4 - p.gunRecoil, -12, 24, 24);
    ctx.restore();
  }
}

function drawEnemy(e) {
  const dying = e.dying > 0;
  const frame = dying ? 3 : e.anim;
  ctx.save();
  if (dying) ctx.globalAlpha = Math.min(1, e.dying * 4);
  if (e.hitFlash > 0) ctx.filter = 'brightness(2.5)';
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  ctx.translate(Math.round(cx), Math.round(cy));
  if (e.face > 0) ctx.scale(-1, 1); // sheet sprites face left
  ctx.drawImage(IMGS.enemies, frame * 24, e.row * 24, 24, 24, -12, Math.round(e.h / 2) - 24, 24, 24);
  ctx.restore();
  ctx.filter = 'none';

  // hp bar for damaged brutes
  if (!dying && e.kind === 'brute' && e.hp < e.maxHp) {
    ctx.fillStyle = '#2a2135';
    ctx.fillRect(e.x - 2, e.y - 7, e.w + 4, 3);
    ctx.fillStyle = '#e8734d';
    ctx.fillRect(e.x - 1, e.y - 6, (e.w + 2) * (e.hp / e.maxHp), 1.5);
  }
}

function drawHUD() {
  // HP bar
  const p = player;
  ctx.fillStyle = 'rgba(34,26,50,0.75)';
  ctx.fillRect(6, 6, 8 + p.maxHp * 11, 12);
  for (let i = 0; i < p.maxHp; i++) {
    ctx.fillStyle = i < p.hp ? (p.hp <= 2 ? '#e85d4d' : '#e8894d') : '#463a5c';
    ctx.fillRect(10 + i * 11, 9, 9, 6);
  }
  // weapon + ammo
  const w = WEAPONS[p.weapon];
  ctx.fillStyle = 'rgba(34,26,50,0.75)';
  ctx.fillRect(6, 21, 86, 15);
  ctx.drawImage(IMGS.weapons, w.tile[0] * 24, w.tile[1] * 24, 24, 24, 6, 17, 24, 24);
  tileDraw(IMGS.iface, TILE, 4, 3, 30, 21);
  drawText(p.ammo === Infinity ? '--' : String(p.ammo), 44, 21, 0.75);

  // active buff timers
  let by = 40;
  const buffRow = (icon, frac, color) => {
    ctx.fillStyle = 'rgba(34,26,50,0.75)';
    ctx.fillRect(6, by, 52, 12);
    icon();
    ctx.fillStyle = '#463a5c';
    ctx.fillRect(22, by + 4, 32, 4);
    ctx.fillStyle = color;
    ctx.fillRect(22, by + 4, 32 * frac, 4);
    by += 15;
  };
  if (p.buffPower > 0) buffRow(
    () => tileDraw(IMGS.iface, TILE, 4, 3, 5, by - 2),
    p.buffPower / 12, '#ff8a5a');
  if (p.buffRapid > 0) buffRow(
    () => ctx.drawImage(IMGS.weapons, 8 * 24, 0, 24, 24, 1, by - 6, 24, 24),
    p.buffRapid / 12, '#ffe97a');

  // score
  drawText('SCORE ' + score, VIEW_W - 6 - textW('SCORE ' + score, 0.75), 6, 0.75);
  drawText('HI ' + hiscore, VIEW_W - 6 - textW('HI ' + hiscore, 0.5), 20, 0.5);

  // wave
  drawTextC('WAVE ' + wave, VIEW_W / 2, 6, 0.75);
  if (waveState === 'spawning' || waveState === 'banner') {
    const left = spawnQueue.length + enemies.filter(e => e.dying <= 0).length;
    if (waveState === 'spawning') drawTextC(String(left), VIEW_W / 2, 20, 0.5);
  }

  // combo
  if (combo > 1) {
    const sc = 0.75 + Math.min(combo, 8) * 0.05;
    drawTextC('X' + Math.min(combo, 8), VIEW_W / 2, 34, sc * (comboT > 1.8 ? 1.2 : 1));
  }

  // wave banner
  if (waveState === 'banner' && state === 'play') {
    const a = Math.min(1, waveTimer, 2 - waveTimer);
    ctx.globalAlpha = Math.max(0, a);
    drawTextC('WAVE ' + wave, VIEW_W / 2, 100, 1.5);
    if (wave === 1) drawTextC('WASD MOVE - MOUSE AIM - CLICK SHOOT', VIEW_W / 2, 132, 0.5);
    else if (stageChanged) drawTextC('STAGE ' + (stageIdx + 1), VIEW_W / 2, 132, 0.75);
    ctx.globalAlpha = 1;
  }
  if (waveState === 'clear' && state === 'play') {
    drawTextC('WAVE CLEAR', VIEW_W / 2, 100, 1);
  }
}

function drawTitle() {
  dim(0.35);
  drawTextC('DESERT', VIEW_W / 2, 52, 2);
  drawTextC('BLASTER', VIEW_W / 2, 86, 2);

  // character select
  drawTextC('CHOOSE YOUR FIGHTER', VIEW_W / 2, 136, 0.5);
  for (let i = 0; i < 4; i++) {
    const pt = PORTRAIT(i), x = pt.x, y = pt.y;
    if (i === charIdx) {
      ctx.fillStyle = 'rgba(255,220,140,0.25)';
      ctx.fillRect(x - 6, y - 6, 36, 36);
      ctx.strokeStyle = '#ffd678'; ctx.lineWidth = 1;
      ctx.strokeRect(x - 5.5, y - 5.5, 35, 35);
    }
    ctx.drawImage(IMGS.players, 0, i * 24, 24, 24, x, y, 24, 24);
  }
  drawTextC(CHAR_NAMES[charIdx], VIEW_W / 2, 194, 0.5);
  drawTextC('CLICK OR A D TO SELECT', VIEW_W / 2, 210, 0.5);
  if (Math.floor(time * 2) % 2 === 0) drawTextC('CLICK TO START', VIEW_W / 2, 236, 0.75);
  drawTextC('HI ' + hiscore, VIEW_W / 2, 12, 0.5);
}

function drawGameover() {
  dim(0.6);
  tileDraw(IMGS.iface, TILE, 1, 3, VIEW_W / 2 - 8, 64);
  drawTextC('GAME OVER', VIEW_W / 2, 88, 1.5);
  drawTextC('WAVE ' + wave + ' - SCORE ' + score, VIEW_W / 2, 124, 0.75);
  if (score >= hiscore && score > 0) drawTextC('NEW BEST', VIEW_W / 2, 144, 0.75);
  else drawTextC('BEST ' + hiscore, VIEW_W / 2, 144, 0.5);
  if (Math.floor(time * 2) % 2 === 0) drawTextC('CLICK TO RETRY', VIEW_W / 2, 180, 0.75);
}

// ---------- title/gameover input ----------
const PORTRAIT = i => ({ x: VIEW_W / 2 - 88 + i * 48, y: 152 });
canvas.addEventListener('mousedown', e => {
  if (state === 'title') {
    const r = canvas.getBoundingClientRect();
    const mx = (e.clientX - r.left) / r.width * VIEW_W;
    const my = (e.clientY - r.top) / r.height * VIEW_H;
    for (let i = 0; i < 4; i++) {
      const pt = PORTRAIT(i);
      if (mx >= pt.x - 6 && mx <= pt.x + 30 && my >= pt.y - 6 && my <= pt.y + 30) {
        charIdx = i;
        localStorage.setItem('db_char', charIdx);
        sfx('coin', 0.3);
        return;
      }
    }
    sfx('select', 0.5); startGame();
  } else if (state === 'gameover') { sfx('select', 0.5); state = 'title'; }
});
addEventListener('keydown', e => {
  if (state !== 'title') return;
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') { charIdx = (charIdx + 3) % 4; sfx('coin', 0.3); }
  if (e.code === 'KeyD' || e.code === 'ArrowRight') { charIdx = (charIdx + 1) % 4; sfx('coin', 0.3); }
  localStorage.setItem('db_char', charIdx);
});

// ---------- main loop ----------
let last = 0;
function frame(t) {
  const dt = Math.min(0.033, (t - last) / 1000 || 0.016);
  last = t;
  if (state === 'play' || state === 'gameover') update(dt);
  if (state === 'title' || state === 'pause') { time += dt; mouse.clicked = false; }
  render();
  requestAnimationFrame(frame);
}

loadAll(() => {
  if (location.search.includes('demo')) { muted = true; demoMode = true; startGame(); }
  else if (location.search.includes('autostart')) { muted = true; startGame(); }
  const sim = new URLSearchParams(location.search).get('sim');
  if (sim) for (let i = 0; i < +sim; i++) update(1 / 60);
  requestAnimationFrame(frame);
});
