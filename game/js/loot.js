// Lootables: containers (open a panel), ground loot and ARC salvage drops
// (direct pickup). Owns their meshes, markers and interaction queries.

import * as THREE from 'three';
import { CONTAINER_TYPES, ITEMS, RARITY, rollLoot } from './data.js';

export class LootSystem {
  constructor(scene, rng) {
    this.scene = scene;
    this.rng = rng;
    this.containers = [];   // {type, pos, mesh, marker, opened, loot|null}
    this.pickups = [];      // {pos, mesh, items, kind: 'ground'|'salvage'}
    this.time = 0;

    this.markerGeo = new THREE.OctahedronGeometry(0.18);
    this.markerMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9 });
    this.groundGeo = new THREE.OctahedronGeometry(0.22);
    this.groundMat = new THREE.MeshStandardMaterial({
      color: 0xc8b06a, emissive: 0x9a7d2e, emissiveIntensity: 0.8, roughness: 0.4,
    });
    this.salvageGeo = new THREE.BoxGeometry(0.45, 0.35, 0.45);
    this.salvageMat = new THREE.MeshStandardMaterial({
      color: 0x3a4a5a, emissive: 0x2277cc, emissiveIntensity: 1.0, roughness: 0.4, metalness: 0.6,
    });
  }

  initFromWorld(world) {
    for (const c of world.containers) {
      const marker = new THREE.Mesh(this.markerGeo, this.markerMat);
      marker.position.copy(c.pos);
      marker.position.y = c.type === 'locker' ? 2.5 : 1.6;
      this.scene.add(marker);
      this.containers.push({ ...c, marker, opened: false, loot: null });
    }
    for (const pos of world.lootSpots) {
      this.addPickup(pos, rollLoot('ground', this.rng), 'ground');
    }
  }

  addPickup(pos, items, kind) {
    if (!items || Object.keys(items).length === 0) return;
    const mesh = new THREE.Mesh(
      kind === 'salvage' ? this.salvageGeo : this.groundGeo,
      kind === 'salvage' ? this.salvageMat : this.groundMat,
    );
    mesh.position.set(pos.x, 0.45, pos.z);
    mesh.castShadow = true;
    this.scene.add(mesh);
    this.pickups.push({ pos: mesh.position, mesh, items, kind });
  }

  spawnSalvage(pos, tableName) {
    this.addPickup(pos, rollLoot(tableName, this.rng), 'salvage');
  }

  // Nearest thing the player can interact with, or null.
  nearestInteractable(playerPos, maxDist = 2.8) {
    let best = null;
    let bestD = maxDist;
    for (const c of this.containers) {
      const d = c.pos.distanceTo(playerPos);
      if (d < bestD) {
        bestD = d;
        const name = CONTAINER_TYPES[c.type].name;
        best = { kind: 'container', obj: c, label: c.opened ? `Search ${name}` : `Open ${name}` };
      }
    }
    for (const p of this.pickups) {
      const d = p.pos.distanceTo(playerPos);
      if (d < bestD) {
        bestD = d;
        best = { kind: 'pickup', obj: p, label: p.kind === 'salvage' ? 'Collect ARC Salvage' : 'Pick up loot' };
      }
    }
    return best;
  }

  // Roll container loot on first open; afterwards return what's left.
  openContainer(c) {
    if (!c.loot) {
      c.loot = rollLoot(CONTAINER_TYPES[c.type].table, this.rng);
      c.opened = true;
      if (c.marker) {
        this.scene.remove(c.marker);
        c.marker = null;
      }
    }
    return c.loot;
  }

  takeFromContainer(c, id, qty) {
    const have = c.loot[id] || 0;
    const take = Math.min(have, qty);
    c.loot[id] = have - take;
    if (c.loot[id] <= 0) delete c.loot[id];
    return take;
  }

  removePickup(p) {
    const i = this.pickups.indexOf(p);
    if (i >= 0) {
      this.scene.remove(p.mesh);
      this.pickups.splice(i, 1);
    }
  }

  // Short rarity-colored description of a pickup's contents, e.g. "Scrap Metal ×2".
  describe(items) {
    return Object.entries(items)
      .map(([id, qty]) => {
        const it = ITEMS[id];
        return `<span style="color:${RARITY[it.rarity].color}">${it.name}</span>${qty > 1 ? ` ×${qty}` : ''}`;
      })
      .join(', ');
  }

  update(dt) {
    this.time += dt;
    const bob = Math.sin(this.time * 2.4) * 0.08;
    const spin = this.time * 1.4;
    for (const p of this.pickups) {
      p.mesh.position.y = 0.45 + bob;
      p.mesh.rotation.y = spin;
    }
    const pulse = 0.7 + Math.sin(this.time * 3.2) * 0.25;
    this.markerMat.opacity = pulse;
    for (const c of this.containers) {
      if (c.marker) c.marker.rotation.y = spin;
    }
  }

  dispose() {
    for (const p of this.pickups) this.scene.remove(p.mesh);
    for (const c of this.containers) if (c.marker) this.scene.remove(c.marker);
    this.pickups = [];
    this.containers = [];
    this.markerGeo.dispose(); this.markerMat.dispose();
    this.groundGeo.dispose(); this.groundMat.dispose();
    this.salvageGeo.dispose(); this.salvageMat.dispose();
  }
}
