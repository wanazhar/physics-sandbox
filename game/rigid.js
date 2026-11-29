export const STEP = 1 / 120;
export const limit = (x, low, high) => Math.max(low, Math.min(high, x));
const cross = (ax, ay, bx, by) => ax * by - ay * bx;

export function body(kind, x, y, w, h, a = 0, fixed = false) {
  const r = kind === 'wheel' ? w / 2 : 0;
  const mass = w * h / (kind === 'beam' ? 1000 : 780);
  return {
    kind, x, y, w, h, a, r, fixed,
    inv: fixed ? 0 : 1 / mass,
    inertia: fixed ? 0 : 1 / (mass * (r ? r * r / 2 : (w * w + h * h) / 12)),
    vx: 0, vy: 0, spin: 0,
    bound: r || Math.hypot(w, h) / 2,
  };
}

function offset(b, x, y) {
  const c = Math.cos(b.a), s = Math.sin(b.a);
  return { x: c * x - s * y, y: s * x + c * y };
}

function local(b, x, y) {
  const c = Math.cos(b.a), s = Math.sin(b.a);
  return { x: (x - b.x) * c + (y - b.y) * s, y: (y - b.y) * c - (x - b.x) * s };
}

export function contains(b, x, y) {
  const p = local(b, x, y);
  return b.r ? Math.hypot(p.x, p.y) <= b.r : Math.abs(p.x) <= b.w / 2 && Math.abs(p.y) <= b.h / 2;
}

export function pin(a, b, x, y, axle = false) {
  return { a, b, p: local(a, x, y), q: local(b, x, y), axle, load: 0, broken: false };
}

export function anchor(b, p) {
  const v = offset(b, p.x, p.y);
  return { x: v.x + b.x, y: v.y + b.y };
}

function shape(b) {
  if (b.r) return { vertices: [], axes: [] };
  const u = offset(b, 1, 0), v = { x: -u.y, y: u.x };
  const vertices = [[-1,-1], [1,-1], [1,1], [-1,1]].map(([sx, sy]) => ({
    x: b.x + sx * b.w / 2 * u.x + sy * b.h / 2 * v.x,
    y: b.y + sx * b.w / 2 * u.y + sy * b.h / 2 * v.y,
  }));
  return { vertices, axes: [u, v] };
}

function interval(b, geometry, x, y) {
  if (b.r) {
    const d = b.x * x + b.y * y;
    return [d - b.r, d + b.r];
  }
  let low = Infinity, high = -Infinity;
  for (const p of geometry.vertices) {
    const d = p.x * x + p.y * y;
    low = Math.min(low, d);
    high = Math.max(high, d);
  }
  return [low, high];
}

function support(b, geometry, nx, ny, plane) {
  if (b.r) {
    const d = b.x * -ny + b.y * nx;
    return [d, d];
  }
  let low = Infinity, high = -Infinity;
  for (const p of geometry.vertices) {
    if (Math.abs(p.x * nx + p.y * ny - plane) > 1.5) continue;
    const d = p.x * -ny + p.y * nx;
    low = Math.min(low, d);
    high = Math.max(high, d);
  }
  return [low, high];
}

function contact(a, b, ga, gb) {
  const axes = [...ga.axes, ...gb.axes];
  if (a.r || b.r) {
    const circle = a.r ? a : b;
    const other = a.r ? b : a;
    const vertices = a.r ? gb.vertices : ga.vertices;
    let closest = other, min = Infinity;
    for (const p of vertices) {
      const distance = (p.x - circle.x) ** 2 + (p.y - circle.y) ** 2;
      if (distance < min) { min = distance; closest = p; }
    }
    const dx = closest.x - circle.x, dy = closest.y - circle.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.001) axes.push({ x: dx / d, y: dy / d });
    if (!axes.length) axes.push({ x: 1, y: 0 });
  }
  let depth = Infinity, nx = 1, ny = 0;
  for (const axis of axes) {
    const [al, ah] = interval(a, ga, axis.x, axis.y);
    const [bl, bh] = interval(b, gb, axis.x, axis.y);
    const overlap = Math.min(ah - bl, bh - al);
    if (overlap <= 0) return null;
    if (overlap >= depth) continue;
    depth = overlap;
    const sign = ah - bl < bh - al ? 1 : -1;
    nx = axis.x * sign;
    ny = axis.y * sign;
  }
  const [, high] = interval(a, ga, nx, ny);
  const [low] = interval(b, gb, nx, ny);
  const [al, ah] = support(a, ga, nx, ny, high);
  const [bl, bh] = support(b, gb, nx, ny, low);
  const t0 = Math.max(al, bl), t1 = Math.min(ah, bh);
  const plane = (high + low) / 2;
  const tangents = t1 - t0 > 10 ? [t0, t1] : [(t0 + t1) / 2];
  return {
    a, b, nx, ny, depth,
    points: tangents.map(t => ({ x: nx * plane - ny * t, y: ny * plane + nx * t, n: 0, f: 0, bounce: null })),
  };
}

function apply(b, x, y, jx, jy) {
  b.vx += jx * b.inv;
  b.vy += jy * b.inv;
  b.spin += cross(x, y, jx, jy) * b.inertia;
}

function axisTerms(a, b, p, q, nx, ny) {
  const ap = cross(p.x, p.y, nx, ny), bq = cross(q.x, q.y, nx, ny);
  return {
    speed: (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + bq * b.spin - ap * a.spin,
    effective: a.inv + b.inv + ap * ap * a.inertia + bq * bq * b.inertia,
  };
}

function pairImpulse(a, b, p, q, nx, ny, impulse) {
  apply(a, p.x, p.y, -nx * impulse, -ny * impulse);
  apply(b, q.x, q.y, nx * impulse, ny * impulse);
}

function prepareContact(c, hit) {
  const { a, b, nx, ny } = c;
  for (const point of c.points) {
    point.p = { x: point.x - a.x, y: point.y - a.y };
    point.q = { x: point.x - b.x, y: point.y - b.y };
    const normal = axisTerms(a, b, point.p, point.q, nx, ny);
    point.bounce = normal.speed < -90 ? -normal.speed * 0.14 : 0;
    if (normal.speed < -115) hit(point.x, point.y, -normal.speed, 'impact');
  }
  if (c.points.length === 2) {
    const [left, right] = c.points;
    c.coupling = a.inv + b.inv +
      cross(left.p.x, left.p.y, nx, ny) * cross(right.p.x, right.p.y, nx, ny) * a.inertia +
      cross(left.q.x, left.q.y, nx, ny) * cross(right.q.x, right.q.y, nx, ny) * b.inertia;
  }
}

function setNormal(c, point, n) {
  pairImpulse(c.a, c.b, point.p, point.q, c.nx, c.ny, n - point.n);
  point.n = n;
}

function solveContact(c) {
  const { a, b, nx, ny, depth, points } = c;
  const bias = Math.min(110, Math.max(0, depth - 0.4) * 22);
  const first = points[0], second = points[1];
  const n1 = axisTerms(a, b, first.p, first.q, nx, ny);
  const rhs1 = bias + first.bounce - n1.speed;
  if (second) {
    // Solve both edge contacts together so a level stack receives balanced impulses.
    const n2 = axisTerms(a, b, second.p, second.q, nx, ny);
    const rhs2 = bias + second.bounce - n2.speed;
    const k = c.coupling;
    const determinant = n1.effective * n2.effective - k * k;
    const j1 = first.n + (rhs1 * n2.effective - rhs2 * k) / determinant;
    const j2 = second.n + (rhs2 * n1.effective - rhs1 * k) / determinant;
    if (j1 >= 0 && j2 >= 0) {
      setNormal(c, first, j1);
      setNormal(c, second, j2);
    } else {
      const left = Math.max(0, first.n + (rhs1 + k * second.n) / n1.effective);
      const right = Math.max(0, second.n + (rhs2 + k * first.n) / n2.effective);
      const keepLeft = rhs2 + n2.effective * second.n <= k * (left - first.n);
      setNormal(c, first, keepLeft ? left : 0);
      setNormal(c, second, keepLeft ? 0 : right);
    }
  } else setNormal(c, first, Math.max(0, first.n + rhs1 / n1.effective));
  for (const point of points) {
    const { p, q } = point;
    const tangent = axisTerms(a, b, p, q, -ny, nx);
    const friction = point.n * (a.r || b.r ? 1.05 : 0.65);
    const f = limit(point.f - tangent.speed / tangent.effective, -friction, friction);
    pairImpulse(a, b, p, q, -ny, nx, f - point.f);
    point.f = f;
  }
}

function solvePin(j, drive, hit) {
  const { a, b } = j;
  const p = offset(a, j.p.x, j.p.y), q = offset(b, j.q.x, j.q.y);
  const dx = b.x + q.x - a.x - p.x, dy = b.y + q.y - a.y - p.y;
  if (Math.hypot(dx, dy) > (j.axle ? 30 : 23)) {
    j.broken = true;
    hit(a.x + p.x, a.y + p.y, 280, 'break');
    return;
  }
  const x = axisTerms(a, b, p, q, 1, 0);
  const ix = -(x.speed + dx * 30) / x.effective;
  pairImpulse(a, b, p, q, 1, 0, ix);
  const y = axisTerms(a, b, p, q, 0, 1);
  const iy = -(y.speed + dy * 30) / y.effective;
  pairImpulse(a, b, p, q, 0, 1, iy);
  j.load = Math.min(1, Math.max(j.load, Math.hypot(ix, iy) / 260));
  if (j.axle && drive) {
    const wheelSign = b.r ? 1 : -1;
    const motor = limit((drive * wheelSign * 15 - (b.spin - a.spin)) / (a.inertia + b.inertia), -130, 130);
    a.spin -= motor * a.inertia;
    b.spin += motor * b.inertia;
  }
}

export function integrate(world, controls, hit) {
  const { bodies, terrain, joints } = world;
  for (const b of bodies) {
    b.vy += 570 * STEP;
    if (b.kind === 'jet' && controls.fire) {
      b.vx += Math.cos(b.a) * 3100 * STEP;
      b.vy += Math.sin(b.a) * 3100 * STEP;
      if (world.tick % 2 === 0) hit(b.x - Math.cos(b.a) * 23, b.y - Math.sin(b.a) * 23, b.a, 'exhaust');
    }
    b.vx *= 0.9995;
    b.vy *= 0.9995;
    b.spin *= 0.997;
    b.x += limit(b.vx, -1500, 1500) * STEP;
    b.y += limit(b.vy, -1500, 1500) * STEP;
    b.a += limit(b.spin, -36, 36) * STEP;
  }
  const all = [...bodies, ...terrain];
  const shapes = all.map(shape);
  const linked = new Map();
  for (const j of joints) {
    if (j.broken) continue;
    if (!linked.has(j.a)) linked.set(j.a, new Set());
    linked.get(j.a).add(j.b);
    j.load *= 0.90;
  }
  const contacts = [];
  for (let i = 0; i < bodies.length; i++) {
    const a = all[i];
    for (let k = i + 1; k < all.length; k++) {
      const b = all[k];
      if (Math.abs(a.x - b.x) > a.bound + b.bound || Math.abs(a.y - b.y) > a.bound + b.bound) continue;
      if (linked.get(a)?.has(b) || linked.get(b)?.has(a)) continue;
      const c = contact(a, b, shapes[i], shapes[k]);
      if (c) {
        prepareContact(c, hit);
        contacts.push(c);
      }
    }
  }
  for (let pass = 0; pass < 8; pass++) {
    for (const c of contacts) solveContact(c);
    for (const j of joints) if (!j.broken) solvePin(j, controls.drive, hit);
  }
  world.bodies = bodies.filter(b => b.y < 850 && b.y > -1200 && b.x > -350 && b.x < 1350);
  const present = new Set([...world.bodies, ...terrain]);
  world.joints = joints.filter(j => !j.broken && present.has(j.a) && present.has(j.b));
  world.tick++;
}
