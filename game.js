const cv = document.getElementById('c'), g = cv.getContext('2d');
const W = 960, H = 540, FLOOR = 450;
const LEVELS = [
  { name: 'Palay Fields', sky: ['#6d9fb8', '#e8cf9a'], far: '#5d7a62', ground: '#6b5434', len: 2600, boss: 40 },
  { name: 'Harbor at Dusk', sky: ['#3b3a63', '#e08a5a'], far: '#38445a', ground: '#55504a', len: 3200, boss: 60 },
  { name: 'Volcano Camp', sky: ['#1d1c2b', '#a4452f'], far: '#2c2630', ground: '#3d3330', len: 3800, boss: 90 }
];
const keys = {};
const map = { KeyA:'left', ArrowLeft:'left', KeyD:'right', ArrowRight:'right', KeyS:'duck', ArrowDown:'duck', KeyW:'jump', ArrowUp:'jump', Space:'jump', KeyJ:'fire', KeyK:'bomb' };
let state = 'menu', mode, level, p, foes, shots, bombs, fx, cam, spawnT, boss, score, wave, kills, best = 0, ac;
try { best = +localStorage.getItem('sundaloBest') || 0; } catch (e) {}

function beep(f, d, type = 'square') {
  if (!ac) return;
  const o = ac.createOscillator(), v = ac.createGain();
  o.type = type; o.frequency.value = f;
  v.gain.setValueAtTime(.05, ac.currentTime);
  v.gain.exponentialRampToValueAtTime(.001, ac.currentTime + d);
  o.connect(v).connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
}
function start(m) {
  mode = m; score = 0; level = 0; wave = 1;
  p = { x: 100, y: FLOOR, vy: 0, dir: 1, hp: 5, cd: 0, bombs: 5, inv: 0, duck: false, walk: 0 };
  load();
}
function load() {
  foes = []; shots = []; bombs = []; fx = []; cam = 0; spawnT = 1; boss = null; kills = 0;
  p.x = 100; p.y = FLOOR; p.vy = 0; state = 'play';
}
function press(k) {
  keys[k] = true;
  if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (A) ac = new A(); }
}
function confirmKey(choice) {
  if (state === 'menu') start(choice);
  else if (state === 'clear') { level++; p.hp = 5; p.bombs = 5; load(); }
  else if (state === 'over' || state === 'win') state = 'menu';
  else if (state === 'pause') state = 'play';
}
addEventListener('keydown', e => {
  if (map[e.code]) { e.preventDefault(); press(map[e.code]); }
  if (e.repeat) return;
  if (e.code === 'Digit1') confirmKey('campaign');
  if (e.code === 'Digit2' && state === 'menu') start('survival');
  if (e.code === 'Enter' && state !== 'menu') confirmKey();
  if (e.code === 'KeyP') state = state === 'play' ? 'pause' : state === 'pause' ? 'play' : state;
});
addEventListener('keyup', e => { keys[map[e.code]] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (state === 'play') state = 'pause'; });
cv.addEventListener('pointerdown', e => {
  press('tap');
  const r = cv.getBoundingClientRect(), s = Math.min(r.width / W, r.height / H);
  const x = (e.clientX - r.left - (r.width - W * s) / 2) / s;
  confirmKey(x < W / 2 ? 'campaign' : 'survival');
});
document.querySelectorAll('#pad button').forEach(b => {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { e.preventDefault(); press(k); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.addEventListener(n, () => keys[k] = false));
});

function burst(x, y, color, n = 8) {
  for (let i = 0; i < n; i++) fx.push({ x, y, vx: (Math.random() - .5) * 300, vy: -Math.random() * 260, t: .5, color });
}
function spawn(x) {
  const heavy = Math.random() < .2;
  foes.push({ x, y: FLOOR, hp: heavy ? 4 : 2, max: heavy ? 4 : 2, speed: heavy ? 45 : 80, cd: 1 + Math.random(), dir: -1, walk: 0, size: heavy ? 1.2 : 1 });
}
function end(s) {
  state = s;
  if (score > best) { best = score; try { localStorage.setItem('sundaloBest', best); } catch (e) {} }
}
function hurt() {
  if (p.inv > 0) return;
  p.hp--; p.inv = 1; beep(90, .25, 'sawtooth'); burst(p.x, p.y - 50, '#a32d24');
  if (p.hp <= 0) end('over');
}
function damage(f, n) {
  f.hp -= n; burst(f.x, f.y - 50, '#e8c46a', 4);
  if (f.hp > 0 || f.dead) return;
  f.dead = true; kills++; score += f.isBoss ? 2000 : 100 * f.max / 2; beep(140, .15);
  burst(f.x, f.y - 40, '#d9622b', f.isBoss ? 60 : 14);
  if (!f.isBoss && Math.random() < .12) fx.push({ x: f.x, y: FLOOR - 15, vx: 0, vy: 0, t: 8, med: true });
}

function update(dt) {
  const len = mode === 'campaign' ? LEVELS[level].len : W;
  p.duck = keys.duck && p.y >= FLOOR;
  const move = p.duck ? 0 : (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (move) { p.dir = move; p.walk += dt * 12; }
  p.x = Math.max(cam + 25, Math.min(len - 25, p.x + move * 220 * dt));
  if (keys.jump && p.y >= FLOOR) p.vy = -560;
  p.vy += 1500 * dt; p.y = Math.min(FLOOR, p.y + p.vy * dt);
  p.cd -= dt; p.inv -= dt;
  if (keys.fire && p.cd <= 0) {
    p.cd = .16; beep(320, .05);
    shots.push({ x: p.x + p.dir * 42, y: p.y - (p.duck ? 32 : 56), vx: p.dir * 720, mine: true });
  }
  if (keys.bomb && p.bombs > 0) { keys.bomb = false; p.bombs--; bombs.push({ x: p.x, y: p.y - 60, vx: p.dir * 330, vy: -380 }); }
  cam = Math.max(cam, Math.min(len - W, p.x - 350));

  spawnT -= dt;
  if (mode === 'campaign') {
    if (!boss && spawnT <= 0 && cam < len - W) { spawn(cam + W + 40); spawnT = 1.8 - level * .3; }
    if (!boss && p.x > len - 600) {
      const hp = LEVELS[level].boss;
      boss = { x: len - 80, y: FLOOR, hp, max: hp, speed: 30, cd: 1, dir: -1, walk: 0, size: 1.8, isBoss: true };
      foes.push(boss);
    }
  } else {
    wave = 1 + Math.floor(kills / 8);
    if (spawnT <= 0) { spawn(Math.random() < .5 ? -30 : W + 30); spawnT = Math.max(.5, 2 - wave * .15); }
  }

  for (const f of foes) {
    const d = p.x - f.x; f.dir = Math.sign(d) || 1; f.cd -= dt;
    if (Math.abs(d) > (f.isBoss ? 320 : 230)) { f.x += f.dir * f.speed * dt; f.walk += dt * 9; }
    else if (f.cd <= 0) {
      f.cd = f.isBoss ? 1.1 - level * .15 : 2;
      const low = f.isBoss && Math.random() < .4;
      shots.push({ x: f.x + f.dir * 42 * f.size, y: f.y - (low ? 25 : 56), vx: f.dir * 320 });
    }
    if (Math.abs(d) < 28 && p.y > f.y - 70 * f.size) hurt();
  }
  const top = () => p.duck ? 50 : 90;
  for (const s of shots) {
    s.x += s.vx * dt;
    if (s.mine) {
      const f = foes.find(f => !f.dead && Math.abs(f.x - s.x) < 24 * f.size && s.y > f.y - 90 * f.size && s.y < f.y);
      if (f) { damage(f, 1); s.dead = true; }
    } else if (Math.abs(s.x - p.x) < 20 && s.y > p.y - top() && s.y < p.y) { hurt(); s.dead = true; }
    if (s.x < cam - 50 || s.x > cam + W + 50) s.dead = true;
  }
  for (const b of bombs) {
    b.vy += 1100 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y >= FLOOR || foes.some(f => Math.abs(f.x - b.x) < 30 && b.y > f.y - 80 * f.size)) {
      b.dead = true; beep(60, .4, 'sawtooth'); burst(b.x, b.y, '#f29b38', 40);
      foes.forEach(f => { if (Math.abs(f.x - b.x) < 130) damage(f, 6); });
    }
  }
  for (const e of fx) {
    e.t -= dt;
    if (e.med) {
      if (Math.abs(e.x - p.x) < 30 && p.y > FLOOR - 40) { p.hp = Math.min(5, p.hp + 1); e.t = 0; beep(660, .15, 'sine'); }
    } else { e.vy += 700 * dt; e.x += e.vx * dt; e.y += e.vy * dt; }
  }
  foes = foes.filter(f => !f.dead); shots = shots.filter(s => !s.dead);
  bombs = bombs.filter(b => !b.dead); fx = fx.filter(e => e.t > 0);
  if (state === 'play' && boss && boss.dead) { beep(880, .5, 'triangle'); end(level < 2 ? 'clear' : 'win'); }
}

function box(x, y, w, h, c, r = 4) {
  g.fillStyle = c; g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
  g.fill();
}
function soldier(o, hero) {
  const s = o.size || 1, swing = Math.sin(o.walk) * 7;
  g.save(); g.translate(o.x - cam, o.y);
  g.fillStyle = '#0005'; g.beginPath(); g.ellipse(0, FLOOR - o.y, 24 * s, 6, 0, 0, 7); g.fill();
  g.scale(o.dir * s, o.duck ? s * .65 : s);
  const uni = hero ? '#56663d' : o.isBoss ? '#4a2425' : '#383c45', dark = hero ? '#3c492b' : '#25272e';
  box(-13 + swing, -34, 11, 30, dark); box(3 - swing, -34, 11, 30, uni);
  box(-15 + swing, -8, 17, 8, '#17130f'); box(2 - swing, -8, 17, 8, '#17130f');
  box(-15, -66, 30, 36, uni, 8); box(-13, -58, 26, 20, dark); box(-15, -36, 30, 5, '#1d1a14');
  if (hero) { box(-12, -64, 9, 6, '#1f4aa8', 1); box(-12, -58, 9, 6, '#b7322c', 1); }
  box(-8, -86, 19, 21, '#b07a52', 8); box(5, -79, 4, 3, '#201610', 1);
  box(-11, -92, 24, 13, hero ? '#4b5a34' : '#1c1d22', 9); box(-11, -82, 24, 3, hero ? '#c9a227' : '#8d2f2a', 1);
  box(-2, -59, 38, 9, '#17181a', 2); box(34, -57, 14, 4, '#0d0e10', 1); box(10, -52, 7, 14, '#222', 2);
  box(3, -56, 17, 9, '#b07a52');
  g.restore();
}
function text(t, x, y, size, c = '#f2ead8') {
  g.font = `900 ${size}px system-ui, sans-serif`; g.textAlign = 'center';
  g.lineWidth = size / 6; g.strokeStyle = '#101a17'; g.strokeText(t, x, y);
  g.fillStyle = c; g.fillText(t, x, y);
}
function scene(L) {
  const sky = g.createLinearGradient(0, 0, 0, FLOOR);
  sky.addColorStop(0, L.sky[0]); sky.addColorStop(1, L.sky[1]);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.fillStyle = L.far; g.beginPath(); g.moveTo(0, FLOOR);
  for (let x = 0; x <= W; x += 20) g.lineTo(x, 300 + Math.sin((x + cam * .25) / 130) * 55 + Math.sin((x + cam * .25) / 47) * 12);
  g.lineTo(W, FLOOR); g.fill();
  for (let i = -1; i < 5; i++) {
    const x = i * 280 - (cam * .6) % 280 + 100;
    g.strokeStyle = '#4a3a27'; g.lineWidth = 12; g.beginPath(); g.moveTo(x, FLOOR); g.quadraticCurveTo(x + 25, 370, x + 12, 290); g.stroke();
    g.strokeStyle = '#2f5236'; g.lineWidth = 9;
    for (const [dx, dy] of [[-70, 15], [-48, -35], [8, -55], [58, -28], [72, 22]]) {
      g.beginPath(); g.moveTo(x + 12, 290); g.quadraticCurveTo(x + 12 + dx * .6, 270 + dy, x + 12 + dx, 300 + dy); g.stroke();
    }
  }
  g.fillStyle = L.ground; g.fillRect(0, FLOOR, W, H - FLOOR);
  g.fillStyle = '#0003';
  for (let x = -(cam % 60); x < W; x += 60) g.fillRect(x, FLOOR + 20, 30, 5);
}
function draw() {
  const L = LEVELS[mode === 'survival' ? (Math.floor((wave - 1) / 3) % 3) : level || 0];
  scene(L);
  if (state === 'menu') {
    text('METAL SUNDALO', W / 2, 140, 76, '#f4c542'); text('Pinoy Edition', W / 2, 195, 36);
    text('Tap left side or press 1: Campaign', W / 4 + 20, 290, 22);
    text('Tap right side or press 2: Survival', W * .75 - 20, 290, 22);
    text('A/D move, W jump, S crouch, J fire, K bomb, P pause', W / 2, 495, 20);
    text('Best score ' + best, W / 2, 360, 22);
    return;
  }
  fx.forEach(e => {
    if (e.med) { box(e.x - cam - 12, e.y - 10, 24, 20, '#eee'); box(e.x - cam - 3, e.y - 7, 6, 14, '#b7322c', 1); box(e.x - cam - 8, e.y - 3, 16, 6, '#b7322c', 1); }
    else box(e.x - cam, e.y, 5, 5, e.color, 2);
  });
  foes.forEach(f => soldier(f));
  if (p.inv <= 0 || Math.floor(p.inv * 12) % 2) soldier(p, true);
  shots.forEach(s => box(s.x - cam - 8, s.y - 3, 16, 5, s.mine ? '#ffe08a' : '#ff5a43', 3));
  bombs.forEach(b => box(b.x - cam - 7, b.y - 7, 14, 14, '#24301f', 7));
  g.fillStyle = '#0007'; g.fillRect(0, 0, W, 44);
  text(`HP ${'■'.repeat(Math.max(0, p.hp))}   Bombs ${p.bombs}`, 150, 30, 20);
  text(mode === 'campaign' ? `Level ${level + 1}: ${L.name}` : `Survival wave ${wave}`, W / 2, 30, 20);
  text('Score ' + score, W - 100, 30, 20);
  if (boss && !boss.dead) { box(280, 60, 400, 12, '#0008'); box(280, 60, 400 * Math.max(0, boss.hp) / boss.max, 12, '#c83c30'); }
  const msg = { pause: ['Paused', 'Tap or press Enter'], over: ['Mission failed', 'Tap or press Enter for menu'], clear: ['Area secured', 'Tap or press Enter for next level'], win: ['Mabuhay! Island freed', 'Tap or press Enter for menu'] }[state];
  if (msg) { text(msg[0], W / 2, 240, 52, '#f4c542'); text(msg[1], W / 2, 290, 24); }
}
let last = 0;
requestAnimationFrame(function loop(t) {
  const dt = Math.min(.033, (t - last) / 1000); last = t;
  if (state === 'play') update(dt);
  draw(); requestAnimationFrame(loop);
});
