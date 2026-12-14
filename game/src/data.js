// data.js — every static table ASHFALL BANNER plays by: terrain, the thirteen
// unit types with their twenty-four abilities, relics, shop goods and lore.
// The engine reads these tables; nothing here knows about the canvas.

export const TILE = 72;
export const COLS = 12;
export const ROWS = 8;
export const VIEW_W = 1280;
export const VIEW_H = 800;

// Terrain keyed by the single letters the map strings are laid out in.
// moveCost is doubled (a plain costs 2) so roads can cost half a plain.
// cover subtracts from an attacker's hit chance; defense subtracts damage.
export const TERRAIN = {
  '.': { name: 'Ashen Plain', moveCost: 2, cover: 0, defense: 0, passable: true,
         blurb: 'Open ground. No cover, no mercy.' },
  R: { name: 'Old Road', moveCost: 1, cover: 0, defense: 0, passable: true,
       blurb: 'The banner road. Half movement cost.' },
  F: { name: 'Glasswood', moveCost: 4, cover: 20, defense: 2, passable: true,
       blurb: 'Fused trees. +20 cover, +2 defense, slow going.' },
  H: { name: 'Cinder Hill', moveCost: 4, cover: 10, defense: 1, passable: true, high: true,
       blurb: 'High ground: +1 range for bows and spells, +2 damage.' },
  W: { name: 'Black Water', moveCost: 99, cover: 0, defense: 0, passable: false,
       blurb: 'Water thick with ash. Nothing crosses here.' },
  A: { name: 'Ember Ash', moveCost: 2, cover: 0, defense: 0, passable: true, hazard: 3,
       blurb: 'Still burning under the crust. 3 damage at turn end.' },
  T: { name: 'Banner Fort', moveCost: 2, cover: 15, defense: 4, passable: true, heal: 4,
       blurb: 'A held redoubt. +4 defense, mends 4 HP each turn.' },
  U: { name: 'Fallen Ruin', moveCost: 2, cover: 10, defense: 2, passable: true,
       blurb: 'Broken walls. +10 cover, +2 defense.' },
  O: { name: 'Seize Point', moveCost: 2, cover: 10, defense: 2, passable: true, objective: true,
       blurb: 'Plant the banner here and hold it to win.' },
  X: { name: 'Obsidian Wall', moveCost: 99, cover: 0, defense: 0, passable: false,
       blurb: 'Fused black glass. Impassable.' },
};

// Ability kinds the engine resolves: strike, area, heal, buff, debuff, dash.
// range is [min, max] in Manhattan tiles; power scales the class attack.
export const ABILITIES = {
  shieldWall: { name: 'Shield Wall', icon: 'SHD', kind: 'buff', range: [0, 0], cooldown: 3,
    power: 0, radius: 1, target: 'self',
    text: 'You and adjacent allies gain a 8-point shield.' },
  rally: { name: 'Rally the Banner', icon: 'RLY', kind: 'buff', range: [0, 0], cooldown: 4,
    power: 0, radius: 2, target: 'self',
    text: 'Allies within 2 tiles: +3 attack and +1 move for 2 rounds.' },
  volley: { name: 'Ash Volley', icon: 'VOL', kind: 'area', range: [2, 4], cooldown: 3,
    power: 0.8, radius: 1, target: 'tile',
    text: 'Rain arrows on a cross of tiles at range 2-4.' },
  pinning: { name: 'Pinning Shot', icon: 'PIN', kind: 'debuff', range: [2, 3], cooldown: 3,
    power: 0.7, status: 'root', statusTurns: 1, target: 'enemy',
    text: 'Damage and root: the target cannot move next turn.' },
  fireball: { name: 'Pyre Fireball', icon: 'FIR', kind: 'area', range: [1, 3], cooldown: 3,
    power: 1.1, radius: 1, square: true, status: 'burn', statusTurns: 2, target: 'tile',
    text: 'A 3x3 blast that sets survivors burning.' },
  emberBrand: { name: 'Ember Brand', icon: 'BRD', kind: 'debuff', range: [1, 3], cooldown: 2,
    power: 0.6, status: 'burn', statusTurns: 3, target: 'enemy',
    text: 'Brand a foe: burning for 3 rounds, easier to hit.' },
  mend: { name: 'Grove Mend', icon: 'MND', kind: 'heal', range: [0, 2], cooldown: 1,
    power: 1.4, target: 'ally',
    text: 'Restore health to an ally within 2 tiles.' },
  rootSnare: { name: 'Root Snare', icon: 'ROT', kind: 'debuff', range: [1, 3], cooldown: 3,
    power: 0.5, status: 'poison', statusTurns: 3, alsoRoot: true, target: 'enemy',
    text: 'Roots and poison: pinned, and sickening each round.' },
  charge: { name: 'Lance Charge', icon: 'CHG', kind: 'dash', range: [2, 4], cooldown: 3,
    power: 1.5, target: 'enemy',
    text: 'Ride straight at a foe 2-4 tiles away for heavy damage.' },
  sweep: { name: 'Banner Sweep', icon: 'SWP', kind: 'area', range: [0, 0], cooldown: 3,
    power: 0.9, radius: 1, around: true, target: 'self',
    text: 'Strike every adjacent enemy at once.' },
  runeWard: { name: 'Rune Ward', icon: 'WRD', kind: 'buff', range: [0, 2], cooldown: 3,
    power: 0, target: 'ally',
    text: 'An ally gains a 10-point shield and shakes off all ills.' },
  shatter: { name: 'Shatter Blow', icon: 'SHT', kind: 'strike', range: [1, 1], cooldown: 3,
    power: 1.3, pierce: true, knockback: true, target: 'enemy',
    text: 'Ignores defense and knocks the target back a tile.' },
  cinderBite: { name: 'Cinder Bite', icon: 'BIT', kind: 'debuff', range: [1, 1], cooldown: 2,
    power: 0.9, status: 'burn', statusTurns: 2, target: 'enemy',
    text: 'Jaws full of live coals.' },
  courtBolt: { name: 'Court Bolt', icon: 'BLT', kind: 'strike', range: [2, 4], cooldown: 2,
    power: 1.2, pierce: true, target: 'enemy',
    text: 'A quarrel that punches through armor.' },
  ashNova: { name: 'Ash Nova', icon: 'NOV', kind: 'area', range: [1, 3], cooldown: 4,
    power: 1.0, radius: 1, square: true, status: 'burn', statusTurns: 2, target: 'tile',
    text: 'The court pyre answers in kind.' },
  dreadRoar: { name: 'Dread Roar', icon: 'ROR', kind: 'area', range: [0, 0], cooldown: 4,
    power: 0.4, radius: 2, around: true, status: 'poison', statusTurns: 2, target: 'self',
    text: 'A roar that sickens everyone close.' },
  vaelHex: { name: "Vael's Hex", icon: 'HEX', kind: 'debuff', range: [1, 4], cooldown: 3,
    power: 0.8, status: 'poison', statusTurns: 3, alsoRoot: true, target: 'enemy',
    text: 'Sister Vael knots your shadow to the ground.' },
  throneFall: { name: 'Thronefall', icon: 'THR', kind: 'area', range: [1, 4], cooldown: 4,
    power: 1.2, radius: 1, square: true, status: 'burn', statusTurns: 2, target: 'tile',
    text: 'The Regent calls the roof of the world down.' },
  ashenGrasp: { name: 'Ashen Grasp', icon: 'GRP', kind: 'debuff', range: [1, 1], cooldown: 3,
    power: 0.6, status: 'root', statusTurns: 1, target: 'enemy',
    text: 'Hands of packed ash close around your ankles.' },
  savageLeap: { name: 'Savage Leap', icon: 'LEP', kind: 'dash', range: [2, 4], cooldown: 3,
    power: 1.25, target: 'enemy',
    text: 'The hound crosses the ash in one burning bound.' },
  suppressingFire: { name: 'Suppressing Fire', icon: 'SUP', kind: 'area', range: [2, 4],
    cooldown: 4, power: 0.6, radius: 1, target: 'tile',
    text: 'A cross of quarrels keeps every head down.' },
  cinderMend: { name: 'Cinder Mend', icon: 'CMN', kind: 'heal', range: [0, 2], cooldown: 2,
    power: 1.1, target: 'ally',
    text: 'The acolyte cauterizes a courtier back to duty.' },
  bulwarkStance: { name: 'Bulwark Stance', icon: 'BLW', kind: 'buff', range: [0, 0],
    cooldown: 4, power: 0, radius: 1, target: 'self',
    text: 'The guard plants its shield: wards for itself and neighbours.' },
  graveChill: { name: 'Grave Chill', icon: 'CHL', kind: 'debuff', range: [1, 4], cooldown: 3,
    power: 0.7, status: 'poison', statusTurns: 2, target: 'enemy',
    text: 'Cold from the drowned bells, settling in the lungs.' },
};

// The thirteen unit types: six banner-company classes the player commands
// and seven Cinder Court kinds, two of them bosses. Colors drive silhouettes.
export const CLASSES = {
  banneret: { name: 'Banneret', side: 'hero', hp: 34, move: 4, range: [1, 1], atk: 9,
    def: 5, speed: 6, crit: 5, color: '#e8b34b', cloak: '#8a2f23', glyph: 'BN',
    abilities: ['shieldWall', 'rally'],
    lore: 'Carries the company banner and the line with it.' },
  archer: { name: 'Ash Archer', side: 'hero', hp: 24, move: 5, range: [2, 3], atk: 10,
    def: 2, speed: 9, crit: 15, color: '#7fb069', cloak: '#33523a', glyph: 'AR',
    abilities: ['volley', 'pinning'],
    lore: 'Shoots from the glasswood where the ash cannot see.' },
  mage: { name: 'Pyre Mage', side: 'hero', hp: 22, move: 4, range: [1, 2], atk: 12,
    def: 1, speed: 7, crit: 10, color: '#e4572e', cloak: '#5c1f3d', glyph: 'MG',
    abilities: ['fireball', 'emberBrand'],
    lore: 'Fights the court with the fire it taught her.' },
  warden: { name: 'Grove Warden', side: 'hero', hp: 27, move: 4, range: [1, 2], atk: 7,
    def: 3, speed: 8, crit: 5, color: '#4ecdc4', cloak: '#1f4d3a', glyph: 'WD',
    abilities: ['mend', 'rootSnare'],
    lore: 'The last gardener of a burned valley.' },
  rider: { name: 'Lance Rider', side: 'hero', hp: 30, move: 7, range: [1, 1], atk: 11,
    def: 3, speed: 11, crit: 12, color: '#f2e6c9', cloak: '#274156', glyph: 'LR',
    abilities: ['charge', 'sweep'],
    lore: 'First across every ford, last to leave it.' },
  smith: { name: 'Rune Smith', side: 'hero', hp: 32, move: 4, range: [1, 1], atk: 10,
    def: 4, speed: 5, crit: 8, color: '#b8c4ce', cloak: '#4a3728', glyph: 'RS',
    abilities: ['runeWard', 'shatter'],
    lore: 'Hammers wards into steel and steel into arguments.' },
  thrall: { name: 'Cinder Thrall', side: 'enemy', hp: 26, move: 4, range: [1, 1], atk: 9,
    def: 3, speed: 6, crit: 5, color: '#9b5de5', cloak: '#2b2135', glyph: 'TH',
    abilities: ['cinderBite', 'ashenGrasp'],
    lore: 'A valley farmer, still holding a burned scythe.' },
  hound: { name: 'Ash Hound', side: 'enemy', hp: 20, move: 7, range: [1, 1], atk: 8,
    def: 1, speed: 12, crit: 15, color: '#ef476f', cloak: '#3d1220', glyph: 'HD',
    abilities: ['cinderBite', 'savageLeap'],
    lore: 'It hunts by the smell of unburned things.' },
  crossbow: { name: 'Court Crossbow', side: 'enemy', hp: 22, move: 4, range: [2, 4], atk: 9,
    def: 2, speed: 7, crit: 10, color: '#c77dff', cloak: '#241432', glyph: 'XB',
    abilities: ['courtBolt', 'suppressingFire'],
    lore: 'The court pays by the quarrel, not the hour.' },
  acolyte: { name: 'Pyre Acolyte', side: 'enemy', hp: 21, move: 4, range: [1, 3], atk: 11,
    def: 1, speed: 8, crit: 8, color: '#ff9e00', cloak: '#3a1c00', glyph: 'AC',
    abilities: ['ashNova', 'cinderMend'],
    lore: 'Keeps the court fires fed and its secrets warm.' },
  guard: { name: 'Obsidian Guard', side: 'enemy', hp: 40, move: 3, range: [1, 1], atk: 11,
    def: 7, speed: 4, crit: 5, color: '#6c757d', cloak: '#14181d', glyph: 'OG',
    abilities: ['dreadRoar', 'bulwarkStance'],
    lore: 'Armor fused to the man inside it, years ago.' },
  vael: { name: 'Sister Vael', side: 'enemy', boss: true, hp: 52, move: 5, range: [1, 3],
    atk: 13, def: 4, speed: 10, crit: 12, color: '#e0aaff', cloak: '#10002b', glyph: 'VA',
    abilities: ['vaelHex', 'ashNova', 'graveChill'],
    lore: 'Keeper of the aqueduct, mother of the ash rain.' },
  regent: { name: 'The Ashen Regent', side: 'enemy', boss: true, hp: 76, move: 4,
    range: [1, 2], atk: 15, def: 6, speed: 9, crit: 10, color: '#ffd60a',
    cloak: '#1a1a2e', glyph: 'RG',
    abilities: ['throneFall', 'dreadRoar'],
    lore: 'He burned the valley to inherit its silence.' },
};

// The six heroes, named. The campaign keeps their levels between maps.
export const HEROES = [
  { id: 'banneret', name: 'Maren', title: 'the Banneret' },
  { id: 'archer', name: 'Tove', title: 'the Ash Archer' },
  { id: 'mage', name: 'Ilsa', title: 'the Pyre Mage' },
  { id: 'warden', name: 'Bram', title: 'the Grove Warden' },
  { id: 'rider', name: 'Sella', title: 'the Lance Rider' },
  { id: 'smith', name: 'Odo', title: 'the Rune Smith' },
];

export const STATUS = {
  burn: { name: 'Burning', color: '#ff7b33', tick: 4, text: '4 damage at turn start.' },
  poison: { name: 'Poisoned', color: '#9be15d', tick: 3, text: '3 damage at turn start.' },
  root: { name: 'Rooted', color: '#c9a227', tick: 0, text: 'Cannot move this turn.' },
  shield: { name: 'Shielded', color: '#6ec1ff', tick: 0, text: 'A ward soaks damage first.' },
  rally: { name: 'Rallied', color: '#ffd166', tick: 0, text: '+3 attack, +1 move.' },
};

// Twelve relics; after each map the company drafts one of three offered.
// The engine checks these ids at the moments they matter.
export const RELICS = [
  { id: 'emberHeart', name: 'Ember Heart', icon: 'EH', text: 'All heroes +6 max HP, healed now.' },
  { id: 'glassArrow', name: 'Glass Arrowheads', icon: 'GA', text: 'Bows and spells +2 attack.' },
  { id: 'bannerCloth', name: 'First Banner Cloth', icon: 'BC', text: 'Rally also grants a 6-point shield.' },
  { id: 'ashBoots', name: 'Ashwalker Boots', icon: 'AB', text: 'Ember ash no longer burns your company.' },
  { id: 'warDrum', name: 'Valley War Drum', icon: 'WD', text: 'Every hero +1 speed: act earlier.' },
  { id: 'ironOath', name: 'Iron Oath', icon: 'IO', text: 'Melee heroes +2 defense.' },
  { id: 'phoenixSalt', name: 'Phoenix Salt', icon: 'PS', text: 'The first hero to fall each map stands back up at 8 HP.' },
  { id: 'hunterEye', name: "Hunter's Eye", icon: 'HE', text: '+10 hit chance for the whole company.' },
  { id: 'cinderPurse', name: 'Cinder Purse', icon: 'CP', text: '+60 gold now, +15 gold after every map.' },
  { id: 'deepRoots', name: 'Deep Roots', icon: 'DR', text: 'Healing is half again as strong.' },
  { id: 'stormLance', name: 'Storm Lance', icon: 'SL', text: 'Charge and Sweep deal +4 damage.' },
  { id: 'quietBell', name: 'The Quiet Bell', icon: 'QB', text: 'Cooldowns tick down one extra round.' },
];

export const SHOP = [
  { id: 'potion', name: 'Ember Potion', icon: 'EP', price: 25, target: 'party',
    text: 'Battle item: restore 14 HP (key 5).' },
  { id: 'whetstone', name: 'Whetstone', icon: 'WH', price: 40, target: 'hero',
    text: 'Chosen hero +1 attack, forever.' },
  { id: 'tonic', name: 'Ironroot Tonic', icon: 'IT', price: 40, target: 'hero',
    text: 'Chosen hero +5 max HP, forever.' },
  { id: 'boots', name: 'Swift Boots', icon: 'SB', price: 55, target: 'hero',
    text: 'Chosen hero +1 move, forever.' },
  { id: 'plate', name: 'Riveted Plate', icon: 'RP', price: 45, target: 'hero',
    text: 'Chosen hero +1 defense, forever.' },
];

export const DIFFICULTIES = [
  { id: 'story', name: 'Story', enemyHp: 0.7, enemyAtk: -4, gold: 1.3,
    text: 'A gentler ash. For the tale of it.' },
  { id: 'standard', name: 'Standard', enemyHp: 0.88, enemyAtk: -2, gold: 1.0,
    text: 'The valley as it burned.' },
  { id: 'ashen', name: 'Ashen', enemyHp: 1.08, enemyAtk: 0, gold: 1.5,
    text: 'The court at full strength. Richer spoils.' },
];

export const LORE = {
  title: 'ASHFALL BANNER',
  subtitle: 'Six ember-knights. Five valleys. One banner to raise again.',
  intro: [
    'The Cinder Court burned the valleys in a single autumn and taxed the ashes.',
    'What is left of the banner-company marches back up the old road,',
    'ford by ford, chapel by chapel, to plant the banner on the throne itself.',
  ],
  victory: 'The banner stands. The ash, for once, falls on free ground.',
  defeat: 'The banner falls in the ash. The valley keeps its silence — for now.',
};
