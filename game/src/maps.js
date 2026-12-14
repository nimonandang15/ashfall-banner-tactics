// maps.js — the five hand-laid valleys of the campaign, west to east up the
// old road. Each map is 12 by 8 tiles of terrain letters (see data.js),
// with hero and enemy deployments, an objective, and the words that open it.

export const MAPS = [
  {
    id: 'ember-ford',
    name: 'Ember Ford',
    chapter: 'Chapter I',
    objective: 'rout',
    objectiveText: 'Rout the ford guard — defeat every enemy.',
    intro: [
      'The river runs black and warm. Thralls hold the far bank,',
      'and the road home starts with wet boots.',
    ],
    terrain: [
      '....WW......',
      '.FF.WW..UU..',
      '....WW......',
      'RRRRRRRRRRR.',
      '....WW..F...',
      '.U..WW.FFF..',
      '....WW......',
      '..F.WW...T..',
    ],
    heroes: [[0, 2], [0, 4], [1, 3], [0, 5], [1, 1], [0, 6]],
    enemies: [
      ['thrall', 8, 3], ['thrall', 9, 4], ['hound', 10, 2],
      ['crossbow', 10, 5], ['thrall', 9, 6], ['hound', 11, 3],
    ],
    gold: 70,
    par: 6,
  },
  {
    id: 'salt-chapel',
    name: 'Salt Chapel',
    chapter: 'Chapter II',
    objective: 'seize',
    objectiveText: 'Seize the chapel point (gold tile) and end a turn on it.',
    intro: [
      'Salt crusts the chapel steps where the tide of ash broke.',
      'Take the doorway and the valley road is yours.',
    ],
    terrain: [
      '.FF....XX...',
      '....UU.X.O..',
      '..F....X....',
      'RRRRR..TT...',
      '....A..T....',
      '.UU.A....FF.',
      '....A..F....',
      '..F....UU...',
    ],
    heroes: [[0, 2], [0, 4], [1, 3], [0, 5], [1, 1], [0, 6]],
    enemies: [
      ['thrall', 7, 2], ['crossbow', 9, 0], ['acolyte', 8, 4],
      ['guard', 9, 3], ['hound', 7, 6], ['thrall', 10, 5], ['crossbow', 11, 2],
    ],
    gold: 85,
    par: 7,
  },
  {
    id: 'broken-aqueduct',
    name: 'The Broken Aqueduct',
    chapter: 'Chapter III',
    objective: 'boss',
    objectiveText: 'Defeat Sister Vael, keeper of the aqueduct.',
    intro: [
      'The aqueduct weeps ash into the cisterns below.',
      'Sister Vael keeps its sluices — and its drowned bells.',
    ],
    terrain: [
      '...HH..WW...',
      '.F.HH..WW.U.',
      '....AA.WW...',
      'RRRRRAARRRR.',
      '....AA.WW.F.',
      '.UU....WW...',
      '..F.HH.WW.T.',
      '...HH..WW...',
    ],
    heroes: [[0, 2], [0, 4], [1, 3], [0, 5], [1, 1], [0, 6]],
    enemies: [
      ['vael', 10, 3], ['acolyte', 9, 1], ['crossbow', 11, 5],
      ['guard', 8, 3], ['hound', 7, 6], ['thrall', 8, 5],
      ['thrall', 9, 6], ['hound', 11, 1],
    ],
    gold: 110,
    par: 8,
  },
  {
    id: 'glasswood',
    name: 'Glasswood',
    chapter: 'Chapter IV',
    objective: 'rout',
    objectiveText: 'Rout the glasswood ambush — defeat every enemy.',
    intro: [
      'The trees fused where they stood, bells of black glass.',
      'Something in them is still hunting by sound.',
    ],
    terrain: [
      '.FFF..FFF...',
      '.F....F..UU.',
      '..FF.AA.FF..',
      'RRRRAAAARRR.',
      '..FF.AA.F...',
      '.F....F.FF..',
      '.FFF..T.F...',
      '....UU...F..',
    ],
    heroes: [[0, 2], [0, 4], [1, 3], [0, 5], [1, 1], [0, 6]],
    enemies: [
      ['hound', 6, 1], ['hound', 6, 6], ['crossbow', 10, 0],
      ['acolyte', 9, 4], ['guard', 8, 3], ['thrall', 7, 2],
      ['thrall', 7, 5], ['crossbow', 11, 6], ['acolyte', 10, 7],
    ],
    gold: 125,
    par: 8,
  },
  {
    id: 'throne-of-cinders',
    name: 'Throne of Cinders',
    chapter: 'Chapter V',
    objective: 'boss',
    objectiveText: 'Defeat the Ashen Regent on his throne.',
    intro: [
      'The throne room has no roof; the sky did that.',
      'The Regent waits in the ash of his own coronation.',
    ],
    terrain: [
      '.UU..XX..UU.',
      '....AXXA....',
      '.F...TT...F.',
      'RRRR.TT.RRRR',
      '.F...TT...F.',
      '....AXXA....',
      '.UU..XX..UU.',
      '..F......F..',
    ],
    heroes: [[0, 2], [0, 4], [1, 3], [0, 5], [1, 1], [0, 6]],
    enemies: [
      ['regent', 9, 3], ['guard', 8, 2], ['guard', 8, 5],
      ['acolyte', 10, 1], ['acolyte', 10, 6], ['crossbow', 11, 3],
      ['hound', 7, 0], ['hound', 7, 7], ['thrall', 6, 4],
    ],
    gold: 200,
    par: 10,
  },
];

export function terrainAt(map, x, y) {
  if (x < 0 || y < 0 || x >= 12 || y >= 8) return 'X';
  return map.terrain[y][x];
}

export function mapSummary(map) {
  return `${map.chapter}: ${map.name} — ${map.enemies.length} enemies, ` +
    `${map.gold} gold, par ${map.par} rounds.`;
}
