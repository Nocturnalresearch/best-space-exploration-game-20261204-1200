// NOVA DRIFT — game loop, state machine, collisions, scoring and the
// deterministic ?shot= screenshot states. Wires input + audio + world.
import { CFG } from './config.js';
import { Input } from './input.js';
import { AudioSys } from './audio.js';
import {
  makeShip, updateShip, makePickup, makeAsteroid, updateAsteroid,
  spawnParticles, updateParticles, makeFloatText, updateFloatTexts,
} from './entities.js';
import { genSector, updateFlare, flareHitsShip, spawnAnomalyMites } from './world.js';
import { makeRng } from './random.js';
import {
  makeStarfield, drawWorld, drawHUD, drawBanner,
  drawStartScreen, drawPauseScreen, drawGameOverScreen,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CFG.VIEW_W;
canvas.height = CFG.VIEW_H;

const input = new Input(canvas);
const audio = new AudioSys();

const BEST_KEY = 'nova-drift-best';

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function saveBest(v) {
  try {
    localStorage.setItem(BEST_KEY, String(v));
  } catch {
    // Private mode etc. — best score is cosmetic.
  }
}

// ---------------------------------------------------------------- game state
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || null;
const RUN_SEED = Number(params.get('seed') || 20261204) || 20261204;

const G = {
  state: 'start',           // start | playing | paused | gameover
  time: 0,
  score: 0,
  credits: 0,
  totalCredits: 0,
  sector: 1,
  hull: CFG.HULL_MAX,
  fuel: CFG.FUEL_MAX,
  streak: 0,
  multiplier: 1,
  discoveries: 0,
  surveyed: 0,
  ship: null,
  world: null,
  stars: [],
  particles: [],
  floatTexts: [],
  pickups: [],
  log: [],
  banner: null,
  cause: '',
  best: loadBest(),
  shake: 0,
  beamTarget: null,
  beamFiring: false,
  dockPrompt: false,
  clinkTimer: 0,
  staged: false,            // a ?shot= state: input ignored, scene scripted
  rng: makeRng(RUN_SEED),
  cam: { x: 0, y: 0 },
};

function addLog(text) {
  G.log.unshift(text);
  if (G.log.length > 4) G.log.length = 4;
}

function addScore(base, x, y, label) {
  const pts = Math.round(base * G.multiplier);
  G.score += pts;
  if (x !== undefined) {
    G.floatTexts.push(makeFloatText(x, y, `+${pts}${label ? ' ' + label : ''}`, '#ffffff'));
  }
  return pts;
}

function setBanner(text, sub, life) {
  G.banner = { text, sub: sub || '', t0: G.time, life: life || 2.6 };
}

function newSector(sector, keepShip) {
  G.world = genSector(sector, RUN_SEED);
  G.stars = makeStarfield(G.world.starSeed, 260);
  G.surveyed = 0;
  G.pickups = [];
  G.beamTarget = null;
  G.beamFiring = false;
  if (!keepShip) {
    G.ship = makeShip(G.world.spawn.x, G.world.spawn.y);
  } else {
    G.ship.x = G.world.spawn.x;
    G.ship.y = G.world.spawn.y;
    G.ship.vx = 0;
    G.ship.vy = 0;
  }
  G.cam.x = G.ship.x - CFG.VIEW_W / 2;
  G.cam.y = G.ship.y - CFG.VIEW_H / 2;
  setBanner(`SECTOR ${sector} — ${G.world.name}`, `Survey quota: ${G.world.quota} sites`);
}

function startRun() {
  G.score = 0;
  G.credits = 0;
  G.totalCredits = 0;
  G.sector = 1;
  G.hull = CFG.HULL_MAX;
  G.fuel = CFG.FUEL_MAX;
  G.streak = 0;
  G.multiplier = 1;
  G.discoveries = 0;
  G.log = [];
  G.particles = [];
  G.floatTexts = [];
  G.cause = '';
  G.shake = 0;
  newSector(1, false);
  G.state = 'playing';
  audio.ensure();
  audio.blip();
  addLog('Survey ship launched.');
}

function gameOver(cause) {
  G.state = 'gameover';
  G.cause = cause;
  audio.stopBeamHum();
  audio.gameOverDescent();
  G.shake = 0;
  spawnParticles(G.particles, G.ship.x, G.ship.y, '#ff9f43', 40, 260, 1.2);
  spawnParticles(G.particles, G.ship.x, G.ship.y, '#ff5d5d', 30, 200, 1.0);
  if (G.score > G.best) {
    G.best = G.score;
    saveBest(G.best);
  }
}

function damageHull(cause) {
  if (G.ship.invuln > 0 || G.staged) return;
  G.hull -= 1;
  G.streak = 0;
  G.multiplier = 1;
  G.ship.invuln = CFG.INVULN_TIME;
  G.shake = CFG.SHAKE_MAX;
  audio.thump();
  spawnParticles(G.particles, G.ship.x, G.ship.y, '#ff5d5d', 24, 220, 0.9);
  addLog('Hull hit — ' + cause.toLowerCase());
  if (G.hull <= 0) gameOver(cause);
}

// ---------------------------------------------------------------- beam
function beamTargets() {
  const list = [];
  for (const s of G.world.sites) {
    if (!s.surveyed) list.push({ obj: s, kind: s.kind });
  }
  for (const r of G.world.rocks) {
    if (!r.depleted && r.ore > 0) list.push({ obj: r, kind: 'rock' });
  }
  for (const m of G.world.mites) {
    list.push({ obj: m, kind: 'mite' });
  }
  return list;
}

function pickBeamTarget() {
  const aim = G.ship.angle;
  let best = null;
  let bestScore = Infinity;
  for (const t of beamTargets()) {
    const dx = t.obj.x - G.ship.x;
    const dy = t.obj.y - G.ship.y;
    const d = Math.hypot(dx, dy);
    const reach = CFG.BEAM_RANGE + (t.obj.r || 0);
    if (d > reach) continue;
    let da = Math.atan2(dy, dx) - aim;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) > CFG.BEAM_HALF_ANGLE) continue;
    // Prefer sites over mites, then nearest.
    const kindRank = t.kind === 'mite' ? 1000 : 0;
    const score = kindRank + d;
    if (score < bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

function surveyTimeFor(kind) {
  if (kind === 'planet') return CFG.SURVEY_TIME_PLANET;
  if (kind === 'rock') return CFG.SURVEY_TIME_ROCK;
  if (kind === 'station') return CFG.SURVEY_TIME_STATION;
  if (kind === 'anomaly') return CFG.SURVEY_TIME_ANOMALY;
  return 1;
}

function scoreFor(kind) {
  if (kind === 'planet') return CFG.SCORE_PLANET;
  if (kind === 'rock') return CFG.SCORE_ROCK_SURVEY;
  if (kind === 'station') return CFG.SCORE_STATION;
  if (kind === 'anomaly') return CFG.SCORE_ANOMALY;
  return 0;
}

function onSurveyed(target) {
  const { obj, kind } = target;
  obj.surveyed = true;
  obj.surveyProgress = 0;
  G.surveyed += 1;
  G.discoveries += 1;
  G.streak += 1;
  G.multiplier = Math.min(3, 1 + G.streak * 0.1);
  const pts = addScore(scoreFor(kind), obj.x, obj.y - (obj.r || 30) - 10, 'SCANNED');
  audio.scanChime();
  spawnParticles(G.particles, obj.x, obj.y, '#7dd7ff', 26, 180, 0.9);
  if (kind === 'planet') addLog(`Planet scanned: ${obj.name}  +${pts}`);
  else if (kind === 'station') addLog(`Station scanned: ${obj.name}  +${pts}`);
  else if (kind === 'anomaly') {
    addLog(`Anomaly scanned: ${obj.name}  +${pts}`);
    spawnAnomalyMites(G.world, obj, G.rng);
    addLog('Void mites stirred!');
  } else if (kind === 'rock') {
    addLog(`Ferric asteroid scanned  +${pts}`);
  }
  if (G.surveyed >= G.world.quota && !G.world.gate.open) {
    G.world.gate.open = true;
    setBanner('WARP GATE OPEN', 'Fly into the gate to jump to the next sector');
    audio.warpArp();
    addLog('Survey quota met — warp gate open.');
  }
}

function updateBeam(dt) {
  const firing = G.staged || input.mouseDown || input.held(' ');
  if (!firing) {
    G.beamTarget = null;
    G.beamFiring = false;
    audio.stopBeamHum();
    return;
  }
  const target = G.staged ? G.stagedTarget : pickBeamTarget();
  G.beamTarget = target ? target.obj : null;
  G.beamFiring = !!target;
  if (!target) {
    audio.stopBeamHum();
    return;
  }
  audio.ensure();
  audio.startBeamHum();
  const { obj, kind } = target;
  if (kind === 'mite') {
    // The beam zaps mites at close range.
    obj.hp = (obj.hp || 0.5) - dt;
    spawnParticles(G.particles, obj.x, obj.y, '#c77dff', 2, 90, 0.4);
    if (obj.hp <= 0) {
      const i = G.world.mites.indexOf(obj);
      if (i >= 0) G.world.mites.splice(i, 1);
      addScore(CFG.SCORE_MITE_KILL, obj.x, obj.y, 'MITE ZAPPED');
      spawnParticles(G.particles, obj.x, obj.y, '#c77dff', 18, 160, 0.7);
    }
    return;
  }
  if (!obj.surveyed) {
    obj.surveyProgress += dt / surveyTimeFor(kind);
    spawnParticles(G.particles, obj.x, obj.y, '#7dd7ff', 1, 60, 0.5);
    if (obj.surveyProgress >= 1) {
      if (G.staged) {
        // Staged screenshot state: hold the survey ring mid-progress so
        // the shot always shows the beam working, never a finished scan.
        obj.surveyProgress = 0.55;
      } else {
        onSurveyed(target);
      }
    }
    return;
  }
  // Surveyed rock: mine it for credits.
  if (kind === 'rock' && obj.ore > 0) {
    const mined = Math.min(obj.ore, CFG.MINE_RATE * dt);
    obj.ore -= mined;
    G.credits += mined;
    G.totalCredits += mined;
    G.clinkTimer -= dt;
    if (G.clinkTimer <= 0) {
      audio.clink();
      G.clinkTimer = 0.22;
    }
    spawnParticles(G.particles, obj.x, obj.y, '#ff9f43', 2, 110, 0.5);
    if (obj.ore <= 0) {
      obj.depleted = true;
      const cr = Math.round(CFG.ROCK_ORE);
      G.floatTexts.push(makeFloatText(obj.x, obj.y - obj.r - 8, `+${cr} CR MINED`, '#ffd166'));
      addLog(`Ferric asteroid mined  +${cr} CR`);
      spawnParticles(G.particles, obj.x, obj.y, '#ff9f43', 30, 200, 0.9);
      if (G.rng.next() < 0.4) {
        G.pickups.push(makePickup(obj.x, obj.y, 'fuel'));
      }
    }
  }
}

// ---------------------------------------------------------------- update
function updatePlaying(dt) {
  const ship = G.ship;

  // Aim: the ship nose follows the mouse.
  const aimWorld = {
    x: input.mouseX + G.cam.x,
    y: input.mouseY + G.cam.y,
  };
  if (G.staged && G.stagedTarget) {
    ship.angle = Math.atan2(G.stagedTarget.obj.y - ship.y, G.stagedTarget.obj.x - ship.x);
  } else {
    ship.angle = Math.atan2(aimWorld.y - ship.y, aimWorld.x - ship.x);
  }

  if (!G.staged) {
    const thrust = input.thrustVector();
    const boosting = input.held('Shift');
    updateShip(ship, thrust, boosting, dt, G.fuel);
    if (thrust.active) {
      G.fuel = Math.max(0, G.fuel - CFG.FUEL_THRUST_DRAIN * dt);
      if (boosting && G.fuel > 1) G.fuel = Math.max(0, G.fuel - CFG.FUEL_BOOST_DRAIN * dt);
    } else {
      G.fuel = Math.min(CFG.FUEL_MAX, G.fuel + CFG.FUEL_IDLE_REGEN * dt);
    }
    if (G.fuel <= 0) {
      ship.vx *= Math.exp(-0.4 * dt);
      ship.vy *= Math.exp(-0.4 * dt);
    }
  }

  updateBeam(dt);
  updateParticles(G.particles, dt);
  updateFloatTexts(G.floatTexts, dt);
  if (!G.staged) updateFlare(G.world, dt, G.time);

  // Hazards drift (frozen in staged screenshot states so the shot holds).
  const speedMult = G.world.tune.asteroidSpeedMult;
  if (!G.staged) {
    for (const h of G.world.hazards) updateAsteroid(h, dt, speedMult);
  }
  for (const r of G.world.rocks) updateAsteroid(r, dt, 0.4); // rocks tumble slowly

  // Mites chase (frozen in staged screenshot states).
  if (!G.staged) {
    const miteSpeed = G.world.tune.miteSpeed;
    for (const m of G.world.mites) {
      // Mites are slow far away, fast up close — keeps early sectors fair.
      const d = Math.hypot(ship.x - m.x, ship.y - m.y);
      const sp = d > 700 ? miteSpeed * 0.6 : miteSpeed;
      // updateMite is imported via entities? No — mites live here; inline:
      const dx = ship.x - m.x;
      const dy = ship.y - m.y;
      const dd = Math.hypot(dx, dy) || 1;
      const wob = Math.sin(G.time * 5 + m.wobble) * 0.5;
      const ax = (dx / dd) * sp + (-dy / dd) * wob * 40;
      const ay = (dy / dd) * sp + (dx / dd) * wob * 40;
      m.vx += ax * dt * 2.2;
      m.vy += ay * dt * 2.2;
      const msp = Math.hypot(m.vx, m.vy);
      const max = sp * 1.15;
      if (msp > max) {
        m.vx *= max / msp;
        m.vy *= max / msp;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.nibbleCooldown = Math.max(0, m.nibbleCooldown - dt);
    }
  }

  // Pickups.
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const p = G.pickups[i];
    p.life -= dt;
    p.bob += dt;
    if (p.life <= 0) {
      G.pickups.splice(i, 1);
      continue;
    }
    if (Math.hypot(ship.x - p.x, ship.y - p.y) < ship.radius + p.r + 8) {
      if (p.kind === 'fuel') {
        G.fuel = Math.min(CFG.FUEL_MAX, G.fuel + 35);
        addLog('Fuel canister collected  +35 FUEL');
        G.floatTexts.push(makeFloatText(ship.x, ship.y - 26, '+35 FUEL', '#7dd7ff'));
      }
      G.pickups.splice(i, 1);
    }
  }

  // Collisions: hazard asteroids.
  for (const h of G.world.hazards) {
    const d = Math.hypot(ship.x - h.x, ship.y - h.y);
    const hitR = ship.radius + h.r - 4;
    if (d < hitR) {
      if (ship.invuln <= 0) {
        damageHull('HULL BREACH — ASTEROID');
        // Bounce the ship away from the rock.
        const nx = (ship.x - h.x) / (d || 1);
        const ny = (ship.y - h.y) / (d || 1);
        ship.vx = nx * 260;
        ship.vy = ny * 260;
        h.vx = -nx * 40;
        h.vy = -ny * 40;
      }
    } else if (d < hitR + 55) {
      if (!h.grazed) {
        h.grazed = true;
        addScore(CFG.SCORE_GRAZE, ship.x, ship.y - 24, 'GRAZE');
        G.floatTexts.push(makeFloatText(ship.x, ship.y - 24, `+${CFG.SCORE_GRAZE} GRAZE`, '#7dd7ff'));
      }
    } else if (d > hitR + 260) {
      h.grazed = false;
    }
  }
  // Collisions: rocks are solid too, but gentler — they only hurt at speed.
  for (const r of G.world.rocks) {
    const d = Math.hypot(ship.x - r.x, ship.y - r.y);
    const hitR = ship.radius + r.r - 2;
    if (d < hitR) {
      const nx = (ship.x - r.x) / (d || 1);
      const ny = (ship.y - r.y) / (d || 1);
      const speed = Math.hypot(ship.vx, ship.vy);
      ship.x = r.x + nx * hitR;
      ship.y = r.y + ny * hitR;
      ship.vx = nx * Math.max(60, speed * 0.4);
      ship.vy = ny * Math.max(60, speed * 0.4);
      if (speed > 260 && ship.invuln <= 0) damageHull('HULL BREACH — ASTEROID');
    }
  }
  // Collisions: planets are solid.
  for (const s of G.world.sites) {
    if (s.kind !== 'planet') continue;
    const d = Math.hypot(ship.x - s.x, ship.y - s.y);
    const hitR = s.r + ship.radius;
    if (d < hitR) {
      const nx = (ship.x - s.x) / (d || 1);
      const ny = (ship.y - s.y) / (d || 1);
      ship.x = s.x + nx * hitR;
      ship.y = s.y + ny * hitR;
      const vn = ship.vx * nx + ship.vy * ny;
      if (vn < 0) {
        ship.vx -= 1.6 * vn * nx;
        ship.vy -= 1.6 * vn * ny;
      }
    }
  }
  // Collisions: mites nibble.
  for (let i = G.world.mites.length - 1; i >= 0; i--) {
    const m = G.world.mites[i];
    const d = Math.hypot(ship.x - m.x, ship.y - m.y);
    if (d < ship.radius + m.r) {
      if (m.nibbleCooldown <= 0 && ship.invuln <= 0) {
        damageHull('HULL BREACH — VOID MITE');
        spawnParticles(G.particles, m.x, m.y, '#c77dff', 16, 160, 0.7);
        G.world.mites.splice(i, 1);
      }
    }
  }
  // Solar flare damage.
  if (flareHitsShip(G.world, ship) && ship.invuln <= 0) {
    damageHull('SOLAR FLARE — CAUGHT IN THE OPEN');
  }

  // Dock prompt / docking.
  const station = G.world.sites.find((s) => s.kind === 'station');
  G.dockPrompt = false;
  if (station && !station.used) {
    const d = Math.hypot(ship.x - station.x, ship.y - station.y);
    if (d < station.r + 120) {
      G.dockPrompt = true;
      if (input.wasPressed('e') || input.rightDown) {
        station.used = true;
        G.hull = Math.min(CFG.HULL_MAX, G.hull + 1);
        G.fuel = CFG.FUEL_MAX;
        addLog('Docked at Kestrel-9 — hull repaired, tanks full');
        G.floatTexts.push(makeFloatText(ship.x, ship.y - 26, '+1 HULL  FUEL FULL', '#7dff9e'));
        audio.scanChime();
        spawnParticles(G.particles, ship.x, ship.y, '#7dff9e', 24, 160, 0.8);
      }
    }
  }

  // Warp gate.
  const gate = G.world.gate;
  gate.spin += dt;
  if (gate.open) {
    const d = Math.hypot(ship.x - gate.x, ship.y - gate.y);
    if (d < gate.r) {
      // Sector cleared: credits convert to score, then jump.
      const converted = Math.round(G.credits);
      G.score += converted + CFG.SCORE_SECTOR_BONUS;
      addLog(`Sector surveyed — ${converted} CR converted, +${CFG.SCORE_SECTOR_BONUS} bonus`);
      G.credits = 0;
      audio.warpArp();
      G.sector += 1;
      newSector(G.sector, true);
      G.fuel = Math.min(CFG.FUEL_MAX, G.fuel + 30);
      return;
    }
  }

  // Camera follows the ship, clamped to the world.
  const tx = ship.x - CFG.VIEW_W / 2;
  const ty = ship.y - CFG.VIEW_H / 2;
  G.cam.x += (tx - G.cam.x) * Math.min(1, dt * 5);
  G.cam.y += (ty - G.cam.y) * Math.min(1, dt * 5);
  G.cam.x = Math.max(0, Math.min(CFG.WORLD_W - CFG.VIEW_W, G.cam.x));
  G.cam.y = Math.max(0, Math.min(CFG.WORLD_H - CFG.VIEW_H, G.cam.y));

  G.shake = Math.max(0, G.shake - dt * 30);
}

// ---------------------------------------------------------------- screenshot states
function stageShot(shot) {
  G.staged = true;
  if (shot === 'start') {
    G.state = 'start';
    newSector(1, false);
    G.ship.x = CFG.WORLD_W / 2;
    G.ship.y = CFG.WORLD_H / 2;
    G.cam.x = G.ship.x - CFG.VIEW_W / 2;
    G.cam.y = G.ship.y - CFG.VIEW_H / 2;
    return;
  }
  if (shot === 'play') {
    G.state = 'playing';
    newSector(1, false);
    G.score = 1250;
    G.credits = 340;
    G.totalCredits = 340;
    G.surveyed = 2;
    G.discoveries = 2;
    G.fuel = 78;
    G.hull = 3;
    G.streak = 2;
    G.multiplier = 1.2;
    addLog('Survey ship launched.');
    // Put the ship next to a rock that sits right beside a planet, beaming
    // it — the planet stays in frame to the left of the ship.
    const planet = G.world.sites.find((s) => s.kind === 'planet');
    addLog(`Planet scanned: ${planet.name}  +150`);
    addLog('Ferric asteroid scanned  +40');
    let rock = G.world.rocks[0];
    let bestD = Infinity;
    for (const r of G.world.rocks) {
      const d = Math.hypot(r.x - planet.x, r.y - planet.y);
      if (d < bestD) {
        bestD = d;
        rock = r;
      }
    }
    rock.x = planet.x + planet.r + 200;
    rock.y = planet.y + 30;
    rock.surveyProgress = 0.45;
    G.ship.x = rock.x + 180;
    G.ship.y = rock.y + 40;
    G.ship.vx = 0;
    G.ship.vy = 0;
    G.stagedTarget = { obj: rock, kind: 'rock' };
    G.cam.x = G.ship.x - CFG.VIEW_W / 2;
    G.cam.y = G.ship.y - CFG.VIEW_H / 2;
    setBanner('SECTOR 1 — THE QUIET DRIFT', 'Survey quota: 4 sites', 4);
    return;
  }
  if (shot === 'play2') {
    G.state = 'playing';
    G.sector = 3;
    newSector(3, false);
    G.score = 3420;
    G.credits = 610;
    G.totalCredits = 610;
    G.surveyed = G.world.quota;
    G.discoveries = 8;
    G.fuel = 54;
    G.hull = 2;
    G.streak = 5;
    G.multiplier = 1.5;
    G.world.gate.open = true;
    const planet3 = G.world.sites.find((s) => s.kind === 'planet');
    addLog(`Planet scanned: ${planet3.name}  +150`);
    addLog('Ferric asteroid mined  +120 CR');
    addLog('Void mites stirred!');
    addLog('Station scanned: Kestrel-9  +120');
    const anomaly = G.world.sites.find((s) => s.kind === 'anomaly');
    anomaly.surveyProgress = 0.55;
    anomaly.surveyed = false;
    G.surveyed = G.world.quota; // quota met before the anomaly re-scan
    G.ship.x = anomaly.x + 250;
    G.ship.y = anomaly.y - 40;
    G.ship.vx = 0;
    G.ship.vy = 0;
    G.stagedTarget = { obj: anomaly, kind: 'anomaly' };
    // Mites swarming the ship.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      G.world.mites.push({
        kind: 'mite',
        x: G.ship.x + Math.cos(a) * 190,
        y: G.ship.y + Math.sin(a) * 190,
        vx: 0, vy: 0,
        r: CFG.MITE_RADIUS,
        wobble: a,
        nibbleCooldown: 0,
      });
    }
    // Stage the warp gate inside the frame (bottom-right) and a few extra
    // hazards around the scene so the shot reads as intense.
    G.world.gate.x = G.ship.x + 380;
    G.world.gate.y = G.ship.y + 170;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      G.world.hazards.push(makeAsteroid(
        G.ship.x + Math.cos(a) * 430,
        G.ship.y + Math.sin(a) * 300,
        26 + i * 4, 'hazard', G.rng,
      ));
    }
    // A flare warning for drama (frozen in staged mode).
    G.world.flare.phase = 'warn';
    G.world.flare.t = 2.5;
    G.cam.x = Math.max(0, Math.min(CFG.WORLD_W - CFG.VIEW_W, G.ship.x - CFG.VIEW_W / 2));
    G.cam.y = Math.max(0, Math.min(CFG.WORLD_H - CFG.VIEW_H, G.ship.y - CFG.VIEW_H / 2));
    setBanner('WARP GATE OPEN', 'Fly into the gate to jump to the next sector', 4);
    return;
  }
  if (shot === 'end') {
    G.state = 'gameover';
    newSector(3, false);
    G.score = 4875;
    G.sector = 3;
    G.discoveries = 9;
    G.totalCredits = 640;
    G.credits = 640;
    G.hull = 0;
    G.cause = 'HULL BREACH — VOID MITE';
    G.best = 4875;
    G.ship.x = CFG.WORLD_W / 2;
    G.ship.y = CFG.WORLD_H / 2;
    G.cam.x = G.ship.x - CFG.VIEW_W / 2;
    G.cam.y = G.ship.y - CFG.VIEW_H / 2;
    return;
  }
  // Unknown ?shot= value: fall back to the plain title screen.
  G.staged = false;
  G.state = 'start';
  newSector(1, false);
}

// ---------------------------------------------------------------- main loop
let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.time += dt;

  // Global keys.
  if (input.wasPressed('m')) {
    audio.toggleMute();
  }
  if (input.wasPressed('p') && G.state === 'playing' && !G.staged) {
    G.state = 'paused';
    audio.stopBeamHum();
  } else if (input.wasPressed('p') && G.state === 'paused') {
    G.state = 'playing';
  }
  if ((input.wasPressed('Enter') || input.clicked) && !G.staged) {
    audio.ensure();
    if (G.state === 'start' || G.state === 'gameover') startRun();
  }

  if (G.state === 'playing') {
    updatePlaying(dt);
  } else if (G.state === 'start') {
    // Slow drift behind the title screen.
    G.cam.x = (CFG.WORLD_W - CFG.VIEW_W) / 2 + Math.sin(G.time * 0.05) * 200;
    G.cam.y = (CFG.WORLD_H - CFG.VIEW_H) / 2 + Math.cos(G.time * 0.04) * 120;
    updateParticles(G.particles, dt);
  }

  // ---- draw ----
  ctx.save();
  if (G.shake > 0) {
    ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  }
  const cam = G.state === 'start'
    ? { x: G.cam.x, y: G.cam.y }
    : G.cam;
  drawWorld(ctx, G, cam, G.time);
  if (G.state === 'playing' || G.state === 'paused') {
    drawHUD(ctx, G);
    drawBanner(ctx, G.banner, G.time);
  }
  if (G.state === 'start') drawStartScreen(ctx, G, G.time);
  if (G.state === 'paused') drawPauseScreen(ctx);
  if (G.state === 'gameover') drawGameOverScreen(ctx, G);
  ctx.restore();

  input.endFrame();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- boot
if (SHOT) {
  stageShot(SHOT);
} else {
  newSector(1, false);
}

// Verification / debugging hook: read-only snapshot of live game state.
// (Used by the local headless-Chromium checks; the game never reads it.)
window.NOVA = {
  get state() { return G.state; },
  get score() { return G.score; },
  get sector() { return G.sector; },
  get surveyed() { return G.surveyed; },
  get quota() { return G.world ? G.world.quota : 0; },
  get hull() { return G.hull; },
  get fuel() { return G.fuel; },
  get credits() { return G.credits; },
  get log() { return [...G.log]; },
  get discoveries() { return G.discoveries; },
  get gateOpen() { return G.world ? G.world.gate.open : false; },
  get beamTarget() { return G.beamTarget ? G.beamTarget.kind || 'site' : null; },
  get cause() { return G.cause; },
  get ship() { return { x: G.ship.x, y: G.ship.y }; },
  get gate() { return G.world ? { x: G.world.gate.x, y: G.world.gate.y } : null; },
  get sites() {
    if (!G.world) return [];
    return G.world.sites.map((s) => ({ kind: s.kind, name: s.name, x: s.x, y: s.y, r: s.r, surveyed: s.surveyed }));
  },
  get rocks() {
    if (!G.world) return [];
    return G.world.rocks.map((r) => ({ x: r.x, y: r.y, r: r.r, surveyed: r.surveyed, ore: r.ore, depleted: !!r.depleted }));
  },
  get cam() { return { x: G.cam.x, y: G.cam.y }; },
  get mites() { return G.world ? G.world.mites.length : 0; },
};

requestAnimationFrame(frame);
