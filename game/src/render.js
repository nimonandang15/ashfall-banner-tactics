// render.js — all of ASHFALL BANNER's painting: textured terrain tiles,
// procedural unit silhouettes per class, range overlays that never hide the
// board, the initiative strip, forecast panel, ability bar and every screen
// (title, chapter intro, relic draft, field shop, victory, defeat, help).

import { ABILITIES, CLASSES, COLS, DIFFICULTIES, HEROES, LORE, RELICS, ROWS, SHOP, STATUS, TERRAIN, TILE, VIEW_H, VIEW_W } from './data.js';
import { MAPS } from './maps.js';
import { activeUnit, areaTilesFor, campaignProgress, effectiveRange, forecastAttack, key, living, terrainOf, threatTiles, unitAt } from './engine.js';
import { audioMuted } from './audio.js';

export const BOARD = { x: 16, y: 84 };
export const PANEL = { x: 892, y: 84, w: 372, h: 576 };
export const BAR = { x: 16, y: 668, w: 1248, h: 116 };

export const tileCenter = (x, y) => ({
  x: BOARD.x + x * TILE + TILE / 2,
  y: BOARD.y + y * TILE + TILE / 2,
});

function hash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + (salt || 0) * 974634211) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill || 'rgba(24,20,28,0.92)';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(232,179,75,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = `${weight || 600} ${size}px Georgia, "Times New Roman", serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, size, color, lineHeight) {
  ctx.font = `500 ${size}px Georgia, serif`;
  const words = String(str).split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color, 'left', 500);
      line = word;
      cy += lineHeight || size * 1.35;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, color, 'left', 500);
  return cy + (lineHeight || size * 1.35);
}

function button(ctx, state, id, x, y, w, h, label, opts) {
  const o = opts || {};
  state.ui.buttons.push({ id, x, y, w, h, data: o.data });
  const hover = state.ui.mouse &&
    state.ui.mouse.x >= x && state.ui.mouse.x <= x + w &&
    state.ui.mouse.y >= y && state.ui.mouse.y <= y + h;
  roundRect(ctx, x, y, w, h, 9);
  ctx.fillStyle = o.disabled ? 'rgba(70,64,72,0.85)'
    : o.active ? 'rgba(160,64,32,0.95)'
    : hover ? 'rgba(96,64,40,0.97)' : 'rgba(52,40,44,0.94)';
  ctx.fill();
  ctx.strokeStyle = o.active ? '#ffd166' : 'rgba(232,179,75,0.55)';
  ctx.lineWidth = o.active ? 2.5 : 1.2;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + (o.sub ? h / 2 - 11 : h / 2),
    o.size || 17, o.disabled ? '#9a929c' : '#f6ead2', 'center', 700);
  if (o.sub) {
    text(ctx, o.sub, x + w / 2, y + h / 2 + 14, 12.5,
      o.disabled ? '#7d757f' : '#d8c9a3', 'center', 500);
  }
}

// ---- terrain ---------------------------------------------------------------

const TILE_BASE = {
  '.': ['#8a6f4d', '#77603f'], R: ['#a68a5f', '#937a52'], F: ['#3d5c46', '#2f4a38'],
  H: ['#9c7a4e', '#86653f'], W: ['#1d3557', '#16283f'], A: ['#5c4033', '#4a332a'],
  T: ['#7d7466', '#665e52'], U: ['#6e6257', '#5a5046'], O: ['#8a6d2f', '#755c27'],
  X: ['#23202b', '#17141f'],
};

function drawTile(ctx, state, x, y) {
  const ch = state.battle.map.terrain[y][x];
  const px = BOARD.x + x * TILE;
  const py = BOARD.y + y * TILE;
  const [light, dark] = TILE_BASE[ch];
  const grad = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
  grad.addColorStop(0, light);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);
  // Painted speckle, deterministic per tile so the board never shimmers.
  for (let i = 0; i < 9; i++) {
    const sx = px + 5 + hash(x, y, i) * (TILE - 10);
    const sy = py + 5 + hash(y, x, i + 40) * (TILE - 10);
    ctx.fillStyle = hash(x, y, i + 80) > 0.5 ? 'rgba(255,240,210,0.10)' : 'rgba(20,12,8,0.14)';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.5 + hash(x, y, i + 120) * 2.6, 0, 6.29);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(18,12,10,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  if (ch === 'F') drawGlassTrees(ctx, x, y, px, py);
  else if (ch === 'H') drawHill(ctx, cx, cy);
  else if (ch === 'W') drawWater(ctx, state, px, py);
  else if (ch === 'A') drawEmberAsh(ctx, state, x, y, px, py);
  else if (ch === 'R') drawRoad(ctx, state, x, y, px, py);
  else if (ch === 'T') drawFort(ctx, px, py);
  else if (ch === 'U') drawRuin(ctx, x, y, px, py);
  else if (ch === 'O') drawSeize(ctx, state, cx, cy);
  else if (ch === 'X') drawObsidian(ctx, x, y, px, py);
}

function drawGlassTrees(ctx, x, y, px, py) {
  for (let i = 0; i < 3; i++) {
    const tx = px + 16 + hash(x, y, i + 200) * 40;
    const ty = py + 48 + hash(y, x, i + 220) * 12;
    const hgt = 26 + hash(x, y, i + 240) * 16;
    ctx.strokeStyle = '#241a12';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx, ty - hgt);
    ctx.stroke();
    ctx.fillStyle = i % 2 ? 'rgba(46,94,66,0.92)' : 'rgba(64,122,84,0.92)';
    ctx.beginPath();
    ctx.moveTo(tx, ty - hgt - 14);
    ctx.lineTo(tx - 13, ty - hgt + 12);
    ctx.lineTo(tx + 13, ty - hgt + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(190,255,220,0.35)';
    ctx.beginPath();
    ctx.arc(tx - 4, ty - hgt - 2, 3, 0, 6.29);
    ctx.fill();
  }
}

function drawHill(ctx, cx, cy) {
  ctx.strokeStyle = 'rgba(60,40,18,0.75)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const w = 16 + i * 11;
    const yy = cy - 14 + i * 13;
    ctx.beginPath();
    ctx.moveTo(cx - w, yy + 9);
    ctx.lineTo(cx, yy - 7);
    ctx.lineTo(cx + w, yy + 9);
    ctx.stroke();
  }
  text(ctx, '+RNG', cx, cy + 27, 11, 'rgba(255,230,180,0.85)', 'center', 700);
}

function drawWater(ctx, state, px, py) {
  ctx.strokeStyle = 'rgba(140,200,255,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const yy = py + 18 + i * 18;
    const off = Math.sin(state.time * 1.4 + i * 2 + px * 0.05) * 4;
    ctx.beginPath();
    ctx.moveTo(px + 10 + off, yy);
    ctx.quadraticCurveTo(px + 26 + off, yy - 6, px + 42 + off, yy);
    ctx.quadraticCurveTo(px + 54 + off, yy + 5, px + 63 + off, yy);
    ctx.stroke();
  }
}

function drawEmberAsh(ctx, state, x, y, px, py) {
  for (let i = 0; i < 6; i++) {
    const ex = px + 10 + hash(x, y, i + 300) * 52;
    const ey = py + 12 + hash(y, x, i + 320) * 48;
    const pulse = 0.55 + 0.45 * Math.sin(state.time * 3 + i * 1.7 + x);
    ctx.fillStyle = `rgba(255,${Math.round(90 + pulse * 80)},30,${0.5 + pulse * 0.5})`;
    ctx.beginPath();
    ctx.arc(ex, ey, 2.4 + pulse * 2.2, 0, 6.29);
    ctx.fill();
  }
  text(ctx, '-3 HP', px + TILE / 2, py + TILE - 10, 11, 'rgba(255,190,140,0.9)', 'center', 700);
}

function drawRoad(ctx, state, x, y, px, py) {
  ctx.fillStyle = 'rgba(214,192,150,0.5)';
  const map = state.battle.map.terrain;
  const left = x > 0 && map[y][x - 1] === 'R';
  const right = x < COLS - 1 && map[y][x + 1] === 'R';
  const up = y > 0 && map[y - 1][x] === 'R';
  const down = y < ROWS - 1 && map[y + 1][x] === 'R';
  if (left || right || (!up && !down)) ctx.fillRect(px, py + 26, TILE, 20);
  if (up || down) ctx.fillRect(px + 26, py, 20, TILE);
  ctx.fillStyle = 'rgba(90,70,45,0.55)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(px + 12 + i * 16, py + 36 + (hash(x, y, i + 400) - 0.5) * 10, 2.6, 0, 6.29);
    ctx.fill();
  }
}

function drawFort(ctx, px, py) {
  ctx.fillStyle = 'rgba(210,200,180,0.28)';
  ctx.fillRect(px + 7, py + 7, TILE - 14, TILE - 14);
  ctx.fillStyle = '#4c4438';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(px + 8 + i * 15, py + 6, 9, 10);
    ctx.fillRect(px + 8 + i * 15, py + TILE - 16, 9, 10);
  }
  ctx.strokeStyle = 'rgba(240,225,190,0.6)';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 8, py + 8, TILE - 16, TILE - 16);
  text(ctx, 'FORT', px + TILE / 2, py + TILE - 9, 10.5, 'rgba(255,240,210,0.85)', 'center', 700);
}

function drawRuin(ctx, x, y, px, py) {
  ctx.fillStyle = 'rgba(200,188,168,0.75)';
  for (let i = 0; i < 3; i++) {
    const rx = px + 12 + i * 20;
    const rh = 14 + hash(x, y, i + 500) * 22;
    ctx.fillRect(rx, py + TILE - 12 - rh, 11, rh);
    ctx.fillStyle = 'rgba(120,108,92,0.8)';
  }
  text(ctx, 'RUIN', px + TILE / 2, py + 11, 10.5, 'rgba(255,240,210,0.8)', 'center', 700);
}

function drawSeize(ctx, state, cx, cy) {
  const pulse = 0.6 + 0.4 * Math.sin(state.time * 3.2);
  ctx.strokeStyle = `rgba(255,209,102,${pulse})`;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, 6.29);
  ctx.stroke();
  ctx.strokeStyle = '#3a2a12';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy + 20);
  ctx.lineTo(cx, cy - 22);
  ctx.stroke();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 22);
  ctx.lineTo(cx + 24, cy - 14);
  ctx.lineTo(cx, cy - 6);
  ctx.closePath();
  ctx.fill();
  text(ctx, 'SEIZE', cx, cy + 30, 12, '#ffd166', 'center', 800);
}

function drawObsidian(ctx, x, y, px, py) {
  ctx.fillStyle = 'rgba(90,70,140,0.35)';
  for (let i = 0; i < 3; i++) {
    const ox = px + 16 + i * 20;
    const oh = 30 + hash(x, y, i + 600) * 26;
    ctx.beginPath();
    ctx.moveTo(ox - 9, py + TILE - 6);
    ctx.lineTo(ox, py + TILE - 6 - oh);
    ctx.lineTo(ox + 9, py + TILE - 6);
    ctx.closePath();
    ctx.fill();
  }
}

// ---- unit silhouettes ------------------------------------------------------
// Every class is drawn from primitives with its own silhouette and prop, so
// a glance separates bow from banner from horse from throne.

export function drawUnitFigure(ctx, unit, cx, cy, scale, time) {
  const cls = CLASSES[unit.classId];
  const s = scale || 1;
  const bob = Math.sin((time || 0) * 2.4 + unit.bobSeed) * 1.6 * s;
  const flip = unit.facing < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(flip * s, s);
  // ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 26, 22, 6, 0, 0, 6.29);
  ctx.fill();
  if (unit.classId === 'rider' || unit.classId === 'hound') {
    drawMount(ctx, unit, cls);
  } else {
    drawHumanoid(ctx, unit, cls);
  }
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash * 2.4);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -4, 24, 0, 6.29);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawMount(ctx, unit, cls) {
  const hound = unit.classId === 'hound';
  const body = hound ? '#4a2432' : '#6b4a2f';
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 8, 24, 11, 0, 0, 6.29);
  ctx.fill();
  // legs
  ctx.strokeStyle = body;
  ctx.lineWidth = 5;
  for (const lx of [-16, -8, 10, 18]) {
    ctx.beginPath();
    ctx.moveTo(lx, 14);
    ctx.lineTo(lx + (lx > 0 ? 3 : -3), 27);
    ctx.stroke();
  }
  // head
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(25, hound ? 2 : -2, 10, 7, 0.5, 0, 6.29);
  ctx.fill();
  if (hound) {
    ctx.fillStyle = '#ff7b33';
    ctx.beginPath();
    ctx.arc(28, 0, 2.4, 0, 6.29);
    ctx.fill();
    ctx.strokeStyle = '#2b1220';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-22, 4);
    ctx.quadraticCurveTo(-32, -6, -28, -14);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,123,51,0.8)';
    ctx.beginPath();
    ctx.arc(-4, 2, 4, 0, 6.29);
    ctx.arc(8, 6, 3, 0, 6.29);
    ctx.fill();
  } else {
    // rider with lance and pennant
    ctx.fillStyle = cls.cloak;
    ctx.beginPath();
    ctx.moveTo(-8, 2);
    ctx.lineTo(2, -22);
    ctx.lineTo(10, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8c39e';
    ctx.beginPath();
    ctx.arc(3, -26, 7, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = cls.color;
    ctx.fillRect(-4, -34, 14, 6);
    ctx.strokeStyle = '#d9d9d9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(6, -14);
    ctx.lineTo(34, -26);
    ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.moveTo(26, -23);
    ctx.lineTo(14, -19);
    ctx.lineTo(25, -16);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHumanoid(ctx, unit, cls) {
  const big = unit.classId === 'guard' || unit.boss;
  const w = big ? 17 : 13;
  // cloak
  ctx.fillStyle = cls.cloak;
  ctx.beginPath();
  ctx.moveTo(-w, 26);
  ctx.quadraticCurveTo(-w - 3, -8, 0, -16);
  ctx.quadraticCurveTo(w + 3, -8, w, 26);
  ctx.closePath();
  ctx.fill();
  // torso in class color
  ctx.fillStyle = cls.color;
  ctx.beginPath();
  ctx.moveTo(-w + 3, 24);
  ctx.lineTo(-w + 5, -10);
  ctx.lineTo(w - 5, -10);
  ctx.lineTo(w - 3, 24);
  ctx.closePath();
  ctx.fill();
  // belt
  ctx.fillStyle = 'rgba(30,20,14,0.85)';
  ctx.fillRect(-w + 4, 8, (w - 4) * 2, 5);
  // head and headgear per class
  ctx.fillStyle = unit.side === 'enemy' ? '#c9b8a8' : '#e8c39e';
  ctx.beginPath();
  ctx.arc(0, -20, 8.5, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = cls.cloak;
  if (unit.classId === 'mage' || unit.classId === 'acolyte') {
    ctx.beginPath();
    ctx.moveTo(-10, -24);
    ctx.lineTo(2, -46);
    ctx.lineTo(11, -24);
    ctx.closePath();
    ctx.fill();
  } else if (unit.classId === 'warden') {
    ctx.strokeStyle = '#d9c9a3';
    ctx.lineWidth = 3;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 6, -26);
      ctx.quadraticCurveTo(dir * 15, -36, dir * 12, -44);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(dir * 11, -35);
      ctx.lineTo(dir * 17, -38);
      ctx.stroke();
    }
  } else if (unit.classId === 'regent') {
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(-9, -26);
    ctx.lineTo(-9, -36);
    ctx.lineTo(-4, -29);
    ctx.lineTo(0, -39);
    ctx.lineTo(4, -29);
    ctx.lineTo(9, -36);
    ctx.lineTo(9, -26);
    ctx.closePath();
    ctx.fill();
  } else if (unit.classId === 'vael') {
    ctx.fillStyle = 'rgba(224,170,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(-9, -28);
    ctx.quadraticCurveTo(0, -44, 9, -28);
    ctx.lineTo(12, 14);
    ctx.lineTo(-12, 14);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, -23, 9, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-9, -24, 18, 4);
  }
  // eyes
  ctx.fillStyle = unit.side === 'enemy' ? '#ff5964' : '#26221f';
  ctx.beginPath();
  ctx.arc(3, -20, 1.6, 0, 6.29);
  ctx.fill();
  drawProp(ctx, unit, cls);
}

function drawProp(ctx, unit, cls) {
  ctx.lineCap = 'round';
  switch (unit.classId) {
    case 'banneret': {
      ctx.strokeStyle = '#3a2a12';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-15, 26);
      ctx.lineTo(-15, -42);
      ctx.stroke();
      ctx.fillStyle = '#e4572e';
      ctx.beginPath();
      ctx.moveTo(-15, -42);
      ctx.quadraticCurveTo(4, -38, 12, -32);
      ctx.quadraticCurveTo(2, -28, -15, -26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(-8, -34, 3.4, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = '#8a2f23';
      ctx.fillRect(9, -8, 13, 20);
      ctx.strokeStyle = '#e8b34b';
      ctx.lineWidth = 2;
      ctx.strokeRect(9, -8, 13, 20);
      break;
    }
    case 'archer': {
      ctx.strokeStyle = '#5c3d1e';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(14, -8, 19, -1.25, 1.25);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(20, -25);
      ctx.lineTo(20, 9);
      ctx.stroke();
      ctx.strokeStyle = '#d9d9d9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(2, -8);
      ctx.lineTo(26, -8);
      ctx.stroke();
      break;
    }
    case 'mage':
    case 'acolyte': {
      ctx.strokeStyle = '#4a2c14';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(15, 24);
      ctx.lineTo(17, -30);
      ctx.stroke();
      const glow = ctx.createRadialGradient(17, -36, 1, 17, -36, 13);
      glow.addColorStop(0, 'rgba(255,220,150,0.95)');
      glow.addColorStop(0.5, 'rgba(255,123,51,0.75)');
      glow.addColorStop(1, 'rgba(255,80,30,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(17, -36, 13, 0, 6.29);
      ctx.fill();
      break;
    }
    case 'warden': {
      ctx.strokeStyle = '#2f4a38';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(15, 24);
      ctx.quadraticCurveTo(19, -6, 15, -28);
      ctx.stroke();
      ctx.fillStyle = '#4ecdc4';
      for (const [lx, ly] of [[15, -30], [9, -24], [21, -22]]) {
        ctx.beginPath();
        ctx.ellipse(lx, ly, 6, 3.4, 0.7, 0, 6.29);
        ctx.fill();
      }
      break;
    }
    case 'smith': {
      ctx.strokeStyle = '#5c3d1e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(10, 6);
      ctx.lineTo(24, -18);
      ctx.stroke();
      ctx.fillStyle = '#9aa5b1';
      ctx.fillRect(15, -28, 19, 11);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(24, -22, 3, 0, 6.29);
      ctx.fill();
      break;
    }
    case 'thrall': {
      ctx.strokeStyle = '#3a2a12';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(12, 22);
      ctx.lineTo(18, -24);
      ctx.stroke();
      ctx.strokeStyle = '#c9ced6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(8, -26, 13, -0.4, 1.7);
      ctx.stroke();
      break;
    }
    case 'crossbow': {
      ctx.fillStyle = '#5c3d1e';
      ctx.fillRect(2, -12, 26, 5);
      ctx.strokeStyle = '#8a6a3f';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(26, -9, 13, -1.2, 1.2);
      ctx.stroke();
      break;
    }
    case 'guard': {
      ctx.fillStyle = '#23262b';
      ctx.beginPath();
      ctx.moveTo(8, -16);
      ctx.lineTo(26, -12);
      ctx.lineTo(24, 16);
      ctx.lineTo(15, 26);
      ctx.lineTo(8, 16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#9b5de5';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = '#9b5de5';
      ctx.beginPath();
      ctx.arc(16, 2, 4, 0, 6.29);
      ctx.fill();
      break;
    }
    case 'vael':
    case 'regent': {
      ctx.strokeStyle = '#2b2135';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(17, 26);
      ctx.lineTo(19, -34);
      ctx.stroke();
      const glow = ctx.createRadialGradient(19, -40, 1, 19, -40, 15);
      glow.addColorStop(0, 'rgba(255,240,200,0.95)');
      glow.addColorStop(0.5, unit.classId === 'vael' ? 'rgba(199,125,255,0.8)' : 'rgba(255,214,10,0.8)');
      glow.addColorStop(1, 'rgba(120,60,200,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(19, -40, 15, 0, 6.29);
      ctx.fill();
      break;
    }
    default:
      break;
  }
}

function drawUnitOnBoard(ctx, state, unit) {
  const cx = BOARD.x + unit.drawX * TILE + TILE / 2;
  const cy = BOARD.y + unit.drawY * TILE + TILE / 2 + 4;
  const active = state.battle.activeId === unit.uid;
  // team ring
  ctx.strokeStyle = unit.side === 'hero' ? 'rgba(110,193,255,0.95)' : 'rgba(255,89,100,0.95)';
  ctx.lineWidth = active ? 4 : 2.6;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 25, 25, 9, 0, 0, 6.29);
  ctx.stroke();
  if (active) {
    const pulse = 0.55 + 0.45 * Math.sin(state.time * 5);
    ctx.strokeStyle = `rgba(255,209,102,${pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 25, 30, 11, 0, 0, 6.29);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 56);
    ctx.lineTo(cx + 8, cy - 56);
    ctx.lineTo(cx, cy - 44);
    ctx.closePath();
    ctx.fill();
  }
  drawUnitFigure(ctx, unit, cx, cy, unit.boss ? 1.18 : 1, state.time);
  // name + HP bar
  const w = 58;
  const bx = cx - w / 2;
  const by = cy + 33;
  ctx.fillStyle = 'rgba(10,8,12,0.78)';
  roundRect(ctx, bx - 2, by - 13, w + 4, 24, 5);
  ctx.fill();
  text(ctx, unit.name, cx, by - 6, 11.5, '#f6ead2', 'center', 700);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(bx, by + 1, w, 6);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#7fb069' : frac > 0.25 ? '#e8b34b' : '#e4572e';
  ctx.fillRect(bx, by + 1, w * frac, 6);
  if (unit.shield > 0) {
    ctx.fillStyle = '#6ec1ff';
    ctx.fillRect(bx, by + 1, Math.min(w, unit.shield * 2.2), 2.6);
  }
  text(ctx, `${unit.hp}`, cx + w / 2 + 9, by + 4, 11, '#ffffff', 'left', 800);
  // status pips
  let pip = 0;
  for (const [id, turns] of Object.entries(unit.statuses)) {
    if (turns <= 0 || id === 'shield') continue;
    const px = cx - 24 + pip * 17;
    ctx.fillStyle = STATUS[id].color;
    ctx.beginPath();
    ctx.arc(px, cy - 38, 7.5, 0, 6.29);
    ctx.fill();
    text(ctx, id[0].toUpperCase(), px, cy - 38, 10, '#1c1410', 'center', 900);
    pip += 1;
  }
  if (unit.boss) {
    text(ctx, 'BOSS', cx, cy - 50, 12, '#ffd60a', 'center', 900);
  }
}

// ---- board and overlays ----------------------------------------------------

function drawBoard(ctx, state) {
  const battle = state.battle;
  // frame
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#241c20';
  ctx.fillRect(BOARD.x - 6, BOARD.y - 6, COLS * TILE + 12, ROWS * TILE + 12);
  ctx.restore();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y);
  }
  const unit = activeUnit(state);
  const playerTurn = battle.phase === 'player' && !battle.over;

  if (state.ui.showThreat && playerTurn) {
    ctx.fillStyle = 'rgba(255,60,80,0.16)';
    for (const k of threatTiles(state)) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(BOARD.x + x * TILE + 2, BOARD.y + y * TILE + 2, TILE - 4, TILE - 4);
    }
  }

  if (playerTurn && unit && unit.side === 'hero') {
    // blue movement flood-fill
    for (const entry of battle.reachable.values()) {
      const px = BOARD.x + entry.x * TILE;
      const py = BOARD.y + entry.y * TILE;
      ctx.fillStyle = 'rgba(64,145,255,0.26)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(150,205,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
    // red attack range
    for (const k of battle.targets) {
      const [x, y] = k.split(',').map(Number);
      const px = BOARD.x + x * TILE;
      const py = BOARD.y + y * TILE;
      ctx.fillStyle = 'rgba(255,64,64,0.30)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,120,120,0.9)';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      // corner ticks read as "in range" even shrunk
      ctx.strokeStyle = '#ffd6d6';
      ctx.lineWidth = 3;
      for (const [cx, cy, dx, dy] of [[px + 5, py + 5, 1, 1], [px + TILE - 5, py + 5, -1, 1],
          [px + 5, py + TILE - 5, 1, -1], [px + TILE - 5, py + TILE - 5, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * 11, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * 11);
        ctx.stroke();
      }
    }
    // path preview to hovered reachable tile
    const hover = battle.hover || state.ui.cursor;
    if (hover && battle.reachable.has(key(hover.x, hover.y))) {
      const path = battle.reachable.get(key(hover.x, hover.y)).path;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3.4;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      path.forEach((p, i) => {
        const c = tileCenter(p.x, p.y);
        if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // ability area preview
    if (battle.areaTiles && battle.areaTiles.size) {
      for (const k of battle.areaTiles) {
        const [x, y] = k.split(',').map(Number);
        const px = BOARD.x + x * TILE;
        const py = BOARD.y + y * TILE;
        ctx.fillStyle = 'rgba(255,150,40,0.42)';
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = '#ffb703';
        ctx.lineWidth = 2.6;
        ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      }
    }
  }

  // hover / keyboard cursor
  const cursor = battle.hover || state.ui.cursor;
  if (cursor && cursor.x >= 0 && cursor.x < COLS && cursor.y >= 0 && cursor.y < ROWS) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(BOARD.x + cursor.x * TILE + 1.5, BOARD.y + cursor.y * TILE + 1.5,
      TILE - 3, TILE - 3);
  }

  const sorted = battle.units.filter((u) => u.alive)
    .sort((a, b) => a.drawY - b.drawY);
  for (const u of sorted) drawUnitOnBoard(ctx, state, u);

  // particles and floating combat text
  for (const p of battle.particles) {
    const c = tileCenter(p.x, p.y);
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(c.x + p.vx * p.t * TILE * 0.6, c.y + p.vy * p.t * TILE * 0.6 -
      p.t * p.t * 26, p.size, 0, 6.29);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of battle.floaters) {
    const c = tileCenter(f.x, f.y);
    const rise = (f.t / f.life) * 44;
    ctx.globalAlpha = Math.max(0, 1 - Math.pow(f.t / f.life, 2));
    ctx.font = `900 ${f.big ? 25 : 19}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,6,8,0.85)';
    ctx.strokeText(f.text, c.x, c.y - 18 - rise);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, c.x, c.y - 18 - rise);
  }
  ctx.globalAlpha = 1;
}

// The initiative strip: who acts, in what order, all round long.
function drawInitiative(ctx, state) {
  const battle = state.battle;
  panel(ctx, 12, 8, VIEW_W - 24, 68, 'rgba(22,18,26,0.94)');
  text(ctx, 'TURN ORDER', 26, 26, 13, '#e8b34b', 'left', 800);
  text(ctx, `Round ${battle.round}`, 26, 50, 16, '#f6ead2', 'left', 700);
  const queue = battle.queue
    .map((uid) => battle.units.find((u) => u.uid === uid))
    .filter((u) => u && u.alive);
  const startX = 128;
  const slotW = Math.min(74, (VIEW_W - startX - 210) / Math.max(1, queue.length));
  queue.forEach((unit, i) => {
    const x = startX + i * slotW;
    const active = unit.uid === battle.activeId;
    const acted = battle.queue.indexOf(unit.uid) < battle.turnIdx;
    roundRect(ctx, x, 14, slotW - 6, 56, 9);
    ctx.fillStyle = active ? 'rgba(160,64,32,0.95)'
      : unit.side === 'hero' ? 'rgba(38,58,84,0.9)' : 'rgba(74,34,52,0.9)';
    ctx.globalAlpha = acted ? 0.42 : 1;
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd166' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = active ? 2.6 : 1;
    ctx.stroke();
    ctx.globalAlpha = acted ? 0.5 : 1;
    const cls = CLASSES[unit.classId];
    ctx.fillStyle = cls.color;
    ctx.beginPath();
    ctx.arc(x + (slotW - 6) / 2, 34, 13, 0, 6.29);
    ctx.fill();
    text(ctx, cls.glyph, x + (slotW - 6) / 2, 34, 12, '#1c1410', 'center', 900);
    text(ctx, unit.name.split(' ').pop(), x + (slotW - 6) / 2, 55, 11.5,
      '#f6ead2', 'center', 700);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(x + 5, 62, slotW - 16, 4);
    ctx.fillStyle = unit.side === 'hero' ? '#7fb069' : '#ff8fa3';
    ctx.fillRect(x + 5, 62, (slotW - 16) * Math.max(0, unit.hp / unit.maxHp), 4);
    if (i < queue.length - 1) {
      text(ctx, '›', x + slotW - 5, 42, 18, '#e8b34b', 'center', 900);
    }
    ctx.globalAlpha = 1;
  });
  const progress = campaignProgress(state);
  text(ctx, `Map ${progress.map}/${progress.maps}`, VIEW_W - 30, 26, 14, '#d8c9a3', 'right', 700);
  text(ctx, `${progress.gold} gold · ${state.campaign.potions} potions`,
    VIEW_W - 30, 50, 14, '#ffd166', 'right', 700);
}

function drawUnitCard(ctx, state, unit, x, y, w) {
  const cls = CLASSES[unit.classId];
  ctx.fillStyle = cls.color;
  ctx.beginPath();
  ctx.arc(x + 30, y + 34, 27, 0, 6.29);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + 30, y + 34, 27, 0, 6.29);
  ctx.clip();
  drawUnitFigure(ctx, unit, x + 30, y + 40, 0.92, state.time);
  ctx.restore();
  text(ctx, unit.name, x + 68, y + 18, 22, '#f6ead2', 'left', 800);
  text(ctx, `${cls.name} · Lv ${unit.level}${unit.wounded ? ' · WOUNDED' : ''}`,
    x + 68, y + 42, 14.5, '#d8c9a3', 'left', 600);
  // HP bar with numbers
  const bw = w - 16;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x + 8, y + 66, bw, 17, 6);
  ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#7fb069' : frac > 0.25 ? '#e8b34b' : '#e4572e';
  roundRect(ctx, x + 8, y + 66, Math.max(10, bw * frac), 17, 6);
  ctx.fill();
  text(ctx, `HP ${unit.hp} / ${unit.maxHp}${unit.shield ? `  +${unit.shield} ward` : ''}`,
    x + w / 2, y + 75, 14, '#ffffff', 'center', 800);
  const [lo, hi] = effectiveRange(state, unit);
  const stats = [
    ['ATK', unit.atk], ['DEF', unit.def], ['MOVE', unit.movePts],
    ['RANGE', lo === hi ? `${lo}` : `${lo}-${hi}`], ['SPD', unit.speed],
    ['CRIT', unit.crit + '%'],
  ];
  stats.forEach(([label, value], i) => {
    const sx = x + 10 + (i % 3) * ((w - 20) / 3);
    const sy = y + 104 + Math.floor(i / 3) * 30;
    text(ctx, label, sx, sy, 12, '#a89bb0', 'left', 700);
    text(ctx, `${value}`, sx + 52, sy, 16, '#f6ead2', 'left', 800);
  });
  let sy = y + 168;
  const statusIds = Object.keys(unit.statuses).filter((id) => unit.statuses[id] > 0);
  if (statusIds.length) {
    for (const id of statusIds) {
      ctx.fillStyle = STATUS[id].color;
      ctx.beginPath();
      ctx.arc(x + 16, sy, 8, 0, 6.29);
      ctx.fill();
      text(ctx, id[0].toUpperCase(), x + 16, sy, 11, '#1c1410', 'center', 900);
      text(ctx, `${STATUS[id].name} (${unit.statuses[id]}) — ${STATUS[id].text}`,
        x + 30, sy, 13.5, '#e8dcc0', 'left', 500);
      sy += 22;
    }
  }
  return sy;
}

function drawForecast(ctx, state, x, y, w) {
  const fc = state.battle.forecast;
  if (!fc) return y;
  roundRect(ctx, x, y, w, 118, 10);
  ctx.fillStyle = 'rgba(96,32,28,0.92)';
  ctx.fill();
  ctx.strokeStyle = '#ff8fa3';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, `FORECAST — ${fc.abilityName}`, x + 14, y + 20, 15, '#ffd6d6', 'left', 800);
  text(ctx, `${fc.attacker.name} → ${fc.defender.name}`, x + 14, y + 44, 17, '#ffffff', 'left', 700);
  text(ctx, `Hit ${fc.hit}%`, x + 14, y + 72, 19, '#ffd166', 'left', 900);
  text(ctx, `Damage ${fc.dmg}${fc.lethal ? '  LETHAL' : ''}`, x + 130, y + 72, 19,
    fc.lethal ? '#ff5964' : '#ffffff', 'left', 900);
  text(ctx, `Crit ${fc.crit}%`, x + 14, y + 98, 14.5, '#e8dcc0', 'left', 600);
  if (fc.counter) {
    text(ctx, `Counter: ${fc.counter.dmg} dmg at ${fc.counter.hit}%`,
      x + 130, y + 98, 14.5, '#ff8fa3', 'left', 700);
  } else {
    text(ctx, 'No counterattack', x + 130, y + 98, 14.5, '#8affc1', 'left', 700);
  }
  text(ctx, 'Click again / Enter to confirm', x + w - 12, y + 20, 12.5, '#ffd6d6', 'right', 600);
  return y + 128;
}

function drawSidePanel(ctx, state) {
  const battle = state.battle;
  panel(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h);
  const x = PANEL.x + 16;
  const w = PANEL.w - 32;
  text(ctx, `${battle.map.chapter} — ${battle.map.name}`, x, PANEL.y + 24, 20, '#ffd166', 'left', 800);
  let y = wrapText(ctx, battle.map.objectiveText, x, PANEL.y + 48, w, 14.5, '#d8c9a3', 19);
  const enemiesLeft = living(state, 'enemy').length;
  const heroesLeft = living(state, 'hero').length;
  text(ctx, `Company ${heroesLeft}/6   ·   Cinder Court ${enemiesLeft} left`,
    x, y + 4, 14.5, '#f6ead2', 'left', 700);
  y += 22;
  const unit = activeUnit(state);
  const hoverUnit = battle.hover ? unitAt(state, battle.hover.x, battle.hover.y) : null;
  const shown = hoverUnit || unit;
  if (shown) y = drawUnitCard(ctx, state, shown, x, y, w) + 8;
  y = drawForecast(ctx, state, x, y, w);
  // terrain readout for the cursor tile
  const cursor = battle.hover || state.ui.cursor;
  if (cursor && cursor.x >= 0 && cursor.x < COLS && cursor.y >= 0 && cursor.y < ROWS) {
    const ground = terrainOf(state, cursor.x, cursor.y);
    text(ctx, ground.name, x, y + 6, 15.5, '#a8dadc', 'left', 800);
    y = wrapText(ctx, ground.blurb, x, y + 27, w, 13.5, '#cbbfa5', 18) + 2;
  }
  // company roster fills the panel when no forecast is open
  const logTop = PANEL.y + PANEL.h - 118;
  if (logTop - y > 168) {
    text(ctx, 'THE COMPANY', x, y + 8, 12.5, '#e8b34b', 'left', 800);
    battle.units.filter((u) => u.side === 'hero').forEach((hero, i) => {
      const ry = y + 32 + i * 23;
      const cls = CLASSES[hero.classId];
      ctx.fillStyle = cls.color;
      ctx.beginPath();
      ctx.arc(x + 9, ry, 8, 0, 6.29);
      ctx.fill();
      text(ctx, cls.glyph, x + 9, ry, 8.5, '#1c1410', 'center', 900);
      text(ctx, hero.alive ? hero.name : hero.name + ' (fallen)', x + 24, ry, 14,
        hero.alive ? '#f6ead2' : '#ff8fa3', 'left', 700);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(x + 118, ry - 5, 150, 9);
      ctx.fillStyle = hero.hp / hero.maxHp > 0.4 ? '#7fb069' : '#e4572e';
      ctx.fillRect(x + 118, ry - 5, 150 * Math.max(0, hero.hp / hero.maxHp), 9);
      text(ctx, `${hero.hp}/${hero.maxHp}`, x + 276, ry, 12.5, '#d8c9a3', 'left', 700);
    });
  }
  // battle log, newest last, pinned to the panel foot
  ctx.strokeStyle = 'rgba(232,179,75,0.3)';
  ctx.beginPath();
  ctx.moveTo(x, logTop - 8);
  ctx.lineTo(x + w, logTop - 8);
  ctx.stroke();
  text(ctx, 'BATTLE LOG', x, logTop + 4, 12, '#e8b34b', 'left', 800);
  const lines = battle.log.slice(-5);
  lines.forEach((line, i) => {
    const clipped = line.length > 52 ? line.slice(0, 51) + '…' : line;
    text(ctx, clipped, x, logTop + 26 + i * 19, 13,
      i === lines.length - 1 ? '#f6ead2' : '#b8ab96', 'left', 500);
  });
}

function drawAbilityBar(ctx, state) {
  const battle = state.battle;
  panel(ctx, BAR.x, BAR.y, BAR.w, BAR.h, 'rgba(22,18,26,0.94)');
  const unit = activeUnit(state);
  if (!unit) return;
  const cls = CLASSES[unit.classId];
  if (unit.side === 'enemy') {
    text(ctx, `${unit.name} (${cls.name}) is moving…`, BAR.x + 24, BAR.y + 34, 21, '#ff8fa3', 'left', 800);
    text(ctx, 'Watch the initiative strip: your heroes act in speed order.',
      BAR.x + 24, BAR.y + 66, 15, '#d8c9a3', 'left', 500);
    drawBarButtons(ctx, state);
    return;
  }
  text(ctx, `${unit.name} — ${cls.name}`, BAR.x + 24, BAR.y + 28, 21, '#ffd166', 'left', 800);
  const hint = battle.mode === 'ability'
    ? `Choose a target for ${ABILITIES[battle.abilityId].name} (Esc cancels)`
    : unit.acted ? 'Done. The next hero steps up.'
    : unit.moved ? 'Now attack a red tile, use an ability, or Wait (Space).'
    : 'Click a blue tile to move — red tiles are in attack reach. Or strike now.';
  text(ctx, hint, BAR.x + 24, BAR.y + 56, 15, '#e8dcc0', 'left', 500);
  if (battle.map.id === 'ember-ford' && battle.round <= 2) {
    text(ctx, 'Tutorial: move → forecast → confirm. Forest and forts blunt hits; hills extend range.',
      BAR.x + 196, BAR.y + 100, 14, '#a8dadc', 'left', 600);
  }
  const bx = BAR.x + 560;
  const bw = 128;
  button(ctx, state, 'mode-attack', bx, BAR.y + 18, bw, 62, 'Attack', {
    sub: `range ${unit.range[0]}-${unit.range[1]} · key 1`,
    active: battle.mode === 'attack', disabled: unit.acted,
  });
  cls.abilities.forEach((abilityId, i) => {
    const ability = ABILITIES[abilityId];
    const cd = unit.cooldowns[abilityId] || 0;
    button(ctx, state, 'ability', bx + (i + 1) * (bw + 10), BAR.y + 18, bw, 62,
      ability.name.split(' ').slice(-1)[0] === ability.name
        ? ability.name : ability.name, {
        sub: cd > 0 ? `cooldown ${cd}` : `key ${i + 2} · ${ability.icon}`,
        active: battle.abilityId === abilityId,
        disabled: unit.acted || cd > 0, data: abilityId, size: 15,
      });
  });
  button(ctx, state, 'potion', bx + 3 * (bw + 10), BAR.y + 18, bw, 62, 'Potion', {
    sub: `${state.campaign.potions} left · key 5`,
    disabled: unit.acted || state.campaign.potions <= 0,
  });
  button(ctx, state, 'wait', bx + 4 * (bw + 10), BAR.y + 18, bw - 26, 62, 'Wait', {
    sub: 'Space', disabled: false,
  });
  drawBarButtons(ctx, state);
}

function drawBarButtons(ctx, state) {
  button(ctx, state, 'help', BAR.x + BAR.w - 208, BAR.y + 88, 92, 24, 'Help (H)', { size: 13 });
  button(ctx, state, 'mute', BAR.x + BAR.w - 106, BAR.y + 88, 92, 24,
    audioMuted() ? 'Unmute (M)' : 'Mute (M)', { size: 13 });
  button(ctx, state, 'threat', BAR.x + 24, BAR.y + 88, 150, 24,
    state.ui.showThreat ? 'Threat: ON (T)' : 'Threat: off (T)',
    { size: 13, active: !!state.ui.showThreat });
}

// ---- screens ---------------------------------------------------------------

function drawBackdrop(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#2b1d2e');
  grad.addColorStop(0.55, '#3d2430');
  grad.addColorStop(1, '#1c141c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // ember glow on the horizon
  const glow = ctx.createRadialGradient(VIEW_W * 0.72, VIEW_H * 0.34, 40,
    VIEW_W * 0.72, VIEW_H * 0.34, 520);
  glow.addColorStop(0, 'rgba(255,123,51,0.34)');
  glow.addColorStop(1, 'rgba(255,80,30,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // drifting ash
  for (let i = 0; i < 90; i++) {
    const seed = hash(i, 7, 3);
    const ax = ((seed * VIEW_W + state.time * (8 + seed * 16)) % (VIEW_W + 30)) - 15;
    const ay = (hash(i, 11, 5) * VIEW_H + state.time * (14 + seed * 22)) % VIEW_H;
    ctx.fillStyle = `rgba(240,230,215,${0.12 + seed * 0.3})`;
    ctx.beginPath();
    ctx.arc(ax, ay, 1 + seed * 2.2, 0, 6.29);
    ctx.fill();
  }
  // vignette
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42,
    VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawTitle(ctx, state) {
  if (state.battle) {
    drawInitiative(ctx, state);
    drawBoard(ctx, state);
    drawSidePanel(ctx, state);
    drawAbilityBar(ctx, state);
    ctx.fillStyle = 'rgba(16,10,18,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  const cx = VIEW_W / 2;
  panel(ctx, cx - 430, 96, 860, 600, 'rgba(22,16,26,0.9)');
  text(ctx, LORE.title, cx, 168, 74, '#ffd166', 'center', 900);
  text(ctx, LORE.subtitle, cx, 216, 21, '#f6ead2', 'center', 600);
  LORE.intro.forEach((line, i) => {
    text(ctx, line, cx, 254 + i * 26, 16.5, '#d8c9a3', 'center', 500);
  });
  text(ctx, '5 maps · 13 unit types · 24 abilities · 12 relics · initiative turns · damage forecasts',
    cx, 346, 16, '#a8dadc', 'center', 700);
  text(ctx, 'Choose difficulty', cx, 388, 16, '#e8b34b', 'center', 800);
  DIFFICULTIES.forEach((diff, i) => {
    button(ctx, state, 'difficulty', cx - 330 + i * 226, 410, 212, 66, diff.name, {
      sub: diff.text, active: state.ui.difficultySel === i, data: i, size: 20,
    });
  });
  button(ctx, state, 'start', cx - 190, 500, 380, 64, 'Raise the Banner', {
    sub: 'begin Chapter I — Ember Ford', size: 24,
  });
  if (state.ui.hasSave) {
    button(ctx, state, 'continue', cx - 190, 576, 380, 52, 'Continue Campaign', {
      sub: state.ui.saveLabel || 'saved progress found', size: 19,
    });
  }
  text(ctx, 'Mouse + keyboard · H for help · M to mute', cx, 662, 14.5, '#b8ab96', 'center', 500);
}

function drawIntro(ctx, state) {
  const map = MAPS[state.campaign.mapIndex];
  if (state.battle) {
    drawBoard(ctx, state);
    ctx.fillStyle = 'rgba(16,10,18,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  const cx = VIEW_W / 2;
  panel(ctx, cx - 400, 130, 800, 520, 'rgba(22,16,26,0.93)');
  text(ctx, map.chapter, cx, 196, 20, '#e8b34b', 'center', 800);
  text(ctx, map.name, cx, 248, 56, '#ffd166', 'center', 900);
  map.intro.forEach((line, i) => {
    text(ctx, line, cx, 306 + i * 28, 18, '#f6ead2', 'center', 500);
  });
  text(ctx, map.objectiveText, cx, 386, 18, '#a8dadc', 'center', 700);
  text(ctx, `${map.enemies.length} enemies · ${map.gold} gold · par ${map.par} rounds`,
    cx, 424, 16, '#d8c9a3', 'center', 600);
  // the company, with levels and wounds
  HEROES.forEach((hero, i) => {
    const record = state.campaign.party[hero.id];
    const x = cx - 330 + i * 112;
    const fake = { classId: hero.id, bobSeed: i, facing: 1, flash: 0 };
    drawUnitFigure(ctx, fake, x + 50, 492, 0.95, state.time);
    text(ctx, hero.name, x + 50, 534, 15, '#f6ead2', 'center', 700);
    text(ctx, `Lv ${record.level}${state.campaign.wounded[hero.id] ? ' · wounded' : ''}`,
      x + 50, 556, 12.5, state.campaign.wounded[hero.id] ? '#ff8fa3' : '#b8ab96',
      'center', 600);
  });
  button(ctx, state, 'begin-battle', cx - 170, 584, 340, 56, 'To Battle', { size: 23 });
}

function drawRelicDraft(ctx, state) {
  drawInitiative(ctx, state);
  drawBoard(ctx, state);
  drawSidePanel(ctx, state);
  drawAbilityBar(ctx, state);
  ctx.fillStyle = 'rgba(16,10,18,0.58)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const battle = state.battle;
  const cx = VIEW_W / 2;
  panel(ctx, cx - 470, 92, 940, 616, 'rgba(22,16,26,0.94)');
  text(ctx, 'VICTORY', cx, 152, 58, '#ffd166', 'center', 900);
  text(ctx, `${battle.map.name} is free. +${battle.goldEarned || 0} gold` +
    (battle.parBonus ? ` (par bonus ${battle.parBonus})` : '') +
    ` · ${battle.kills} enemies felled in ${battle.round} rounds`,
    cx, 198, 18, '#f6ead2', 'center', 600);
  if (state.ui.levelUps.length) {
    text(ctx, state.ui.levelUps.join('   ·   '), cx, 232, 16.5, '#8affc1', 'center', 700);
  }
  text(ctx, 'Draft one relic for the company', cx, 278, 20, '#e8b34b', 'center', 800);
  const offer = state.ui.relicOffer
    .map((id) => RELICS.find((r) => r.id === id)).filter(Boolean);
  offer.forEach((relic, i) => {
    const x = cx - 432 + i * 296;
    const y = 312;
    panel(ctx, x, y, 272, 262, 'rgba(44,32,44,0.97)');
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.arc(x + 136, y + 66, 40, 0, 6.29);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, relic.icon, x + 136, y + 66, 30, '#fff3d6', 'center', 900);
    const nameLines = relic.name.length > 20 ? [relic.name] : [relic.name];
    nameLines.forEach((line, li) => {
      text(ctx, line, x + 136, y + 136 + li * 26, 21, '#ffd166', 'center', 800);
    });
    wrapText(ctx, relic.text, x + 26, y + 170, 220, 16, '#f6ead2', 22);
    button(ctx, state, 'relic', x + 36, y + 210, 200, 42, 'Take Relic', {
      data: relic.id, size: 18,
    });
  });
  if (!offer.length) {
    button(ctx, state, 'relic', cx - 140, 420, 280, 54, 'Onward', { data: null, size: 20 });
  }
  text(ctx, `Relics carried: ${state.campaign.relics.length} of ${RELICS.length}`,
    cx, 622, 15, '#d8c9a3', 'center', 600);
  text(ctx, 'Next: the field shop, then the road east.', cx, 652, 14.5, '#b8ab96', 'center', 500);
}

function drawShop(ctx, state) {
  if (state.battle) {
    drawBoard(ctx, state);
    ctx.fillStyle = 'rgba(16,10,18,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  const cx = VIEW_W / 2;
  panel(ctx, cx - 500, 70, 1000, 660, 'rgba(22,16,26,0.94)');
  text(ctx, 'The Field Shop', cx, 124, 44, '#ffd166', 'center', 900);
  text(ctx, `${state.campaign.gold} gold · ${state.campaign.potions} potions · ` +
    'pick a hero, then buy for them', cx, 164, 17, '#f6ead2', 'center', 600);
  HEROES.forEach((hero, i) => {
    const record = state.campaign.party[hero.id];
    const x = cx - 462 + i * 156;
    const selected = state.ui.shopHero === hero.id;
    roundRect(ctx, x, 196, 144, 150, 12);
    ctx.fillStyle = selected ? 'rgba(160,64,32,0.9)' : 'rgba(52,40,52,0.9)';
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd166' : 'rgba(232,179,75,0.4)';
    ctx.lineWidth = selected ? 3 : 1.2;
    ctx.stroke();
    state.ui.buttons.push({ id: 'shop-hero', x, y: 196, w: 144, h: 150, data: hero.id });
    const fake = { classId: hero.id, bobSeed: i * 1.3, facing: 1, flash: 0 };
    drawUnitFigure(ctx, fake, x + 72, 258, 1.0, state.time);
    text(ctx, hero.name, x + 72, 306, 17, '#f6ead2', 'center', 800);
    text(ctx, `Lv ${record.level} · ATK+${record.bonusAtk} HP+${record.bonusHp}`,
      x + 72, 328, 12.5, '#d8c9a3', 'center', 600);
  });
  SHOP.forEach((item, i) => {
    const x = cx - 462 + i * 188;
    const y = 378;
    panel(ctx, x, y, 176, 208, 'rgba(44,32,44,0.97)');
    ctx.fillStyle = '#33523a';
    ctx.beginPath();
    ctx.arc(x + 88, y + 44, 28, 0, 6.29);
    ctx.fill();
    ctx.strokeStyle = '#7fb069';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    text(ctx, item.icon, x + 88, y + 44, 21, '#eaffea', 'center', 900);
    text(ctx, item.name, x + 88, y + 92, 16.5, '#ffd166', 'center', 800);
    wrapText(ctx, item.text, x + 16, y + 118, 144, 13.5, '#f6ead2', 18);
    button(ctx, state, 'buy', x + 22, y + 158, 132, 40, `${item.price} gold`, {
      data: item.id, size: 16, disabled: state.campaign.gold < item.price,
    });
  });
  const last = state.campaign.mapIndex >= MAPS.length - 1;
  button(ctx, state, 'leave-shop', cx - 200, 622, 400, 58,
    last ? 'Face the Throne' : 'March East', {
      sub: last ? 'the final valley awaits' : `next: ${MAPS[state.campaign.mapIndex + 1].name}`,
      size: 22,
    });
}

function drawEndScreen(ctx, state, won) {
  if (state.battle) {
    drawBoard(ctx, state);
    ctx.fillStyle = 'rgba(16,10,18,0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  const cx = VIEW_W / 2;
  panel(ctx, cx - 420, 150, 840, 480, 'rgba(22,16,26,0.94)');
  text(ctx, won ? 'THE BANNER STANDS' : 'THE BANNER FALLS', cx, 238, 54,
    won ? '#ffd166' : '#ff8fa3', 'center', 900);
  wrapText(ctx, won ? LORE.victory : LORE.defeat, cx - 320, 300, 640, 19, '#f6ead2', 27);
  const progress = campaignProgress(state);
  text(ctx, `Maps freed ${state.campaign.victories}/5 · enemies felled ${progress.kills} · ` +
    `relics ${progress.relics} · gold ${progress.gold}`,
    cx, 372, 17, '#d8c9a3', 'center', 600);
  HEROES.forEach((hero, i) => {
    const x = cx - 330 + i * 112;
    const fake = { classId: hero.id, bobSeed: i, facing: 1, flash: 0 };
    drawUnitFigure(ctx, fake, x + 50, 448, 0.95, state.time);
    text(ctx, hero.name, x + 50, 490, 15, '#f6ead2', 'center', 700);
    text(ctx, `Lv ${state.campaign.party[hero.id].level}`, x + 50, 512, 13, '#b8ab96', 'center', 600);
  });
  if (won) {
    button(ctx, state, 'restart', cx - 180, 544, 360, 56, 'New Campaign', { size: 21 });
  } else {
    button(ctx, state, 'retry', cx - 330, 544, 310, 56, 'Retry This Map', { size: 21 });
    button(ctx, state, 'restart', cx + 20, 544, 310, 56, 'New Campaign', { size: 21 });
  }
}

function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(10,6,14,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  panel(ctx, cx - 460, 64, 920, 672, 'rgba(22,16,26,0.97)');
  text(ctx, 'How to Command the Banner', cx, 112, 34, '#ffd166', 'center', 900);
  const rows = [
    ['Goal', 'Win each map: rout the enemy, fell the boss, or seize the gold point.'],
    ['Turn order', 'Everyone acts once per round, fastest first — see the strip up top.'],
    ['Move, then act', 'Blue tiles are movement (terrain costs differ). Red tiles are in attack reach.'],
    ['Forecast', 'Hover or click an enemy: hit %, damage, crit and counter before you commit.'],
    ['Terrain', 'Forest/ruin/fort: cover and defense. Hill: +range, +damage. Ash burns. Roads are fast.'],
    ['Abilities', 'Each hero has two (keys 2 and 3) with cooldowns. Potions are key 5.'],
    ['Status', 'Burn and poison tick, root pins movement, shields soak, rally boosts.'],
    ['Between maps', 'Draft 1 of 3 relics, spend gold in the shop, wounded heroes start hurt.'],
    ['Mouse', 'Click tiles, enemies, abilities and buttons. Hover previews paths and forecasts.'],
    ['Keyboard', 'Arrows/WASD cursor · Enter confirm · Tab next hero · Space wait · 1-5 actions'],
    ['', 'Esc cancel · T threat range · H help · M mute · P pause'],
  ];
  rows.forEach(([label, body], i) => {
    const y = 162 + i * 44;
    text(ctx, label, cx - 420, y, 17, '#e8b34b', 'left', 800);
    text(ctx, body, cx - 250, y, 16, '#f6ead2', 'left', 500);
  });
  button(ctx, state, 'close-help', cx - 130, 662, 260, 48, 'Back to Battle (H)', { size: 17 });
}

// Cover plate: the title over a live mid-battle board (screenshot mode and
// the first thing a judge sees), ranges and turn order still visible.
function drawCoverPlate(ctx, state) {
  const x = 36;
  const y = 492;
  panel(ctx, x, y, 560, 158, 'rgba(20,14,24,0.88)');
  text(ctx, LORE.title, x + 28, y + 48, 52, '#ffd166', 'left', 900);
  text(ctx, LORE.subtitle, x + 30, y + 88, 17.5, '#f6ead2', 'left', 600);
  text(ctx, '5 maps · 13 unit types · 24 abilities · relic drafts · forecasts',
    x + 30, y + 116, 16, '#a8dadc', 'left', 700);
  text(ctx, 'Blue = move · Red = attack range · strip = turn order',
    x + 30, y + 140, 15, '#d8c9a3', 'left', 600);
}

export function drawGame(ctx, state) {
  state.ui.buttons = [];
  ctx.save();
  if (state.battle && state.battle.shake > 0.2) {
    const s = state.battle.shake;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawBackdrop(ctx, state);
  switch (state.screen) {
    case 'title':
      drawTitle(ctx, state);
      break;
    case 'intro':
      drawIntro(ctx, state);
      break;
    case 'relic':
      drawRelicDraft(ctx, state);
      break;
    case 'shop':
      drawShop(ctx, state);
      break;
    case 'defeat':
      drawEndScreen(ctx, state, false);
      break;
    case 'campaignEnd':
      drawEndScreen(ctx, state, true);
      break;
    default: {
      drawInitiative(ctx, state);
      drawBoard(ctx, state);
      drawSidePanel(ctx, state);
      drawAbilityBar(ctx, state);
      if (state.ui.coverTitle) drawCoverPlate(ctx, state);
      break;
    }
  }
  if (state.battle && state.battle.bannerT > 0 && state.battle.banner &&
      state.screen === 'battle' && !state.ui.coverTitle) {
    const alpha = Math.min(1, state.battle.bannerT);
    ctx.globalAlpha = alpha;
    panel(ctx, VIEW_W / 2 - 330, 300, 660, 84, 'rgba(60,24,20,0.92)');
    text(ctx, state.battle.banner, VIEW_W / 2, 342, 34, '#ffd166', 'center', 900);
    ctx.globalAlpha = 1;
  }
  if (state.ui.paused && state.screen === 'battle') {
    ctx.fillStyle = 'rgba(10,6,14,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 20, 54, '#ffd166', 'center', 900);
    text(ctx, 'Press P to resume · H for help', VIEW_W / 2, VIEW_H / 2 + 30, 18, '#f6ead2', 'center', 600);
  }
  if (state.ui.help) drawHelp(ctx, state);
  ctx.restore();
}
