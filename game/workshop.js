import { body, pin, anchor, contains, integrate, STEP, limit } from './rigid.js';
import { createSite, sites, updateObjective } from './sites.js';
import { paintCanyon, paintSite, paintPart, paintJoint, paintEffects, paintGuide } from './illustration.js';
import { toggleSound, playSound } from './sound.js';

const byId = id => document.getElementById(id);
const canvas = byId('field');
const g = canvas.getContext('2d');
const background = document.createElement('canvas');
background.width = 1000;
background.height = 560;
paintCanyon(background.getContext('2d'));

const tools = [
  ['block', 'Crate', 'Click for a crate or drag out its size.'],
  ['wheel', 'Wheel', 'Drag from the center to size a wheel. Rivet it to a chassis to drive.'],
  ['beam', 'Girder', 'Drag between endpoints to set length and angle.'],
  ['hull', 'Chassis', 'Drag to angle a chassis. Rivet wheels to it, then drive with A and D.'],
  ['jet', 'Booster', 'Drag to aim the thrust. Use two rivets to lock its direction. Hold W to fire.'],
  ['rivet', 'Rivet', 'Drag from one part to another or to rock. Start at the desired pivot.'],
  ['grab', 'Grab', 'Drag to reposition in build mode. Drag and fling during a test.'],
  ['erase', 'Erase', 'Click a part or a rivet to remove it.'],
];

let world;
let tool = 'beam';
let running = false;
let primary = null;
let hover = null;
let checkpoint = null;
let undo = [];
let particles = [];
let trails = new Map();
let accumulator = 0;
const keys = new Set();
const buttons = new Map();

function choose(kind) {
  tool = kind;
  primary = null;
  for (const [name, button] of buttons) button.setAttribute('aria-pressed', String(name === kind));
  byId('hint').textContent = tools.find(item => item[0] === kind)[2];
}

for (const [index, [kind, title]] of tools.entries()) {
  const button = document.createElement('button');
  button.className = 'tool';
  const icon = document.createElement('canvas');
  icon.width = 54;
  icon.height = 48;
  icon.setAttribute('aria-hidden', 'true');
  const ctx = icon.getContext('2d');
  const shortcut = document.createElement('kbd');
  shortcut.textContent = index + 1;
  if (index < 5) paintPart(ctx, body(kind, 27, 24, [32, 37, 45, 44, 44][index], [29, 37, 13, 24, 23][index], kind === 'beam' ? -.23 : 0));
  else {
    ctx.textAlign = 'center';
    ctx.font = 'bold 35px system-ui';
    ctx.fillStyle = '#a9e6d0';
    ctx.fillText(['⦿', '✥', '⌫'][index - 5], 27, 36);
  }
  button.append(icon, document.createTextNode(title), shortcut);
  button.addEventListener('click', () => choose(kind));
  buttons.set(kind, button);
  byId('tools').append(button);
}

function clearMotion() {
  particles = [];
  trails = new Map();
  accumulator = 0;
}

function openSite(name) {
  world = createSite(name);
  running = false;
  checkpoint = null;
  primary = null;
  undo = [];
  clearMotion();
  const site = sites[name];
  byId('sector').textContent = site.sector;
  byId('mission').textContent = site.title;
  byId('objective').textContent = site.objective;
  for (const button of document.querySelectorAll('[data-site]')) {
    button.setAttribute('aria-pressed', String(button.dataset.site === name));
  }
  choose(name === 'salvage' ? 'erase' : 'beam');
}

function run() {
  running = !running;
  if (running && !checkpoint) checkpoint = structuredClone(world);
  if (!running) accumulator = 0;
  primary = null;
}

function retry() {
  if (!checkpoint) return;
  world = structuredClone(checkpoint);
  checkpoint = null;
  undo = [];
  running = false;
  primary = null;
  clearMotion();
}

function saveBuild() {
  if (running) return;
  undo.push(structuredClone(world));
  if (undo.length > 28) undo.shift();
}

function undoBuild() {
  if (running || !undo.length) return;
  world = undo.pop();
  primary = null;
  clearMotion();
}

function cursor(event, snapped = false) {
  const bounds = canvas.getBoundingClientRect();
  const x = (event.clientX - bounds.left) * 1000 / bounds.width;
  const y = (event.clientY - bounds.top) * 560 / bounds.height;
  if (!snapped || !byId('snap').checked || event.altKey) return { x, y };
  return { x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10 };
}

function partAt(p, allowRock = false, except = null) {
  const list = allowRock ? [...world.terrain, ...world.bodies] : world.bodies;
  return list.findLast(b => b !== except && contains(b, p.x, p.y));
}

function newPart(start, end) {
  const { x, y } = start;
  const dx = end.x - x, dy = end.y - y;
  const length = Math.hypot(dx, dy);
  const a = length < 10 ? 0 : Math.atan2(dy, dx);
  if (tool === 'wheel') {
    const d = length < 10 ? 44 : limit(length * 2, 24, 100);
    return body(tool, x, y, d, d);
  }
  if (tool === 'block') {
    if (length < 15) return body(tool, x, y, 47, 47);
    return body(tool, x + dx / 2, y + dy / 2, limit(Math.abs(dx), 22, 140), limit(Math.abs(dy), 22, 140));
  }
  if (tool === 'beam') {
    const w = length < 10 ? 96 : limit(length, 30, 345);
    return body(tool, length < 10 ? x : x + Math.cos(a) * w / 2,
      length < 10 ? y : y + Math.sin(a) * w / 2, w, 16, a);
  }
  return body(tool, x, y, tool === 'jet' ? 44 : 106, tool === 'jet' ? 22 : 32, a);
}

function erase(p) {
  const joint = world.joints.findLast(j => {
    const q = anchor(j.a, j.p);
    return Math.hypot(p.x - q.x, p.y - q.y) < 8;
  });
  const part = partAt(p);
  if (!joint && !part) return;
  saveBuild();
  if (joint) world.joints = world.joints.filter(j => j !== joint);
  else {
    world.bodies = world.bodies.filter(b => b !== part);
    world.joints = world.joints.filter(j => j.a !== part && j.b !== part);
    trails.delete(part);
  }
  burst(p.x, p.y, 150, 'break');
}

canvas.addEventListener('pointerdown', event => {
  const p = cursor(event);
  if (event.button === 2 || (event.button === 0 && tool === 'erase')) { erase(p); return; }
  if (event.button !== 0 || primary) return;
  canvas.setPointerCapture(event.pointerId);
  if (tool === 'rivet' || tool === 'grab') {
    const b = partAt(p, tool === 'rivet');
    if (!b) return;
    primary = { start: p, end: p, b, dx: b.x - p.x, dy: b.y - p.y };
    if (tool === 'grab') saveBuild();
  } else {
    const q = cursor(event, true);
    primary = { start: q, end: q };
  }
});
canvas.addEventListener('contextmenu', event => event.preventDefault());
canvas.addEventListener('pointermove', event => {
  const raw = tool === 'grab' || tool === 'rivet' || tool === 'erase';
  hover = cursor(event, !raw);
  if (!primary) return;
  primary.end = hover;
  if (tool === 'grab' && !running) {
    primary.b.x = hover.x + primary.dx;
    primary.b.y = hover.y + primary.dy;
    primary.b.vx = primary.b.vy = primary.b.spin = 0;
  }
});
canvas.addEventListener('pointerleave', () => { hover = null; });
canvas.addEventListener('pointercancel', () => { primary = null; });
canvas.addEventListener('pointerup', event => {
  if (!primary || event.button !== 0) return;
  const { start, b } = primary;
  primary = null;
  if (tool === 'grab') return;
  if (tool === 'rivet') {
    const c = partAt(cursor(event), true, b);
    if (!c || (c.fixed && b.fixed)) return;
    const wheel = b.r ? b : c.r ? c : null;
    const axle = Boolean(wheel && !b.fixed && !c.fixed && !(b.r && c.r));
    const p = wheel ?? start;
    if (Math.hypot(b.x - c.x, b.y - c.y) > b.bound + c.bound + 58) return;
    if (world.joints.some(j => ((j.a === b && j.b === c) || (j.a === c && j.b === b)) &&
      Math.hypot(anchor(j.a, j.p).x - p.x, anchor(j.a, j.p).y - p.y) < 6)) return;
    saveBuild();
    world.joints.push(pin(b, c, p.x, p.y, axle));
  } else {
    if (world.bodies.length >= 100) return;
    saveBuild();
    world.bodies.push(newPart(start, cursor(event, true)));
  }
  playSound('build');
});

for (const button of document.querySelectorAll('[data-site]')) {
  button.addEventListener('click', () => openSite(button.dataset.site));
}
byId('run').addEventListener('click', run);
byId('retry').addEventListener('click', retry);
byId('reset').addEventListener('click', () => openSite(world.name));
byId('sound').addEventListener('click', () => {
  const enabled = toggleSound();
  byId('sound').textContent = enabled ? 'Sound on' : 'Sound off';
  byId('sound').setAttribute('aria-pressed', String(enabled));
});

window.addEventListener('keydown', event => {
  if (event.code === 'Space' && event.target instanceof HTMLInputElement) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp'].includes(event.code)) event.preventDefault();
  keys.add(event.code);
  if (event.repeat) return;
  const digit = /^Digit([1-8])$/.exec(event.code);
  if (digit) choose(tools[Number(digit[1]) - 1][0]);
  if (event.code === 'Space') run();
  if (event.code === 'KeyZ') undoBuild();
  if (event.code === 'KeyF' && !running) {
    checkpoint ??= structuredClone(world);
    advance();
  }
  if (event.code === 'Escape') primary = null;
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => { keys.clear(); primary = null; });

function burst(x, y, power, kind) {
  const exhaust = kind === 'exhaust';
  const count = exhaust ? 5 : Math.floor(limit(power / 23, 5, 17));
  for (let i = 0; i < count; i++) {
    const angle = exhaust ? power + Math.PI + (Math.random() - .5) * .7 : Math.random() * Math.PI * 2;
    const speed = exhaust ? 100 + Math.random() * 230 : 19 + Math.random() * Math.min(175, power);
    const colors = exhaust ? ['#f9daa1','#ffd465','#ff974a','#ffecc1','#f15d4d'] : ['#ffe8a4','#d28f64','#fdb366'];
    particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: .23 + Math.random() * .48, size: 1 + Math.random() * (exhaust ? 4 : 3),
      color: colors[i % colors.length], kind,
    });
  }
  playSound(kind, power);
}

function advance() {
  if (primary?.b && tool === 'grab') {
    const { b, end, dx, dy } = primary;
    b.vx += limit((end.x + dx - b.x) * 40 - b.vx * 8, -7500, 7500) * STEP;
    b.vy += limit((end.y + dy - b.y) * 40 - b.vy * 8, -7500, 7500) * STEP;
  }
  const drive = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  const fire = keys.has('KeyW') || keys.has('ArrowUp');
  integrate(world, { drive, fire }, burst);
  for (const b of trails.keys()) if (!world.bodies.includes(b)) trails.delete(b);
  for (const b of world.bodies) {
    if (b.kind !== 'hull' && b.kind !== 'cargo') continue;
    const track = trails.get(b) ?? [];
    if (world.tick % 5 === 0 && Math.hypot(b.vx, b.vy) > 130) track.push({ x: b.x, y: b.y - 6, t: world.tick });
    while (track.length && track[0].t + 65 < world.tick) track.shift();
    trails.set(b, track);
  }
  for (const p of particles) {
    p.x += p.vx * STEP;
    p.y += p.vy * STEP;
    p.vy += (p.kind === 'exhaust' ? -28 : 195) * STEP;
    p.life -= STEP;
  }
  particles = particles.filter(p => p.life > 0).slice(-650);
  const complete = world.complete;
  updateObjective(world);
  if (world.complete && !complete) playSound('success');
}

function draw() {
  paintSite(g, background, world, sites[world.name].target);
  paintEffects(g, particles, trails.values());
  for (const b of world.bodies) paintPart(g, b);
  for (const j of world.joints) paintJoint(g, anchor(j.a, j.p), anchor(j.b, j.q), j);
  if (primary && (tool === 'rivet' || tool === 'grab')) {
    paintGuide(g, primary.start, primary.end, '#bdf5dc');
  }
  if (hover && !['rivet', 'grab', 'erase'].includes(tool)) {
    g.globalAlpha = primary ? .76 : .40;
    paintPart(g, newPart(primary?.start ?? hover, primary?.end ?? hover));
    g.globalAlpha = 1;
    if (primary) paintGuide(g, primary.start, primary.end, '#faffdb');
  }
}

function setText(id, text) {
  const element = byId(id);
  if (element.textContent !== text) element.textContent = text;
}

function updateDisplay() {
  setText('mode', running ? '● LIVE TEST' : '● BUILD MODE');
  byId('mode').classList.toggle('live', running);
  byId('run').classList.toggle('running', running);
  const runLabel = running ? 'Pause test' : 'Run test';
  if (byId('run').dataset.label !== runLabel) {
    byId('run').dataset.label = runLabel;
    byId('run').firstElementChild.textContent = running ? 'Ⅱ' : '▶';
    byId('run').childNodes[1].textContent = ' ' + runLabel + ' ';
  }
  setText('clock', (world.tick * STEP).toFixed(2).padStart(5, '0') + ' s');
  setText('count', world.bodies.length + ' PARTS  /  ' + world.joints.length + ' JOINTS');
  const peak = Math.max(0, ...world.bodies.map(b => Math.hypot(b.vx, b.vy)));
  setText('speed', (peak / 40).toFixed(1) + ' m/s  PEAK');
  const site = sites[world.name];
  const missing = site.cargo && !world.bodies.some(b => b.kind === site.cargo);
  setText('progress', world.complete ? '✓ CONTRACT COMPLETE' : missing ? 'CARGO LOST · RETRY' :
    world.hold ? 'VERIFYING DELIVERY…' : site.target ? '○ AWAITING DELIVERY' : 'NO CONTRACT');
}

let previous = performance.now();
function frame(now) {
  const elapsed = limit((now - previous) / 1000, 0, .05);
  previous = now;
  if (running) {
    accumulator += elapsed * (byId('slow').checked ? .25 : 1);
    while (accumulator >= STEP) {
      advance();
      accumulator -= STEP;
    }
  }
  draw();
  updateDisplay();
  requestAnimationFrame(frame);
}

openSite('crossing');
requestAnimationFrame(frame);
