// NOVA DRIFT — hand-in program (Node 22, standard library only).
//
// Copies this repo's game/ and screenshots/ into the output directory named
// by MAKEFUN_OUTPUT_DIR (or /output when unset), then writes dossier.json
// by calling buildDossier from the kit library in vendor/makefun-game.ts.
//
// The output directory itself is never deleted: only the entries inside it
// are cleared (the grader mounts it read-only for the process user). Two
// runs write byte-identical output: entries are copied in sorted order, no
// timestamps are recorded anywhere, and dossier.json is canonical JSON.
// Everything written gets file mode 0644 and directory mode 0755.

import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Remove every entry inside dir, never dir itself.
function clearInside(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return; // does not exist yet; mkdir below creates it
  }
  entries.sort();
  for (const name of entries) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

// Directories 0755, files 0644, applied in sorted order. The output
// directory itself is only chmodded when this program created it: the
// grader's output directory belongs to someone else and chmod on it would
// fail with EPERM for the unprivileged process user.
function applyModes(dir, chmodSelf) {
  const entries = readdirSync(dir).sort();
  for (const name of entries) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) applyModes(p, true);
    else chmodSync(p, 0o644);
  }
  if (chmodSelf) chmodSync(dir, 0o755);
}

function main() {
  const gameSrc = join(repoRoot, 'game');
  const shotsSrc = join(repoRoot, 'screenshots');
  if (!existsSync(gameSrc) || !statSync(gameSrc).isDirectory()) {
    console.error('main.ts: no game/ directory next to main.ts');
    process.exit(1);
  }
  if (!existsSync(shotsSrc) || !statSync(shotsSrc).isDirectory()) {
    console.error('main.ts: no screenshots/ directory next to main.ts');
    process.exit(1);
  }

  const createdOutDir = !existsSync(outDir);
  mkdirSync(outDir, { recursive: true });
  clearInside(outDir);
  cpSync(gameSrc, join(outDir, 'game'), { recursive: true });
  cpSync(shotsSrc, join(outDir, 'screenshots'), { recursive: true });

  let dossier;
  try {
    dossier = buildDossier(outDir, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      // Print every refusal the dossier reports: the path and the cap it
      // is over (the message names the path, limit names the cap).
      console.error(`dossier refused: ${err.message}`);
      if (err.limit) console.error(`cap: ${err.limit}`);
      process.exit(1);
    }
    throw err;
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  applyModes(outDir, createdOutDir);
}

main();
