import { body, pin } from './rigid.js';

export const sites = {
  crossing: {
    sector: 'FIELD TEST / 01',
    title: 'The rim crossing',
    objective: 'Drive the survey rover onto the mint pad. Fire the booster up the launch ramp, then brake with A.',
    target: { x: 747, y: 456, w: 180, label: 'RECOVERY PAD' },
    cargo: 'hull',
  },
  salvage: {
    sector: 'FIELD TEST / 02',
    title: 'Controlled demolition',
    objective: 'Drop the striped cargo into the collector. Erase the lower diagonal brace and run the test.',
    target: { x: 429, y: 501, w: 168, label: 'SALVAGE COLLECTOR' },
    cargo: 'cargo',
  },
  yard: {
    sector: 'FREE BUILD',
    title: 'The open yard',
    objective: 'Build a machine from scratch. Rivet parts together, then see what holds under load.',
  },
};

function platform(x, y, w, h) {
  return body('rock', x + w / 2, y + h / 2, w, h, 0, true);
}

function ramp(x1, y1, x2, y2) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  return body('ramp', (x1 + x2) / 2 - Math.sin(angle) * 12,
    (y1 + y2) / 2 + Math.cos(angle) * 12, Math.hypot(x2 - x1, y2 - y1), 24, angle, true);
}

function surveyRover(world, x, y) {
  const hull = body('hull', x, y, 114, 36);
  const rear = body('wheel', x - 41, y + 30, 43, 43);
  const front = body('wheel', x + 42, y + 30, 43, 43);
  const jet = body('jet', x - 71, y - 3, 42, 22);
  world.bodies.push(hull, rear, front, jet);
  world.joints.push(pin(hull, rear, rear.x, rear.y, true), pin(hull, front, front.x, front.y, true),
    pin(hull, jet, x - 53, y - 10), pin(hull, jet, x - 53, y + 5));
}

function scaffold(world) {
  const beams = [
    body('beam', 372, 444, 58, 14, -1.42),
    body('beam', 483, 419, 93, 14, -1.26),
    body('beam', 449, 411, 132, 14, -0.45),
    body('beam', 425, 458, 115, 12, 0.16),
  ];
  world.bodies.push(...beams);
  world.joints.push(pin(beams[0], world.terrain[0], 368, 460),
    pin(beams[1], world.terrain[0], 469, 461),
    pin(beams[0], beams[2], 376, 435),
    pin(beams[1], beams[2], 497, 388),
    pin(beams[0], beams[3], 370, 450),
    pin(beams[1], beams[3], 469, 463));
}

function salvageTower(world) {
  const base = world.terrain[0];
  const left = body('beam', 270, 375, 153, 18, -Math.PI / 2);
  const right = body('beam', 382, 372, 158, 18, -Math.PI / 2);
  const deck = body('beam', 389, 291, 266, 22);
  const brace = body('beam', 326, 375, 180, 14, -0.91);
  const upperLeft = body('beam', 347, 239, 104, 16, -Math.PI / 2);
  const upperRight = body('beam', 440, 239, 104, 16, -Math.PI / 2);
  const top = body('beam', 430, 185, 211, 19);
  const cargo = body('cargo', 523, 144, 57, 60, 0.05);
  const crate = body('block', 382, 148, 46, 50);
  const ballast = body('block', 489, 259, 45, 44);
  world.bodies.push(left, right, deck, brace, upperLeft, upperRight, top, cargo, crate, ballast);
  world.joints.push(pin(left, base, 270, 445), pin(right, base, 382, 445),
    pin(left, deck, 270, 297), pin(right, deck, 382, 297),
    pin(left, brace, 270, 441), pin(right, brace, 382, 305),
    pin(upperLeft, deck, 347, 285), pin(upperRight, deck, 440, 285),
    pin(upperLeft, top, 347, 191), pin(upperRight, top, 440, 191));
}

export function createSite(name) {
  const world = { name, bodies: [], terrain: [], joints: [], tick: 0, hold: 0, complete: false };
  if (name === 'crossing') {
    world.terrain.push(platform(-15, 449, 539, 28), ramp(320, 449, 518, 350), platform(681, 456, 345, 44));
    scaffold(world);
    surveyRover(world, 198, 396);
    world.bodies.push(body('block', 946, 432, 34, 47), body('block', 978, 437, 28, 37));
  } else if (name === 'salvage') {
    world.terrain.push(platform(-15, 449, 420, 40), platform(405, 501, 242, 25), platform(647, 448, 366, 50));
    salvageTower(world);
  } else {
    world.terrain.push(platform(-15, 465, 1030, 70), ramp(675, 465, 830, 404), platform(830, 404, 190, 64));
  }
  return world;
}

export function updateObjective(world) {
  const { target, cargo } = sites[world.name];
  if (!target || world.complete) return;
  const delivered = world.bodies.some(b => b.kind === cargo && b.x > target.x &&
    b.x < target.x + target.w && b.y < target.y && b.y > target.y - 83 &&
    Math.hypot(b.vx, b.vy) < 95);
  world.hold = delivered ? world.hold + 1 : 0;
  if (world.hold >= 45) world.complete = true;
}
