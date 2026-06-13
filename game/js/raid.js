// One topside deployment: owns the world, player, enemies, loot, grenades,
// extraction logic and the end-of-raid flow (extract / death / abandon).

import * as THREE from 'three';
import { RAID, ITEMS } from './data.js';
import { makeRng, randRange } from './utils.js';
import { buildWorld } from './world.js';
import { Player } from './player.js';
import { EnemyManager } from './enemies.js';
import { LootSystem } from './loot.js';
import { Effects } from './effects.js';
import { input } from './input.js';
import { addItem, removeItem, countItem, capacityFor } from './inventory.js';
import { sfx } from './audio.js';

const _v = new THREE.Vector3();

export class Raid {
  constructor(scene, camera, canvas, hud, save, onEnd) {
    this.scene = scene;
    this.camera = camera;
    this.canvas = canvas;
    this.hud = hud;
    this.save = save;
    this.onEnd = onEnd;

    this.rng = makeRng((Math.random() * 2 ** 31) | 0);
    this.backpack = { ...save.backpack };       // working copy for this raid
    this.capacity = capacityFor(save);
    this.startSnapshot = { ...this.backpack };

    this.world = buildWorld(this.scene, this.rng);
    this.effects = new Effects(this.scene, this.camera);
    this.loot = new LootSystem(this.scene, this.rng);
    this.loot.initFromWorld(this.world);
    this.enemies = new EnemyManager(this.scene, this.rng);
    this.enemies.spawnFromWorld(this.world);

    this.player = new Player(this.scene, this.camera);
    this.player.reset(this.world.playerSpawn, save.weapon, this.backpack);

    this.grenades = [];        // {mesh, vel, fuse}
    this.kills = 0;
    this.time = 0;
    this.timeLeft = RAID.duration;
    this.swarmAnnounced = false;
    this.swarmTimer = 0;
    this.extractTime = RAID.extractTime;
    this.extractProgress = 0;
    this.extractTickAcc = 0;
    this.paused = false;
    this.ending = false;
    this.deathTimer = -1;

    this.nadeGeo = new THREE.SphereGeometry(0.11, 8, 8);
    this.nadeMat = new THREE.MeshStandardMaterial({ color: 0x37412e, roughness: 0.5, metalness: 0.4 });

    // Context shared with enemies (and passed into damage callbacks).
    this.enemyCtx = {
      playerPos: this.player.pos,
      playerAlive: true,
      colliders: this.world.colliders,
      colliderMeshes: this.world.colliderMeshes,
      bounds: this.world.bounds,
      effects: this.effects,
      loot: this.loot,
      damagePlayer: (amount, fromPos) => this.damagePlayer(amount, fromPos),
      onKill: (enemy) => {
        this.kills++;
        this.hud.message(`${enemy.def.name} destroyed`, 'kill');
      },
      onMessage: (text) => this.hud.message(text, 'warn'),
      fireProjectile: null, // assigned by EnemyManager.update
    };

    this.playerCtx = {
      canAct: true,
      colliders: this.world.colliders,
      colliderMeshes: this.world.colliderMeshes,
      bounds: this.world.bounds,
      effects: this.effects,
      backpack: this.backpack,
      enemyTargets: () => this.enemies.raycastTargets(),
      enemyCtx: this.enemyCtx,
      onShot: (pos) => this.enemies.alertAt(pos, 48),
      onHitEnemy: () => this.hud.hitmarker(),
      sensitivity: 1,
    };

    this.hud.show();
    this.hud.message('Locate loot, then reach an extraction beacon.', 'info');
    if (!save.weapon) {
      this.hud.message('You deployed without a weapon — move quietly!', 'warn');
    } else if (this.player.weapon.mag === 0 && countItem(this.backpack, this.player.weapon.def.ammo) === 0) {
      this.hud.message('No ammo for your weapon! Pack ammo next time.', 'warn');
    }
  }

  // ---- Damage & death ---------------------------------------------------------

  damagePlayer(amount, fromPos) {
    if (!this.player.alive || this.ending) return;
    this.player.damage(amount);
    this.hud.damageFlash();
    this.effects.shake(0.45);
    if (!this.player.alive) {
      this.enemyCtx.playerAlive = false;
      sfx.death();
      this.deathTimer = 1.4;
      input.releaseLock();
    }
  }

  // ---- Grenades -----------------------------------------------------------------

  throwGrenade() {
    if (removeItem(this.backpack, 'frag_grenade', 1) <= 0) {
      this.hud.message('No grenades', 'warn');
      return;
    }
    sfx.throwNade();
    this.hud.refreshInventory?.();
    const mesh = new THREE.Mesh(this.nadeGeo, this.nadeMat);
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    mesh.position.copy(this.player.headPos).addScaledVector(dir, 0.6);
    this.scene.add(mesh);
    const vel = dir.multiplyScalar(15);
    vel.y += 4.5;
    this.grenades.push({ mesh, vel, fuse: 2.0 });
  }

  updateGrenades(dt) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vel.y -= 16 * dt;
      g.mesh.position.addScaledVector(g.vel, dt);

      // Ground bounce.
      if (g.mesh.position.y < 0.11) {
        g.mesh.position.y = 0.11;
        if (Math.abs(g.vel.y) > 1) {
          g.vel.y = -g.vel.y * 0.45;
          g.vel.x *= 0.7;
          g.vel.z *= 0.7;
        } else {
          g.vel.set(g.vel.x * 0.9, 0, g.vel.z * 0.9);
        }
      }
      // Wall bounce (cheap AABB test).
      if (g.mesh.position.y < 3.4) {
        for (const b of this.world.colliders) {
          const p = g.mesh.position;
          if (p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ) {
            // Push out along the shallowest axis and reflect.
            const dxl = p.x - b.minX, dxr = b.maxX - p.x;
            const dzl = p.z - b.minZ, dzr = b.maxZ - p.z;
            const m = Math.min(dxl, dxr, dzl, dzr);
            if (m === dxl) { p.x = b.minX - 0.05; g.vel.x = -Math.abs(g.vel.x) * 0.5; }
            else if (m === dxr) { p.x = b.maxX + 0.05; g.vel.x = Math.abs(g.vel.x) * 0.5; }
            else if (m === dzl) { p.z = b.minZ - 0.05; g.vel.z = -Math.abs(g.vel.z) * 0.5; }
            else { p.z = b.maxZ + 0.05; g.vel.z = Math.abs(g.vel.z) * 0.5; }
            break;
          }
        }
      }

      if (g.fuse <= 0) {
        this.explode(g.mesh.position.clone());
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
      }
    }
  }

  explode(pos) {
    sfx.explosion();
    this.effects.explosion(pos);
    this.enemies.alertAt(pos, 70);
    const radius = 6.5;
    for (const e of this.enemies.enemies) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(pos);
      if (d < radius) {
        const dmg = 115 * (1 - (d / radius) * 0.65);
        e.takeDamage(dmg, this.enemyCtx, _v.copy(e.pos).setY(e.pos.y + 0.8).clone());
      }
    }
    const pd = this.player.pos.distanceTo(pos);
    if (pd < radius && this.player.alive) {
      this.damagePlayer(80 * (1 - (pd / radius) * 0.65), pos);
    }
  }

  // ---- Interaction ---------------------------------------------------------------

  handleInteract() {
    const near = this.loot.nearestInteractable(this.player.pos);
    this.hud.prompt(near && this.hud.activePanel === null ? `[E] ${near.label}` : null);
    if (!near || !input.justPressed('KeyE') || this.hud.activePanel !== null) return;

    if (near.kind === 'pickup') {
      const p = near.obj;
      let tookAny = false;
      let full = false;
      for (const [id, qty] of Object.entries({ ...p.items })) {
        const added = addItem(this.backpack, id, qty, this.capacity);
        if (added > 0) {
          tookAny = true;
          this.hud.message(`+${added} ${ITEMS[id].name}`, 'loot');
          p.items[id] -= added;
          if (p.items[id] <= 0) delete p.items[id];
        }
        if (added < qty) full = true;
      }
      if (tookAny) sfx.pickup();
      if (full) this.hud.message('Backpack full!', 'warn');
      if (Object.keys(p.items).length === 0) this.loot.removePickup(p);
    } else {
      const c = near.obj;
      sfx.openContainer();
      this.loot.openContainer(c);
      input.releaseLock();
      this.hud.openLoot(this.containerTitle(c), {
        getItems: () => c.loot,
        onTake: (id) => {
          const avail = c.loot[id] || 0;
          const added = addItem(this.backpack, id, avail, this.capacity);
          if (added > 0) {
            this.loot.takeFromContainer(c, id, added);
            sfx.pickup();
            this.hud.message(`+${added} ${ITEMS[id].name}`, 'loot');
          }
          if (added < avail) this.hud.message('Backpack full!', 'warn');
          this.hud.refreshLoot(c.loot);
        },
        onTakeAll: () => {
          let full = false;
          for (const [id, qty] of Object.entries({ ...c.loot })) {
            const added = addItem(this.backpack, id, qty, this.capacity);
            if (added > 0) {
              this.loot.takeFromContainer(c, id, added);
              this.hud.message(`+${added} ${ITEMS[id].name}`, 'loot');
            }
            if (added < qty) full = true;
          }
          sfx.pickup();
          if (full) this.hud.message('Backpack full!', 'warn');
          this.hud.refreshLoot(c.loot);
        },
      });
    }
  }

  containerTitle(c) {
    const names = { crate: 'Supply Crate', locker: 'Locker', military: 'Military Chest' };
    return names[c.type] || 'Container';
  }

  // ---- In-raid inventory -------------------------------------------------------

  openInventory() {
    input.releaseLock();
    this.hud.openInventory({
      getState: () => ({ backpack: this.backpack, capacity: this.capacity, weapon: this.player.weapon }),
      onUse: (id) => {
        this.hud.closePanels();
        this.relock();
        this.player.startCast(id, this.backpack);
      },
      onEquip: (id) => this.equipFromBackpack(id),
      onDrop: (id) => {
        if (removeItem(this.backpack, id, 1) > 0) {
          this.loot.addPickup(this.player.pos.clone().addScaledVector(_v.set(Math.random() - 0.5, 0, Math.random() - 0.5), 2), { [id]: 1 }, 'ground');
          this.hud.refreshInventory();
        }
      },
    });
  }

  equipFromBackpack(id) {
    if (ITEMS[id]?.type !== 'weapon') return;
    const old = this.player.weapon;
    removeItem(this.backpack, id, 1);
    if (old) {
      // Unload the old mag back into carried ammo, then stow the weapon.
      if (old.mag > 0) addItem(this.backpack, old.def.ammo, old.mag, this.capacity);
      addItem(this.backpack, old.id, 1, this.capacity + 1); // stowing your own gun always fits
    }
    this.player.setWeapon(id, this.backpack);
    this.player.gun.visible = true;
    this.save.weapon = id; // remember as equipped
    this.hud.message(`Equipped ${ITEMS[id].name}`, 'info');
    this.hud.refreshInventory();
  }

  relock() {
    if (!this.paused && !this.ending && this.player.alive) {
      input.requestLock(this.canvas);
    }
  }

  // ---- Extraction & swarm ---------------------------------------------------------

  updateExtraction(dt) {
    let inZone = false;
    for (const ex of this.world.extractions) {
      if (this.player.pos.distanceTo(ex.pos) < ex.radius) { inZone = true; break; }
    }
    if (inZone && this.player.alive) {
      const before = this.extractProgress;
      this.extractProgress += dt;
      this.extractTickAcc += dt;
      if (this.extractTickAcc > 1) { this.extractTickAcc = 0; sfx.extractTick(); }
      if (before === 0) this.hud.message('Extraction started — hold position', 'info');
      if (this.extractProgress >= this.extractTime) this.finish('extract');
    } else {
      if (this.extractProgress > 0) this.hud.message('Extraction interrupted', 'warn');
      this.extractProgress = 0;
      this.extractTickAcc = 0;
    }
    // Beacon pulse
    const pulse = 0.18 + Math.sin(this.time * 2.5) * 0.07;
    for (const ex of this.world.extractions) {
      ex.pillar.material.opacity = pulse + (inZone ? 0.12 : 0);
      ex.ring.rotation.z += dt * 0.4;
    }
  }

  updateSwarm(dt) {
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      if (!this.swarmAnnounced) {
        this.swarmAnnounced = true;
        sfx.swarm();
        this.hud.message('THE ARC SWARM HAS ARRIVED — extract now!', 'danger');
      }
      this.swarmTimer -= dt;
      if (this.swarmTimer <= 0) {
        this.swarmTimer = 12;
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = randRange(Math.random, 26, 38);
          const pos = _v.set(
            this.player.pos.x + Math.cos(a) * d, 0, this.player.pos.z + Math.sin(a) * d,
          ).clone();
          const e = this.enemies.spawn('tick', pos);
          e.state = 'alert';
          e.lastKnown = this.player.pos.clone();
        }
      }
    } else if (this.timeLeft <= 60 && !this.warned60) {
      this.warned60 = true;
      this.hud.message('One minute until the ARC swarm arrives', 'warn');
    }
  }

  // ---- Raid end ---------------------------------------------------------------------

  finish(result) {
    if (this.ending) return;
    this.ending = true;
    input.releaseLock();
    this.hud.closePanels();
    this.hud.prompt(null);

    const save = this.save;
    save.stats.raids++;

    if (result === 'extract') {
      sfx.extractDone();
      save.stats.extracts++;
      save.stats.kills += this.kills;
      // Unload the magazine back into the backpack (overflow is lost).
      const w = this.player.weapon;
      if (w && w.mag > 0) addItem(this.backpack, w.def.ammo, w.mag, this.capacity);
      save.backpack = { ...this.backpack };

      // What did this raid actually gain?
      const gained = {};
      for (const [id, qty] of Object.entries(this.backpack)) {
        const delta = qty - (this.startSnapshot[id] || 0);
        if (delta > 0) gained[id] = delta;
      }
      this.hud.showSummary({
        title: 'EXTRACTION SUCCESSFUL',
        subtitle: `Kills: ${this.kills} &nbsp;•&nbsp; Time: ${Math.round(this.time)}s &nbsp;•&nbsp; Loot secured:`,
        items: gained,
        success: true,
      });
    } else {
      // Death or abandon: everything carried is gone.
      save.stats.deaths++;
      save.stats.kills += this.kills;
      const lost = { ...this.backpack };
      if (save.weapon) lost[save.weapon] = (lost[save.weapon] || 0) + 1;
      save.backpack = {};
      save.weapon = null;
      this.hud.showSummary({
        title: result === 'abandon' ? 'MISSING IN ACTION' : 'YOU WERE DISMANTLED',
        subtitle: `Kills: ${this.kills} &nbsp;•&nbsp; Gear lost:`,
        items: lost,
        success: false,
      });
    }

    this.onEnd(result);
  }

  // ---- Per-frame update -----------------------------------------------------------

  update(dt) {
    if (this.paused) return;
    this.time += dt;

    // Death sequence: brief pause on the corpse cam, then the summary.
    if (this.deathTimer > 0) {
      this.deathTimer -= dt;
      this.effects.update(dt);
      this.enemies.update(dt, this.enemyCtx);
      if (this.deathTimer <= 0) this.finish('death');
      return;
    }
    if (this.ending) {
      this.effects.update(dt);
      return;
    }

    const panelOpen = this.hud.activePanel !== null;
    this.playerCtx.canAct = input.locked && !panelOpen;

    // Hotkeys.
    if (input.justPressed('Tab')) {
      if (this.hud.activePanel === 'inv') {
        this.hud.closePanels();
        this.relock();
      } else if (this.hud.activePanel === null) {
        this.openInventory();
      }
    }
    if (input.justPressed('KeyQ') && this.playerCtx.canAct) {
      this.player.startCast('bandage', this.backpack);
    }
    if (input.justPressed('KeyG') && this.playerCtx.canAct && this.player.alive) {
      this.throwGrenade();
    }
    if (panelOpen && input.justPressed('KeyE') && this.hud.activePanel === 'loot') {
      this.hud.closePanels();
      this.relock();
    }

    this.player.update(dt, this.playerCtx);
    this.enemyCtx.playerAlive = this.player.alive;
    this.enemies.update(dt, this.enemyCtx);
    this.loot.update(dt);
    this.effects.update(dt);
    this.updateGrenades(dt);
    if (this.player.alive) {
      this.handleInteract();
      this.updateExtraction(dt);
      this.updateSwarm(dt);
    }
    this.hud.update(dt, this.player, this);
  }

  setPaused(p) {
    this.paused = p;
    this.hud.showPause(p);
    if (!p) this.relock();
  }

  abandon() {
    this.setPaused(false);
    this.finish('abandon');
  }

  dispose() {
    this.world.dispose();
    this.effects.dispose();
    this.loot.dispose();
    this.enemies.dispose();
    this.player.dispose();
    for (const g of this.grenades) this.scene.remove(g.mesh);
    this.grenades = [];
    this.nadeGeo.dispose();
    this.nadeMat.dispose();
    this.scene.fog = null;
  }
}
