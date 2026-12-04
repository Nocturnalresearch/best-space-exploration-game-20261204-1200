// NOVA DRIFT — tuning numbers. Every magic number in the game lives here.
export const CFG = {
  // Canvas / world
  VIEW_W: 1280,
  VIEW_H: 720,
  WORLD_W: 4200,
  WORLD_H: 3000,

  // Ship
  SHIP_RADIUS: 16,
  SHIP_THRUST: 520,          // px/s^2
  SHIP_BOOST_MULT: 1.9,
  SHIP_DRAG: 0.55,           // per second exponential damping
  SHIP_MAX_SPEED: 340,
  SHIP_BOOST_MAX_SPEED: 560,
  HULL_MAX: 3,
  FUEL_MAX: 100,
  FUEL_THRUST_DRAIN: 0.9,   // per second while thrusting
  FUEL_BOOST_DRAIN: 5.0,    // per second extra while boosting
  FUEL_IDLE_REGEN: 0.25,    // slow trickle so a run never fully strands
  INVULN_TIME: 1.2,          // seconds of mercy after a hit
  BOOST_COOLDOWN: 2.5,

  // Beam (survey / mining)
  BEAM_RANGE: 300,
  BEAM_HALF_ANGLE: 0.55,     // radians of aim tolerance
  BEAM_WIDTH: 5,
  SURVEY_TIME_PLANET: 1.4,
  SURVEY_TIME_ROCK: 0.9,
  SURVEY_TIME_STATION: 1.2,
  SURVEY_TIME_ANOMALY: 2.2,
  MINE_RATE: 55,             // credits per second of mining
  ROCK_ORE: 120,             // credits held in one rock

  // Scores
  SCORE_PLANET: 150,
  SCORE_ROCK_SURVEY: 40,
  SCORE_STATION: 120,
  SCORE_ANOMALY: 300,
  SCORE_SECTOR_BONUS: 500,
  SCORE_GRAZE: 25,
  SCORE_MITE_KILL: 10,      // beam can zap a mite at close range

  // Hazards
  ASTEROID_MIN_R: 18,
  ASTEROID_MAX_R: 46,
  ASTEROID_SPEED_MIN: 12,
  ASTEROID_SPEED_MAX: 42,
  MITE_RADIUS: 10,
  MITE_SPEED: 150,
  MITE_SPAWN_PER_ANOMALY: 3,
  FLARE_PERIOD: 42,          // seconds between solar flares
  FLARE_WARN: 3.0,           // warning seconds before the wave
  FLARE_SPEED: 620,          // px/s the wave sweeps across the sector

  // Sectors
  SECTOR_NAMES: [
    'THE QUIET DRIFT', 'THE EMBER REACH', 'THE VIOLET DEEP',
    'THE IRON VERGE', 'THE HOLLOW CHOIR', 'THE LAST LIGHT',
    'THE SLEEPING SEA', 'THE BURNING VEIL',
  ],

  // Colours
  COL: {
    bg: '#04060f',
    score: '#ffffff',
    accent: '#7dd7ff',
    gold: '#ffd166',
    green: '#7dff9e',
    red: '#ff5d5d',
    violet: '#c77dff',
    orange: '#ff9f43',
    logBg: 'rgba(6, 12, 26, 0.72)',
    logBorder: 'rgba(125, 215, 255, 0.35)',
  },

  // Particles / juice
  PARTICLE_MAX: 420,
  SHAKE_MAX: 14,
};

// Survey quota for a sector: enough sites that the player must explore,
// but always fewer than the sites a sector generates.
export function sectorQuota(sector) {
  return Math.min(3 + sector, 8);
}

// Sector difficulty: more hazards, faster mites, tighter fuel.
export function sectorTuning(sector) {
  return {
    hazardAsteroids: 6 + sector * 2,
    miteSpeed: CFG.MITE_SPEED + (sector - 1) * 22,
    asteroidSpeedMult: 1 + (sector - 1) * 0.12,
    flarePeriod: Math.max(26, CFG.FLARE_PERIOD - (sector - 1) * 4),
    planets: 2,
    fields: 2 + Math.min(2, sector - 1),
  };
}
