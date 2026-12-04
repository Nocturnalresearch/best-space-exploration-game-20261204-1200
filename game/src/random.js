// NOVA DRIFT — small seeded RNG (mulberry32). Sectors and the staged
// screenshot states are generated from a seed, so a given seed always
// builds the same sector.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    range(min, max) {
      return min + next() * (max - min);
    },
    int(min, max) {
      return Math.floor(min + next() * (max - min + 1));
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    angle() {
      return next() * Math.PI * 2;
    },
  };
}

// A stable seed from a sector number, so sector N always looks the same
// for a given run seed.
export function sectorSeed(runSeed, sector) {
  return (runSeed * 2654435761 + sector * 40503) >>> 0;
}
