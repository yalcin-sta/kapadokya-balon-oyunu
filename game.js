// Kapadokya Balon Avcısı - Ana oyun motoru (Canvas 2D, 60 FPS)
(() => {
'use strict';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// ---------- UI refs ----------
const startScreen = document.getElementById('startScreen');
const howToScreen = document.getElementById('howToScreen');
const overScreen = document.getElementById('overScreen');
const hud = document.getElementById('hud');
const playBtn = document.getElementById('playBtn');
const howToBtn = document.getElementById('howToBtn');
const backBtn = document.getElementById('backBtn');
const retryBtn = document.getElementById('retryBtn');
const shareBtn = document.getElementById('shareBtn');
const muteBtn = document.getElementById('muteBtn');
const scoreVal = document.getElementById('scoreVal');
const comboVal = document.getElementById('comboVal');
const fuelFill = document.getElementById('fuelFill');
const lifeFill = document.getElementById('lifeFill');
const finalScore = document.getElementById('finalScore');
const startHigh = document.getElementById('startHigh');
const overHigh = document.getElementById('overHigh');
const shieldIcon = document.getElementById('shieldIcon');
const toastEl = document.getElementById('toast');

const HIGH_KEY = 'kapadokya_balon_highscore';
function getHigh() { return parseInt(localStorage.getItem(HIGH_KEY) || '0', 10); }
function setHigh(v) { localStorage.setItem(HIGH_KEY, String(v)); }
startHigh.textContent = 'En Yüksek Skor: ' + getHigh();

let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.style.opacity = '0'; }, 900);
}

// ---------- Game State ----------
const STATE = { MENU: 'menu', PLAYING: 'playing', OVER: 'over' };
let state = STATE.MENU;

const player = {
  x: 0, y: 0, vy: 0, w: 70, h: 90,
  fuel: 100, life: 3, maxLife: 3,
  burning: false, shield: false,
  flameFrame: 0, tilt: 0
};

let score = 0;
let combo = 0;
let comboTimer = 0;
let distance = 0;
let obstacles = [];
let collectibles = [];
let birds = [];
let particles = [];
let bgBalloons = [];
let spawnTimer = 0;
let birdTimer = 0;
let lastTime = 0;
let gameSpeed = 1;

const GRAVITY = 820;      // px/s^2 glide fall
const LIFT = -1500;       // px/s^2 while burning
const MAX_VY = 560;
const FUEL_BURN_RATE = 18; // per second while burning
const FUEL_REGEN_IDLE = 4; // slow passive regen

function resetGame() {
  player.x = W * 0.3;
  player.y = H * 0.45;
  player.vy = 0;
  player.fuel = 100;
  player.life = player.maxLife;
  player.shield = false;
  score = 0; combo = 0; comboTimer = 0; distance = 0;
  obstacles = []; collectibles = []; birds = []; particles = [];
  spawnTimer = 0; birdTimer = 0; gameSpeed = 1;
  shieldIcon.style.display = 'none';
}

// ---------- Parallax world: Erciyes + Uçhisar silhouette ----------
function initBgBalloons() {
  bgBalloons = [];
  for (let i = 0; i < 6; i++) {
    bgBalloons.push({
      x: Math.random() * 1, y: 0.1 + Math.random() * 0.5,
      scale: 0.15 + Math.random() * 0.25,
      speed: 4 + Math.random() * 8,
      hue: Math.floor(Math.random() * 360)
    });
  }
}
initBgBalloons();

// ---------- Day/Night cycle ----------
// Phase progresses with score. 0..1..2..3 => sunrise, noon, sunset, night, loops
const PHASES = [
  { top: [255, 183, 178], bot: [255, 94, 77], sunY: 0.78, name: 'Gün Doğumu' },
  { top: [135, 206, 250], bot: [224, 246, 255], sunY: 0.15, name: 'Öğle' },
  { top: [255, 140, 66], bot: [120, 40, 90], sunY: 0.6, name: 'Gün Batımı' },
  { top: [10, 10, 40], bot: [40, 20, 70], sunY: -0.3, name: 'Yıldızlı Gece' }
];
let stars = [];
for (let i = 0; i < 80; i++) stars.push({ x: Math.random(), y: Math.random() * 0.6, tw: Math.random() * Math.PI * 2 });

function lerp(a, b, t) { return a + (b - a) * t; }
function lerpColor(c1, c2, t) {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}
function getPhase() {
  const cycleScore = 600; // score needed per full phase
  const total = (score / cycleScore) % PHASES.length;
  const idx = Math.floor(total);
  const t = total - idx;
  const next = (idx + 1) % PHASES.length;
  return { idx, t, cur: PHASES[idx], next: PHASES[next] };
}

function drawSky() {
  const { t, cur, next } = getPhase();
  const top = lerpColor(cur.top, next.top, t);
  const bot = lerpColor(cur.bot, next.bot, t);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgb(${top[0]|0},${top[1]|0},${top[2]|0})`);
  g.addColorStop(1, `rgb(${bot[0]|0},${bot[1]|0},${bot[2]|0})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // stars fade in during night phase (idx 3)
  const nightAmount = cur === PHASES[3] ? (1 - t) : (next === PHASES[3] ? t : 0);
  if (nightAmount > 0.05) {
    ctx.save();
    ctx.globalAlpha = nightAmount;
    for (const s of stars) {
      const tw = 0.5 + 0.5 * Math.sin(s.tw + performance.now() / 600);
      ctx.fillStyle = `rgba(255,255,255,${0.4 + 0.6 * tw})`;
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, 1.4, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  // sun/moon
  const sunY = lerp(cur.sunY, next.sunY, t) * H;
  const sunColor = nightAmount > 0.5 ? 'rgba(230,230,255,0.85)' : 'rgba(255,230,160,0.9)';
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = sunColor;
  ctx.beginPath();
  ctx.arc(W * 0.78, sunY, 34, 0, 7);
  ctx.fill();
  ctx.restore();
}

function drawMountainsSilhouette() {
  // Erciyes Dağı - far left, big triangle
  ctx.fillStyle = 'rgba(60,45,80,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, H * 0.62);
  ctx.lineTo(W * 0.18, H * 0.38);
  ctx.lineTo(W * 0.3, H * 0.62);
  ctx.closePath(); ctx.fill();
  // snow cap
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(W * 0.15, H * 0.44);
  ctx.lineTo(W * 0.18, H * 0.38);
  ctx.lineTo(W * 0.21, H * 0.44);
  ctx.closePath(); ctx.fill();

  // Uçhisar Kalesi silhouette - rock citadel on right
  ctx.fillStyle = 'rgba(50,40,65,0.6)';
  ctx.beginPath();
  ctx.moveTo(W * 0.65, H * 0.62);
  ctx.lineTo(W * 0.68, H * 0.34);
  ctx.lineTo(W * 0.74, H * 0.3);
  ctx.lineTo(W * 0.78, H * 0.4);
  ctx.lineTo(W * 0.82, H * 0.62);
  ctx.closePath(); ctx.fill();
  // little windows
  ctx.fillStyle = 'rgba(255,220,150,0.35)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(W * (0.69 + i * 0.022), H * (0.45 + (i % 2) * 0.05), 3, 4);
  }
}

function drawBgBalloons(dt) {
  ctx.save();
  for (const b of bgBalloons) {
    b.x += (b.speed * dt) / W;
    if (b.x > 1.1) b.x = -0.1;
    const bx = b.x * W, by = b.y * H;
    const s = b.scale * 60;
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = `hsl(${b.hue},70%,60%)`;
    ctx.beginPath();
    ctx.ellipse(bx, by, s * 0.6, s * 0.8, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(60,45,40,0.5)';
    ctx.fillRect(bx - s * 0.12, by + s * 0.75, s * 0.24, s * 0.22);
  }
  ctx.restore();
}

function drawFairyChimneys() {
  // foreground rock formations - Göreme vadisi, bottom
  ctx.fillStyle = '#c98b5e';
  const baseY = H * 0.94;
  const chimneys = [
    { x: 0.03, w: 0.1, h: 0.18 }, { x: 0.15, w: 0.07, h: 0.26 },
    { x: 0.85, w: 0.09, h: 0.2 }, { x: 0.94, w: 0.08, h: 0.3 }
  ];
  for (const c of chimneys) {
    const cx = c.x * W, cw = c.w * W, ch = c.h * H;
    ctx.fillStyle = '#c98b5e';
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.lineTo(cx + cw * 0.15, baseY - ch);
    ctx.lineTo(cx + cw * 0.85, baseY - ch * 0.95);
    ctx.lineTo(cx + cw, baseY);
    ctx.closePath(); ctx.fill();
    // cap
    ctx.fillStyle = '#8c5a3c';
    ctx.beginPath();
    ctx.ellipse(cx + cw * 0.5, baseY - ch, cw * 0.55, ch * 0.06, 0, 0, 7);
    ctx.fill();
    // texture lines
    ctx.strokeStyle = 'rgba(90,55,35,0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + cw * 0.2, baseY - ch * (0.2 + i * 0.25));
      ctx.lineTo(cx + cw * 0.8, baseY - ch * (0.25 + i * 0.25));
      ctx.stroke();
    }
  }
  // ground strip
  ctx.fillStyle = '#b97b4f';
  ctx.fillRect(0, H * 0.97, W, H * 0.03);
}

// ---------- Balloon sprite ----------
function drawPlayer(dt) {
  const { x, y, w, h } = player;
  player.flameFrame += dt * 10;
  const tiltTarget = player.burning ? -0.05 : 0.08;
  player.tilt = lerp(player.tilt, tiltTarget, 0.1);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(player.tilt);

  // shield glow
  if (player.shield) {
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.2 * Math.sin(performance.now() / 150);
    ctx.strokeStyle = '#4cc9f0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.1, w * 0.9, h * 0.75, 0, 0, 7);
    ctx.stroke();
    ctx.restore();
  }

  // balloon envelope - Turkish flag inspired colors with bands
  const grd = ctx.createLinearGradient(-w / 2, -h, w / 2, h * 0.1);
  grd.addColorStop(0, '#e63946');
  grd.addColorStop(0.5, '#f4a261');
  grd.addColorStop(1, '#2a9d8f');
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.95);
  ctx.bezierCurveTo(w * 0.62, -h * 0.9, w * 0.52, -h * 0.05, 0, h * 0.05);
  ctx.bezierCurveTo(-w * 0.52, -h * 0.05, -w * 0.62, -h * 0.9, 0, -h * 0.95);
  ctx.fill();

  // vertical stripes
  for (let i = -2; i <= 2; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.12)';
    ctx.lineWidth = w * 0.07;
    ctx.beginPath();
    ctx.moveTo(i * w * 0.09, -h * 0.9);
    ctx.quadraticCurveTo(i * w * 0.15, -h * 0.4, i * w * 0.05, h * 0.02);
    ctx.stroke();
  }

  // star emblem
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(0, -h * 0.5, w * 0.1, 0, 7);
  ctx.fill();

  // basket
  ctx.fillStyle = '#7a4a2b';
  ctx.fillRect(-w * 0.26, h * 0.05, w * 0.52, h * 0.22);
  ctx.strokeStyle = '#5a3419';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w * 0.26, h * 0.05, w * 0.52, h * 0.22);

  // ropes
  ctx.strokeStyle = '#5a3419';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, h * 0.03); ctx.lineTo(-w * 0.18, -h * 0.05);
  ctx.moveTo(w * 0.3, h * 0.03); ctx.lineTo(w * 0.18, -h * 0.05);
  ctx.stroke();

  // flame when burning
  if (player.burning) {
    const flick = 1 + Math.sin(player.flameFrame) * 0.15;
    ctx.save();
    ctx.translate(0, h * 0.06);
    const fg = ctx.createLinearGradient(0, 0, 0, h * 0.3 * flick);
    fg.addColorStop(0, 'rgba(255,255,200,0.95)');
    fg.addColorStop(0.5, 'rgba(255,170,50,0.9)');
    fg.addColorStop(1, 'rgba(230,57,70,0.1)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-w * 0.12, 0);
    ctx.quadraticCurveTo(0, h * 0.35 * flick, w * 0.12, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

// ---------- Particles (smoke / sparks) ----------
function spawnSmoke() {
  particles.push({
    type: 'smoke', x: player.x + (Math.random() - 0.5) * 20, y: player.y + player.h * 0.15,
    vx: (Math.random() - 0.5) * 20, vy: 30 + Math.random() * 20,
    life: 1, maxLife: 0.7 + Math.random() * 0.4, size: 6 + Math.random() * 6
  });
}
function spawnSpark() {
  particles.push({
    type: 'spark', x: player.x + (Math.random() - 0.5) * 10, y: player.y + player.h * 0.1,
    vx: (Math.random() - 0.5) * 60, vy: 40 + Math.random() * 60,
    life: 1, maxLife: 0.3 + Math.random() * 0.3, size: 2 + Math.random() * 2
  });
}
function spawnBurst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 60 + Math.random() * 120;
    particles.push({
      type: 'burst', x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
      life: 1, maxLife: 0.4 + Math.random() * 0.3, size: 3 + Math.random() * 3, color
    });
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.type === 'smoke') p.vy -= 10 * dt;
    p.life -= dt / p.maxLife;
    if (p.life <= 0) particles.splice(i, 1);
  }
}
function drawParticles() {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    if (p.type === 'smoke') {
      ctx.fillStyle = 'rgba(200,200,200,0.5)';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.3 - p.life * 0.3), 0, 7); ctx.fill();
    } else if (p.type === 'spark') {
      ctx.fillStyle = 'rgba(255,180,60,0.9)';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = p.color || '#ffd166';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
}

// ---------- Obstacles: Peri bacası columns ----------
function spawnObstacle() {
  const gapH = Math.max(H * 0.28, H * 0.42 - score * 0.04);
  const gapY = H * 0.15 + Math.random() * (H * 0.55);
  const w = 70 + Math.random() * 20;
  obstacles.push({
    x: W + w, w,
    topH: gapY, botY: gapY + gapH, botH: H - (gapY + gapH),
    passed: false, type: 'chimney'
  });
}

function drawChimney(o) {
  ctx.fillStyle = '#b5693f';
  // top piece
  ctx.beginPath();
  ctx.moveTo(o.x, 0);
  ctx.lineTo(o.x + o.w, 0);
  ctx.lineTo(o.x + o.w * 0.85, o.topH);
  ctx.lineTo(o.x + o.w * 0.15, o.topH);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8c5230';
  ctx.beginPath();
  ctx.ellipse(o.x + o.w / 2, o.topH, o.w * 0.45, 10, 0, 0, 7);
  ctx.fill();

  // bottom piece
  ctx.fillStyle = '#b5693f';
  ctx.beginPath();
  ctx.moveTo(o.x + o.w * 0.15, o.botY);
  ctx.lineTo(o.x + o.w * 0.85, o.botY);
  ctx.lineTo(o.x + o.w, H);
  ctx.lineTo(o.x, H);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8c5230';
  ctx.beginPath();
  ctx.ellipse(o.x + o.w / 2, o.botY, o.w * 0.45, 10, 0, 0, 7);
  ctx.fill();

  // texture
  ctx.strokeStyle = 'rgba(80,45,25,0.3)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(o.x + o.w * 0.2, i * (o.topH / 3) + 10);
    ctx.lineTo(o.x + o.w * 0.75, i * (o.topH / 3) + 20);
    ctx.stroke();
  }
}

// ---------- Birds ----------
function spawnBirdFlock() {
  const count = 3 + Math.floor(Math.random() * 3);
  const baseY = H * 0.2 + Math.random() * H * 0.5;
  for (let i = 0; i < count; i++) {
    birds.push({
      x: W + 40 + i * 28, y: baseY + Math.sin(i) * 20,
      vx: -(140 + Math.random() * 60), phase: Math.random() * 10
    });
  }
}
function drawBird(b) {
  const flap = Math.sin(performance.now() / 100 + b.phase) * 8;
  ctx.strokeStyle = '#2b2b2b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(b.x - 10, b.y + flap);
  ctx.quadraticCurveTo(b.x, b.y - 6, b.x + 10, b.y + flap);
  ctx.stroke();
}

// ---------- Collectibles ----------
function spawnCollectible(x, y) {
  const r = Math.random();
  let type = 'pottery';
  if (r > 0.92) type = 'fuel';
  else if (r > 0.8) type = 'shield';
  collectibles.push({ x, y, type, r: 16, t: Math.random() * 10 });
}
function drawCollectible(c) {
  const bob = Math.sin(performance.now() / 300 + c.t) * 4;
  ctx.save();
  ctx.translate(c.x, c.y + bob);
  if (c.type === 'pottery') {
    ctx.fillStyle = '#d4a24c';
    ctx.beginPath();
    ctx.moveTo(-10, -12); ctx.quadraticCurveTo(-14, 6, 0, 14);
    ctx.quadraticCurveTo(14, 6, 10, -12);
    ctx.quadraticCurveTo(0, -18, -10, -12);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8c5a1f'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-9, -4); ctx.lineTo(9, -4); ctx.stroke();
  } else if (c.type === 'shield') {
    ctx.fillStyle = '#1d3557';
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill();
    ctx.fillStyle = '#4cc9f0';
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = '#e76f51';
    ctx.fillRect(-7, -14, 14, 26);
    ctx.fillStyle = '#f4a261';
    ctx.fillRect(-9, -16, 18, 6);
    ctx.fillStyle = '#fff';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⛽', 0, 2);
  }
  ctx.restore();
}

// ---------- Wind gusts ----------
let wind = { active: false, dir: 1, timer: 0, strength: 0 };
function updateWind(dt) {
  wind.timer -= dt;
  if (wind.timer <= 0) {
    wind.active = Math.random() < 0.3;
    wind.dir = Math.random() < 0.5 ? -1 : 1;
    wind.strength = 40 + Math.random() * 60;
    wind.timer = 3 + Math.random() * 4;
  }
}
function drawWind() {
  if (!wind.active) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  const t = performance.now() / 200;
  for (let i = 0; i < 5; i++) {
    const y = (i / 5) * H + (t * 40 * wind.dir) % H;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, y + Math.sin(x / 40 + t) * 6);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- Input ----------
function tryUnlockAudio() { SoundEngine.unlock(); }
canvas.addEventListener('touchstart', onDown, { passive: false });
canvas.addEventListener('touchend', onUp, { passive: false });
canvas.addEventListener('mousedown', onDown);
canvas.addEventListener('mouseup', onUp);
canvas.addEventListener('mouseleave', onUp);
function onDown(e) { e.preventDefault(); tryUnlockAudio(); if (state === STATE.PLAYING) player.burning = true; }
function onUp(e) { e.preventDefault(); player.burning = false; }

// ---------- Collision helpers ----------
function circleRectHit(cx, cy, cr, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx, dy = cy - ny;
  return (dx * dx + dy * dy) < cr * cr;
}

function hitShield() {
  if (player.shield) {
    player.shield = false;
    shieldIcon.style.display = 'none';
    spawnBurst(player.x, player.y, '#4cc9f0', 14);
    SoundEngine.shieldSound();
    SoundEngine.vibrate(40);
    toast('KALKAN KIRILDI!');
    return true;
  }
  return false;
}

function takeDamage() {
  if (hitShield()) return;
  player.life--;
  combo = 0;
  SoundEngine.collisionSound();
  SoundEngine.vibrate([0, 60, 40, 60]);
  spawnBurst(player.x, player.y, '#e63946', 18);
  if (player.life <= 0) endGame();
}

// ---------- Main update ----------
function update(dt) {
  dt = Math.min(dt, 1 / 30);
  gameSpeed = 1 + Math.min(score / 1000, 1.2);
  distance += 160 * gameSpeed * dt;
  score = Math.floor(distance / 10);
  scoreVal.textContent = score;

  // player physics
  if (player.burning && player.fuel > 0) {
    player.vy += LIFT * dt;
    player.fuel -= FUEL_BURN_RATE * dt;
    if (Math.random() < 0.6) spawnSmoke();
    if (Math.random() < 0.5) spawnSpark();
  } else {
    player.vy += GRAVITY * dt;
    player.fuel = Math.min(100, player.fuel + FUEL_REGEN_IDLE * dt);
  }
  player.vy = Math.max(-MAX_VY, Math.min(MAX_VY, player.vy));
  player.y += player.vy * dt;

  if (player.y < player.h * 0.6) { player.y = player.h * 0.6; player.vy = 0; }
  if (player.y > H - player.h * 0.3) { player.y = H - player.h * 0.3; takeDamage(); player.y -= 20; }

  fuelFill.style.width = Math.max(0, player.fuel) + '%';
  lifeFill.style.width = (player.life / player.maxLife * 100) + '%';

  if (player.fuel <= 0 && player.life > 0) {
    // soft penalty: slow drain forces descent, fine as-is
  }

  updateWind(dt);
  if (wind.active) player.y += wind.dir * wind.strength * 0.3 * dt;

  // combo decay
  if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) combo = 0; }
  comboVal.textContent = combo > 1 ? ('x' + combo + ' KOMBO!') : '';

  // spawn obstacles
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnObstacle();
    if (Math.random() < 0.7) {
      const last = obstacles[obstacles.length - 1];
      spawnCollectible(last.x + last.w / 2, last.topH + (last.botY - last.topH) / 2);
    }
    spawnTimer = Math.max(1.1, 2.0 - score / 800);
  }
  birdTimer -= dt;
  if (birdTimer <= 0) { spawnBirdFlock(); birdTimer = 4 + Math.random() * 4; }

  const speedPx = 160 * gameSpeed;
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.x -= speedPx * dt;
    if (!o.passed && o.x + o.w < player.x) {
      o.passed = true;
      combo++; comboTimer = 2.5;
      score += 5;
    }
    const px = player.x, py = player.y, pr = player.w * 0.32;
    if (circleRectHit(px, py, pr, o.x, 0, o.w, o.topH) ||
        circleRectHit(px, py, pr, o.x, o.botY, o.w, o.botH)) {
      takeDamage();
      o.passed = true;
    }
    if (o.x + o.w < -10) obstacles.splice(i, 1);
  }

  for (let i = birds.length - 1; i >= 0; i--) {
    const b = birds[i];
    b.x += b.vx * gameSpeed * dt;
    const dx = b.x - player.x, dy = b.y - player.y;
    if (dx * dx + dy * dy < (player.w * 0.35 + 10) * (player.w * 0.35 + 10)) {
      takeDamage();
      birds.splice(i, 1); continue;
    }
    if (b.x < -40) birds.splice(i, 1);
  }

  for (let i = collectibles.length - 1; i >= 0; i--) {
    const c = collectibles[i];
    c.x -= speedPx * dt;
    const dx = c.x - player.x, dy = c.y - player.y;
    if (dx * dx + dy * dy < (c.r + player.w * 0.3) * (c.r + player.w * 0.3)) {
      if (c.type === 'pottery') { score += 10; combo++; comboTimer = 2.5; SoundEngine.coinChime(); spawnBurst(c.x, c.y, '#ffd166', 10); }
      else if (c.type === 'shield') { player.shield = true; shieldIcon.style.display = 'block'; SoundEngine.shieldSound(); toast('NAZAR BONCUĞU AKTİF!'); }
      else { player.fuel = 100; SoundEngine.coinChime(); toast('YAKIT DOLDU!'); spawnBurst(c.x, c.y, '#90be6d', 10); }
      collectibles.splice(i, 1); continue;
    }
    if (c.x < -30) collectibles.splice(i, 1);
  }

  updateParticles(dt);
}

// ---------- Render ----------
function render(dt) {
  drawSky();
  drawMountainsSilhouette();
  drawBgBalloons(dt);
  drawWind();
  for (const o of obstacles) drawChimney(o);
  for (const c of collectibles) drawCollectible(c);
  for (const b of birds) drawBird(b);
  drawFairyChimneys();
  drawParticles();
  drawPlayer(dt);
}

// ---------- Loop ----------
function loop(ts) {
  if (!lastTime) lastTime = ts;
  const dt = (ts - lastTime) / 1000;
  lastTime = ts;

  if (state === STATE.PLAYING) {
    update(dt);
  } else {
    drawBgBalloons(dt);
  }
  render(dt);
  requestAnimationFrame(loop);
}

// ---------- Screen management ----------
function showScreen(name) {
  startScreen.classList.add('hidden');
  howToScreen.classList.add('hidden');
  overScreen.classList.add('hidden');
  hud.classList.add('hidden');
  if (name === 'start') startScreen.classList.remove('hidden');
  if (name === 'howto') howToScreen.classList.remove('hidden');
  if (name === 'over') overScreen.classList.remove('hidden');
  if (name === 'hud') hud.classList.remove('hidden');
}

function startGame() {
  resetGame();
  state = STATE.PLAYING;
  showScreen('hud');
  SoundEngine.unlock();
  if (!SoundEngine.isMuted()) SoundEngine.startMusic();
}

let lastBurnSoundT = 0;
function endGame() {
  state = STATE.OVER;
  player.burning = false;
  SoundEngine.stopMusic();
  SoundEngine.gameOverSound();
  const high = getHigh();
  if (score > high) setHigh(score);
  finalScore.textContent = score;
  overHigh.textContent = 'En Yüksek Skor: ' + getHigh();
  showScreen('over');
}

playBtn.addEventListener('click', startGame);
retryBtn.addEventListener('click', startGame);
howToBtn.addEventListener('click', () => showScreen('howto'));
backBtn.addEventListener('click', () => showScreen('start'));
muteBtn.addEventListener('click', () => {
  const m = !SoundEngine.isMuted();
  SoundEngine.setMuted(m);
  muteBtn.textContent = m ? '🔇' : '🔊';
  if (!m && state === STATE.PLAYING) SoundEngine.startMusic();
});
shareBtn.addEventListener('click', async () => {
  const text = `Kapadokya Balon Avcısı'nda ${score} puan topladım! 🎈 Göreme vadisinde balon uçurmaya ne dersin? Yalçın Tanrıverdi · @tanriverdi_yalcin`;
  if (navigator.share) {
    try { await navigator.share({ text, title: 'Kapadokya Balon Avcısı' }); } catch (e) {}
  } else {
    try { await navigator.clipboard.writeText(text); toast('Skor panoya kopyalandı!'); } catch (e) { toast(text); }
  }
});

// periodic burner whoosh sound while held
setInterval(() => {
  if (state === STATE.PLAYING && player.burning && player.fuel > 0) SoundEngine.burnerWhoosh();
}, 420);

// play short vibration tick when burning starts
canvas.addEventListener('touchstart', () => { if (state === STATE.PLAYING) SoundEngine.vibrate(15); });

showScreen('start');
requestAnimationFrame(loop);
})();
