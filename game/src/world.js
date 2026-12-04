// NOVA DRIFT — sector generation: planets, asteroid fields, the derelict
// station, the anomaly, the warp gate, and solar flare events. Also the
// minimap data the HUD draws from.
import { CFG, sectorQuota, sectorTuning } from './config.js';
import { makeAsteroid, makeMite } from './entities.js';
import { makeRng, sectorSeed } from './random.js';

const PLANET_DEFS = [
  { name: 'Thale', base: '#2fae7d', deep: '#123f6e', glow: '#5fe3b0', r: 120 },
  { name: 'Vireo', base: '#c97b2e', deep: '#5e2f14', glow: '#ffb35c', r: 95 },
  { name: 'Caldera', base: '#7d5cff', deep: '#2a165e', glow: '#b79bff', r: 105 },
  { name: 'Halcyon', base: '#3fa7c9', deep: '#123a52', glow: '#8fdcff', r: 88 },
];

export function sectorName(sector) {
  return CFG.SECTOR_NAMES[(sector - 1) % CFG.SECTOR_NAMES.length];
}

// A site the player can survey (and sometimes mine or dock at).
// kind: 'planet' | 'station' | 'anomaly' | 'field' (a field is a group of
// mineable rocks; the rocks themselves are the survey targets).
export function genSector(sector, runSeed) {
  const rng = makeRng(sectorSeed(runSeed, sector));
  const tune = sectorTuning(sector);
  const margin = 420;

  const randPos = (minDistFromOthers, others) => {
    for (let tries = 0; tries < 60; tries++) {
      const x = rng.range(margin, CFG.WORLD_W - margin);
      const y = rng.range(margin, CFG.WORLD_H - margin);
      if (others.every((o) => Math.hypot(o.x - x, o.y - y) > minDistFromOthers)) {
        return { x, y };
      }
    }
    return { x: rng.range(margin, CFG.WORLD_W - margin), y: rng.range(margin, CFG.WORLD_H - margin) };
  };

  const placed = [];
  const sites = [];

  // Verdant planets.
  for (let i = 0; i < tune.planets; i++) {
    const def = PLANET_DEFS[rng.int(0, PLANET_DEFS.length - 1)];
    const p = randPos(700, placed);
    placed.push(p);
    sites.push({
      kind: 'planet',
      name: def.name,
      x: p.x, y: p.y, r: def.r,
      base: def.base, deep: def.deep, glow: def.glow,
      surveyed: false,
      surveyProgress: 0,
      orbitAngle: rng.angle(),
      shieldR: def.r + 90,   // shelter from solar flares
    });
  }

  // Ferric asteroid fields: clusters of mineable rocks.
  const rocks = [];
  for (let f = 0; f < tune.fields; f++) {
    const c = randPos(650, placed);
    placed.push(c);
    const count = rng.int(4, 6);
    for (let i = 0; i < count; i++) {
      const a = rng.angle();
      const d = rng.range(0, 190);
      rocks.push(makeAsteroid(
        Math.max(60, Math.min(CFG.WORLD_W - 60, c.x + Math.cos(a) * d)),
        Math.max(60, Math.min(CFG.WORLD_H - 60, c.y + Math.sin(a) * d)),
        rng.range(20, 34), 'rock', rng,
      ));
    }
  }

  // Derelict station Kestrel-9.
  const st = randPos(650, placed);
  placed.push(st);
  sites.push({
    kind: 'station',
    name: 'Kestrel-9',
    x: st.x, y: st.y, r: 64,
    surveyed: false,
    surveyProgress: 0,
    used: false,      // docked this sector already
    rot: rng.angle(),
  });

  // The Whisper Nebula anomaly.
  const an = randPos(650, placed);
  placed.push(an);
  sites.push({
    kind: 'anomaly',
    name: 'Whisper Nebula',
    x: an.x, y: an.y, r: 110,
    surveyed: false,
    surveyProgress: 0,
    pulse: rng.angle(),
    mitesSpawned: false,
  });

  // Drifting hazard asteroids, scattered everywhere.
  const hazards = [];
  for (let i = 0; i < tune.hazardAsteroids; i++) {
    hazards.push(makeAsteroid(
      rng.range(120, CFG.WORLD_W - 120),
      rng.range(120, CFG.WORLD_H - 120),
      rng.range(CFG.ASTEROID_MIN_R, CFG.ASTEROID_MAX_R), 'hazard', rng,
    ));
  }

  // Warp gate: sits at the far edge of the sector, opens when the quota
  // is met. The player spawns near the opposite edge.
  const gate = {
    x: CFG.WORLD_W - 260,
    y: rng.range(500, CFG.WORLD_H - 500),
    r: 70,
    open: false,
    spin: 0,
  };

  const spawn = { x: 320, y: CFG.WORLD_H / 2 + rng.range(-200, 200) };

  return {
    sector,
    name: sectorName(sector),
    quota: sectorQuota(sector),
    sites,
    rocks,
    hazards,
    mites: [],
    gate,
    spawn,
    tune,
    flare: { nextIn: tune.flarePeriod * 0.6, phase: 'idle', t: 0, x: 0 },
    starSeed: sectorSeed(runSeed, sector + 1000),
  };
}

// Solar flare state machine: idle -> warning -> wave -> idle.
// The wave is a bright vertical band sweeping left to right across the
// sector; planets shield the ship while it passes.
export function updateFlare(world, dt, time) {
  const f = world.flare;
  if (f.phase === 'idle') {
    f.nextIn -= dt;
    if (f.nextIn <= 0) {
      f.phase = 'warn';
      f.t = CFG.FLARE_WARN;
    }
  } else if (f.phase === 'warn') {
    f.t -= dt;
    if (f.t <= 0) {
      f.phase = 'wave';
      f.x = -200;
      f.t = (CFG.WORLD_W + 400) / CFG.FLARE_SPEED;
    }
  } else if (f.phase === 'wave') {
    f.x += CFG.FLARE_SPEED * dt;
    f.t -= dt;
    if (f.t <= 0) {
      f.phase = 'idle';
      f.nextIn = world.tune.flarePeriod;
    }
  }
}

export function flareHitsShip(world, ship) {
  const f = world.flare;
  if (f.phase !== 'wave') return false;
  if (Math.abs(ship.x - f.x) > 130) return false;
  // Sheltered behind a planet?
  for (const s of world.sites) {
    if (s.kind === 'planet' && Math.hypot(ship.x - s.x, ship.y - s.y) < s.shieldR) {
      return false;
    }
  }
  return true;
}

// Spawn the void mites an anomaly releases when it is scanned.
export function spawnAnomalyMites(world, site, rng) {
  const n = CFG.MITE_SPAWN_PER_ANOMALY + Math.min(3, world.sector - 1);
  for (let i = 0; i < n; i++) {
    const a = rng.angle();
    world.mites.push(makeMite(
      site.x + Math.cos(a) * (site.r + 30),
      site.y + Math.sin(a) * (site.r + 30),
    ));
  }
}

// Minimap markers for the HUD: [x, y, colour, radius].
export function minimapMarkers(world, ship) {
  const marks = [];
  for (const s of world.sites) {
    const col = s.kind === 'planet' ? '#5fe3b0'
      : s.kind === 'station' ? '#ffd166'
        : '#c77dff';
    marks.push({ x: s.x, y: s.y, color: col, r: s.surveyed ? 2 : 4 });
  }
  for (const r of world.rocks) {
    if (!r.surveyed) marks.push({ x: r.x, y: r.y, color: '#ff9f43', r: 1.5 });
  }
  if (world.gate.open) marks.push({ x: world.gate.x, y: world.gate.y, color: '#7dd7ff', r: 5 });
  marks.push({ x: ship.x, y: ship.y, color: '#ffffff', r: 3 });
  return marks;
}
