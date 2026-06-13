// Base screen: stash <-> backpack transfers, weapon loadout, crafting bench.

import { ITEMS, RECIPES, RARITY, WEAPONS } from './data.js';
import { addItem, removeItem, countItem, slotsUsed, capacityFor, sortedEntries } from './inventory.js';
import { persist } from './save.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);

let currentSave = null;

export function renderBase(save) {
  currentSave = save;

  // Insurance: never leave the player with no possible weapon.
  if (!save.weapon && !hasAnyWeapon(save.stash) && !hasAnyWeapon(save.backpack)) {
    save.stash.pistol = (save.stash.pistol || 0) + 1;
    save.stash.ammo_light = (save.stash.ammo_light || 0) + 36;
    note('Field insurance delivered a spare M9 Scrapper and ammo to your stash.');
    persist(save);
  }

  const s = save.stats;
  $('base-stats').innerHTML =
    `Raids <b>${s.raids}</b> &nbsp; Extractions <b>${s.extracts}</b> &nbsp; ` +
    `Deaths <b>${s.deaths}</b> &nbsp; ARC kills <b>${s.kills}</b>`;

  renderWeaponSlot(save);
  renderList($('stash-list'), save.stash, 'stash', save);
  renderList($('pack-list'), save.backpack, 'pack', save);
  $('pack-cap').textContent = `${slotsUsed(save.backpack)} / ${capacityFor(save)} slots`;
  renderCrafting(save);
}

function hasAnyWeapon(inv) {
  return Object.keys(inv).some((id) => ITEMS[id]?.type === 'weapon' && inv[id] > 0);
}

function note(text) {
  const el = $('base-note');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(note._t);
  note._t = setTimeout(() => el.classList.add('hidden'), 4000);
}

function renderWeaponSlot(save) {
  const slot = $('weapon-slot');
  slot.innerHTML = '';
  if (save.weapon) {
    const item = ITEMS[save.weapon];
    const def = WEAPONS[save.weapon];
    const div = document.createElement('div');
    div.className = 'weapon-card';
    div.innerHTML = `
      <div class="weapon-card-name" style="color:${RARITY[item.rarity].color}">${item.name}</div>
      <div class="weapon-card-stats">DMG ${def.dmg}${def.pellets > 1 ? `×${def.pellets}` : ''} · RPM ${def.rpm} · MAG ${def.mag} · ${ITEMS[def.ammo].name}</div>`;
    const btn = document.createElement('button');
    btn.textContent = 'Unequip';
    btn.addEventListener('click', () => {
      save.stash[save.weapon] = (save.stash[save.weapon] || 0) + 1;
      save.weapon = null;
      sfx.click();
      persist(save);
      renderBase(save);
    });
    div.appendChild(btn);
    slot.appendChild(div);
  } else {
    slot.innerHTML = '<div class="empty">No weapon equipped — equip one from your stash or backpack.</div>';
  }
}

function renderList(listEl, inv, which, save) {
  listEl.innerHTML = '';
  const entries = sortedEntries(inv);
  if (entries.length === 0) {
    listEl.innerHTML = `<div class="empty">${which === 'stash' ? 'Stash is empty. Go topside and bring something back.' : 'Backpack is empty.'}</div>`;
    return;
  }
  for (const [id, qty] of entries) {
    const item = ITEMS[id];
    const row = document.createElement('div');
    row.className = 'item-row';
    row.title = item.desc;
    row.innerHTML = `
      <span class="item-icon" style="border-color:${RARITY[item.rarity].color}">${item.icon}</span>
      <span class="item-name" style="color:${RARITY[item.rarity].color}">${item.name}</span>
      <span class="item-qty">×${qty}</span>`;

    if (item.type === 'weapon') {
      const eq = document.createElement('button');
      eq.textContent = 'Equip';
      eq.addEventListener('click', () => {
        removeItem(inv, id, 1);
        if (save.weapon) save.stash[save.weapon] = (save.stash[save.weapon] || 0) + 1;
        save.weapon = id;
        sfx.click();
        persist(save);
        renderBase(save);
      });
      row.appendChild(eq);
    }

    const one = document.createElement('button');
    const all = document.createElement('button');
    if (which === 'stash') {
      one.textContent = '→1';
      all.textContent = '→All';
      one.title = 'Move 1 to backpack';
      all.title = 'Move all to backpack';
      const move = (n) => {
        const moved = addItem(save.backpack, id, Math.min(n, inv[id] || 0), capacityFor(save));
        if (moved > 0) removeItem(save.stash, id, moved);
        else note('Backpack is full.');
        sfx.click();
        persist(save);
        renderBase(save);
      };
      one.addEventListener('click', () => move(1));
      all.addEventListener('click', () => move(qty));
    } else {
      one.textContent = '←1';
      all.textContent = '←All';
      one.title = 'Move 1 to stash';
      all.title = 'Move all to stash';
      const move = (n) => {
        const moved = removeItem(save.backpack, id, n);
        save.stash[id] = (save.stash[id] || 0) + moved;
        sfx.click();
        persist(save);
        renderBase(save);
      };
      one.addEventListener('click', () => move(1));
      all.addEventListener('click', () => move(qty));
    }
    row.appendChild(one);
    row.appendChild(all);
    listEl.appendChild(row);
  }
}

function renderCrafting(save) {
  const list = $('craft-list');
  list.innerHTML = '';
  let lastCat = null;
  for (const r of RECIPES) {
    if (r.unlock && save.unlocks[r.unlock]) continue; // already built

    if (r.cat !== lastCat) {
      lastCat = r.cat;
      const h = document.createElement('div');
      h.className = 'craft-cat';
      h.textContent = r.cat;
      list.appendChild(h);
    }

    const affordable = Object.entries(r.cost).every(([id, n]) => countItem(save.stash, id) >= n);
    const row = document.createElement('div');
    row.className = 'craft-row';

    let title, rarityColor;
    if (r.unlock) {
      title = r.name;
      rarityColor = RARITY[2].color;
    } else {
      const item = ITEMS[r.out.id];
      title = r.out.qty > 1 ? `${item.name} ×${r.out.qty}` : item.name;
      rarityColor = RARITY[item.rarity].color;
      row.title = item.desc;
    }

    const costHtml = Object.entries(r.cost)
      .map(([id, n]) => {
        const have = countItem(save.stash, id);
        const ok = have >= n;
        return `<span class="${ok ? 'cost-ok' : 'cost-missing'}">${ITEMS[id].name} ${have}/${n}</span>`;
      })
      .join(' · ');

    row.innerHTML = `
      <div class="craft-info">
        <div class="craft-name" style="color:${rarityColor}">${title}</div>
        <div class="craft-cost">${costHtml}</div>
      </div>`;

    const btn = document.createElement('button');
    btn.textContent = 'Craft';
    btn.disabled = !affordable;
    btn.addEventListener('click', () => {
      if (!Object.entries(r.cost).every(([id, n]) => countItem(save.stash, id) >= n)) return;
      for (const [id, n] of Object.entries(r.cost)) removeItem(save.stash, id, n);
      if (r.unlock) {
        save.unlocks[r.unlock] = true;
        note(`Built: ${r.name}`);
      } else {
        save.stash[r.out.id] = (save.stash[r.out.id] || 0) + r.out.qty;
        note(`Crafted ${r.out.qty > 1 ? `${r.out.qty}× ` : ''}${ITEMS[r.out.id].name}`);
      }
      sfx.craft();
      persist(save);
      renderBase(save);
    });
    row.appendChild(btn);
    list.appendChild(row);
  }
}
