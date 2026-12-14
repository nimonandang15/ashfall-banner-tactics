// input.js — mouse and keyboard command for ASHFALL BANNER. Clicks land on
// buttons the renderer registered, or on board tiles: blue to move, red to
// forecast then confirm, orange to aim an area ability. Keyboard mirrors
// every mouse action so the game plays fully either way.

import { ABILITIES, CLASSES, COLS, ROWS, TILE } from './data.js';
import {
  activeUnit, areaTilesFor, attackTargetsFrom, buyItem, chooseRelic,
  effectiveRange, forecastAttack, key, leaveShop, playerAttack, playerMove,
  playerPotion, playerWait, refreshRanges, resolveAbility, retryMap,
  finishActivation, unitAt,
} from './engine.js';
import { BOARD } from './render.js';
import { sfx, toggleMute, wakeAudio } from './audio.js';

function tileFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const px = (event.clientX - rect.left) * scaleX;
  const py = (event.clientY - rect.top) * scaleY;
  return {
    px, py,
    x: Math.floor((px - BOARD.x) / TILE),
    y: Math.floor((py - BOARD.y) / TILE),
  };
}

function inBoard(x, y) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

// Best reachable tile from which `unit` could strike `target` — lets a
// single click on a distant enemy mean "ride there and show the forecast".
function approachTile(state, unit, target) {
  let best = null;
  for (const entry of state.battle.reachable.values()) {
    const targets = attackTargetsFrom(state, unit, entry.x, entry.y);
    if (targets.has(key(target.x, target.y))) {
      const ground = state.battle.map.terrain[entry.y][entry.x];
      const bonus = ground === 'F' || ground === 'T' || ground === 'U' ? -2 : 0;
      const score = entry.cost + bonus;
      if (!best || score < best.score) best = { entry, score };
    }
  }
  return best ? best.entry : null;
}

function canStrikeNow(state, unit, target) {
  const d = Math.abs(unit.x - target.x) + Math.abs(unit.y - target.y);
  const [lo, hi] = effectiveRange(state, unit);
  return d >= lo && d <= hi;
}

function setForecast(state, unit, target, abilityId) {
  const ability = abilityId ? ABILITIES[abilityId] : null;
  state.battle.forecast = forecastAttack(state, unit, target, ability);
  state.battle.pending = { abilityId: abilityId || null, targetUid: target.uid };
}

function clearAim(state) {
  state.battle.forecast = null;
  state.battle.pending = null;
  state.battle.areaTiles = new Set();
  state.battle.pendingTile = null;
}

function confirmPending(state) {
  const battle = state.battle;
  const unit = activeUnit(state);
  if (!unit || !battle.pending) return false;
  const target = battle.units.find((u) => u.uid === battle.pending.targetUid);
  if (!target || !target.alive) { clearAim(state); return false; }
  const abilityId = battle.pending.abilityId;
  clearAim(state);
  if (abilityId) {
    resolveAbility(state, unit, abilityId, target);
    if (!battle.over) finishActivation(state, unit);
  } else {
    playerAttack(state, target);
  }
  return true;
}

function chooseAbility(state, abilityId) {
  const battle = state.battle;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'hero' || unit.acted) return;
  const ability = ABILITIES[abilityId];
  if (unit.cooldowns[abilityId] > 0) { sfx.denied(); return; }
  clearAim(state);
  if (ability.target === 'self') {
    resolveAbility(state, unit, abilityId, unit);
    if (!battle.over) finishActivation(state, unit);
    return;
  }
  battle.mode = 'ability';
  battle.abilityId = abilityId;
  sfx.select();
}

function abilityClick(state, unit, x, y) {
  const battle = state.battle;
  const ability = ABILITIES[battle.abilityId];
  const d = Math.abs(unit.x - x) + Math.abs(unit.y - y);
  const clicked = unitAt(state, x, y);
  if (ability.kind === 'area') {
    if (d < ability.range[0] || d > ability.range[1]) { sfx.denied(); return; }
    if (battle.pendingTile && battle.pendingTile.x === x && battle.pendingTile.y === y) {
      const abilityId = battle.abilityId;
      clearAim(state);
      battle.mode = 'attack';
      battle.abilityId = null;
      resolveAbility(state, unit, abilityId, { x, y });
      if (!battle.over) finishActivation(state, unit);
    } else {
      battle.pendingTile = { x, y };
      battle.areaTiles = new Set(
        areaTilesFor(ability, x, y, unit).map((t) => key(t.x, t.y)));
      sfx.select();
    }
    return;
  }
  if (!clicked) { sfx.denied(); return; }
  const wantSide = ability.target === 'ally' ? 'hero' : 'enemy';
  if (clicked.side !== wantSide || d < ability.range[0] || d > ability.range[1]) {
    sfx.denied();
    return;
  }
  if (ability.target === 'ally') {
    const abilityId = battle.abilityId;
    clearAim(state);
    battle.mode = 'attack';
    battle.abilityId = null;
    resolveAbility(state, unit, abilityId, clicked);
    if (!battle.over) finishActivation(state, unit);
    return;
  }
  if (battle.pending && battle.pending.targetUid === clicked.uid &&
      battle.pending.abilityId === battle.abilityId) {
    const abilityId = battle.abilityId;
    battle.mode = 'attack';
    battle.abilityId = null;
    confirmPending(state);
    void abilityId;
  } else {
    setForecast(state, unit, clicked, battle.abilityId);
    sfx.select();
  }
}

function boardClick(state, x, y) {
  const battle = state.battle;
  if (!battle || state.screen !== 'battle' || battle.over) return;
  if (battle.phase !== 'player' || state.ui.paused || state.ui.help) return;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'hero') return;
  state.ui.cursor = { x, y };
  if (battle.mode === 'ability' && battle.abilityId) {
    abilityClick(state, unit, x, y);
    return;
  }
  const clicked = unitAt(state, x, y);
  if (clicked && clicked.side === 'enemy' && !unit.acted) {
    if (battle.pending && battle.pending.targetUid === clicked.uid &&
        !battle.pending.abilityId) {
      confirmPending(state);
      return;
    }
    if (canStrikeNow(state, unit, clicked)) {
      setForecast(state, unit, clicked, null);
      sfx.select();
      return;
    }
    if (!unit.moved) {
      const approach = approachTile(state, unit, clicked);
      if (approach) {
        playerMove(state, approach.x, approach.y);
        setForecast(state, unit, clicked, null);
        return;
      }
    }
    sfx.denied();
    return;
  }
  if (battle.reachable.has(key(x, y)) && !unit.moved && !unit.acted) {
    clearAim(state);
    playerMove(state, x, y);
    return;
  }
  if (clicked && clicked.side === 'hero') {
    sfx.select();
    return;
  }
  clearAim(state);
}

function hoverUpdate(state, x, y) {
  const battle = state.battle;
  if (!battle || state.screen !== 'battle') return;
  battle.hover = inBoard(x, y) ? { x, y } : null;
  if (battle.phase !== 'player' || battle.over) return;
  const unit = activeUnit(state);
  if (!unit || unit.side !== 'hero' || unit.acted) return;
  if (battle.mode === 'ability' && battle.abilityId) {
    const ability = ABILITIES[battle.abilityId];
    if (ability.kind === 'area' && inBoard(x, y)) {
      const d = Math.abs(unit.x - x) + Math.abs(unit.y - y);
      if (d >= ability.range[0] && d <= ability.range[1]) {
        battle.areaTiles = new Set(
          areaTilesFor(ability, x, y, unit).map((t) => key(t.x, t.y)));
      }
    }
    return;
  }
  if (battle.pending) return;
  const hovered = inBoard(x, y) ? unitAt(state, x, y) : null;
  if (hovered && hovered.side === 'enemy' && canStrikeNow(state, unit, hovered)) {
    state.battle.forecast = forecastAttack(state, unit, hovered, null);
  } else if (state.battle.forecast && !battle.pending) {
    state.battle.forecast = null;
  }
}

function pressButton(state, actions, btn) {
  wakeAudio();
  switch (btn.id) {
    case 'difficulty':
      state.ui.difficultySel = btn.data;
      sfx.select();
      break;
    case 'start':
      actions.startGame(state.ui.difficultySel);
      break;
    case 'continue':
      actions.continueGame();
      break;
    case 'begin-battle':
      actions.beginBattle();
      break;
    case 'mode-attack': {
      const battle = state.battle;
      battle.mode = 'attack';
      battle.abilityId = null;
      clearAim(state);
      sfx.select();
      break;
    }
    case 'ability':
      chooseAbility(state, btn.data);
      break;
    case 'potion':
      playerPotion(state);
      break;
    case 'wait':
      clearAim(state);
      playerWait(state);
      break;
    case 'help':
      state.ui.help = true;
      break;
    case 'close-help':
      state.ui.help = false;
      break;
    case 'mute':
      toggleMute();
      break;
    case 'threat':
      state.ui.showThreat = !state.ui.showThreat;
      sfx.select();
      break;
    case 'relic':
      chooseRelic(state, btn.data);
      break;
    case 'shop-hero':
      state.ui.shopHero = btn.data;
      sfx.select();
      break;
    case 'buy':
      buyItem(state, btn.data);
      break;
    case 'leave-shop':
      leaveShop(state);
      if (state.screen === 'intro') actions.prepareIntro();
      break;
    case 'retry':
      retryMap(state);
      break;
    case 'restart':
      actions.toTitle();
      break;
    default:
      break;
  }
}

export function attachInput(canvas, state, actions) {
  canvas.addEventListener('mousemove', (event) => {
    const t = tileFromEvent(canvas, event);
    state.ui.mouse = { x: t.px, y: t.py };
    hoverUpdate(state, t.x, t.y);
  });
  canvas.addEventListener('mouseleave', () => {
    state.ui.mouse = null;
    if (state.battle) state.battle.hover = null;
  });
  canvas.addEventListener('click', (event) => {
    wakeAudio();
    const t = tileFromEvent(canvas, event);
    const btn = [...state.ui.buttons].reverse().find((b) =>
      t.px >= b.x && t.px <= b.x + b.w && t.py >= b.y && t.py <= b.y + b.h);
    if (btn && !(state.ui.help && btn.id !== 'close-help')) {
      pressButton(state, actions, btn);
      return;
    }
    if (inBoard(t.x, t.y)) boardClick(state, t.x, t.y);
  });

  window.addEventListener('keydown', (event) => {
    wakeAudio();
    const k = event.key.toLowerCase();
    if (k === 'h') { state.ui.help = !state.ui.help; return; }
    if (k === 'm') { toggleMute(); return; }
    if (state.ui.help) {
      if (k === 'escape') state.ui.help = false;
      return;
    }
    if (state.screen === 'title') {
      if (k === 'enter') actions.startGame(state.ui.difficultySel);
      if (k === '1' || k === '2' || k === '3') state.ui.difficultySel = Number(k) - 1;
      return;
    }
    if (state.screen === 'intro' && k === 'enter') { actions.beginBattle(); return; }
    if (state.screen !== 'battle') return;
    if (k === 'p') { state.ui.paused = !state.ui.paused; return; }
    if (state.ui.paused) return;
    const battle = state.battle;
    const unit = activeUnit(state);
    const cursor = state.ui.cursor;
    const moves = {
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    };
    if (moves[k]) {
      event.preventDefault();
      cursor.x = Math.max(0, Math.min(COLS - 1, cursor.x + moves[k][0]));
      cursor.y = Math.max(0, Math.min(ROWS - 1, cursor.y + moves[k][1]));
      battle.hover = null;
      hoverUpdate(state, cursor.x, cursor.y);
      battle.hover = null;
      sfx.select();
      return;
    }
    if (!unit || unit.side !== 'hero' || battle.phase !== 'player') return;
    if (k === 'enter') {
      if (battle.pending || battle.pendingTile) {
        if (battle.pendingTile) boardClick(state, battle.pendingTile.x, battle.pendingTile.y);
        else confirmPending(state);
      } else {
        boardClick(state, cursor.x, cursor.y);
      }
    } else if (k === ' ') {
      event.preventDefault();
      clearAim(state);
      playerWait(state);
    } else if (k === 'escape') {
      battle.mode = 'move';
      battle.abilityId = null;
      clearAim(state);
      refreshRanges(state);
    } else if (k === 'tab') {
      event.preventDefault();
      // Cycle the cursor through living heroes for inspection.
      const heroes = battle.units.filter((u) => u.alive && u.side === 'hero');
      const idx = heroes.findIndex((u) => u.x === cursor.x && u.y === cursor.y);
      const next = heroes[(idx + 1) % heroes.length];
      if (next) state.ui.cursor = { x: next.x, y: next.y };
      sfx.select();
    } else if (k === 't') {
      state.ui.showThreat = !state.ui.showThreat;
    } else if (k === '1') {
      battle.mode = 'attack';
      battle.abilityId = null;
      clearAim(state);
    } else if (k === '2' || k === '3') {
      const abilityId = CLASSES[unit.classId].abilities[Number(k) - 2];
      if (abilityId) chooseAbility(state, abilityId);
    } else if (k === '5') {
      playerPotion(state);
    }
  });
}
