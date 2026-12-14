// engine.js — the rules of ASHFALL BANNER: campaign state, initiative turns,
// movement flood-fill, combat forecasts, abilities, status effects, the
// enemy AI, XP, relics and the shop. Rendering and input live elsewhere;
// this file only decides what is true.

import { ABILITIES, CLASSES, COLS, DIFFICULTIES, HEROES, RELICS, ROWS, SHOP, STATUS, TERRAIN } from './data.js';
import { MAPS, terrainAt } from './maps.js';
import { sfx } from './audio.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Deterministic RNG so screenshot modes and replays are stable.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function freshParty() {
  const party = {};
  for (const hero of HEROES) {
    party[hero.id] = { level: 1, xp: 0, bonusAtk: 0, bonusHp: 0, bonusMove: 0, bonusDef: 0 };
  }
  return party;
}

export function createGame(seed) {
  return {
    screen: 'title',
    rng: makeRng(seed || 20261214),
    time: 0,
    campaign: {
      mapIndex: 0, difficulty: 'standard', gold: 60, potions: 2,
      relics: [], party: freshParty(), wounded: {}, started: false,
      victories: 0, totalKills: 0,
    },
    battle: null,
    ui: {
      help: false, cursor: { x: 0, y: 3 }, buttons: [], difficultySel: 1,
      shopHero: 'banneret', relicOffer: [], levelUps: [], message: '',
      titlePulse: 0, shot: null,
    },
  };
}

export function difficultyOf(state) {
  return DIFFICULTIES.find((d) => d.id === state.campaign.difficulty) || DIFFICULTIES[1];
}

export function hasRelic(state, id) {
  return state.campaign.relics.includes(id);
}

export function startCampaign(state, difficultyId) {
  state.campaign = {
    mapIndex: 0, difficulty: difficultyId, gold: 60, potions: 2,
    relics: [], party: freshParty(), wounded: {}, started: true,
    victories: 0, totalKills: 0,
  };
  state.screen = 'intro';
  saveCampaign(state);
}

export function saveCampaign(state) {
  try {
    const c = state.campaign;
    localStorage.setItem('ashfall-banner-save', JSON.stringify({
      mapIndex: c.mapIndex, difficulty: c.difficulty, gold: c.gold,
      potions: c.potions, relics: c.relics, party: c.party,
      wounded: c.wounded, victories: c.victories, totalKills: c.totalKills,
    }));
  } catch (err) { /* private mode: the campaign simply will not persist */ }
}

export function loadCampaign(state) {
  try {
    const raw = localStorage.getItem('ashfall-banner-save');
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved.mapIndex !== 'number') return false;
    state.campaign = { ...state.campaign, ...saved, started: true };
    return true;
  } catch (err) {
    return false;
  }
}

let unitSeq = 0;
function makeUnit(state, classId, x, y, heroMeta) {
  const cls = CLASSES[classId];
  const diff = difficultyOf(state);
  const unit = {
    uid: ++unitSeq, classId, x, y, drawX: x, drawY: y,
    name: heroMeta ? heroMeta.name : cls.name,
    title: heroMeta ? heroMeta.title : cls.name,
    side: cls.side, boss: !!cls.boss, alive: true,
    level: 1, xp: 0, statuses: {}, cooldowns: {}, shield: 0,
    moved: false, acted: false, phase2: false, facing: cls.side === 'hero' ? 1 : -1,
    flash: 0, bobSeed: state.rng() * 6.28,
  };
  if (heroMeta) {
    const record = state.campaign.party[classId];
    unit.level = record.level;
    unit.xp = record.xp;
    unit.maxHp = cls.hp + (record.level - 1) * 3 + record.bonusHp +
      (hasRelic(state, 'emberHeart') ? 6 : 0);
    unit.atk = cls.atk + Math.floor((record.level - 1) * 0.8) + record.bonusAtk;
    unit.def = cls.def + Math.floor((record.level - 1) / 3) + record.bonusDef +
      (hasRelic(state, 'ironOath') && cls.range[1] === 1 ? 2 : 0);
    unit.movePts = cls.move + record.bonusMove;
    unit.speed = cls.speed + (hasRelic(state, 'warDrum') ? 1 : 0);
    if (state.campaign.wounded[classId]) {
      unit.wounded = true;
      unit.movePts = Math.max(2, unit.movePts - 1);
    }
    unit.hp = unit.wounded ? Math.ceil(unit.maxHp * 0.6) : unit.maxHp;
  } else {
    const mapScale = 1 + state.campaign.mapIndex * 0.05;
    unit.maxHp = Math.round(cls.hp * diff.enemyHp * mapScale);
    unit.hp = unit.maxHp;
    unit.atk = cls.atk + diff.enemyAtk + Math.floor(state.campaign.mapIndex / 2);
    unit.def = cls.def;
    unit.movePts = cls.move;
    unit.speed = cls.speed;
    unit.level = 1 + state.campaign.mapIndex;
  }
  unit.range = cls.range.slice();
  unit.crit = cls.crit;
  return unit;
}

export function startBattle(state) {
  const map = MAPS[state.campaign.mapIndex];
  const units = [];
  HEROES.forEach((hero, i) => {
    const [x, y] = map.heroes[i];
    units.push(makeUnit(state, hero.id, x, y, hero));
  });
  for (const [classId, x, y] of map.enemies) {
    units.push(makeUnit(state, classId, x, y, null));
  }
  state.battle = {
    map, units, round: 1, queue: [], turnIdx: 0, activeId: null,
    phase: 'player', mode: 'move', abilityId: null, selectedId: null,
    reachable: new Map(), targets: new Set(), areaTiles: new Set(),
    hover: null, forecast: null, log: [], floaters: [], particles: [],
    shake: 0, banner: null, bannerT: 0, tutorialStep: 0,
    phoenixUsed: false, kills: 0, over: false, aiTimer: 0,
    objectiveDone: false,
  };
  state.screen = 'battle';
  logLine(state, `${map.chapter} — ${map.name}. ${map.objectiveText}`);
  if (state.campaign.mapIndex === 0) {
    logLine(state, 'Tutorial: click a blue tile to move, then click a red enemy to strike.');
  }
  beginRound(state);
  return state.battle;
}

export function logLine(state, text) {
  if (!state.battle) return;
  state.battle.log.push(text);
  if (state.battle.log.length > 40) state.battle.log.shift();
}

export function unitById(state, uid) {
  return state.battle.units.find((u) => u.uid === uid) || null;
}

export function activeUnit(state) {
  return state.battle ? unitById(state, state.battle.activeId) : null;
}

export function unitAt(state, x, y) {
  return state.battle.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function living(state, side) {
  return state.battle.units.filter((u) => u.alive && u.side === side);
}

export function terrainOf(state, x, y) {
  return TERRAIN[terrainAt(state.battle.map, x, y)];
}

// Initiative: every living unit activates once per round, fastest first.
// Ties break heroes-first, then by deployment order, so the strip is stable.
export function computeQueue(state) {
  return state.battle.units
    .filter((u) => u.alive)
    .sort((a, b) => (b.speed - a.speed) ||
      (a.side === b.side ? a.uid - b.uid : a.side === 'hero' ? -1 : 1))
    .map((u) => u.uid);
}

function beginRound(state) {
  const battle = state.battle;
  battle.queue = computeQueue(state);
  battle.turnIdx = 0;
  logLine(state, `— Round ${battle.round} —`);
  advanceToNext(state, true);
}

function statusTick(state, unit) {
  for (const id of ['burn', 'poison']) {
    if (unit.statuses[id] > 0) {
      const dmg = STATUS[id].tick;
      applyDamage(state, unit, dmg, null, STATUS[id].name);
      logLine(state, `${unit.name} suffers ${dmg} from ${STATUS[id].name.toLowerCase()}.`);
    }
  }
  const ground = terrainOf(state, unit.x, unit.y);
  if (ground.hazard && unit.alive) {
    if (!(unit.side === 'hero' && hasRelic(state, 'ashBoots'))) {
      applyDamage(state, unit, ground.hazard, null, 'Ember ash');
      logLine(state, `Ember ash burns ${unit.name} for ${ground.hazard}.`);
    }
  }
  if (ground.heal && unit.alive && unit.hp < unit.maxHp) {
    healUnit(state, unit, ground.heal, 'The fort mends');
  }
}

function decayStatuses(state, unit) {
  for (const id of Object.keys(unit.statuses)) {
    if (unit.statuses[id] > 0) unit.statuses[id] -= 1;
    if (unit.statuses[id] <= 0) delete unit.statuses[id];
  }
  const tick = hasRelic(state, 'quietBell') && unit.side === 'hero' ? 2 : 1;
  for (const id of Object.keys(unit.cooldowns)) {
    if (unit.cooldowns[id] > 0) unit.cooldowns[id] = Math.max(0, unit.cooldowns[id] - tick);
  }
}

// Move the activation pointer to the next living unit, rolling rounds over.
export function advanceToNext(state, first) {
  const battle = state.battle;
  if (!battle || battle.over) return;
  while (true) {
    if (!first) battle.turnIdx += 1;
    first = false;
    if (battle.turnIdx >= battle.queue.length) {
      battle.round += 1;
      battle.queue = computeQueue(state);
      battle.turnIdx = 0;
      logLine(state, `— Round ${battle.round} —`);
    }
    const unit = unitById(state, battle.queue[battle.turnIdx]);
    if (unit && unit.alive) {
      startActivation(state, unit);
      return;
    }
    if (living(state, 'hero').length === 0 || living(state, 'enemy').length === 0) {
      checkBattleEnd(state);
      return;
    }
  }
}

function startActivation(state, unit) {
  const battle = state.battle;
  battle.activeId = unit.uid;
  battle.selectedId = unit.uid;
  battle.mode = 'move';
  battle.abilityId = null;
  battle.forecast = null;
  battle.areaTiles = new Set();
  unit.moved = false;
  unit.acted = false;
  statusTick(state, unit);
  if (!unit.alive) { advanceToNext(state); return; }
  refreshRanges(state);
  state.ui.cursor = { x: unit.x, y: unit.y };
  if (unit.side === 'hero') {
    battle.phase = 'player';
    sfx.turn();
    if (battle.map.id === 'ember-ford' && battle.round === 1) {
      battle.tutorialStep = Math.min(2, battle.tutorialStep + 1);
    }
  } else {
    battle.phase = 'enemy';
    battle.aiTimer = 0.55;
    sfx.enemyTurn();
  }
  checkBattleEnd(state);
}

// Dijkstra flood-fill over terrain costs; other units block passage, allies
// may be passed through but nobody may stop on an occupied tile.
export function reachableTiles(state, unit) {
  const battle = state.battle;
  const budget = (unit.statuses.root > 0 ? 0 : unit.movePts * 2) +
    (unit.statuses.rally > 0 ? 2 : 0);
  const best = new Map();
  const startKey = key(unit.x, unit.y);
  best.set(startKey, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const curEntry = best.get(key(cur.x, cur.y));
    if (!curEntry || cur.cost > curEntry.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const ground = terrainOf(state, nx, ny);
      if (!ground.passable) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + ground.moveCost;
      if (cost > budget) continue;
      const existing = best.get(key(nx, ny));
      if (!existing || cost < existing.cost) {
        best.set(key(nx, ny), {
          x: nx, y: ny, cost,
          path: curEntry.path.concat([{ x: nx, y: ny }]),
        });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  for (const [k, entry] of [...best.entries()]) {
    const occupant = unitAt(state, entry.x, entry.y);
    if (occupant && occupant.uid !== unit.uid) best.delete(k);
  }
  return best;
}

export function effectiveRange(state, unit) {
  const ground = terrainOf(state, unit.x, unit.y);
  const bonus = ground.high && unit.range[1] > 1 ? 1 : 0;
  return [unit.range[0], unit.range[1] + bonus];
}

export function attackTargetsFrom(state, unit, fromX, fromY) {
  const [lo, hi] = effectiveRange(state, unit);
  const out = new Set();
  for (const foe of living(state, unit.side === 'hero' ? 'enemy' : 'hero')) {
    const d = Math.abs(foe.x - fromX) + Math.abs(foe.y - fromY);
    if (d >= lo && d <= hi) out.add(key(foe.x, foe.y));
  }
  return out;
}

// Recompute what the active hero may do right now: blue move tiles, red
// attack tiles (from the current tile, or from everywhere reachable while
// still unmoved, so the threat picture is honest before committing).
export function refreshRanges(state) {
  const battle = state.battle;
  const unit = activeUnit(state);
  battle.reachable = new Map();
  battle.targets = new Set();
  if (!unit || !unit.alive || battle.over) return;
  if (!unit.moved && !unit.acted) battle.reachable = reachableTiles(state, unit);
  if (!unit.acted) {
    if (unit.moved) {
      battle.targets = attackTargetsFrom(state, unit, unit.x, unit.y);
    } else {
      for (const entry of battle.reachable.values()) {
        for (const t of attackTargetsFrom(state, unit, entry.x, entry.y)) {
          battle.targets.add(t);
        }
      }
    }
  }
}

// ---- combat math ----------------------------------------------------------

export function attackPower(state, unit) {
  let atk = unit.atk;
  if (unit.statuses.rally > 0) atk += 3;
  if (terrainOf(state, unit.x, unit.y).high) atk += 2;
  if (unit.side === 'hero' && hasRelic(state, 'glassArrow') && unit.range[1] > 1) atk += 2;
  return atk;
}

export function defenseOf(state, unit, pierce) {
  if (pierce) return 0;
  return unit.def + terrainOf(state, unit.x, unit.y).defense;
}

export function hitChance(state, attacker, defender) {
  let hit = 86 + (attacker.speed - defender.speed) * 2;
  hit -= terrainOf(state, defender.x, defender.y).cover;
  if (defender.statuses.burn > 0) hit += 8;
  if (defender.statuses.root > 0) hit += 10;
  if (attacker.side === 'hero' && hasRelic(state, 'hunterEye')) hit += 10;
  if (terrainOf(state, attacker.x, attacker.y).high) hit += 5;
  return clamp(Math.round(hit), 30, 98);
}

export function forecastAttack(state, attacker, defender, ability) {
  const power = ability ? ability.power : 1;
  const raw = Math.round(attackPower(state, attacker) * power);
  const dmg = Math.max(1, raw - defenseOf(state, defender, ability && ability.pierce));
  const hit = hitChance(state, attacker, defender);
  let counter = null;
  const d = dist(attacker, defender);
  const [lo, hi] = effectiveRange(state, defender);
  if (!ability && d >= lo && d <= hi) {
    const counterRaw = Math.round(attackPower(state, defender) * 0.6);
    counter = {
      dmg: Math.max(1, counterRaw - defenseOf(state, attacker, false)),
      hit: hitChance(state, defender, attacker),
    };
  }
  return {
    attacker, defender, hit, dmg, crit: attacker.crit,
    lethal: dmg >= defender.hp + defender.shield, counter,
    abilityName: ability ? ability.name : 'Attack',
  };
}

export function floater(state, x, y, text, color, big) {
  state.battle.floaters.push({
    x, y, text, color: color || '#ffffff', t: 0, life: big ? 1.6 : 1.1, big: !!big,
  });
}

export function burst(state, x, y, color, count, speed) {
  for (let i = 0; i < (count || 14); i++) {
    const angle = state.rng() * 6.283;
    const v = (speed || 1.6) * (0.4 + state.rng());
    state.battle.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.8,
      t: 0, life: 0.5 + state.rng() * 0.7, color, size: 2 + state.rng() * 4,
    });
  }
}

export function applyDamage(state, unit, amount, source, label) {
  if (!unit.alive || amount <= 0) return 0;
  let remaining = amount;
  if (unit.shield > 0) {
    const soaked = Math.min(unit.shield, remaining);
    unit.shield -= soaked;
    remaining -= soaked;
    if (soaked > 0) floater(state, unit.x, unit.y - 0.4, `-${soaked} ward`, '#6ec1ff');
  }
  unit.hp -= remaining;
  unit.flash = 0.25;
  if (remaining > 0) {
    floater(state, unit.x, unit.y - 0.7, `-${remaining}`, unit.side === 'hero' ? '#ff8fa3' : '#ffd166');
  }
  burst(state, unit.x, unit.y, unit.side === 'hero' ? '#e4572e' : '#c77dff', 10, 1.4);
  if (unit.hp <= 0) killUnit(state, unit, source, label);
  else checkBossPhase(state, unit);
  return remaining;
}

function checkBossPhase(state, unit) {
  if (!unit.boss || unit.phase2 || unit.hp > unit.maxHp / 2) return;
  unit.phase2 = true;
  unit.atk += 3;
  unit.speed += 2;
  state.battle.banner = `${unit.name} is enraged!`;
  state.battle.bannerT = 2.2;
  state.battle.shake = Math.max(state.battle.shake, 6);
  logLine(state, `${unit.name} crosses half health: +3 attack, +2 speed.`);
  burst(state, unit.x, unit.y, '#ffd60a', 40, 2.6);
  sfx.fire();
}

function killUnit(state, unit, source, label) {
  const battle = state.battle;
  unit.hp = 0;
  if (unit.side === 'hero' && hasRelic(state, 'phoenixSalt') && !battle.phoenixUsed) {
    battle.phoenixUsed = true;
    unit.hp = 8;
    unit.statuses = {};
    battle.banner = 'Phoenix Salt: ' + unit.name + ' stands again!';
    battle.bannerT = 2.2;
    logLine(state, `Phoenix Salt flares — ${unit.name} rises at 8 HP.`);
    burst(state, unit.x, unit.y, '#ffb703', 36, 2.2);
    sfx.relic();
    return;
  }
  unit.alive = false;
  burst(state, unit.x, unit.y, '#f1fa8c', 30, 2.4);
  floater(state, unit.x, unit.y - 0.8, 'FALLEN', '#ffffff', true);
  sfx.death();
  if (unit.side === 'enemy') {
    battle.kills += 1;
    state.campaign.totalKills += 1;
    logLine(state, `${unit.name} falls${source ? ' to ' + source.name : ''}.`);
    if (source && source.side === 'hero') gainXp(state, source, unit.boss ? 60 : 26);
  } else {
    state.campaign.wounded[unit.classId] = true;
    logLine(state, `${unit.name} is carried from the field, wounded.`);
  }
  checkBattleEnd(state);
}

export function healUnit(state, unit, amount, label) {
  if (!unit.alive) return 0;
  const healed = Math.min(amount, unit.maxHp - unit.hp);
  unit.hp += healed;
  if (healed > 0) {
    floater(state, unit.x, unit.y - 0.7, `+${healed}`, '#8affc1');
    burst(state, unit.x, unit.y, '#4ecdc4', 12, 1.1);
    if (label) logLine(state, `${label} ${unit.name} for ${healed}.`);
  }
  return healed;
}

export function gainXp(state, unit, amount) {
  if (unit.side !== 'hero') return;
  unit.xp += amount;
  floater(state, unit.x, unit.y - 1.1, `+${amount} XP`, '#a8dadc');
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level += 1;
    unit.maxHp += 3;
    unit.hp = Math.min(unit.maxHp, unit.hp + 10);
    unit.atk += 1;
    if (unit.level % 3 === 0) unit.def += 1;
    if (unit.level % 4 === 0) unit.speed += 1;
    state.ui.levelUps.push(`${unit.name} reached level ${unit.level}!`);
    logLine(state, `${unit.name} reached level ${unit.level}!`);
    floater(state, unit.x, unit.y - 1.4, 'LEVEL UP', '#ffd60a', true);
    burst(state, unit.x, unit.y, '#ffd60a', 30, 2);
    sfx.levelup();
  }
  const record = state.campaign.party[unit.classId];
  record.level = unit.level;
  record.xp = unit.xp;
}

function strikeOnce(state, attacker, defender, ability) {
  const fc = forecastAttack(state, attacker, defender, ability);
  const roll = state.rng() * 100;
  attacker.facing = defender.x >= attacker.x ? 1 : -1;
  if (roll > fc.hit) {
    floater(state, defender.x, defender.y - 0.8, 'MISS', '#ced4da', true);
    const cover = terrainOf(state, defender.x, defender.y).cover;
    logLine(state, `${attacker.name} misses ${defender.name}` +
      (cover ? ` — the ${terrainOf(state, defender.x, defender.y).name.toLowerCase()} cover (${cover}) saved them.` : '.'));
    sfx.miss();
    return { hit: false, dmg: 0 };
  }
  const crit = state.rng() * 100 < fc.crit;
  let dmg = fc.dmg;
  if (crit) {
    dmg = Math.round(dmg * 1.5);
    floater(state, defender.x, defender.y - 1.2, 'CRIT!', '#ff5964', true);
    state.battle.shake = Math.max(state.battle.shake, 5);
    sfx.crit();
  } else if (attacker.range[1] > 1) sfx.bow();
  else sfx.blade();
  logLine(state, `${attacker.name} ${ability ? 'uses ' + ability.name + ' on' : 'hits'} ` +
    `${defender.name} for ${dmg}${crit ? ' (critical)' : ''}.`);
  applyDamage(state, defender, dmg, attacker);
  if (ability && ability.status && defender.alive) {
    defender.statuses[ability.status] = ability.statusTurns || 2;
    if (ability.alsoRoot) defender.statuses.root = 1;
    floater(state, defender.x, defender.y - 1.0, STATUS[ability.status].name.toUpperCase(),
      STATUS[ability.status].color);
  }
  if (ability && ability.knockback && defender.alive) {
    const dx = Math.sign(defender.x - attacker.x);
    const dy = Math.sign(defender.y - attacker.y);
    const nx = defender.x + dx;
    const ny = defender.y + dy;
    if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS &&
        terrainOf(state, nx, ny).passable && !unitAt(state, nx, ny)) {
      defender.x = nx;
      defender.y = ny;
      logLine(state, `${defender.name} is knocked back.`);
    }
  }
  if (attacker.side === 'hero') gainXp(state, attacker, defender.alive ? 8 : 0);
  return { hit: true, dmg };
}

// A basic attack, with the defender's counterattack when in reach.
export function resolveAttack(state, attacker, defender) {
  const result = strikeOnce(state, attacker, defender, null);
  if (defender.alive && attacker.alive) {
    const d = dist(attacker, defender);
    const [lo, hi] = effectiveRange(state, defender);
    if (d >= lo && d <= hi) {
      logLine(state, `${defender.name} counterattacks!`);
      const counterPower = { power: 0.6, name: 'Counter' };
      strikeOnce(state, defender, attacker, counterPower);
    }
  }
  return result;
}

// Tiles an area ability would touch, centered on (x, y).
export function areaTilesFor(ability, x, y, caster) {
  const tiles = [];
  if (ability.square) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) tiles.push({ x: x + dx, y: y + dy });
    }
  } else if (ability.around) {
    for (let dy = -ability.radius; dy <= ability.radius; dy++) {
      for (let dx = -ability.radius; dx <= ability.radius; dx++) {
        if (Math.abs(dx) + Math.abs(dy) <= ability.radius && (dx || dy)) {
          tiles.push({ x: caster.x + dx, y: caster.y + dy });
        }
      }
    }
  } else {
    tiles.push({ x, y }, { x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
  }
  return tiles.filter((t) => t.x >= 0 && t.y >= 0 && t.x < COLS && t.y < ROWS);
}

export function abilityReady(unit, abilityId) {
  return !(unit.cooldowns[abilityId] > 0);
}

// Resolve any of the twenty-four abilities. target is a unit or {x, y}.
export function resolveAbility(state, unit, abilityId, target) {
  const ability = ABILITIES[abilityId];
  unit.cooldowns[abilityId] = ability.cooldown + 1;
  unit.acted = true;
  logLine(state, `${unit.name} uses ${ability.name}.`);
  const foes = unit.side === 'hero' ? 'enemy' : 'hero';
  const friends = unit.side;

  if (ability.kind === 'heal') {
    let amount = Math.round(attackPower(state, unit) * ability.power);
    if (unit.side === 'hero' && hasRelic(state, 'deepRoots')) amount = Math.round(amount * 1.5);
    healUnit(state, target, amount, `${unit.name} mends`);
    gainXp(state, unit, 14);
    sfx.heal();
  } else if (ability.kind === 'buff' &&
      (abilityId === 'shieldWall' || abilityId === 'bulwarkStance')) {
    for (const ally of living(state, friends)) {
      if (dist(unit, ally) <= 1) {
        ally.shield += abilityId === 'shieldWall' ? 8 : 6;
        ally.statuses.shield = 2;
        floater(state, ally.x, ally.y - 0.8, '+8 ward', '#6ec1ff');
      }
    }
    sfx.shield();
    gainXp(state, unit, 10);
  } else if (ability.kind === 'buff' && abilityId === 'rally') {
    for (const ally of living(state, friends)) {
      if (dist(unit, ally) <= 2) {
        ally.statuses.rally = 2;
        if (hasRelic(state, 'bannerCloth')) ally.shield += 6;
        floater(state, ally.x, ally.y - 0.8, 'RALLIED', '#ffd166');
        burst(state, ally.x, ally.y, '#ffd166', 8, 1);
      }
    }
    state.battle.banner = 'The banner rises — rally!';
    state.battle.bannerT = 1.6;
    sfx.shield();
    gainXp(state, unit, 12);
  } else if (ability.kind === 'buff' && abilityId === 'runeWard') {
    target.shield += 10;
    target.statuses = { shield: 2 };
    floater(state, target.x, target.y - 0.8, '+10 ward', '#6ec1ff');
    burst(state, target.x, target.y, '#6ec1ff', 16, 1.2);
    sfx.shield();
    gainXp(state, unit, 10);
  } else if (ability.kind === 'area') {
    const center = ability.around ? unit : target;
    const tiles = areaTilesFor(ability, center.x, center.y, unit);
    for (const t of tiles) burst(state, t.x, t.y, '#ff7b33', 7, 1.5);
    state.battle.shake = Math.max(state.battle.shake, 4);
    if (abilityId === 'volley') sfx.bow(); else sfx.fire();
    let hits = 0;
    for (const foe of living(state, foes)) {
      if (tiles.some((t) => t.x === foe.x && t.y === foe.y)) {
        const boosted = { ...ability };
        if (unit.side === 'hero' && hasRelic(state, 'stormLance') &&
            (abilityId === 'sweep')) boosted.power += 0.35;
        strikeOnce(state, unit, foe, boosted);
        hits += 1;
      }
    }
    if (hits === 0) logLine(state, `${ability.name} finds only ash.`);
    gainXp(state, unit, 6 * hits);
  } else if (ability.kind === 'dash') {
    // Ride to the tile beside the target, then strike hard.
    const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => ({ x: target.x + dx, y: target.y + dy }))
      .filter((t) => t.x >= 0 && t.y >= 0 && t.x < COLS && t.y < ROWS &&
        terrainOf(state, t.x, t.y).passable && !unitAt(state, t.x, t.y))
      .sort((a, b) => dist(unit, a) - dist(unit, b));
    if (spots.length) {
      burst(state, unit.x, unit.y, '#f2e6c9', 12, 1.2);
      unit.x = spots[0].x;
      unit.y = spots[0].y;
      unit.moved = true;
    }
    const boosted = { ...ability };
    if (unit.side === 'hero' && hasRelic(state, 'stormLance')) boosted.power += 0.35;
    strikeOnce(state, unit, target, boosted);
    state.battle.shake = Math.max(state.battle.shake, 4);
  } else {
    // strike / debuff on a single target
    strikeOnce(state, unit, target, ability);
  }
  refreshRanges(state);
  checkBattleEnd(state);
}

// ---- player actions --------------------------------------------------------

export function playerMove(state, x, y) {
  const battle = state.battle;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'hero' || unit.moved || unit.acted) return false;
  const entry = battle.reachable.get(key(x, y));
  if (!entry) return false;
  unit.x = x;
  unit.y = y;
  unit.moved = true;
  unit.facing = entry.path.length > 1 && entry.path[entry.path.length - 2].x > x ? -1 : 1;
  logLine(state, `${unit.name} moves to ${terrainOf(state, x, y).name.toLowerCase()}.`);
  sfx.move();
  battle.mode = 'attack';
  refreshRanges(state);
  return true;
}

export function playerAttack(state, defender) {
  const unit = activeUnit(state);
  if (!unit || unit.acted || !defender || defender.side !== 'enemy') return false;
  const d = dist(unit, defender);
  const [lo, hi] = effectiveRange(state, unit);
  if (d < lo || d > hi) return false;
  unit.acted = true;
  resolveAttack(state, unit, defender);
  finishActivation(state, unit);
  return true;
}

export function playerWait(state) {
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'hero') return;
  logLine(state, `${unit.name} holds position.`);
  finishActivation(state, unit);
}

export function playerPotion(state) {
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'hero' || unit.acted) return false;
  if (state.campaign.potions <= 0) { sfx.denied(); return false; }
  state.campaign.potions -= 1;
  unit.acted = true;
  healUnit(state, unit, 14, `${unit.name} drinks an ember potion and mends`);
  sfx.heal();
  finishActivation(state, unit);
  return true;
}

export function finishActivation(state, unit) {
  const battle = state.battle;
  if (battle.over) return;
  // Seize check: a hero ending their activation on the point wins the map.
  if (battle.map.objective === 'seize' && unit.side === 'hero' && unit.alive &&
      terrainOf(state, unit.x, unit.y).objective) {
    battle.objectiveDone = true;
    logLine(state, `${unit.name} plants the banner on the seize point!`);
    winBattle(state);
    return;
  }
  decayStatuses(state, unit);
  battle.forecast = null;
  battle.areaTiles = new Set();
  if (!checkBattleEnd(state)) advanceToNext(state);
}

export function checkBattleEnd(state) {
  const battle = state.battle;
  if (!battle || battle.over) return true;
  const heroes = living(state, 'hero');
  const enemies = living(state, 'enemy');
  if (heroes.length === 0) {
    battle.over = true;
    state.screen = 'defeat';
    sfx.defeat();
    return true;
  }
  const bossDown = battle.map.objective === 'boss' &&
    !enemies.some((u) => u.boss);
  if (enemies.length === 0 || bossDown) {
    winBattle(state);
    return true;
  }
  return false;
}

function winBattle(state) {
  const battle = state.battle;
  if (battle.over) return;
  battle.over = true;
  const diff = difficultyOf(state);
  const parBonus = Math.max(0, (battle.map.par + 2 - battle.round) * 8);
  const relicGold = hasRelic(state, 'cinderPurse') ? 15 : 0;
  const earned = Math.round(battle.map.gold * diff.gold) + parBonus + relicGold;
  battle.goldEarned = earned;
  battle.parBonus = parBonus;
  state.campaign.gold += earned;
  state.campaign.victories += 1;
  for (const hero of living(state, 'hero')) gainXp(state, hero, 20);
  // Offer three relics the company does not already carry.
  const pool = RELICS.filter((r) => !state.campaign.relics.includes(r.id));
  const offer = [];
  while (offer.length < 3 && pool.length) {
    const pick = pool.splice(Math.floor(state.rng() * pool.length), 1)[0];
    offer.push(pick.id);
  }
  state.ui.relicOffer = offer;
  state.screen = 'relic';
  battle.banner = 'VICTORY';
  battle.bannerT = 3;
  sfx.victory();
  saveCampaign(state);
}

export function chooseRelic(state, relicId) {
  if (relicId && !state.campaign.relics.includes(relicId)) {
    state.campaign.relics.push(relicId);
    if (relicId === 'cinderPurse') state.campaign.gold += 60;
    sfx.relic();
  }
  state.ui.relicOffer = [];
  state.ui.levelUps = [];
  state.screen = 'shop';
  saveCampaign(state);
}

export function buyItem(state, itemId) {
  const item = SHOP.find((s) => s.id === itemId);
  if (!item || state.campaign.gold < item.price) { sfx.denied(); return false; }
  state.campaign.gold -= item.price;
  const record = state.campaign.party[state.ui.shopHero];
  if (itemId === 'potion') state.campaign.potions += 1;
  if (itemId === 'whetstone') record.bonusAtk += 1;
  if (itemId === 'tonic') record.bonusHp += 5;
  if (itemId === 'boots') record.bonusMove += 1;
  if (itemId === 'plate') record.bonusDef += 1;
  sfx.coin();
  saveCampaign(state);
  return true;
}

export function leaveShop(state) {
  state.campaign.mapIndex += 1;
  if (state.campaign.mapIndex >= MAPS.length) {
    state.screen = 'campaignEnd';
  } else {
    state.screen = 'intro';
  }
  saveCampaign(state);
}

export function retryMap(state) {
  state.ui.levelUps = [];
  startBattle(state);
}

// ---- enemy AI --------------------------------------------------------------
// Each enemy scores every (reachable tile, action) pair by expected value:
// expected damage, kill and focus bonuses, terrain safety, and how much
// danger the tile sits in. Bosses prefer area abilities into clusters and
// wounded heroes; hounds run down the frailest target they can reach.

function dangerAt(state, unit, x, y) {
  let danger = 0;
  for (const hero of living(state, 'hero')) {
    const reach = hero.movePts + hero.range[1];
    const d = Math.abs(hero.x - x) + Math.abs(hero.y - y);
    if (d <= reach) danger += Math.max(0, attackPower(state, hero) - unit.def) * 0.35;
  }
  return danger;
}

function expectedDamage(state, attacker, defender, ability) {
  const fc = forecastAttack(state, attacker, defender, ability);
  let value = fc.dmg * (fc.hit / 100);
  if (fc.lethal) value += 30;
  // Focus the wounded: finishing a hero removes a whole activation.
  value += (1 - defender.hp / defender.maxHp) * 9;
  if (defender.classId === 'warden') value += 4;
  if (defender.classId === 'mage') value += 3;
  if (ability && ability.status) value += 5;
  if (fc.counter) value -= fc.counter.dmg * (fc.counter.hit / 100) * 0.7;
  return value;
}

export function aiTakeTurn(state) {
  const battle = state.battle;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'enemy' || battle.over) return;
  const heroes = living(state, 'hero');
  if (!heroes.length) { checkBattleEnd(state); return; }
  const reach = reachableTiles(state, unit);
  const classAbilities = CLASSES[unit.classId].abilities
    .filter((id) => abilityReady(unit, id));

  let best = null;
  const consider = (score, plan) => {
    if (!best || score > best.score) best = { score, plan };
  };

  for (const entry of reach.values()) {
    const ground = terrainOf(state, entry.x, entry.y);
    const safety = ground.defense * 1.2 + ground.cover * 0.06 -
      (ground.hazard ? 6 : 0) - dangerAt(state, unit, entry.x, entry.y);
    const ghost = { ...unit, x: entry.x, y: entry.y };

    // Basic attacks from this tile.
    const [lo, hi] = (() => {
      const bonus = ground.high && unit.range[1] > 1 ? 1 : 0;
      return [unit.range[0], unit.range[1] + bonus];
    })();
    for (const hero of heroes) {
      const d = Math.abs(hero.x - entry.x) + Math.abs(hero.y - entry.y);
      if (d >= lo && d <= hi) {
        const value = expectedDamage(state, ghost, hero, null) + safety;
        consider(value, { moveTo: entry, attack: hero });
      }
    }

    // Abilities from this tile.
    for (const abilityId of classAbilities) {
      const ability = ABILITIES[abilityId];
      if (ability.kind === 'area' && !ability.around) {
        for (const hero of heroes) {
          const d = Math.abs(hero.x - entry.x) + Math.abs(hero.y - entry.y);
          if (d < ability.range[0] || d > ability.range[1]) continue;
          const tiles = areaTilesFor(ability, hero.x, hero.y, ghost);
          let value = safety - 2;
          for (const h of heroes) {
            if (tiles.some((t) => t.x === h.x && t.y === h.y)) {
              value += expectedDamage(state, ghost, h, ability);
            }
          }
          consider(value, { moveTo: entry, abilityId, targetTile: { x: hero.x, y: hero.y } });
        }
      } else if (ability.around) {
        const tiles = areaTilesFor(ability, entry.x, entry.y, ghost);
        let value = safety - 2;
        let touched = 0;
        for (const h of heroes) {
          if (tiles.some((t) => t.x === h.x && t.y === h.y)) {
            value += expectedDamage(state, ghost, h, ability);
            touched += 1;
          }
        }
        if (touched) consider(value, { moveTo: entry, abilityId, targetTile: entry });
      } else if (ability.target === 'enemy') {
        for (const hero of heroes) {
          const d = Math.abs(hero.x - entry.x) + Math.abs(hero.y - entry.y);
          if (d >= ability.range[0] && d <= ability.range[1]) {
            const value = expectedDamage(state, ghost, hero, ability) + safety - 1;
            consider(value, { moveTo: entry, abilityId, target: hero });
          }
        }
      } else if (ability.kind === 'heal') {
        for (const ally of living(state, 'enemy')) {
          const d = Math.abs(ally.x - entry.x) + Math.abs(ally.y - entry.y);
          if (d <= ability.range[1] && ally.hp < ally.maxHp * 0.7) {
            const value = (ally.maxHp - ally.hp) * 0.8 + safety;
            consider(value, { moveTo: entry, abilityId, target: ally });
          }
        }
      } else if (ability.target === 'self' && ability.kind === 'buff') {
        const neighbours = living(state, 'enemy')
          .filter((ally) => Math.abs(ally.x - entry.x) + Math.abs(ally.y - entry.y) <= 1).length;
        if (unit.hp < unit.maxHp * 0.75 || neighbours >= 2) {
          consider(6 + neighbours * 3 + safety, { moveTo: entry, abilityId, target: unit });
        }
      }
    }

    // Pure advance: close distance to the frailest hero, prefer safe ground.
    let nearest = 99;
    for (const hero of heroes) {
      const d = Math.abs(hero.x - entry.x) + Math.abs(hero.y - entry.y);
      const frail = (1 - hero.hp / hero.maxHp) * 3;
      nearest = Math.min(nearest, d - frail);
    }
    consider(-nearest * 1.6 + safety, { moveTo: entry });
  }

  const plan = best ? best.plan : { moveTo: { x: unit.x, y: unit.y } };
  if (plan.moveTo && (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y)) {
    unit.x = plan.moveTo.x;
    unit.y = plan.moveTo.y;
    unit.moved = true;
    logLine(state, `${unit.name} advances.`);
    sfx.move();
  }
  if (plan.attack && plan.attack.alive) {
    unit.acted = true;
    resolveAttack(state, unit, plan.attack);
  } else if (plan.abilityId) {
    const target = plan.target || plan.targetTile;
    resolveAbility(state, unit, plan.abilityId, target);
  } else {
    logLine(state, `${unit.name} waits in the ash.`);
  }
  finishActivation(state, unit);
}

// What the player should fear: tiles any enemy could strike next round.
export function threatTiles(state) {
  const out = new Set();
  for (const enemy of living(state, 'enemy')) {
    const reach = reachableTiles(state, enemy);
    for (const entry of reach.values()) {
      for (const t of attackTargetsFrom(state, enemy, entry.x, entry.y)) out.add(t);
      const [lo, hi] = effectiveRange(state, enemy);
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const d = Math.abs(x - entry.x) + Math.abs(y - entry.y);
          if (d >= lo && d <= hi) out.add(key(x, y));
        }
      }
    }
  }
  return out;
}

export function campaignProgress(state) {
  return {
    map: Math.min(state.campaign.mapIndex + 1, MAPS.length),
    maps: MAPS.length,
    relics: state.campaign.relics.length,
    gold: state.campaign.gold,
    kills: state.campaign.totalKills,
  };
}
