// Static game data: items, recipes, weapons, enemies, loot tables.

export const RARITY = [
  { name: 'Common', color: '#b8c2cc' },
  { name: 'Uncommon', color: '#5fd068' },
  { name: 'Rare', color: '#4f9ef8' },
  { name: 'Epic', color: '#b06af5' },
];

export const ITEMS = {
  // Materials
  scrap:        { name: 'Scrap Metal',      type: 'mat',  rarity: 0, stack: 10, icon: 'SCR', desc: 'Twisted plates and rebar. The backbone of every workbench project.' },
  cloth:        { name: 'Synth Cloth',      type: 'mat',  rarity: 0, stack: 10, icon: 'CLT', desc: 'Durable synthetic fabric. Used for medical supplies and gear.' },
  chemicals:    { name: 'Chemicals',        type: 'mat',  rarity: 1, stack: 10, icon: 'CHM', desc: 'Volatile compounds. Handle with care, craft with enthusiasm.' },
  electronics:  { name: 'Electronics',      type: 'mat',  rarity: 1, stack: 10, icon: 'ELC', desc: 'Salvaged boards and wiring. Pre-collapse tech still works fine.' },
  weapon_parts: { name: 'Weapon Parts',     type: 'mat',  rarity: 2, stack: 5,  icon: 'WPN', desc: 'Receivers, springs and barrels. Required for serious firearms.' },
  arc_alloy:    { name: 'ARC Alloy',        type: 'mat',  rarity: 2, stack: 10, icon: 'ALY', desc: 'Machine-grade composite stripped from ARC chassis.' },
  power_cell:   { name: 'Power Cell',       type: 'mat',  rarity: 2, stack: 10, icon: 'PWR', desc: 'A still-warm ARC energy cell. Valuable salvage.' },
  optics:       { name: 'Precision Optics', type: 'mat',  rarity: 3, stack: 5,  icon: 'OPT', desc: 'Flawless lenses from an ARC sensor cluster.' },

  // Consumables
  bandage:      { name: 'Bandage',          type: 'heal', rarity: 0, stack: 5,  icon: 'BND', heal: 35,  castTime: 1.6, desc: 'Quick patch-up. Restores 35 HP. Quick-use with [Q].' },
  medkit:       { name: 'Medkit',           type: 'heal', rarity: 1, stack: 3,  icon: 'MED', heal: 100, castTime: 3.0, desc: 'Full trauma kit. Restores all HP. Use from inventory [Tab].' },
  frag_grenade: { name: 'Frag Grenade',     type: 'grenade', rarity: 1, stack: 5, icon: 'FRG', desc: 'Workshop-made fragmentation grenade. Throw with [G].' },

  // Ammo
  ammo_light:   { name: 'Light Ammo',       type: 'ammo', rarity: 0, stack: 60, icon: 'AML', desc: '9mm rounds for pistols and SMGs.' },
  ammo_medium:  { name: 'Medium Ammo',      type: 'ammo', rarity: 1, stack: 60, icon: 'AMM', desc: 'Rifle rounds. Punches through ARC plating.' },
  ammo_shell:   { name: 'Shotgun Shells',   type: 'ammo', rarity: 1, stack: 30, icon: 'SHL', desc: 'Buckshot shells. Devastating up close.' },

  // Weapons
  pistol:       { name: 'M9 Scrapper',      type: 'weapon', rarity: 0, stack: 1, icon: 'PST', desc: 'Reliable sidearm. Cheap to make, slow to kill.' },
  smg:          { name: 'KZ Stitcher',      type: 'weapon', rarity: 1, stack: 1, icon: 'SMG', desc: 'High rate of fire, shreds Ticks at close range.' },
  shotgun:      { name: 'Bulwark-8',        type: 'weapon', rarity: 2, stack: 1, icon: 'SHG', desc: 'Eight-gauge salvage shotgun. Ends arguments instantly.' },
  rifle:        { name: 'Ferro DMR',        type: 'weapon', rarity: 3, stack: 1, icon: 'DMR', desc: 'Precision marksman rifle. Takes Sentinels apart from range.' },
};

export const WEAPONS = {
  pistol:  { dmg: 20, rpm: 280, mag: 12, ammo: 'ammo_light',  spread: 0.014, auto: false, range: 90,  reload: 1.4, pellets: 1, shake: 0.25 },
  smg:     { dmg: 13, rpm: 760, mag: 32, ammo: 'ammo_light',  spread: 0.032, auto: true,  range: 65,  reload: 1.9, pellets: 1, shake: 0.18 },
  shotgun: { dmg: 9,  rpm: 78,  mag: 6,  ammo: 'ammo_shell',  spread: 0.075, auto: false, range: 32,  reload: 2.6, pellets: 8, shake: 0.7  },
  rifle:   { dmg: 34, rpm: 360, mag: 20, ammo: 'ammo_medium', spread: 0.006, auto: true,  range: 140, reload: 2.2, pellets: 1, shake: 0.4  },
};

export const RECIPES = [
  { id: 'r_bandage', out: { id: 'bandage', qty: 2 },      cost: { cloth: 2 },                                         cat: 'Medical' },
  { id: 'r_medkit',  out: { id: 'medkit', qty: 1 },       cost: { cloth: 3, chemicals: 2 },                           cat: 'Medical' },
  { id: 'r_frag',    out: { id: 'frag_grenade', qty: 2 }, cost: { scrap: 2, chemicals: 1 },                           cat: 'Explosives' },
  { id: 'r_alight',  out: { id: 'ammo_light', qty: 30 },  cost: { scrap: 1 },                                         cat: 'Ammo' },
  { id: 'r_amed',    out: { id: 'ammo_medium', qty: 30 }, cost: { scrap: 2 },                                         cat: 'Ammo' },
  { id: 'r_shell',   out: { id: 'ammo_shell', qty: 12 },  cost: { scrap: 2, chemicals: 1 },                           cat: 'Ammo' },
  { id: 'r_pistol',  out: { id: 'pistol', qty: 1 },       cost: { scrap: 4 },                                         cat: 'Weapons' },
  { id: 'r_smg',     out: { id: 'smg', qty: 1 },          cost: { scrap: 6, weapon_parts: 1, electronics: 1 },        cat: 'Weapons' },
  { id: 'r_shotgun', out: { id: 'shotgun', qty: 1 },      cost: { scrap: 8, weapon_parts: 2, arc_alloy: 1 },          cat: 'Weapons' },
  { id: 'r_rifle',   out: { id: 'rifle', qty: 1 },        cost: { scrap: 10, weapon_parts: 2, arc_alloy: 2, optics: 1 }, cat: 'Weapons' },
  { id: 'r_pack',    unlock: 'fieldpack', name: 'Field Pack (+6 backpack slots)', cost: { cloth: 8, scrap: 5, arc_alloy: 2 }, cat: 'Gear' },
];

export const ENEMY_TYPES = {
  tick: {
    name: 'ARC Tick', hp: 40, speed: 5.4, dmg: 14, attackRange: 1.9, attackCooldown: 1.1,
    sight: 30, hearing: 45, score: 1, drops: 'drop_tick', radius: 0.5, eyeHeight: 0.5,
  },
  wasp: {
    name: 'ARC Wasp', hp: 55, speed: 4.6, dmg: 10, projSpeed: 24, attackCooldown: 1.7,
    sight: 42, hearing: 55, prefRange: 14, score: 2, drops: 'drop_wasp', radius: 0.6, eyeHeight: 3.0,
  },
  sentinel: {
    name: 'ARC Sentinel', hp: 240, speed: 2.1, dmg: 12, projSpeed: 30, attackCooldown: 2.6,
    burst: 3, sight: 48, hearing: 70, prefRange: 22, score: 5, drops: 'drop_sentinel', radius: 1.0, eyeHeight: 2.6,
  },
};

// Loot tables: weighted entries. qty is [min, max] inclusive.
export const LOOT_TABLES = {
  crate: {
    rolls: [2, 3],
    entries: [
      { id: 'scrap', w: 38, qty: [1, 3] },
      { id: 'cloth', w: 16, qty: [1, 2] },
      { id: 'ammo_light', w: 15, qty: [12, 30] },
      { id: 'ammo_medium', w: 9, qty: [10, 20] },
      { id: 'chemicals', w: 9, qty: [1, 2] },
      { id: 'electronics', w: 8, qty: [1, 2] },
      { id: 'weapon_parts', w: 3, qty: [1, 1] },
      { id: 'power_cell', w: 2, qty: [1, 1] },
    ],
  },
  locker: {
    rolls: [2, 3],
    entries: [
      { id: 'cloth', w: 28, qty: [1, 3] },
      { id: 'bandage', w: 22, qty: [1, 2] },
      { id: 'chemicals', w: 15, qty: [1, 2] },
      { id: 'scrap', w: 14, qty: [1, 2] },
      { id: 'ammo_light', w: 12, qty: [10, 24] },
      { id: 'medkit', w: 7, qty: [1, 1] },
      { id: 'electronics', w: 2, qty: [1, 1] },
    ],
  },
  military: {
    rolls: [2, 4],
    entries: [
      { id: 'weapon_parts', w: 22, qty: [1, 2] },
      { id: 'ammo_medium', w: 18, qty: [15, 30] },
      { id: 'ammo_shell', w: 13, qty: [6, 14] },
      { id: 'frag_grenade', w: 13, qty: [1, 2] },
      { id: 'arc_alloy', w: 10, qty: [1, 2] },
      { id: 'optics', w: 5, qty: [1, 1] },
      { id: 'pistol', w: 7, qty: [1, 1] },
      { id: 'smg', w: 6, qty: [1, 1] },
      { id: 'shotgun', w: 4, qty: [1, 1] },
      { id: 'rifle', w: 2, qty: [1, 1] },
    ],
  },
  ground: {
    rolls: [1, 1],
    entries: [
      { id: 'scrap', w: 42, qty: [1, 2] },
      { id: 'cloth', w: 20, qty: [1, 2] },
      { id: 'ammo_light', w: 14, qty: [8, 18] },
      { id: 'chemicals', w: 10, qty: [1, 1] },
      { id: 'electronics', w: 8, qty: [1, 1] },
      { id: 'bandage', w: 6, qty: [1, 1] },
    ],
  },
  drop_tick: {
    rolls: [1, 2],
    entries: [
      { id: 'scrap', w: 60, qty: [1, 2] },
      { id: 'arc_alloy', w: 22, qty: [1, 1] },
      { id: 'power_cell', w: 12, qty: [1, 1] },
      { id: 'electronics', w: 6, qty: [1, 1] },
    ],
  },
  drop_wasp: {
    rolls: [1, 2],
    entries: [
      { id: 'scrap', w: 38, qty: [1, 2] },
      { id: 'arc_alloy', w: 28, qty: [1, 1] },
      { id: 'power_cell', w: 20, qty: [1, 1] },
      { id: 'electronics', w: 10, qty: [1, 2] },
      { id: 'optics', w: 4, qty: [1, 1] },
    ],
  },
  drop_sentinel: {
    rolls: [3, 4],
    entries: [
      { id: 'arc_alloy', w: 30, qty: [1, 2] },
      { id: 'power_cell', w: 24, qty: [1, 2] },
      { id: 'weapon_parts', w: 18, qty: [1, 1] },
      { id: 'optics', w: 14, qty: [1, 1] },
      { id: 'scrap', w: 14, qty: [2, 3] },
    ],
  },
};

export const CONTAINER_TYPES = {
  crate:    { name: 'Supply Crate',   table: 'crate' },
  locker:   { name: 'Locker',         table: 'locker' },
  military: { name: 'Military Chest', table: 'military' },
};

export const PLAYER = {
  maxHp: 100, walkSpeed: 5.2, sprintSpeed: 8.2, jumpVel: 6.5, gravity: 19,
  radius: 0.45, height: 1.7,
};

export const RAID = {
  duration: 9 * 60,      // seconds before the ARC swarm escalates
  extractTime: 6,        // seconds standing in the beacon to extract
  mapHalf: 115,          // playable half-extent of the map
  baseCapacity: 12,
  packCapacity: 18,
};

// Roll a loot table into an {itemId: qty} object.
export function rollLoot(tableName, rng) {
  const table = LOOT_TABLES[tableName];
  const result = {};
  const totalW = table.entries.reduce((s, e) => s + e.w, 0);
  const rolls = table.rolls[0] + Math.floor(rng() * (table.rolls[1] - table.rolls[0] + 1));
  for (let i = 0; i < rolls; i++) {
    let r = rng() * totalW;
    for (const e of table.entries) {
      r -= e.w;
      if (r <= 0) {
        const qty = e.qty[0] + Math.floor(rng() * (e.qty[1] - e.qty[0] + 1));
        result[e.id] = (result[e.id] || 0) + qty;
        break;
      }
    }
  }
  return result;
}
