const sand = '#ffc786';
const mint = '#abf4cd';

function polygon(g, points, fill, stroke) {
  g.beginPath();
  points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (stroke) { g.strokeStyle = stroke; g.stroke(); }
}

function ellipse(g, x, y, rx, ry, color) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
}

function line(g, x, y, a, b, color, width = 1) {
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(a, b);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

function label(g, text, x, y, color, size = 11, align = 'left') {
  g.fillStyle = color;
  g.font = '700 ' + size + 'px ui-monospace, monospace';
  g.textAlign = align;
  g.fillText(text, x, y);
}

function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function paintCanyon(g) {
  const sky = g.createLinearGradient(0, 0, 0, 560);
  sky.addColorStop(0, '#613e64');
  sky.addColorStop(.45, '#d48273');
  sky.addColorStop(.76, '#efaa79');
  sky.addColorStop(1, '#a35d5c');
  g.fillStyle = sky;
  g.fillRect(0, 0, 1000, 560);

  const rand = random(461);
  const glow = g.createRadialGradient(733, 172, 30, 733, 172, 175);
  glow.addColorStop(0, '#ffc58c99');
  glow.addColorStop(1, '#ffc58c00');
  ellipse(g, 733, 172, 175, 175, glow);
  ellipse(g, 733, 172, 69, 69, '#ffd798');
  for (let i = 0; i < 48; i++) {
    const x = rand() * 1000, y = 33 + rand() * 220;
    line(g, x, y, x + 1 + rand() * 4, y, '#ffe4b550');
  }
  for (let i = 0; i < 10; i++) {
    const x = rand() * 1030 - 30, y = 110 + rand() * 155;
    const w = 32 + rand() * 112;
    polygon(g, [[x,y], [x+w*.18,y-3], [x+w*.74,y-5], [x+w,y], [x+w*.57,y+2]], '#f8bc9e47');
  }
  polygon(g, [[0,321],[84,305],[126,274],[208,265],[246,303],[314,309],[355,273],
    [434,267],[470,292],[509,309],[580,299],[609,271],[651,259],[704,304],[766,314],
    [812,272],[872,264],[904,292],[1000,301],[1000,560],[0,560]], '#b26e72');
  polygon(g, [[0,227],[93,231],[107,253],[140,258],[164,298],[188,306],[221,369],
    [257,393],[324,421],[431,560],[0,560]], '#8e5462');
  polygon(g, [[1000,218],[955,225],[907,246],[889,268],[852,279],[816,337],[785,351],
    [760,397],[704,428],[659,560],[1000,560]], '#965761');
  polygon(g, [[0,277],[102,275],[132,300],[164,311],[186,342],[216,349],[243,398],
    [289,442],[374,560],[0,560]], '#6b485a');
  polygon(g, [[1000,265],[937,276],[923,297],[874,304],[840,348],[807,362],[788,403],
    [741,438],[688,560],[1000,560]], '#744654');
  polygon(g, [[331,489],[421,444],[477,392],[541,382],[585,402],[622,426],[703,560],[331,560]], '#995961');
  polygon(g, [[382,506],[454,468],[484,430],[548,416],[590,432],[631,475],[664,560],[382,560]], '#804955');
  for (let i = 0; i < 36; i++) {
    const y = 283 + i * 6.4, length = 18 + rand() * 144;
    const left = Math.min(280, (y - 275) * 1.17);
    line(g, Math.max(0, left - length), y - 2, left, y, '#f0a18c32');
    line(g, 1000 - left, y + 2, Math.min(1000, 1000 - left + length), y, '#f0a18c38');
  }
  g.strokeStyle = '#fff2cd20';
  g.lineWidth = 1;
  for (let x = 25; x < 1000; x += 25) {
    for (let y = 75; y < 535; y += 25) {
      g.beginPath(); g.moveTo(x - 1, y); g.lineTo(x + 1, y); g.stroke();
    }
  }
}

function terrainFace(g, rock) {
  const left = Math.max(0, rock.x - rock.w / 2);
  const right = Math.min(1000, rock.x + rock.w / 2);
  const y = rock.y - rock.h / 2;
  const rand = random(Math.floor(rock.x * 27 + 16328));
  const rightFall = right >= 999 ? right : right - 17;
  const leftFall = left <= 0 ? left : left + 19;
  const edge = [[left,y], [right,y], [rightFall,y+27], [rightFall+13,y+53],
    [rightFall-9,560], [leftFall+15,560], [leftFall-6,y+56], [leftFall,y+24]];
  const face = g.createLinearGradient(0, y, 0, 560);
  face.addColorStop(0, '#5c4145');
  face.addColorStop(1, '#2e2a36');
  g.save();
  polygon(g, edge, face);
  g.clip();
  for (let row = 0; row < 10; row++) {
    const v = y + 9 + row * 14;
    polygon(g, [[left,v],[left+(right-left)*.4,v-3],[right,v+5],[right,v+9],
      [left+(right-left)*.4,v+1],[left,v+6]], row % 2 ? '#b56a5b52' : '#dda46d41');
  }
  for (let i = 0; i < 72; i++) {
    const x = left + rand() * (right - left), v = y + 8 + rand() * 120;
    line(g, x, v, x + 2 + rand() * 15, v - 1, '#e1a68233');
  }
  g.restore();
  line(g, left, y, right, y, '#edb67c', 3);
  line(g, left, y + 4, right, y + 4, '#b57558', 2);
}

function bolt(g, x, y, radius = 3) {
  ellipse(g, x, y + .65, radius + .5, radius + .5, '#341f20');
  ellipse(g, x, y, radius, radius, '#d9c5a6');
  line(g, x - radius * .5, y + .6, x + radius * .5, y - .6, '#665553');
}

function metal(g, w, h, top, middle, bottom) {
  const grad = g.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, top);
  grad.addColorStop(.18, middle);
  grad.addColorStop(1, bottom);
  const r = Math.min(5, h / 4);
  g.lineWidth = 1.5;
  polygon(g, [[-w/2+r,-h/2],[w/2-r,-h/2],[w/2,-h/2+r],[w/2,h/2-r],
    [w/2-r,h/2],[-w/2+r,h/2],[-w/2,h/2-r],[-w/2,-h/2+r]], grad, '#32242c');
  line(g, -w / 2 + r + 1, -h / 2 + 1, w / 2 - r - 1, -h / 2 + 1, '#fff0ce91');
}

export function paintPart(g, b) {
  const { x, y, a, w, h, kind } = b;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  if (kind === 'wheel') {
    const r = w / 2;
    ellipse(g, 0, 0, r, r, '#211f26');
    ellipse(g, 0, 0, r * .83, r * .83, '#43414a');
    for (let i = 0; i < 16; i++) {
      g.rotate(Math.PI / 8);
      line(g, r * .81, -1, r * .95, 1, '#a28579', Math.max(1, r / 10));
    }
    ellipse(g, 0, 0, r * .64, r * .64, '#201e26');
    ellipse(g, 0, 0, r * .52, r * .52, '#ba7251');
    ellipse(g, 0, 0, r * .40, r * .40, '#e5ad6d');
    line(g, 0, 0, r * .42, -r * .18, '#524047', 2);
    bolt(g, 0, 0, r * .16);
  } else if (kind === 'beam' || kind === 'ramp') {
    metal(g, w, h, '#fff0bd', '#d98d56', '#844b40');
    g.fillStyle = '#633d3e';
    g.fillRect(-w / 2 + 8, -h * .16, w - 16, h * .33);
    for (let i = -w / 2 + 9; i <= w / 2 - 5; i += Math.max(13, h)) bolt(g, i, 0, h * .14);
  } else if (kind === 'jet') {
    metal(g, w, h, '#ffe787', '#e3864f', '#a04440');
    g.fillStyle = '#472e39';
    g.fillRect(-w/2 + 1, -h * .42, w * .24, h * .84);
    for (let i = -h / 4; i <= h / 4; i += h / 4) line(g, -w / 2 + 2, i, -w / 2 + w * .18, i, '#ffc574');
    polygon(g, [[0,-h*.26],[w*.3,0],[0,h*.26]], '#ffe7a1');
  } else {
    const teal = kind === 'hull';
    metal(g, w, h, teal ? '#d3ffda' : '#ffdc99', teal ? '#6cbaab' : '#db884e', teal ? '#356771' : '#915048');
    g.strokeStyle = teal ? '#315862' : '#814738';
    g.strokeRect(-w * .40, -h * .30, w * .80, h * .60);
    if (!teal) {
      for (const sign of [-1, 1]) line(g, -w * .33, -h * .24 * sign, w * .33, h * .24 * sign, '#f5bd79', Math.min(3, h / 9));
    }
    if (kind === 'cargo') {
      g.fillStyle = '#342e39';
      g.fillRect(-w * .48, -8, w * .96, 16);
      for (let i = -w / 2 + 6; i < w / 2 - 7; i += 11) line(g, i - 3, 7, i + 3, -7, '#ffd16f', 4);
    }
    if (teal) {
      g.fillStyle = '#223d4b';
      g.fillRect(-w*.06, -h*.28, w*.38, h*.37);
      line(g, w * .02, -h*.19, w*.24, -h*.19, '#bdf6dc', 2);
      line(g, w*.43, -h*.22, w*.43, h*.05, '#ffe99e', 3);
      if (w > 60) label(g, 'SW', -w * .29, 4, '#e4ffdd', 13, 'center');
    }
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) bolt(g, dx * w * .42, dy * h * .30, Math.min(2.6, h / 10));
  }
  g.restore();
}

export function paintSite(g, background, world, target) {
  g.drawImage(background, 0, 0);
  for (const rock of [...world.terrain].filter(b => b.kind === 'rock').sort((a,b) => b.y - b.h / 2 - (a.y - a.h / 2))) terrainFace(g, rock);
  for (const rock of world.terrain) if (rock.kind === 'ramp') paintPart(g, rock);
  if (world.name === 'crossing') {
    label(g, 'LAUNCH GANTRY', 333, 484, sand);
    label(g, 'NORTH RIM', 89, 484, sand);
    line(g, 543, 481, 652, 481, '#ffe5ab80');
    label(g, 'GORGE', 596, 501, '#fff0c8', 10, 'center');
  }
  if (!target) return;
  const { x, y, w } = target;
  const glow = g.createLinearGradient(0, y-97, 0, y);
  glow.addColorStop(0, '#b9ffe000');
  glow.addColorStop(1, '#b9ffe043');
  g.fillStyle = glow;
  g.fillRect(x, y - 97, w, 97);
  line(g, x, y - 75, x, y + 3, '#b4f5d390', 2);
  line(g, x + w, y - 75, x + w, y + 3, '#b4f5d390', 2);
  line(g, x, y, x + w, y, mint, 5);
  for (let i = x + 8; i < x + w; i += 12) line(g, i, y + 6, i + 3, y + 2, '#5aa891', 2);
  label(g, world.complete ? '✓  DELIVERED' : target.label, x + w / 2, y + 25, mint, 12, 'center');
}

export function paintJoint(g, p, q, j) {
  const x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
  if (j.axle) return;
  ellipse(g, x, y, 5, 5, j.load > .65 ? '#ff784f' : '#5d3c3b');
  bolt(g, x, y, 2.8);
}

export function paintEffects(g, particles, tracks) {
  for (const track of tracks) {
    for (let i = 1; i < track.length; i++) {
      const p = track[i - 1], q = track[i];
      line(g, p.x, p.y, q.x, q.y, 'rgba(228,255,219,' + i / track.length * .56 + ')', 1.8);
    }
  }
  for (const p of particles) {
    g.globalAlpha = Math.min(1, p.life * 3);
    if (p.kind === 'exhaust' && p.life > .25) {
      line(g, p.x, p.y, p.x - p.vx * .036, p.y - p.vy * .036, p.color, p.size * .75);
    } else ellipse(g, p.x, p.y, p.size, p.size * .69, p.color);
  }
  g.globalAlpha = 1;
}

export function paintGuide(g, p, q, color) {
  g.setLineDash([5, 5]);
  line(g, p.x, p.y, q.x, q.y, color, 2);
  g.setLineDash([]);
  ellipse(g, p.x, p.y, 3, 3, color);
}
