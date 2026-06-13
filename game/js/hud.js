// In-raid HUD and panels. Pure DOM manipulation; raid.js drives it.

import { ITEMS, RARITY, PLAYER } from './data.js';
import { countItem, sortedEntries, slotsUsed } from './inventory.js';
import { formatTime, compassDir } from './utils.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.el = {
      hud: $('hud'),
      hpFill: $('hp-fill'), hpText: $('hp-text'),
      ammoMag: $('ammo-mag'), ammoReserve: $('ammo-reserve'), weaponName: $('weapon-name'),
      nadeCount: $('nade-count'), bandCount: $('band-count'),
      raidTimer: $('raid-timer'), extractInfo: $('extract-info'),
      msgLog: $('msg-log'), prompt: $('prompt'),
      crosshair: $('crosshair'), hitmarker: $('hitmarker'), vignette: $('vignette'),
      castbar: $('castbar'), castFill: $('castbar-fill'), castLabel: $('castbar-label'),
      lootPanel: $('loot-panel'), lootTitle: $('loot-title'), lootList: $('loot-list'),
      invPanel: $('inv-panel'), invList: $('inv-list'), invCap: $('inv-cap-label'), invWeapon: $('inv-weapon'),
      pause: $('pause-overlay'),
      summary: $('summary-overlay'), sumTitle: $('sum-title'), sumSub: $('sum-sub'), sumList: $('sum-list'),
    };
    this.activePanel = null;   // 'loot' | 'inv' | null
    this.lootCallbacks = null;
    this.currentContainer = null;
    this.invCallbacks = null;
    this.hitT = 0;
    this.dmgT = 0;

    $('btn-take-all').addEventListener('click', () => this.lootCallbacks?.onTakeAll());
    $('btn-loot-close').addEventListener('click', () => this.closePanels());
    $('btn-inv-close').addEventListener('click', () => this.closePanels());
  }

  show() { this.el.hud.classList.remove('hidden'); }
  hide() {
    this.el.hud.classList.add('hidden');
    this.closePanels();
    this.el.pause.classList.add('hidden');
    this.el.summary.classList.add('hidden');
    this.el.msgLog.innerHTML = '';
  }

  // ---- Core readouts --------------------------------------------------------

  update(dt, player, raid) {
    this.el.hpFill.style.width = `${(player.hp / PLAYER.maxHp) * 100}%`;
    this.el.hpFill.classList.toggle('low', player.hp <= 30);
    this.el.hpText.textContent = `${Math.ceil(player.hp)}`;

    const w = player.weapon;
    if (w) {
      this.el.weaponName.textContent = ITEMS[w.id].name;
      this.el.ammoMag.textContent = w.reloading ? '--' : w.mag;
      this.el.ammoReserve.textContent = countItem(raid.backpack, w.def.ammo);
    } else {
      this.el.weaponName.textContent = 'UNARMED';
      this.el.ammoMag.textContent = '-';
      this.el.ammoReserve.textContent = '-';
    }
    this.el.nadeCount.textContent = countItem(raid.backpack, 'frag_grenade');
    this.el.bandCount.textContent = countItem(raid.backpack, 'bandage');

    this.el.raidTimer.textContent = raid.timeLeft > 0 ? formatTime(raid.timeLeft) : 'SWARM';
    this.el.raidTimer.classList.toggle('warn', raid.timeLeft <= 60);

    // Nearest extraction beacon.
    let nearest = null, nd = Infinity;
    for (const ex of raid.world.extractions) {
      const d = ex.pos.distanceTo(player.pos);
      if (d < nd) { nd = d; nearest = ex; }
    }
    if (nearest) {
      const dir = compassDir(nearest.pos.x - player.pos.x, nearest.pos.z - player.pos.z);
      this.el.extractInfo.textContent = nd < nearest.radius
        ? 'IN EXTRACTION ZONE'
        : `Extract: ${Math.round(nd)}m ${dir}`;
    }

    // Crosshair spread + cast bar + flashes.
    const spread = 6 + player.bloom * 26 + (player.aiming ? -2 : 6);
    this.el.crosshair.style.setProperty('--spread', `${Math.max(3, spread)}px`);

    if (player.cast) {
      this.el.castbar.classList.remove('hidden');
      this.el.castFill.style.width = `${(player.cast.t / player.cast.total) * 100}%`;
      this.el.castLabel.textContent = `Using ${ITEMS[player.cast.item].name}…`;
    } else if (raid.extractProgress > 0) {
      this.el.castbar.classList.remove('hidden');
      this.el.castFill.style.width = `${(raid.extractProgress / raid.extractTime) * 100}%`;
      this.el.castLabel.textContent = 'EXTRACTING — hold position';
    } else {
      this.el.castbar.classList.add('hidden');
    }

    this.hitT = Math.max(0, this.hitT - dt);
    this.el.hitmarker.style.opacity = this.hitT > 0 ? '1' : '0';
    this.dmgT = Math.max(0, this.dmgT - dt);
    this.el.vignette.style.opacity = String(Math.min(0.85, this.dmgT * 1.6 + (player.hp <= 25 ? 0.35 : 0)));
  }

  hitmarker() { this.hitT = 0.12; }
  damageFlash() { this.dmgT = 0.5; }

  prompt(text) {
    this.el.prompt.textContent = text || '';
    this.el.prompt.classList.toggle('hidden', !text);
  }

  message(text, cls = '') {
    const div = document.createElement('div');
    div.className = `msg ${cls}`;
    div.innerHTML = text;
    this.el.msgLog.appendChild(div);
    while (this.el.msgLog.children.length > 6) this.el.msgLog.firstChild.remove();
    setTimeout(() => { div.classList.add('fade'); }, 3500);
    setTimeout(() => { div.remove(); }, 4400);
  }

  // ---- Loot panel -------------------------------------------------------------

  openLoot(title, callbacks) {
    this.activePanel = 'loot';
    this.lootCallbacks = callbacks;
    this.el.lootTitle.textContent = title;
    this.el.lootPanel.classList.remove('hidden');
    this.refreshLoot(callbacks.getItems());
  }

  refreshLoot(items) {
    const list = this.el.lootList;
    list.innerHTML = '';
    const entries = sortedEntries(items);
    if (entries.length === 0) {
      list.innerHTML = '<div class="empty">Empty.</div>';
      return;
    }
    for (const [id, qty] of entries) {
      const item = ITEMS[id];
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <span class="item-icon" style="border-color:${RARITY[item.rarity].color}">${item.icon}</span>
        <span class="item-name" style="color:${RARITY[item.rarity].color}">${item.name}</span>
        <span class="item-qty">×${qty}</span>`;
      const btn = document.createElement('button');
      btn.textContent = 'Take';
      btn.addEventListener('click', () => this.lootCallbacks?.onTake(id));
      row.appendChild(btn);
      list.appendChild(row);
    }
  }

  // ---- In-raid inventory ---------------------------------------------------------

  openInventory(callbacks) {
    this.activePanel = 'inv';
    this.invCallbacks = callbacks;
    this.el.invPanel.classList.remove('hidden');
    this.refreshInventory();
  }

  refreshInventory() {
    if (!this.invCallbacks) return;
    const { backpack, capacity, weapon } = this.invCallbacks.getState();
    this.el.invCap.textContent = `${slotsUsed(backpack)} / ${capacity} slots`;
    this.el.invWeapon.textContent = weapon ? `Equipped: ${ITEMS[weapon.id].name} (${weapon.mag} loaded)` : 'No weapon equipped';
    const list = this.el.invList;
    list.innerHTML = '';
    const entries = sortedEntries(backpack);
    if (entries.length === 0) {
      list.innerHTML = '<div class="empty">Backpack is empty.</div>';
      return;
    }
    for (const [id, qty] of entries) {
      const item = ITEMS[id];
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <span class="item-icon" style="border-color:${RARITY[item.rarity].color}">${item.icon}</span>
        <span class="item-name" style="color:${RARITY[item.rarity].color}">${item.name}</span>
        <span class="item-qty">×${qty}</span>`;
      if (item.type === 'heal') {
        const use = document.createElement('button');
        use.textContent = 'Use';
        use.addEventListener('click', () => this.invCallbacks?.onUse(id));
        row.appendChild(use);
      }
      if (item.type === 'weapon') {
        const eq = document.createElement('button');
        eq.textContent = 'Equip';
        eq.addEventListener('click', () => this.invCallbacks?.onEquip(id));
        row.appendChild(eq);
      }
      const drop = document.createElement('button');
      drop.textContent = 'Drop';
      drop.className = 'danger';
      drop.addEventListener('click', () => this.invCallbacks?.onDrop(id));
      row.appendChild(drop);
      list.appendChild(row);
    }
  }

  closePanels() {
    this.activePanel = null;
    this.lootCallbacks = null;
    this.invCallbacks = null;
    this.el.lootPanel.classList.add('hidden');
    this.el.invPanel.classList.add('hidden');
  }

  // ---- Overlays ---------------------------------------------------------------

  showPause(show) {
    this.el.pause.classList.toggle('hidden', !show);
  }

  showSummary({ title, subtitle, items, success }) {
    this.el.summary.classList.remove('hidden');
    this.el.sumTitle.textContent = title;
    this.el.sumTitle.className = success ? 'success' : 'failure';
    this.el.sumSub.innerHTML = subtitle;
    const list = this.el.sumList;
    list.innerHTML = '';
    const entries = sortedEntries(items || {});
    if (entries.length === 0) {
      list.innerHTML = '<div class="empty">Nothing.</div>';
    }
    for (const [id, qty] of entries) {
      const item = ITEMS[id];
      const row = document.createElement('div');
      row.className = 'item-row';
      row.innerHTML = `
        <span class="item-icon" style="border-color:${RARITY[item.rarity].color}">${item.icon}</span>
        <span class="item-name" style="color:${RARITY[item.rarity].color}">${item.name}</span>
        <span class="item-qty">×${qty}</span>`;
      list.appendChild(row);
    }
  }

  hideSummary() {
    this.el.summary.classList.add('hidden');
  }
}
