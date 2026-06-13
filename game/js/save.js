// Persistent profile stored in localStorage.

const KEY = 'scrapfall-save-v1';

export function defaultSave() {
  return {
    v: 1,
    stash: { scrap: 4, cloth: 2 },
    backpack: { ammo_light: 48, bandage: 2 }, // first deploy works out of the box
    weapon: 'pistol',
    unlocks: {},
    stats: { raids: 0, extracts: 0, deaths: 0, kills: 0 },
    seenIntro: false,
  };
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const s = JSON.parse(raw);
    if (!s || s.v !== 1) return defaultSave();
    // Backfill any fields added after the save was created.
    const d = defaultSave();
    for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
    return s;
  } catch {
    return defaultSave();
  }
}

export function persist(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Storage unavailable (private mode etc.) — game still works, just no persistence.
  }
}

export function resetSave() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  return defaultSave();
}

export function hasSave() {
  try { return localStorage.getItem(KEY) !== null; } catch { return false; }
}
