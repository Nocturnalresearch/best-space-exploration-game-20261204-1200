// NOVA DRIFT — entities: the ship, asteroids, void mites, particles,
// pickups and floating score text. Creation, update and draw for each.
import { CFG } from './config.js';

export function makeShip(x, y) {
  return {
    kind: 'ship',
    x, y,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,   // ship nose points at the mouse
    radius: CFG.SHIP_RADIUS,
    thrusting: false,
    boosting: false,
    boostCooldown: 0,
    invuln: 0,
    engineFlame: 0,
  };
}

export function updateShip(ship, thrust, boosting, dt, fuel) {
  const canBoost = boosting && fuel > 1 && ship.boostCooldown <= 0;
  const accel = CFG.SHIP_THRUST * (canBoost ? CFG.SHIP_BOOST_MULT : 1);
  const maxSpeed = canBoost ? CFG.SHIP_BOOST_MAX_SPEED : CFG.SHIP_MAX_SPEED;
  if (thrust.active) {
    ship.vx += thrust.x * accel * dt;
    ship.vy += thrust.y * accel * dt;
    ship.thrusting = true;
    ship.engineFlame = 1;
  } else {
    ship.thrusting = false;
    ship.engineFlame = Math.max(0, ship.engineFlame - dt * 4);
  }
  ship.boosting = canBoost;
  if (canBoost) ship.boostCooldown = CFG.BOOST_COOLDOWN;
  ship.boostCooldown = Math.max(0, ship.boostCooldown - dt);
  // Drag: exponential damping, frame-rate independent.
  const damp = Math.exp(-CFG.SHIP_DRAG * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > maxSpeed) {
    ship.vx *= maxSpeed / speed;
    ship.vy *= maxSpeed / speed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(40, Math.min(CFG.WORLD_W - 40, ship.x));
  ship.y = Math.max(40, Math.min(CFG.WORLD_H - 40, ship.y));
  ship.invuln = Math.max(0, ship.invuln - dt);
}

export function drawShip(ctx, ship, time) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  // Blink while invulnerable after a hit.
  if (ship.invuln > 0 && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.35;
  // Engine flame.
  if (ship.engineFlame > 0) {
    const len = 20 + Math.random() * 10 + (ship.boosting ? 14 : 0);
    ctx.fillStyle = ship.boosting ? '#7dd7ff' : '#ff9f43';
    ctx.beginPath();
    ctx.moveTo(-13, -5);
    ctx.lineTo(-13 - len * ship.engineFlame, 0);
    ctx.lineTo(-13, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a swept survey dart.
  ctx.fillStyle = '#dfe9ff';
  ctx.strokeStyle = '#7dd7ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cockpit.
  ctx.fillStyle = '#7dd7ff';
  ctx.beginPath();
  ctx.arc(6, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  // Survey dish on the nose.
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(20, 0, 3.5, -Math.PI / 2.4, Math.PI / 2.4);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- asteroids
// kind 'rock'  = mineable survey target (part of a ferric field)
// kind 'hazard' = drifting rock that damages on collision
export function makeAsteroid(x, y, r, kind, rng) {
  return {
    kind,
    x, y, r,
    vx: rng.range(-1, 1) * rng.range(CFG.ASTEROID_SPEED_MIN, CFG.ASTEROID_SPEED_MAX),
    vy: rng.range(-1, 1) * rng.range(CFG.ASTEROID_SPEED_MIN, CFG.ASTEROID_SPEED_MAX),
    rot: rng.angle(),
    rotSpeed: rng.range(-0.6, 0.6),
    verts: Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2;
      const rr = r * rng.range(0.72, 1.12);
      return { x: Math.cos(a) * rr, y: Math.sin(a) * rr };
    }),
    surveyed: false,
    surveyProgress: 0,
    ore: kind === 'rock' ? CFG.ROCK_ORE : 0,
    grazed: false,   // already paid a graze bonus for this pass
    flash: 0,
  };
}

export function updateAsteroid(a, dt, speedMult) {
  a.x += a.vx * speedMult * dt;
  a.y += a.vy * speedMult * dt;
  a.rot += a.rotSpeed * dt;
  a.flash = Math.max(0, a.flash - dt * 3);
  // Bounce off the sector bounds.
  if (a.x < a.r) { a.x = a.r; a.vx = Math.abs(a.vx); }
  if (a.x > CFG.WORLD_W - a.r) { a.x = CFG.WORLD_W - a.r; a.vx = -Math.abs(a.vx); }
  if (a.y < a.r) { a.y = a.r; a.vy = Math.abs(a.vy); }
  if (a.y > CFG.WORLD_H - a.r) { a.y = CFG.WORLD_H - a.r; a.vy = -Math.abs(a.vy); }
}

export function drawAsteroid(ctx, a) {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.rot);
  const base = a.kind === 'rock' ? '#8a7a63' : '#6e6a72';
  const edge = a.kind === 'rock' ? '#ff9f43' : '#9a94a3';
  ctx.beginPath();
  a.verts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
  ctx.closePath();
  ctx.fillStyle = base;
  ctx.fill();
  ctx.strokeStyle = a.surveyed ? '#7dff9e' : edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Crater dots.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.arc(-a.r * 0.3, a.r * 0.15, a.r * 0.22, 0, Math.PI * 2);
  ctx.arc(a.r * 0.35, -a.r * 0.3, a.r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  if (a.flash > 0) {
    ctx.globalAlpha = a.flash;
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // Survey progress ring while beaming / after survey.
  if (a.surveyProgress > 0 && !a.surveyed) {
    ctx.save();
    ctx.strokeStyle = '#7dd7ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(a.x, a.y, a.r + 10, -Math.PI / 2, -Math.PI / 2 + a.surveyProgress * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------- void mites
export function makeMite(x, y) {
  return {
    kind: 'mite',
    x, y,
    vx: 0, vy: 0,
    r: CFG.MITE_RADIUS,
    wobble: Math.random() * Math.PI * 2,
    nibbleCooldown: 0,
  };
}

export function updateMite(m, ship, speed, dt, time) {
  const dx = ship.x - m.x;
  const dy = ship.y - m.y;
  const d = Math.hypot(dx, dy) || 1;
  const wob = Math.sin(time * 5 + m.wobble) * 0.5;
  const ax = (dx / d) * speed + -dy / d * wob * 40;
  const ay = (dy / d) * speed + dx / d * wob * 40;
  m.vx += ax * dt * 2.2;
  m.vy += ay * dt * 2.2;
  const sp = Math.hypot(m.vx, m.vy);
  const max = speed * 1.15;
  if (sp > max) {
    m.vx *= max / sp;
    m.vy *= max / sp;
  }
  m.x += m.vx * dt;
  m.y += m.vy * dt;
  m.nibbleCooldown = Math.max(0, m.nibbleCooldown - dt);
}

export function drawMite(ctx, m, time) {
  ctx.save();
  ctx.translate(m.x, m.y);
  const pulse = 1 + Math.sin(time * 9 + m.wobble) * 0.15;
  ctx.scale(pulse, pulse);
  // Spiky little creature: dark body, violet glow, red eye.
  ctx.shadowColor = '#c77dff';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#3d1a5c';
  ctx.strokeStyle = '#c77dff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rr = i % 2 === 0 ? m.r + 4 : m.r - 2;
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ff5d5d';
  ctx.beginPath();
  ctx.arc(3, -2, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- particles
export function spawnParticles(list, x, y, color, n, speed, life) {
  for (let i = 0; i < n; i++) {
    if (list.length >= CFG.PARTICLE_MAX) return;
    const a = Math.random() * Math.PI * 2;
    const s = (0.3 + Math.random() * 0.7) * speed;
    list.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: life * (0.5 + Math.random() * 0.5),
      maxLife: life,
      size: 1.5 + Math.random() * 2.5,
      color,
    });
  }
}

export function updateParticles(list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) {
      list.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-1.5 * dt);
    p.vy *= Math.exp(-1.5 * dt);
  }
}

export function drawParticles(ctx, list) {
  for (const p of list) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- pickups
export function makePickup(x, y, kind) {
  return { kind, x, y, r: 12, bob: Math.random() * Math.PI * 2, life: 14 };
}

export function updatePickup(p, dt, time) {
  p.bob += dt;
  p.life -= dt;
}

export function drawPickup(ctx, p, time) {
  const y = p.y + Math.sin(time * 3 + p.bob) * 3;
  ctx.save();
  ctx.translate(p.x, y);
  ctx.shadowColor = p.kind === 'fuel' ? '#7dd7ff' : '#ffd166';
  ctx.shadowBlur = 10;
  if (p.kind === 'fuel') {
    // Fuel canister.
    ctx.fillStyle = '#1b6f9e';
    ctx.strokeStyle = '#7dd7ff';
    ctx.lineWidth = 2;
    ctx.fillRect(-7, -9, 14, 18);
    ctx.strokeRect(-7, -9, 14, 18);
    ctx.fillStyle = '#7dd7ff';
    ctx.fillRect(-4, -4, 8, 8);
  } else {
    // Credit shard.
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 0);
    ctx.lineTo(0, 10);
    ctx.lineTo(-7, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- floating text
export function makeFloatText(x, y, text, color) {
  return { x, y, text, color: color || '#ffffff', life: 1.4, maxLife: 1.4 };
}

export function updateFloatTexts(list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const t = list[i];
    t.life -= dt;
    t.y -= 34 * dt;
    if (t.life <= 0) list.splice(i, 1);
  }
}

export function drawFloatTexts(ctx, list) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 17px monospace';
  for (const t of list) {
    ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.restore();
}
