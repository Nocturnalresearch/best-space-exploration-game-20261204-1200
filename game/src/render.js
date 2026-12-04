// NOVA DRIFT — all drawing that is not an entity: the starfield, the
// world (sites, gate, beam), the HUD, banners and the start / pause /
// game-over screens.
import { CFG } from './config.js';
import { drawAsteroid, drawMite, drawParticles, drawPickup, drawShip, drawFloatTexts } from './entities.js';
import { makeRng } from './random.js';

// ---------------------------------------------------------------- starfield
export function makeStarfield(seed, count) {
  const rng = makeRng(seed);
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rng.range(0, CFG.WORLD_W),
      y: rng.range(0, CFG.WORLD_H),
      r: rng.range(0.6, 2.2),
      tw: rng.range(0, Math.PI * 2),
      layer: rng.range(0.3, 1),   // parallax depth
    });
  }
  return stars;
}

function drawStarfield(ctx, stars, cam, time, w, h) {
  ctx.save();
  ctx.fillStyle = CFG.COL.bg;
  ctx.fillRect(0, 0, w, h);
  // Faint nebula blobs, fixed in world space.
  const nebulae = [
    { x: 700, y: 600, r: 520, c: 'rgba(80, 40, 140, 0.16)' },
    { x: 3400, y: 2200, r: 620, c: 'rgba(20, 90, 120, 0.14)' },
    { x: 2200, y: 400, r: 460, c: 'rgba(140, 50, 40, 0.10)' },
  ];
  for (const n of nebulae) {
    const sx = n.x - cam.x;
    const sy = n.y - cam.y;
    if (sx < -n.r || sx > w + n.r || sy < -n.r || sy > h + n.r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    g.addColorStop(0, n.c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of stars) {
    const sx = (s.x - cam.x * s.layer) % (CFG.WORLD_W + 200) - 100;
    const sy = (s.y - cam.y * s.layer) % (CFG.WORLD_H + 200) - 100;
    // Wrap into view.
    const vx = ((sx % (w + 40)) + w + 40) % (w + 40) - 20;
    const vy = ((sy % (h + 40)) + h + 40) % (h + 40) - 20;
    const tw = 0.55 + 0.45 * Math.sin(time * 1.6 + s.tw);
    ctx.globalAlpha = tw * (0.4 + s.layer * 0.6);
    ctx.fillStyle = '#cfe4ff';
    ctx.beginPath();
    ctx.arc(vx, vy, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- world
function drawSite(ctx, s, time) {
  ctx.save();
  if (s.kind === 'planet') {
    const g = ctx.createRadialGradient(
      s.x - s.r * 0.3, s.y - s.r * 0.3, s.r * 0.1, s.x, s.y, s.r,
    );
    g.addColorStop(0, s.base);
    g.addColorStop(1, s.deep);
    ctx.shadowColor = s.glow;
    ctx.shadowBlur = 40;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Continents.
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.ellipse(s.x - s.r * 0.25, s.y - s.r * 0.1, s.r * 0.42, s.r * 0.2, 0.5, 0, Math.PI * 2);
    ctx.ellipse(s.x + s.r * 0.3, s.y + s.r * 0.35, s.r * 0.3, s.r * 0.16, -0.4, 0, Math.PI * 2);
    ctx.fill();
    // Atmosphere rim.
    ctx.strokeStyle = s.glow;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Orbit marker.
    ctx.strokeStyle = 'rgba(125, 215, 255, 0.4)';
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r + 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const oa = time * 0.25 + s.orbitAngle;
    ctx.fillStyle = '#7dd7ff';
    ctx.beginPath();
    ctx.arc(s.x + Math.cos(oa) * (s.r + 34), s.y + Math.sin(oa) * (s.r + 34), 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (s.kind === 'station') {
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot + time * 0.05);
    ctx.shadowColor = '#ffd166';
    ctx.shadowBlur = 18;
    ctx.strokeStyle = s.surveyed ? '#7dff9e' : '#c9a86a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#8a744a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.stroke();
    // Spokes.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 38, Math.sin(a) * 38);
      ctx.lineTo(Math.cos(a) * 52, Math.sin(a) * 52);
      ctx.stroke();
    }
    ctx.fillStyle = '#d8c690';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2f18';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(-(s.rot + time * 0.05));
    ctx.translate(-s.x, -s.y);
  } else if (s.kind === 'anomaly') {
    const pulse = 1 + Math.sin(time * 2.2 + s.pulse) * 0.12;
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * pulse);
    g.addColorStop(0, 'rgba(199, 125, 255, 0.55)');
    g.addColorStop(0.6, 'rgba(120, 60, 200, 0.28)');
    g.addColorStop(1, 'rgba(120, 60, 200, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * pulse, 0, Math.PI * 2);
    ctx.fill();
    // Swirling wisps.
    ctx.strokeStyle = 'rgba(230, 190, 255, 0.8)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const a0 = time * 0.7 + (i / 3) * Math.PI * 2;
      ctx.beginPath();
      for (let t = 0; t <= 1.01; t += 0.1) {
        const a = a0 + t * 2.2;
        const rr = s.r * 0.85 * (1 - t * 0.55);
        const px = s.x + Math.cos(a) * rr;
        const py = s.y + Math.sin(a) * rr;
        if (t === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#efe0ff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 8 + Math.sin(time * 3) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Survey progress ring around a site being beamed.
  if (s.surveyProgress > 0 && !s.surveyed) {
    ctx.save();
    ctx.strokeStyle = '#7dd7ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r + 12, -Math.PI / 2, -Math.PI / 2 + s.surveyProgress * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  // Label.
  ctx.save();
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = s.surveyed ? '#7dff9e' : '#cfe4ff';
  ctx.fillText(s.name + (s.surveyed ? ' ✓' : ''), s.x, s.y - s.r - 14);
  ctx.restore();
}

function drawGate(ctx, gate, time) {
  ctx.save();
  ctx.translate(gate.x, gate.y);
  const open = gate.open;
  const col = open ? '#7dd7ff' : '#4a5568';
  ctx.shadowColor = col;
  ctx.shadowBlur = open ? 30 : 8;
  ctx.strokeStyle = col;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, gate.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, gate.r - 12, 0, Math.PI * 2);
  ctx.stroke();
  if (open) {
    // Swirling portal.
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, gate.r);
    g.addColorStop(0, 'rgba(125, 215, 255, 0.75)');
    g.addColorStop(1, 'rgba(125, 215, 255, 0.05)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, gate.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('WARP GATE', 0, -gate.r - 16);
  } else {
    ctx.fillStyle = '#8a94a8';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('WARP GATE — LOCKED', 0, -gate.r - 16);
  }
  ctx.restore();
}

function drawBeam(ctx, ship, target, time) {
  if (!target) return;
  const tx = target.x;
  const ty = target.y;
  const flick = 0.75 + Math.random() * 0.25;
  ctx.save();
  ctx.globalAlpha = flick;
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = CFG.BEAM_WIDTH;
  ctx.shadowColor = '#ffd166';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(ship.x + Math.cos(ship.angle) * 18, ship.y + Math.sin(ship.angle) * 18);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ship.x + Math.cos(ship.angle) * 18, ship.y + Math.sin(ship.angle) * 18);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  // Impact sparkles.
  ctx.fillStyle = '#fff3c4';
  for (let i = 0; i < 3; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * 14;
    ctx.beginPath();
    ctx.arc(tx + Math.cos(a) * d, ty + Math.sin(a) * d, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFlare(ctx, world, cam, time) {
  const f = world.flare;
  if (f.phase === 'warn') {
    const pulse = 0.35 + 0.3 * Math.sin(time * 10);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 90, 60, ${pulse})`;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, CFG.VIEW_W - 10, CFG.VIEW_H - 10);
    ctx.fillStyle = `rgba(255, 90, 60, ${pulse})`;
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ SOLAR FLARE INCOMING — SHELTER BEHIND A PLANET ⚠', CFG.VIEW_W / 2, 132);
    ctx.restore();
  } else if (f.phase === 'wave') {
    const sx = f.x - cam.x;
    ctx.save();
    const g = ctx.createLinearGradient(sx - 130, 0, sx + 130, 0);
    g.addColorStop(0, 'rgba(255, 160, 60, 0)');
    g.addColorStop(0.5, 'rgba(255, 200, 90, 0.55)');
    g.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - 130, 0, 260, CFG.VIEW_H);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- HUD
function drawHullPips(ctx, hull, maxHull) {
  ctx.save();
  for (let i = 0; i < maxHull; i++) {
    const x = 34 + i * 34;
    const y = 34;
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 2);
    if (i < hull) {
      ctx.fillStyle = '#dfe9ff';
      ctx.strokeStyle = '#7dd7ff';
    } else {
      ctx.fillStyle = 'rgba(120, 130, 150, 0.35)';
      ctx.strokeStyle = 'rgba(120, 130, 150, 0.5)';
    }
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.rotate(Math.PI / 2);
    ctx.translate(-x, -y);
  }
  ctx.restore();
  ctx.save();
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cfe4ff';
  ctx.fillText('HULL', 22, 62);
  ctx.restore();
}

function drawLogPanel(ctx, log, w) {
  const panelW = 300;
  const panelH = 24 + log.length * 20 + 8;
  const x = w - panelW - 16;
  const y = 140;
  ctx.save();
  ctx.fillStyle = CFG.COL.logBg;
  ctx.strokeStyle = CFG.COL.logBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, panelW, panelH, 8);
  ctx.fill();
  ctx.stroke();
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = CFG.COL.accent;
  ctx.fillText('DISCOVERY LOG', x + 12, y + 18);
  ctx.font = '12px monospace';
  ctx.fillStyle = '#dbeafe';
  log.slice(0, 4).forEach((line, i) => {
    ctx.fillText(line.slice(0, 40), x + 12, y + 40 + i * 20);
  });
  ctx.restore();
}

function drawMinimap(ctx, world, ship) {
  const mw = 150;
  const mh = 107;
  const x = 16;
  const y = CFG.VIEW_H - mh - 16;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 12, 26, 0.72)';
  ctx.strokeStyle = CFG.COL.logBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, mw, mh, 6);
  ctx.fill();
  ctx.stroke();
  const sx = mw / CFG.WORLD_W;
  const sy = mh / CFG.WORLD_H;
  for (const s of world.sites) {
    const col = s.kind === 'planet' ? '#5fe3b0' : s.kind === 'station' ? '#ffd166' : '#c77dff';
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x + s.x * sx, y + s.y * sy, s.surveyed ? 2 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const r of world.rocks) {
    if (r.surveyed) continue;
    ctx.fillStyle = '#ff9f43';
    ctx.fillRect(x + r.x * sx - 1, y + r.y * sy - 1, 2, 2);
  }
  if (world.gate.open) {
    ctx.strokeStyle = '#7dd7ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x + world.gate.x * sx, y + world.gate.y * sy, 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + ship.x * sx, y + ship.y * sy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawHUD(ctx, G) {
  const w = CFG.VIEW_W;
  ctx.save();
  // Score, large, centred at the very top.
  ctx.textAlign = 'center';
  ctx.font = 'bold 40px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(125, 215, 255, 0.8)';
  ctx.shadowBlur = 12;
  ctx.fillText(String(G.score).padStart(6, '0'), w / 2, 46);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = CFG.COL.accent;
  ctx.fillText('S C O R E', w / 2, 64);

  // Credits + fuel under the score.
  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = CFG.COL.gold;
  ctx.fillText(`${G.credits} CR`, w / 2 - 90, 92);
  // Fuel gauge.
  const fw = 120;
  const fx = w / 2 + 10;
  const fy = 80;
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(fx, fy, fw, 12);
  ctx.fillStyle = G.fuel > 25 ? '#7dd7ff' : '#ff5d5d';
  ctx.fillRect(fx, fy, fw * Math.max(0, G.fuel / CFG.FUEL_MAX), 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(fx, fy, fw, 12);
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#cfe4ff';
  ctx.textAlign = 'left';
  ctx.fillText('FUEL', fx + fw + 8, fy + 10);

  // Hull pips top-left.
  drawHullPips(ctx, G.hull, CFG.HULL_MAX);

  // Sector number top-right.
  ctx.textAlign = 'right';
  ctx.font = 'bold 24px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`SECTOR ${G.sector}`, w - 22, 40);
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = CFG.COL.accent;
  ctx.fillText(G.world.name, w - 22, 60);

  // Survey progress bar under the sector number.
  const bw = 170;
  const bx = w - 22 - bw;
  const by = 72;
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(bx, by, bw, 12);
  ctx.fillStyle = '#7dff9e';
  ctx.fillRect(bx, by, bw * (G.surveyed / G.world.quota), 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.strokeRect(bx, by, bw, 12);
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#dbeafe';
  ctx.textAlign = 'right';
  ctx.fillText(`SURVEY ${G.surveyed}/${G.world.quota}`, w - 22, by + 28);
  if (G.world.gate.open) {
    ctx.fillStyle = '#7dd7ff';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('WARP GATE OPEN →', w - 22, by + 48);
  }

  // Discovery log, right side.
  drawLogPanel(ctx, G.log, w);
  // Minimap bottom-left.
  drawMinimap(ctx, G.world, G.ship);

  // Streak multiplier.
  if (G.streak >= 3) {
    ctx.textAlign = 'left';
    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = CFG.COL.gold;
    ctx.fillText(`STREAK ×${G.multiplier.toFixed(1)}`, 22, 92);
  }
  // Boost cooldown.
  if (G.ship.boostCooldown > 0) {
    ctx.textAlign = 'left';
    ctx.font = '12px monospace';
    ctx.fillStyle = '#8a94a8';
    ctx.fillText(`BOOST ${G.ship.boostCooldown.toFixed(1)}s`, 22, 112);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- banners
export function drawBanner(ctx, banner, time) {
  if (!banner) return;
  const age = time - banner.t0;
  const life = banner.life || 2.6;
  if (age > life) return;
  const alpha = age < 0.25 ? age / 0.25 : age > life - 0.5 ? (life - age) / 0.5 : 1;
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(125, 215, 255, 0.9)';
  ctx.shadowBlur = 20;
  ctx.fillText(banner.text, CFG.VIEW_W / 2, 300);
  ctx.shadowBlur = 0;
  if (banner.sub) {
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = CFG.COL.accent;
    ctx.fillText(banner.sub, CFG.VIEW_W / 2, 336);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- screens
function dimOverlay(ctx, alpha) {
  ctx.save();
  ctx.fillStyle = `rgba(2, 4, 12, ${alpha})`;
  ctx.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);
  ctx.restore();
}

function centerText(ctx, text, y, font, color) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.fillText(text, CFG.VIEW_W / 2, y);
  ctx.restore();
}

export function drawStartScreen(ctx, G, time) {
  dimOverlay(ctx, 0.55);
  centerText(ctx, 'NOVA DRIFT', 190, 'bold 84px monospace', '#ffffff');
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = CFG.COL.accent;
  ctx.shadowColor = 'rgba(125, 215, 255, 0.9)';
  ctx.shadowBlur = 16;
  ctx.fillText('CHART THE DARK. SURVEY EVERYTHING. COME HOME.', CFG.VIEW_W / 2, 232);
  ctx.restore();
  centerText(ctx, 'WASD / ARROWS — thrust      MOUSE — aim beam      HOLD CLICK / SPACE — survey & mine', 300, '16px monospace', '#dbeafe');
  centerText(ctx, 'E — dock at Kestrel-9      SHIFT — boost      P — pause      M — mute', 330, '16px monospace', '#dbeafe');
  centerText(ctx, 'Survey the quota, then fly into the warp gate. Beware asteroids, mites and solar flares.', 360, '16px monospace', '#9fb3d1');
  if (G.best > 0) {
    centerText(ctx, `BEST SCORE  ${G.best}`, 410, 'bold 20px monospace', CFG.COL.gold);
  }
  const blink = Math.floor(time * 1.6) % 2 === 0;
  if (blink) {
    centerText(ctx, 'PRESS ENTER OR CLICK TO PLAY', 480, 'bold 26px monospace', '#ffffff');
  }
  centerText(ctx, 'A deep-space survey game — vanilla canvas, no network, no libraries', 660, '13px monospace', '#6b7a93');
}

export function drawPauseScreen(ctx) {
  dimOverlay(ctx, 0.6);
  centerText(ctx, 'PAUSED', 330, 'bold 56px monospace', '#ffffff');
  centerText(ctx, 'P to resume', 380, '20px monospace', CFG.COL.accent);
}

export function drawGameOverScreen(ctx, G) {
  dimOverlay(ctx, 0.72);
  centerText(ctx, 'GAME OVER', 170, 'bold 72px monospace', '#ff5d5d');
  centerText(ctx, G.cause || 'HULL BREACH', 224, 'bold 20px monospace', CFG.COL.gold);
  centerText(ctx, 'FINAL SCORE', 300, 'bold 16px monospace', CFG.COL.accent);
  centerText(ctx, String(G.score).padStart(6, '0'), 360, 'bold 64px monospace', '#ffffff');
  centerText(ctx, `SECTOR REACHED  ${G.sector}      DISCOVERIES  ${G.discoveries}      CREDITS EARNED  ${G.totalCredits}`, 420, '18px monospace', '#dbeafe');
  if (G.score > 0 && G.score >= G.best) {
    centerText(ctx, '★ NEW BEST SCORE ★', 462, 'bold 20px monospace', CFG.COL.gold);
  }
  const blink = Math.floor(performance.now() / 600) % 2 === 0;
  if (blink) {
    centerText(ctx, 'PRESS ENTER TO PLAY AGAIN', 530, 'bold 24px monospace', '#ffffff');
  }
}

// ---------------------------------------------------------------- frame
// Draws one full frame of the playing world (used by PLAYING and PAUSED).
export function drawWorld(ctx, G, cam, time) {
  drawStarfield(ctx, G.stars, cam, time, CFG.VIEW_W, CFG.VIEW_H);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  // World bounds.
  ctx.strokeStyle = 'rgba(125, 215, 255, 0.18)';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  ctx.strokeRect(0, 0, CFG.WORLD_W, CFG.WORLD_H);
  ctx.setLineDash([]);

  for (const s of G.world.sites) drawSite(ctx, s, time);
  drawGate(ctx, G.world.gate, time);
  for (const r of G.world.rocks) drawAsteroid(ctx, r);
  for (const h of G.world.hazards) drawAsteroid(ctx, h);
  for (const m of G.world.mites) drawMite(ctx, m, time);
  for (const p of G.pickups) drawPickup(ctx, p, time);
  drawParticles(ctx, G.particles);
  if (G.beamTarget) drawBeam(ctx, G.ship, G.beamTarget, time);
  drawShip(ctx, G.ship, time);
  drawFloatTexts(ctx, G.floatTexts);
  ctx.restore();

  drawFlare(ctx, G.world, cam, time);

  // Dock prompt.
  if (G.dockPrompt) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('PRESS E TO DOCK — REPAIR + REFUEL', CFG.VIEW_W / 2, CFG.VIEW_H - 40);
    ctx.restore();
  }
}
