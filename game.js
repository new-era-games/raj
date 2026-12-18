/* رَجْع — core engine (part 1 of 2) */
var R = (function () {
'use strict';

var cv = document.getElementById('game');
var ctx = cv.getContext('2d', { alpha: false });
var W = 360, H = 640, DPR = 1, bg = null;
var BUILD = '1.7';

var CFG = {
  chargeTime: 0.55,     // seconds to full charge
  minPower: 0.24,
  bulletSpeed: 1000,
  baseImpulse: 170,     // px/s kick on the lightest tap
  extraImpulse: 700,    // extra at full charge
  drag: 3.0,
  wallBounce: 0.6,
  fireCd: 0.09,
  comboWindow: 3.0,
  maxHearts: 3
};

var G = {
  state: 'home',        // home | play | pause | over | win
  score: 0, best: 0,
  combo: 0, comboT: 0,
  wave: 0, wavePhase: 'intro', waveTimer: 0,
  queue: [],            // enemies still to spawn this wave
  spawnT: 0,
  shake: 0, hitstop: 0, flash: 0, hurtFlash: 0,
  elapsed: 0, kills: 0,
  endless: false, victory: false,
  cd: 0, hintT: 0, waveSize: 1,
  tutorial: false, firstSpawnNear: false
};

var P = {
  x: 0, y: 0, vx: 0, vy: 0, r: 15,
  hp: 3, inv: 0,
  charging: false, chargeN: 0, ax: 0, ay: 0,
  lx: 1, ly: 0, trail: []
};

var bullets = [], ebullets = [], enemies = [], parts = [], rings = [], floats = [];

/* ---------- small helpers ---------- */
function rand(a, b) { return a + Math.random() * (b - a); }
function randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
function store(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

/* ---------- canvas sizing + cached background ---------- */
function buildBg() {
  bg = document.createElement('canvas');
  bg.width = Math.round(W * DPR); bg.height = Math.round(H * DPR);
  var c = bg.getContext('2d');
  c.setTransform(DPR, 0, 0, DPR, 0, 0);

  // outer shell
  var g = c.createRadialGradient(W * 0.5, H * 0.1, 20, W * 0.5, H * 0.5, Math.max(W, H) * 1.1);
  g.addColorStop(0, '#0d1120');
  g.addColorStop(0.55, '#080a12');
  g.addColorStop(1, '#05060a');
  c.fillStyle = g; c.fillRect(0, 0, W, H);

  var pad = 6, x0 = pad, y0 = pad, x1 = W - pad, y1 = H - pad, w = x1 - x0, h = y1 - y0, r = 18;

  function arenaPath(cc) {
    cc.beginPath();
    cc.moveTo(x0 + r, y0);
    cc.lineTo(x1 - r, y0); cc.quadraticCurveTo(x1, y0, x1, y0 + r);
    cc.lineTo(x1, y1 - r); cc.quadraticCurveTo(x1, y1, x1 - r, y1);
    cc.lineTo(x0 + r, y1); cc.quadraticCurveTo(x0, y1, x0, y1 - r);
    cc.lineTo(x0, y0 + r); cc.quadraticCurveTo(x0, y0, x0 + r, y0);
    cc.closePath();
  }

  // floor
  c.save();
  arenaPath(c); c.clip();
  var fg = c.createLinearGradient(0, y0, 0, y1);
  fg.addColorStop(0, '#141b2c');
  fg.addColorStop(0.45, '#101625');
  fg.addColorStop(1, '#0a0e19');
  c.fillStyle = fg; c.fillRect(x0, y0, w, h);

  // tile grid
  var step = 28;
  c.strokeStyle = 'rgba(130,170,255,0.055)';
  c.lineWidth = 1;
  c.beginPath();
  for (var gx = x0; gx <= x1; gx += step) { c.moveTo(gx, y0); c.lineTo(gx, y1); }
  for (var gy = y0; gy <= y1; gy += step) { c.moveTo(x0, gy); c.lineTo(x1, gy); }
  c.stroke();

  // brighter lattice dots every 4th line
  c.fillStyle = 'rgba(150,190,255,0.11)';
  for (var dx2 = x0; dx2 <= x1; dx2 += step * 4) {
    for (var dy2 = y0; dy2 <= y1; dy2 += step * 4) {
      c.beginPath(); c.arc(dx2, dy2, 1.6, 0, 6.2832); c.fill();
    }
  }

  // centre ring decal + crosshair lines
  var cx = W * 0.5, cy = H * 0.5, cr = Math.min(W, H) * 0.31;
  c.strokeStyle = 'rgba(160,200,255,0.09)';
  c.lineWidth = 1.5;
  c.beginPath(); c.arc(cx, cy, cr, 0, 6.2832); c.stroke();
  c.strokeStyle = 'rgba(160,200,255,0.06)';
  c.setLineDash([6, 10]);
  c.beginPath(); c.arc(cx, cy, cr * 0.62, 0, 6.2832); c.stroke();
  c.setLineDash([]);

  // floor decal arcs near the corners for parallax reference
  c.strokeStyle = 'rgba(255,190,90,0.05)';
  c.lineWidth = 2;
  [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].forEach(function (pt, i) {
    c.beginPath();
    c.arc(pt[0], pt[1], 120 + i * 18, 0, 6.2832);
    c.stroke();
  });

  // inner shadow so the floor sits below the walls
  var ig = c.createRadialGradient(cx, cy, Math.min(W, H) * 0.2, cx, cy, Math.max(W, H) * 0.75);
  ig.addColorStop(0, 'rgba(0,0,0,0)');
  ig.addColorStop(1, 'rgba(0,0,0,0.5)');
  c.fillStyle = ig; c.fillRect(x0, y0, w, h);
  c.restore();

  // walls
  c.save();
  arenaPath(c);
  c.strokeStyle = 'rgba(150,190,255,0.16)';
  c.lineWidth = 2;
  c.stroke();
  c.restore();

  // corner brackets
  c.strokeStyle = 'rgba(255,194,75,0.35)';
  c.lineWidth = 3;
  c.lineCap = 'round';
  var L = 26, o = 2;
  [[x0 + o, y0 + o, 1, 1], [x1 - o, y0 + o, -1, 1], [x0 + o, y1 - o, 1, -1], [x1 - o, y1 - o, -1, -1]].forEach(function (b) {
    c.beginPath();
    c.moveTo(b[0], b[1] + b[3] * L);
    c.lineTo(b[0], b[1]);
    c.lineTo(b[0] + b[2] * L, b[1]);
    c.stroke();
  });
}

function resize() {
  var r = cv.getBoundingClientRect();
  W = Math.max(260, Math.round(r.width || window.innerWidth));
  H = Math.max(360, Math.round(r.height || window.innerHeight));
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(W * DPR);
  cv.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  buildBg();
  if (P.x === 0 && P.y === 0) { P.x = W * 0.5; P.y = H * 0.62; }
  P.x = clamp(P.x, P.r + 8, W - P.r - 8);
  P.y = clamp(P.y, P.r + 8, H - P.r - 8);
}

/* ---------- effects ---------- */
function particle(x, y, vx, vy, life, size, color, kind) {
  if (parts.length > 240) parts.shift();
  parts.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, size: size, color: color, kind: kind || 'dot' });
}
function burst(x, y, n, speed, color, size) {
  for (var i = 0; i < n; i++) {
    var a = Math.random() * 6.2832, s = rand(speed * 0.25, speed);
    particle(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.25, 0.6), rand(size * 0.6, size), color, 'dot');
  }
}
function ring(x, y, from, to, life, w, color) {
  rings.push({ x: x, y: y, r: from, max: to, t: 0, life: life, w: w, color: color });
}
function floatText(x, y, text, color, size) {
  floats.push({ x: x, y: y, text: text, color: color, size: size || 16, t: 0, life: 0.8 });
}

/* ---------- player ---------- */
function resetPlayer() {
  P.x = W * 0.5; P.y = H * 0.64;
  P.vx = 0; P.vy = 0; P.hp = CFG.maxHearts; P.inv = 1.2;
  P.charging = false; P.chargeN = 0; P.trail.length = 0;
  P.ax = P.x + 1; P.ay = P.y;
}

function fire(power) {
  var dx = P.ax - P.x, dy = P.ay - P.y;
  var d = Math.sqrt(dx * dx + dy * dy);
  var ux, uy;
  if (d < 8) { ux = P.lx; uy = P.ly; }
  else { ux = dx / d; uy = dy / d; P.lx = ux; P.ly = uy; }

  G.hintT = 0;
  var pw = Math.max(CFG.minPower, power);
  bullets.push({
    x: P.x + ux * (P.r + 4), y: P.y + uy * (P.r + 4),
    vx: ux * CFG.bulletSpeed, vy: uy * CFG.bulletSpeed,
    r: 3 + pw * 3.6, life: 0.95, pierce: pw > 0.92, hits: []
  });

  var imp = CFG.baseImpulse + CFG.extraImpulse * pw;
  P.vx -= ux * imp; P.vy -= uy * imp;

  G.shake = Math.max(G.shake, 2 + pw * 5);
  G.hitstop = Math.max(G.hitstop, 0.012 + pw * 0.022);
  ring(P.x + ux * (P.r + 6), P.y + uy * (P.r + 6), 3, 22 + pw * 26, 0.26, 2 + pw * 2, '#ffe9b0');
  burst(P.x + ux * (P.r + 6), P.y + uy * (P.r + 6), 5 + Math.round(pw * 7), 220 + pw * 200, '#ffd98a', 2.4 + pw * 1.6);
  Sfx.shot(pw);
}

function hurt() {
  if (P.inv > 0 || G.state !== 'play') return;
  P.hp--; P.inv = 1.55;
  G.shake = Math.max(G.shake, 13);
  G.hitstop = Math.max(G.hitstop, 0.075);
  G.hurtFlash = 1;
  burst(P.x, P.y, 22, 300, '#ff4d6d', 3);
  ring(P.x, P.y, 8, 90, 0.4, 4, '#ff4d6d');
  Sfx.hurt();
  updateHearts();
  if (P.hp <= 0) die();
}

function die() {
  G.state = 'dying';
  G.endTimer = 0.9;
  G.victory = false;
  burst(P.x, P.y, 46, 420, '#ffc24b', 4);
  ring(P.x, P.y, 10, 190, 0.7, 6, '#ffc24b');
  Sfx.over();
  G.newBest = G.score > G.best;
  if (G.newBest) { G.best = G.score; save('raj_best', G.best); }
  save('raj_runs', (+store('raj_runs', '0')) + 1);
}

/* ---------- input ---------- */
function evPos(e) {
  var r = cv.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
function onDown(e) {
  if (G.state !== 'play') return;
  if (e.isPrimary === false) return;
  e.preventDefault();
  Sfx.unlock();
  var p = evPos(e);
  P.charging = true; P.chargeN = 0; P.ax = p.x; P.ay = p.y;
  Sfx.chargeStart();
}
function onMove(e) {
  if (!P.charging || G.state !== 'play') return;
  if (e.isPrimary === false) return;
  e.preventDefault();
  var p = evPos(e);
  P.ax = p.x; P.ay = p.y;
}
function onUp(e) {
  if (!P.charging) return;
  if (e && e.isPrimary === false) return;
  P.charging = false;
  Sfx.chargeStop();
  if (G.cd > 0) return;
  G.cd = CFG.fireCd;
  fire(P.chargeN);
  P.chargeN = 0;
}
function bindInput() {
  cv.addEventListener('pointerdown', onDown, { passive: false });
  window.addEventListener('pointermove', onMove, { passive: false });
  window.addEventListener('pointerup', onUp, { passive: false });
  window.addEventListener('pointercancel', function () {
    if (P.charging) { P.charging = false; P.chargeN = 0; Sfx.chargeStop(); }
  });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('resize', function () {
    clearTimeout(bindInput._t);
    bindInput._t = setTimeout(resize, 120);
  });
  window.addEventListener('orientationchange', function () {
    clearTimeout(bindInput._o);
    bindInput._o = setTimeout(resize, 260);
  });
}

/* ---------- waves ---------- */
var WAVES = [
  { crawlers: 3 },
  { crawlers: 5, spitters: 1 },
  { crawlers: 6, spitters: 1 },
  { crawlers: 6, spitters: 2, darters: 1 },
  { crawlers: 7, spitters: 2, darters: 2 },
  { boss: 1 }
];

function waveRoster(n) {
  if (n <= WAVES.length) return WAVES[n - 1];
  var k = n - WAVES.length;
  return { crawlers: 6 + k * 2, spitters: 2 + Math.floor(k / 2), darters: 2 + Math.floor(k / 2) };
}

function startWave(n) {
  G.wave = n;
  G.wavePhase = 'fight';
  G.queue = [];
  G.spawnT = 0.7;
  var r = waveRoster(n), i;
  for (i = 0; i < (r.crawlers || 0); i++) G.queue.push('crawler');
  for (i = 0; i < (r.spitters || 0); i++) G.queue.push('spitter');
  for (i = 0; i < (r.darters || 0); i++) G.queue.push('darter');
  if (r.boss) G.queue.push('boss');
  for (i = G.queue.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = G.queue[i]; G.queue[i] = G.queue[j]; G.queue[j] = t;
  }
  G.waveSize = G.queue.length || 1;
  Sfx.wave();
  if (window.UI) UI.waveBanner(n);
}

function nextWave() {
  if (G.wave >= WAVES.length && !G.endless) { win(); return; }
  G.wavePhase = 'clear';
  G.waveTimer = 1.7;
}

function win() {
  G.state = 'winning';
  G.endTimer = 1.15;
  G.victory = true;
  G.newBest = G.score > G.best;
  if (G.newBest) { G.best = G.score; save('raj_best', G.best); }
  save('raj_endless', '1');
  Sfx.clear();
  burst(P.x, P.y, 40, 340, '#ffd98a', 4);
  ring(P.x, P.y, 10, 260, 1.0, 5, '#4ce0b3');
}

/* ---------- enemies ---------- */
var nextId = 1;
function edgePoint() {
  var side = randi(0, 3), m = 44;
  if (side === 0) return { x: rand(0, W), y: -m };
  if (side === 1) return { x: W + m, y: rand(0, H) };
  if (side === 2) return { x: rand(0, W), y: H + m };
  return { x: -m, y: rand(0, H) };
}

function spawn(type, sx, sy) {
  var p = (sx === undefined) ? edgePoint() : { x: sx, y: sy };
  var e = { id: nextId++, type: type, x: p.x, y: p.y, vx: 0, vy: 0, dvx: 0, dvy: 0, flash: 0, t: 0, timer: rand(1.2, 2.2), hp: 1, maxhp: 1, r: 13, ang: 0, dash: 0, speed: 60 };
  var w = G.wave;
  if (type === 'crawler') { e.r = 13; e.hp = 1; e.speed = 58 + Math.min(40, w * 5); }
  else if (type === 'spitter') { e.r = 16; e.hp = 2; e.speed = 46 + Math.min(20, w * 3); }
  else if (type === 'darter') { e.r = 12; e.hp = 1; e.speed = 250 + Math.min(90, w * 8); }
  else if (type === 'boss') { e.r = 42; e.hp = 22 + Math.min(14, w * 2); e.speed = 26; e.timer = 2.4; }
  e.maxhp = e.hp;
  enemies.push(e);
  ring(e.x, e.y, 2, e.r + 14, 0.4, 2, type === 'boss' ? '#ff3b6b' : '#ff6b8a');
}

function killEnemy(e) {
  var idx = enemies.indexOf(e);
  if (idx < 0) return;
  enemies.splice(idx, 1);
  G.kills++;
  G.combo++; G.comboT = CFG.comboWindow;
  var mult = Math.min(G.combo, 8);
  var gain = 10 * mult;
  G.score += gain;
  floatText(e.x, e.y - e.r - 6, '+' + gain, '#ffd98a', e.type === 'boss' ? 30 : 15);
  burst(e.x, e.y, e.type === 'boss' ? 60 : 14, e.type === 'boss' ? 420 : 240, e.type === 'boss' ? '#ffc24b' : '#ff6b8a', e.type === 'boss' ? 5 : 3);
  ring(e.x, e.y, 4, e.type === 'boss' ? 200 : 40, e.type === 'boss' ? 0.9 : 0.3, e.type === 'boss' ? 7 : 2, '#ff6b8a');
  G.shake = Math.max(G.shake, e.type === 'boss' ? 20 : 3);
  G.hitstop = Math.max(G.hitstop, e.type === 'boss' ? 0.14 : 0.02);
  Sfx.kill(G.combo);
  if (window.UI) UI.score(G.score);
  if (e.type === 'boss') { G.wavePhase = 'clear'; G.waveTimer = 2.4; }
}

function enemyShoot(e, ang, speed) {
  ebullets.push({ x: e.x + Math.cos(ang) * (e.r + 4), y: e.y + Math.sin(ang) * (e.r + 4), vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: 6, life: 5 });
  ring(e.x + Math.cos(ang) * e.r, e.y + Math.sin(ang) * e.r, 2, 18, 0.25, 2, '#ff8a6b');
}

function updateEnemies(dt) {
  var i, e, dx, dy, d, ux, uy;
  for (i = enemies.length - 1; i >= 0; i--) {
    e = enemies[i];
    e.t += dt;
    if (e.flash > 0) e.flash -= dt;
    dx = P.x - e.x; dy = P.y - e.y; d = Math.sqrt(dx * dx + dy * dy) || 1;
    ux = dx / d; uy = dy / d;
    e.ang = Math.atan2(dy, dx);

    if (e.type === 'crawler') {
      e.x += ux * e.speed * dt;
      e.y += uy * e.speed * dt;
    } else if (e.type === 'spitter') {
      var want = 210;
      var push = (d > want + 30) ? 1 : (d < want - 30 ? -1 : 0);
      e.x += (ux * push + -uy * 0.55) * e.speed * dt;
      e.y += (uy * push + ux * 0.55) * e.speed * dt;
      e.timer -= dt;
      if (e.timer <= 0 && d < 480) {
        e.timer = Math.max(1.6, 3.0 - G.wave * 0.1);
        enemyShoot(e, Math.atan2(dy, dx), 175 + G.wave * 5);
      }
    } else if (e.type === 'darter') {
      if (e.dash > 0) {
        e.dash -= dt;
        e.x += e.dvx * dt; e.y += e.dvy * dt;
        if (Math.random() < 0.6) particle(e.x, e.y, 0, 0, 0.3, 3, '#6bc9ff');
      } else {
        e.timer -= dt;
        e.x += ux * 26 * dt; e.y += uy * 26 * dt;
        if (e.timer <= 0) {
          e.dash = 0.4; e.dvx = ux * e.speed; e.dvy = uy * e.speed;
          e.timer = rand(1.1, 1.8);
          ring(e.x, e.y, 2, 26, 0.3, 2, '#6bc9ff');
        }
      }
    } else if (e.type === 'boss') {
      e.x += ux * e.speed * dt;
      e.y += uy * e.speed * dt;
      e.timer -= dt;
      if (e.timer <= 0) {
        e.timer = 2.7;
        var base = Math.atan2(dy, dx);
        for (var k = -1; k <= 1; k++) enemyShoot(e, base + k * 0.26, 185);
        ring(e.x, e.y, e.r, e.r + 46, 0.45, 4, '#ff3b6b');
        G.shake = Math.max(G.shake, 5);
      }
      if (e.t % 7 < dt) {
        var a = Math.random() * 6.2832;
        enemies.push({ id: nextId++, type: 'crawler', x: e.x + Math.cos(a) * 74, y: e.y + Math.sin(a) * 74, r: 13, hp: 1, maxhp: 1, speed: 70, flash: 0, t: 0, timer: 1, ang: 0, dash: 0, dvx: 0, dvy: 0 });
      }
    }

    if (d < e.r + P.r * 0.9) {
      if (e.type === 'boss') { hurt(); }
      else { hurt(); killEnemy(e); continue; }
    }
  }
}

function updateBullets(dt) {
  var i, j, b, e;
  for (i = bullets.length - 1; i >= 0; i--) {
    b = bullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0 || b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30) { bullets.splice(i, 1); continue; }
    for (j = enemies.length - 1; j >= 0; j--) {
      e = enemies[j];
      if (b.hits.indexOf(e.id) >= 0) continue;
      if (dist(b.x, b.y, e.x, e.y) < b.r + e.r) {
        b.hits.push(e.id);
        e.hp -= b.pierce ? 2 : 1;
        e.flash = 0.12;
        burst(b.x, b.y, 4, 150, '#fff3c4', 2);
        if (e.hp <= 0) killEnemy(e);
        if (!b.pierce) { bullets.splice(i, 1); break; }
      }
    }
  }
  for (i = ebullets.length - 1; i >= 0; i--) {
    b = ebullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0 || b.x < -40 || b.x > W + 40 || b.y < -40 || b.y > H + 40) { ebullets.splice(i, 1); continue; }
    if (P.inv <= 0 && dist(b.x, b.y, P.x, P.y) < b.r + P.r * 0.85) { ebullets.splice(i, 1); hurt(); }
  }
}

function healFx() {
  floats.push({ heart: true, x: P.x, y: P.y - P.r - 8, t: 0, life: 1.1, color: '#4ce0b3', size: 18, text: '' });
}

function drawHeart(x, y, s, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.35);
  ctx.bezierCurveTo(x - s * 0.9, y - s * 0.35, x - s * 0.35, y - s * 0.95, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.35, y - s * 0.95, x + s * 0.9, y - s * 0.35, x, y + s * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function updateEffects(dt) {
  var i, o;
  for (i = parts.length - 1; i >= 0; i--) {
    o = parts[i];
    o.x += o.vx * dt; o.y += o.vy * dt;
    o.vx *= Math.exp(-2.6 * dt); o.vy *= Math.exp(-2.6 * dt);
    o.life -= dt;
    if (o.life <= 0) parts.splice(i, 1);
  }
  for (i = rings.length - 1; i >= 0; i--) { o = rings[i]; o.t += dt; if (o.t >= o.life) rings.splice(i, 1); }
  for (i = floats.length - 1; i >= 0; i--) { o = floats[i]; o.t += dt; o.y -= 34 * dt; if (o.t >= o.life) floats.splice(i, 1); }
}

/* ---------- update ---------- */
function update(dt) {
  G.elapsed += dt;
  if (G.cd > 0) G.cd -= dt;
  if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
  if (G.hurtFlash > 0) G.hurtFlash = Math.max(0, G.hurtFlash - dt * 2.2);
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 46);

  if (P.charging) {
    P.chargeN = Math.min(1, P.chargeN + dt / CFG.chargeTime);
    Sfx.chargeUpdate(P.chargeN);
  }
  P.vx *= Math.exp(-CFG.drag * dt);
  P.vy *= Math.exp(-CFG.drag * dt);
  P.x += P.vx * dt; P.y += P.vy * dt;
  if (P.x < P.r + 4) { P.x = P.r + 4; P.vx = Math.abs(P.vx) * CFG.wallBounce; ring(P.x, P.y, 2, 24, 0.25, 2, '#7fa6ff'); }
  if (P.x > W - P.r - 4) { P.x = W - P.r - 4; P.vx = -Math.abs(P.vx) * CFG.wallBounce; ring(P.x, P.y, 2, 24, 0.25, 2, '#7fa6ff'); }
  if (P.y < P.r + 4) { P.y = P.r + 4; P.vy = Math.abs(P.vy) * CFG.wallBounce; ring(P.x, P.y, 2, 24, 0.25, 2, '#7fa6ff'); }
  if (P.y > H - P.r - 4) { P.y = H - P.r - 4; P.vy = -Math.abs(P.vy) * CFG.wallBounce; ring(P.x, P.y, 2, 24, 0.25, 2, '#7fa6ff'); }
  if (P.inv > 0) P.inv -= dt;

  P.trail.push({ x: P.x, y: P.y });
  if (P.trail.length > 10) P.trail.shift();

  if (G.wavePhase === 'fight' && G.queue.length) {
    G.spawnT -= dt;
    if (G.spawnT <= 0) {
      G.spawnT = G.queue.length > 6 ? 0.34 : 0.6;
      var type = G.queue.shift();
      if (G.firstSpawnNear) {
        G.firstSpawnNear = false;
        spawn(type, clamp(P.x + 70, 60, W - 60), P.y - 300);
      } else {
        spawn(type);
      }
    }
  }
  if (G.wavePhase === 'fight' && !G.queue.length && enemies.length === 0) nextWave();
  if (G.wavePhase === 'clear') {
    G.waveTimer -= dt;
    if (G.waveTimer <= 0) {
      if (P.hp < CFG.maxHearts) { P.hp++; updateHearts(); ring(P.x, P.y, 6, 70, 0.5, 3, '#4ce0b3'); healFx(); }
      if (G.wave >= WAVES.length && !G.endless) { win(); return; }
      startWave(G.wave + 1);
    }
  }

  updateEnemies(dt);
  updateBullets(dt);
  updateEffects(dt);
}

/* ---------- render ---------- */
function updateHearts() { if (window.UI) UI.hearts(P.hp, CFG.maxHearts); }

function drawParticles() {
  var i, o, a;
  for (i = 0; i < parts.length; i++) {
    o = parts[i];
    a = Math.max(0, o.life / o.max);
    ctx.globalAlpha = a;
    ctx.fillStyle = o.color;
    var s = o.size * (0.4 + a * 0.6);
    ctx.fillRect(o.x - s / 2, o.y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
}

function drawRings() {
  var i, o, k;
  for (i = 0; i < rings.length; i++) {
    o = rings[i];
    k = o.t / o.life;
    ctx.globalAlpha = Math.max(0, 1 - k) * 0.9;
    ctx.strokeStyle = o.color;
    ctx.lineWidth = o.w * (1 - k * 0.6);
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r + (o.max - o.r) * k, 0, 6.2832);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawFloats() {
  var i, o, a;
  for (i = 0; i < floats.length; i++) {
    o = floats[i];
    a = Math.max(0, 1 - o.t / o.life);
    if (o.heart) { drawHeart(o.x, o.y, o.size, o.color, a); continue; }
    ctx.globalAlpha = a;
    ctx.fillStyle = o.color;
    ctx.font = '800 ' + o.size + 'px CairoR, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(o.text, o.x, o.y);
  }
  ctx.globalAlpha = 1;
}

function drawPlayer() {
  var i, t, a;
  var sp = Math.sqrt(P.vx * P.vx + P.vy * P.vy);
  if (sp > 380) {
    var k = Math.min(1, (sp - 380) / 900);
    var ux = -P.vx / sp, uy = -P.vy / sp;
    ctx.strokeStyle = 'rgba(255,225,160,' + (0.10 + k * 0.22).toFixed(3) + ')';
    ctx.lineWidth = 2;
    for (i = 0; i < 4; i++) {
      var off = (i - 1.5) * 7;
      var len = 22 + k * 46 + i * 5;
      ctx.beginPath();
      ctx.moveTo(P.x + ux * (P.r + 4) - uy * off, P.y + uy * (P.r + 4) + ux * off);
      ctx.lineTo(P.x + ux * (P.r + 4 + len) - uy * off, P.y + uy * (P.r + 4 + len) + ux * off);
      ctx.stroke();
    }
  }
  if (G.hintT > 0 && !P.charging && G.kills === 0 && G.state === 'play') {
    var hp = 0.5 + 0.5 * Math.sin(G.elapsed * 4);
    ctx.strokeStyle = 'rgba(255,214,130,' + (0.18 + hp * 0.32).toFixed(3) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(P.x, P.y, P.r + 12 + hp * 16, 0, 6.2832); ctx.stroke();
    ctx.beginPath(); ctx.arc(P.x, P.y, P.r + 24 + hp * 22, 0, 6.2832); ctx.stroke();
  }
  for (i = 0; i < P.trail.length; i++) {
    t = P.trail[i];
    a = (i / P.trail.length) * 0.2;
    ctx.fillStyle = 'rgba(255,194,75,' + a.toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(t.x, t.y, P.r * (0.3 + i / P.trail.length * 0.5), 0, 6.2832); ctx.fill();
  }
  var blink = P.inv > 0 && (Math.floor(P.inv * 14) % 2 === 0);
  ctx.save();
  if (blink) ctx.globalAlpha = 0.35;
  var g = ctx.createRadialGradient(P.x, P.y, 2, P.x, P.y, P.r * 3.4);
  g.addColorStop(0, 'rgba(255,220,140,0.5)');
  g.addColorStop(0.4, 'rgba(255,170,60,0.16)');
  g.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(P.x, P.y, P.r * 3.4, 0, 6.2832); ctx.fill();
  ctx.fillStyle = '#ffe6ad';
  ctx.beginPath(); ctx.arc(P.x, P.y, P.r, 0, 6.2832); ctx.fill();
  ctx.fillStyle = '#ffb43c';
  ctx.beginPath(); ctx.arc(P.x, P.y, P.r * 0.6, 0, 6.2832); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,200,0.9)';
  ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(P.x + P.lx * P.r * 0.7, P.y + P.ly * P.r * 0.7);
  ctx.lineTo(P.x + P.lx * (P.r + 7), P.y + P.ly * (P.r + 7));
  ctx.stroke();
  ctx.restore();

  if (G.combo > 1 && G.state === 'play') {
    ctx.save();
    ctx.fillStyle = '#ffc24b';
    ctx.font = '800 15px CairoR, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.globalAlpha = 0.5 + 0.5 * Math.min(1, G.comboT / CFG.comboWindow);
    ctx.fillText('x' + Math.min(G.combo, 8), P.x, P.y - P.r - 14);
    ctx.restore();
  }
}

function drawCharge() {
  if (!P.charging || G.state !== 'play') return;
  var p = P.chargeN;
  var dx = P.ax - P.x, dy = P.ay - P.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
  var ux = dx / d, uy = dy / d;
  ctx.save();

  ctx.setLineDash([7, 7]);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(255,236,190,' + (0.3 + p * 0.5).toFixed(2) + ')';
  ctx.beginPath();
  ctx.moveTo(P.x + ux * (P.r + 8), P.y + uy * (P.r + 8));
  ctx.lineTo(P.ax, P.ay);
  ctx.stroke();

  var disp = (CFG.baseImpulse + CFG.extraImpulse * p) / CFG.drag;
  var rx = -ux, ry = -uy;
  var ex = P.x + rx * (P.r + disp), ey = P.y + ry * (P.r + disp);
  ctx.setLineDash([5, 8]);
  ctx.strokeStyle = 'rgba(76,224,179,' + (0.28 + p * 0.5).toFixed(2) + ')';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(P.x + rx * (P.r + 6), P.y + ry * (P.r + 6));
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(Math.atan2(ry, rx));
  ctx.fillStyle = 'rgba(76,224,179,' + (0.3 + p * 0.55).toFixed(2) + ')';
  ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-4, 5.5); ctx.lineTo(-4, -5.5); ctx.closePath(); ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255,194,75,0.9)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(P.x, P.y, P.r + 9, -Math.PI / 2, -Math.PI / 2 + p * 6.2832);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,236,190,0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(P.ax, P.ay, 13, 0, 6.2832); ctx.stroke();
  ctx.fillStyle = 'rgba(255,236,190,0.85)';
  ctx.beginPath(); ctx.arc(P.ax, P.ay, 2.2, 0, 6.2832); ctx.fill();
  ctx.restore();
}

function drawEnemies() {
  var i, e, k, a, px, py;
  for (i = 0; i < enemies.length; i++) {
    e = enemies[i];
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.ang);
    var col = e.type === 'spitter' ? '#a06bff' : (e.type === 'darter' ? '#6bc9ff' : '#ff3b6b');
    var glow = ctx.createRadialGradient(0, 0, 2, 0, 0, e.r * 2.4);
    glow.addColorStop(0, e.flash > 0 ? 'rgba(255,255,255,0.7)' : 'rgba(255,90,120,0.26)');
    glow.addColorStop(1, 'rgba(255,90,120,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, e.r * 2.4, 0, 6.2832); ctx.fill();

    ctx.fillStyle = e.flash > 0 ? '#ffffff' : col;
    if (e.type === 'crawler') {
      ctx.beginPath();
      ctx.moveTo(e.r, 0); ctx.lineTo(-e.r * 0.72, e.r * 0.78); ctx.lineTo(-e.r * 0.72, -e.r * 0.78);
      ctx.closePath(); ctx.fill();
    } else if (e.type === 'spitter') {
      ctx.beginPath();
      for (k = 0; k < 6; k++) {
        a = k / 6 * 6.2832;
        px = Math.cos(a) * e.r; py = Math.sin(a) * e.r;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(10,11,17,0.85)';
      ctx.beginPath(); ctx.arc(0, 0, e.r * 0.42, 0, 6.2832); ctx.fill();
    } else if (e.type === 'darter') {
      ctx.beginPath();
      ctx.moveTo(e.r * 1.3, 0); ctx.lineTo(-e.r, e.r * 0.62); ctx.lineTo(-e.r * 0.4, 0); ctx.lineTo(-e.r, -e.r * 0.62);
      ctx.closePath(); ctx.fill();
    } else {
      // boss: spiked ring + charge glow before it fires
      var tel = e.timer < 0.55 ? (1 - e.timer / 0.55) : 0;
      ctx.fillStyle = e.flash > 0 ? '#ffffff' : col;
      for (k = 0; k < 10; k++) {
        var sa = k / 10 * 6.2832 + e.t * 0.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(sa) * e.r * 1.32, Math.sin(sa) * e.r * 1.32);
        ctx.lineTo(Math.cos(sa + 0.28) * e.r * 0.92, Math.sin(sa + 0.28) * e.r * 0.92);
        ctx.lineTo(Math.cos(sa - 0.28) * e.r * 0.92, Math.sin(sa - 0.28) * e.r * 0.92);
        ctx.closePath(); ctx.fill();
      }
      if (tel > 0) {
        ctx.strokeStyle = 'rgba(255,90,110,' + (0.25 + tel * 0.6).toFixed(2) + ')';
        ctx.lineWidth = 3 + tel * 5;
        ctx.beginPath(); ctx.arc(0, 0, e.r * (1.15 + tel * 0.5), 0, 6.2832); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, 0, e.r, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(10,11,17,0.5)';
      ctx.beginPath(); ctx.arc(0, 0, e.r * 0.56, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, e.r * 0.8, 0, 6.2832); ctx.stroke();
    }
    ctx.restore();

    if (e.maxhp > 2 && e.type !== 'boss') {
      var w = e.r * 1.8;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(e.x - w / 2, e.y - e.r - 9, w, 3);
      ctx.fillStyle = '#ff6b8a';
      ctx.fillRect(e.x - w / 2, e.y - e.r - 9, w * (e.hp / e.maxhp), 3);
    }
  }
}

function drawBullets() {
  var i, b, a, g;
  for (i = 0; i < bullets.length; i++) {
    b = bullets[i];
    a = Math.atan2(b.vy, b.vx);
    ctx.save();
    ctx.translate(b.x, b.y); ctx.rotate(a);
    ctx.fillStyle = 'rgba(255,240,190,0.3)';
    ctx.beginPath(); ctx.ellipse(-b.r * 1.9, 0, b.r * 2.9, b.r * 0.8, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 6.2832); ctx.fill();
    ctx.restore();
  }
  for (i = 0; i < ebullets.length; i++) {
    b = ebullets[i];
    g = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r * 2.6);
    g.addColorStop(0, 'rgba(255,140,90,0.55)');
    g.addColorStop(1, 'rgba(255,90,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 2.6, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#ffb08a';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#fff2e8';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.45, 0, 6.2832); ctx.fill();
  }
}

function drawIdle(t) {
  var cx = W * 0.5, cy = H * 0.52;
  var bob = Math.sin(t * 1.4) * 8;
  var g = ctx.createRadialGradient(cx, cy + bob, 2, cx, cy + bob, 90);
  g.addColorStop(0, 'rgba(255,200,110,0.30)');
  g.addColorStop(0.4, 'rgba(255,160,60,0.08)');
  g.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy + bob, 90, 0, 6.2832); ctx.fill();
  ctx.fillStyle = 'rgba(255,230,173,0.9)';
  ctx.beginPath(); ctx.arc(cx, cy + bob, 13, 0, 6.2832); ctx.fill();
  ctx.fillStyle = 'rgba(255,180,60,0.9)';
  ctx.beginPath(); ctx.arc(cx, cy + bob, 8, 0, 6.2832); ctx.fill();
}

function render(t) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (bg) ctx.drawImage(bg, 0, 0, W, H);

  var sx = 0, sy = 0;
  if (G.shake > 0.2) { sx = rand(-1, 1) * G.shake; sy = rand(-1, 1) * G.shake; }
  ctx.save();
  ctx.translate(sx, sy);

  if (G.state === 'home') {
    drawIdle(t);
  } else {
    drawRings();
    drawBullets();
    drawEnemies();
    drawPlayer();
    drawCharge();
    drawParticles();
    drawFloats();
  }
  ctx.restore();

  if (G.hurtFlash > 0) {
    ctx.fillStyle = 'rgba(255,40,80,' + (G.hurtFlash * 0.26).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

/* ---------- loop ---------- */
var lastTs = 0, acc = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  var raw = (ts - lastTs) / 1000;
  lastTs = ts;
  if (raw > 0.05) raw = 0.05;
  if (raw < 0) raw = 0;

  if (G.state === 'play') {
    var dt = raw;
    if (G.hitstop > 0) { G.hitstop -= raw; dt *= 0.12; }
    update(dt);
  } else if (G.state === 'dying' || G.state === 'winning') {
    updateEffects(raw);
    if (G.shake > 0) G.shake = Math.max(0, G.shake - raw * 46);
    if (G.hurtFlash > 0) G.hurtFlash = Math.max(0, G.hurtFlash - raw * 2.2);
    G.endTimer -= raw;
    if (G.endTimer <= 0) {
      var wasWin = G.state === 'winning';
      G.state = wasWin ? 'win' : 'over';
      if (window.UI) { if (wasWin) UI.victory(G); else UI.gameOver(G); }
    }
  }
  render(ts / 1000);
}

/* ---------- public ---------- */
function reset() {
  G.score = 0; G.combo = 0; G.comboT = 0; G.wave = 0;
  G.wavePhase = 'intro'; G.waveTimer = 0;
  G.queue = []; G.spawnT = 0; G.shake = 0; G.hitstop = 0;
  G.flash = 0; G.hurtFlash = 0; G.elapsed = 0; G.kills = 0; G.cd = 0;
  G.hintT = 0; G.firstSpawnNear = false; G.tutorial = false; G.endTimer = 0; G.newBest = false;
  bullets.length = 0; ebullets.length = 0; enemies.length = 0;
  parts.length = 0; rings.length = 0; floats.length = 0;
  resetPlayer();
}

function start(endless) {
  resize();
  reset();
  G.endless = !!endless;
  G.best = parseInt(store('raj_best', '0'), 10) || 0;
  G.state = 'play';
  updateHearts();
  G.tutorial = !store('raj_seen', '');
  if (G.tutorial) {
    P.x = Math.max(P.r + 26, W * 0.24);
    P.y = H * 0.82;
    P.ax = P.x + 1; P.ay = P.y;
    G.hintT = 7;
    G.firstSpawnNear = true;
  }
  startWave(1);
  if (window.UI) UI.onStart();
}

function pause() { if (G.state === 'play') { G.state = 'pause'; Sfx.chargeStop(); P.charging = false; } }
function resume() { if (G.state === 'pause') { G.state = 'play'; lastTs = 0; } }
function home() { G.state = 'home'; reset(); }

return {
  init: function () { bindInput(); resize(); requestAnimationFrame(frame); },
  start: start,
  pause: pause,
  resume: resume,
  home: home,
  resize: resize,
  build: BUILD,
  get G() { return G; },
  get P() { return P; },
  get wave() { return G.wave; },
  devStartAt: function (n) { start(false); G.wave = 0; startWave(n); },
  devEnd: function (winNow) { if (winNow) { win(); } else { P.hp = 0; die(); } },
  get enemies() { return enemies.length; },
  snapshot: function () {
    return {
      px: P.x, py: P.y, vx: P.vx, vy: P.vy, hp: P.hp, inv: P.inv,
      wave: G.wave, state: G.state, score: G.score, combo: G.combo,
      W: W, H: H,
      enemies: enemies.map(function (e) { return { x: e.x, y: e.y, r: e.r, type: e.type, hp: e.hp }; }),
      ebullets: ebullets.map(function (b) { return { x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.r }; })
    };
  },
  bossInfo: function () {
    for (var i = 0; i < enemies.length; i++) {
      if (enemies[i].type === 'boss') return { hp: Math.max(0, enemies[i].hp), max: enemies[i].maxhp };
    }
    return null;
  },
  nearest: function () {
    var best = null, bd = 1e9, i, e, d;
    for (i = 0; i < enemies.length; i++) {
      e = enemies[i];
      d = dist(e.x, e.y, P.x, P.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best ? { x: best.x, y: best.y, d: bd, type: best.type } : null;
  },
  get bullets() { return bullets.length; }
};
})();
