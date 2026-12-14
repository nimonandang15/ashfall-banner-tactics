// main.js — boots ASHFALL BANNER, runs the frame loop (unit tweens, ash,
// particles, enemy activations), wires campaign flow, and builds the four
// deterministic ?shot= scenes the screenshots are taken from.

import { DIFFICULTIES, VIEW_H, VIEW_W } from './data.js';
import { MAPS } from './maps.js';
import {
  activeUnit, aiTakeTurn, areaTilesFor, createGame, forecastAttack, key,
  loadCampaign, refreshRanges, startBattle, startCampaign,
} from './engine.js';
import { drawGame } from './render.js';
import { attachInput } from './input.js';
import { wakeAudio } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261214;
const state = createGame(seed);
state.ui.hasSave = loadCampaign(state);
if (state.ui.hasSave) {
  const map = MAPS[Math.min(state.campaign.mapIndex, MAPS.length - 1)];
  state.ui.saveLabel = `continue at ${map.name} · ${state.campaign.gold} gold`;
  // Fresh visitors still get a clean campaign when they press start; the
  // loaded one only matters if they choose Continue.
  state.savedCampaign = JSON.parse(JSON.stringify(state.campaign));
}

// A live board behind the title and chapter cards, so the first thing seen
// is the game itself: grid, units, ranges and turn order.
function backdropBattle(mapIndex) {
  const keep = state.campaign.mapIndex;
  state.campaign.mapIndex = mapIndex;
  startBattle(state);
  state.campaign.mapIndex = keep;
  for (const unit of state.battle.units) {
    unit.drawX = unit.x;
    unit.drawY = unit.y;
  }
}

const actions = {
  startGame(difficultyIndex) {
    wakeAudio();
    startCampaign(state, DIFFICULTIES[difficultyIndex].id);
    backdropBattle(0);
    state.screen = 'intro';
  },
  continueGame() {
    wakeAudio();
    if (state.savedCampaign) state.campaign = state.savedCampaign;
    if (state.campaign.mapIndex >= MAPS.length) state.campaign.mapIndex = 0;
    backdropBattle(state.campaign.mapIndex);
    state.screen = 'intro';
  },
  beginBattle() {
    wakeAudio();
    state.ui.levelUps = [];
    startBattle(state);
  },
  prepareIntro() {
    backdropBattle(state.campaign.mapIndex);
    state.screen = 'intro';
  },
  toTitle() {
    state.ui.coverTitle = false;
    backdropBattle(0);
    state.screen = 'title';
  },
};

attachInput(canvas, state, actions);

// ---- deterministic screenshot scenes ---------------------------------------
// Each ?shot= mode stages a real mid-game state through the same engine the
// player uses, settled and still, so screenshots show actual play.

function forceActive(classId) {
  const battle = state.battle;
  const unit = battle.units.find((u) => u.classId === classId && u.alive);
  battle.activeId = unit.uid;
  battle.selectedId = unit.uid;
  battle.turnIdx = Math.max(0, battle.queue.indexOf(unit.uid));
  battle.phase = 'player';
  unit.moved = false;
  unit.acted = false;
  state.ui.cursor = { x: unit.x, y: unit.y };
  refreshRanges(state);
  return unit;
}

function place(classId, x, y, hpFrac) {
  const unit = state.battle.units.find((u) => u.classId === classId && u.alive);
  if (!unit) return null;
  unit.x = x;
  unit.y = y;
  unit.drawX = x;
  unit.drawY = y;
  if (hpFrac) unit.hp = Math.max(1, Math.round(unit.maxHp * hpFrac));
  return unit;
}

function stageCover() {
  state.campaign.mapIndex = 2;
  state.campaign.gold = 145;
  state.campaign.potions = 3;
  state.campaign.relics = ['emberHeart', 'hunterEye'];
  for (const id of Object.keys(state.campaign.party)) {
    state.campaign.party[id].level = 3;
  }
  startBattle(state);
  state.battle.round = 4;
  place('rider', 5, 3, 0.82);
  place('banneret', 4, 4, 0.9);
  place('archer', 3, 2, 1);
  place('mage', 2, 4, 0.74);
  place('warden', 3, 4, 1);
  place('smith', 6, 4, 0.88);
  place('guard', 7, 3, 0.66);
  const vael = place('vael', 10, 3, 0.78);
  if (vael) vael.statuses = { burn: 2 };
  const banneret = forceActive('banneret');
  banneret.statuses = { rally: 2 };
  state.ui.coverTitle = true;
  state.screen = 'battle';
}

function stageBattle() {
  state.campaign.mapIndex = 0;
  state.campaign.gold = 85;
  startBattle(state);
  state.battle.round = 2;
  place('rider', 3, 3, 0.93);
  place('banneret', 3, 4, 1);
  const archer = place('archer', 6, 3, 1);
  place('mage', 2, 5, 1);
  place('warden', 3, 2, 0.89);
  place('smith', 4, 5, 1);
  const thrall = state.battle.units.find((u) => u.classId === 'thrall' && u.x === 8);
  if (thrall) thrall.hp = Math.round(thrall.maxHp * 0.62);
  forceActive('archer');
  if (archer && thrall) {
    state.battle.forecast = forecastAttack(state, archer, thrall, null);
    state.battle.pending = { abilityId: null, targetUid: thrall.uid };
    state.battle.hover = { x: thrall.x, y: thrall.y };
  }
  state.screen = 'battle';
}

function stageAbility() {
  state.campaign.mapIndex = 4;
  state.campaign.gold = 210;
  state.campaign.potions = 4;
  state.campaign.relics = ['emberHeart', 'glassArrow', 'warDrum', 'phoenixSalt'];
  for (const id of Object.keys(state.campaign.party)) {
    state.campaign.party[id].level = 5;
  }
  startBattle(state);
  state.battle.round = 6;
  place('rider', 5, 3, 0.7);
  place('banneret', 5, 4, 0.84);
  place('archer', 4, 2, 0.92);
  place('thrall', 7, 5, 0.85);
  const mage = place('mage', 6, 4, 0.8);
  place('warden', 4, 5, 1);
  place('smith', 6, 5, 0.76);
  const regent = place('regent', 9, 3, 0.46);
  if (regent) {
    regent.phase2 = true;
    regent.atk += 3;
    regent.statuses = { burn: 2 };
  }
  const guards = state.battle.units.filter((u) => u.classId === 'guard');
  if (guards[0]) {
    guards[0].x = 8; guards[0].y = 3;
    guards[0].drawX = 8; guards[0].drawY = 3;
    guards[0].hp = Math.round(guards[0].maxHp * 0.58);
    guards[0].statuses = { burn: 1, root: 1 };
  }
  forceActive('mage');
  if (mage) {
    state.battle.mode = 'ability';
    state.battle.abilityId = 'fireball';
    state.battle.pendingTile = { x: 9, y: 3 };
    state.battle.areaTiles = new Set(
      areaTilesFor({ square: true }, 9, 3, mage).map((t) => key(t.x, t.y)));
    state.battle.hover = { x: 9, y: 3 };
  }
  state.screen = 'battle';
}

function stageRelic() {
  state.campaign.mapIndex = 1;
  state.campaign.gold = 196;
  state.campaign.relics = ['warDrum'];
  for (const id of Object.keys(state.campaign.party)) {
    state.campaign.party[id].level = 2;
  }
  startBattle(state);
  state.battle.round = 5;
  state.battle.kills = 7;
  state.battle.goldEarned = 101;
  state.battle.parBonus = 16;
  state.battle.over = true;
  for (const unit of state.battle.units) {
    if (unit.side === 'enemy') unit.alive = false;
    unit.drawX = unit.x;
    unit.drawY = unit.y;
  }
  place('banneret', 8, 3, 0.81);
  place('rider', 7, 4, 0.9);
  place('archer', 6, 2, 1);
  state.ui.levelUps = ['Maren reached level 3!', 'Tove reached level 3!'];
  state.ui.relicOffer = ['phoenixSalt', 'glassArrow', 'bannerCloth'];
  state.screen = 'relic';
}

const shot = params.get('shot');
if (shot === 'cover') stageCover();
else if (shot === 'battle') stageBattle();
else if (shot === 'ability') stageAbility();
else if (shot === 'relic') stageRelic();
else {
  backdropBattle(2);
  state.screen = 'title';
}
state.ui.shot = shot;

// ---- frame loop --------------------------------------------------------------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.ui.paused) {
    state.time += dt;
    const battle = state.battle;
    if (battle) {
      for (const unit of battle.units) {
        const speed = 7 * dt;
        unit.drawX += Math.max(-speed, Math.min(speed, unit.x - unit.drawX));
        unit.drawY += Math.max(-speed, Math.min(speed, unit.y - unit.drawY));
        if (unit.flash > 0) unit.flash -= dt;
      }
      battle.floaters = battle.floaters.filter((f) => (f.t += dt) < f.life);
      battle.particles = battle.particles.filter((p) => (p.t += dt) < p.life);
      if (battle.bannerT > 0) battle.bannerT -= dt;
      if (battle.shake > 0) battle.shake = Math.max(0, battle.shake - dt * 22);
      // Enemy activations resolve on a readable beat, one unit at a time.
      if (state.screen === 'battle' && battle.phase === 'enemy' && !battle.over) {
        battle.aiTimer -= dt;
        if (battle.aiTimer <= 0) {
          const unit = activeUnit(state);
          if (unit && unit.side === 'enemy') aiTakeTurn(state);
          battle.aiTimer = 0.75;
        }
      }
    }
  }
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handle for automated verification: the live state, nothing more.
window.__ashfall = { state, version: '1.0.0', maps: MAPS.length };
