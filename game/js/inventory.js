// Inventory helpers. An inventory is a plain {itemId: qty} object.
// Capacity is measured in slots; each item type stacks up to ITEMS[id].stack.

import { ITEMS, RAID } from './data.js';

export function slotsUsed(inv) {
  let n = 0;
  for (const id in inv) {
    const item = ITEMS[id];
    if (!item || inv[id] <= 0) continue;
    n += Math.ceil(inv[id] / (item.stack || 1));
  }
  return n;
}

export function capacityFor(save) {
  return save.unlocks.fieldpack ? RAID.packCapacity : RAID.baseCapacity;
}

// Add up to qty of an item, respecting slot capacity. Returns the amount
// actually added (may be less than qty if the inventory fills up).
export function addItem(inv, id, qty, cap) {
  const item = ITEMS[id];
  if (!item) return 0;
  let added = 0;
  while (added < qty) {
    const cur = inv[id] || 0;
    if (slotsWith(inv, id, cur + 1) > cap) break;
    inv[id] = cur + 1;
    added++;
  }
  return added;
}

function slotsWith(inv, id, qty) {
  const item = ITEMS[id];
  let n = 0;
  for (const k in inv) {
    if (k === id) continue;
    const it = ITEMS[k];
    if (!it || inv[k] <= 0) continue;
    n += Math.ceil(inv[k] / (it.stack || 1));
  }
  n += Math.ceil(qty / (item.stack || 1));
  return n;
}

export function removeItem(inv, id, qty) {
  const cur = inv[id] || 0;
  const removed = Math.min(cur, qty);
  if (removed > 0) {
    inv[id] = cur - removed;
    if (inv[id] <= 0) delete inv[id];
  }
  return removed;
}

export function countItem(inv, id) {
  return inv[id] || 0;
}

// Sorted list of [id, qty] pairs for UI display: weapons first, then by rarity
// (high to low), then alphabetically.
export function sortedEntries(inv) {
  return Object.entries(inv)
    .filter(([id, qty]) => qty > 0 && ITEMS[id])
    .sort(([a], [b]) => {
      const ia = ITEMS[a], ib = ITEMS[b];
      const wa = ia.type === 'weapon' ? 0 : 1;
      const wb = ib.type === 'weapon' ? 0 : 1;
      if (wa !== wb) return wa - wb;
      if (ia.rarity !== ib.rarity) return ib.rarity - ia.rarity;
      return ia.name.localeCompare(ib.name);
    });
}
