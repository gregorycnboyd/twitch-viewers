// Third-person player: movement, orbit camera with collision, hitscan
// shooting, reloading, aiming and heal casts.

import * as THREE from 'three';
import { PLAYER, WEAPONS, ITEMS } from './data.js';
import { input } from './input.js';
import { clamp, lerp, resolveCircleVsBoxes } from './utils.js';
import { removeItem, countItem } from './inventory.js';
import { sfx } from './audio.js';

const _ray = new THREE.Raycaster();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dir = new THREE.Vector3();

export class Player {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.pos = new THREE.Vector3();      // feet position
    this.vel = new THREE.Vector3();
    this.yaw = 0;                        // camera yaw
    this.pitch = 0.18;
    this.hp = PLAYER.maxHp;
    this.alive = true;
    this.grounded = true;
    this.aiming = false;
    this.cast = null;                    // {item, t, total}
    this.weapon = null;                  // {id, def, mag, cooldown, reloading, reloadT}
    this.recentShot = 0;
    this.bloom = 0;

    this.buildMesh();
  }

  buildMesh() {
    this.mesh = new THREE.Group();
    const jacket = new THREE.MeshStandardMaterial({ color: 0xb5562a, roughness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2e2c28, roughness: 0.9 });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.62, 4, 10), jacket);
    torso.position.y = 1.0;
    torso.castShadow = true;
    this.mesh.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 10), dark);
    head.position.y = 1.62;
    head.castShadow = true;
    this.mesh.add(head);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.08, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x44ddff, emissiveIntensity: 0.6 }),
    );
    visor.position.set(0, 1.64, 0.18);
    this.mesh.add(visor);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.22), dark);
    pack.position.set(0, 1.15, -0.3);
    pack.castShadow = true;
    this.mesh.add(pack);

    for (const x of [-0.14, 0.14]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.45, 4, 8), dark);
      leg.position.set(x, 0.42, 0);
      leg.castShadow = true;
      this.mesh.add(leg);
    }

    // Gun, visible at the right shoulder.
    this.gun = new THREE.Group();
    const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.55), dark);
    this.gun.add(gunBody);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 6), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, 0.4);
    this.gun.add(barrel);
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0.03, 0.55);
    this.gun.add(this.muzzle);
    this.gun.position.set(0.32, 1.25, 0.25);
    this.mesh.add(this.gun);

    this.scene.add(this.mesh);
  }

  reset(spawnPos, weaponId, backpack) {
    this.pos.copy(spawnPos);
    this.vel.set(0, 0, 0);
    this.hp = PLAYER.maxHp;
    this.alive = true;
    this.cast = null;
    this.bloom = 0;
    // Face the map center on insertion.
    this.yaw = Math.atan2(-spawnPos.x, -spawnPos.z) + Math.PI;
    this.pitch = 0.18;
    this.setWeapon(weaponId, backpack);
    this.gun.visible = !!weaponId;
  }

  setWeapon(weaponId, backpack) {
    if (!weaponId) { this.weapon = null; return; }
    const def = WEAPONS[weaponId];
    // Magazine loads from carried ammo on deploy.
    const loaded = removeItem(backpack, def.ammo, def.mag);
    this.weapon = { id: weaponId, def, mag: loaded, cooldown: 0, reloading: false, reloadT: 0 };
  }

  startCast(itemId, backpack, onDone) {
    const item = ITEMS[itemId];
    if (!item || item.type !== 'heal' || this.cast) return false;
    if (this.hp >= PLAYER.maxHp) return false;
    if (countItem(backpack, itemId) <= 0) return false;
    this.cast = { item: itemId, t: 0, total: item.castTime, onDone };
    return true;
  }

  cancelCast() {
    this.cast = null;
  }

  damage(amount) {
    if (!this.alive) return;
    this.hp -= amount;
    this.cancelCast();
    sfx.hurt();
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
    }
  }

  heal(amount) {
    this.hp = Math.min(PLAYER.maxHp, this.hp + amount);
  }

  get headPos() {
    return _v3.copy(this.pos).setY(this.pos.y + 1.55);
  }

  update(dt, ctx) {
    // ctx: {canAct, colliders, colliderMeshes, enemyTargets, effects, backpack,
    //       onShot(pos), onHitEnemy, bounds, sensitivity}
    const canAct = ctx.canAct && this.alive;

    // ---- Look -----------------------------------------------------------
    if (canAct) {
      const m = input.consumeMouse();
      const sens = 0.0024 * (ctx.sensitivity || 1);
      this.yaw -= m.dx * sens;
      // pitch is the camera's elevation angle: higher pitch = camera up, looking down.
      this.pitch = clamp(this.pitch + m.dy * sens, -1.25, 1.35);
    }

    this.aiming = canAct && input.mouseRight;

    // ---- Movement -------------------------------------------------------
    let mx = 0, mz = 0;
    if (canAct) {
      if (input.held('KeyW')) mz += 1;
      if (input.held('KeyS')) mz -= 1;
      if (input.held('KeyA')) mx -= 1;
      if (input.held('KeyD')) mx += 1;
    }
    const sprinting = canAct && input.held('ShiftLeft') && mz > 0 && !this.aiming;
    const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed * (this.aiming ? 0.55 : 1);

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const targetVx = (mx * cos - mz * sin) * speed;
    const targetVz = (-mx * sin - mz * cos) * speed;
    const accel = this.grounded ? 14 : 4;
    this.vel.x = lerp(this.vel.x, targetVx, Math.min(1, accel * dt));
    this.vel.z = lerp(this.vel.z, targetVz, Math.min(1, accel * dt));

    if (canAct && input.justPressed('Space') && this.grounded) {
      this.vel.y = PLAYER.jumpVel;
      this.grounded = false;
    }
    this.vel.y -= PLAYER.gravity * dt;

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= 0) {
      this.pos.y = 0;
      this.vel.y = 0;
      this.grounded = true;
    }
    resolveCircleVsBoxes(this.pos, PLAYER.radius, ctx.colliders);
    const b = ctx.bounds - 1.5;
    this.pos.x = clamp(this.pos.x, -b, b);
    this.pos.z = clamp(this.pos.z, -b, b);

    // ---- Body orientation -------------------------------------------------
    this.mesh.position.copy(this.pos);
    const moving = Math.abs(targetVx) + Math.abs(targetVz) > 0.1;
    const combatFacing = this.aiming || this.recentShot > 0;
    if (combatFacing) {
      this.mesh.rotation.y = this.yaw + Math.PI;
    } else if (moving) {
      const moveYaw = Math.atan2(this.vel.x, this.vel.z);
      let dy = moveYaw - this.mesh.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.mesh.rotation.y += dy * Math.min(1, 12 * dt);
    }
    this.recentShot = Math.max(0, this.recentShot - dt);

    // ---- Camera -----------------------------------------------------------
    const head = this.headPos;
    const dist = this.aiming ? 1.9 : 3.7;
    const shoulder = this.aiming ? 0.7 : 0.5;
    _dir.set(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    // Right vector for shoulder offset.
    _v1.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _v2.copy(head).addScaledVector(_v1, shoulder).y += 0.18;

    _ray.set(_v2, _dir.clone());
    _ray.far = dist + 0.3;
    const hits = _ray.intersectObjects(ctx.colliderMeshes, false);
    let camDist = dist;
    for (const h of hits) {
      if (h.object.userData.isGround) continue;
      camDist = Math.min(camDist, Math.max(0.4, h.distance - 0.25));
      break;
    }
    this.camera.position.copy(_v2).addScaledVector(_dir, camDist);
    if (this.camera.position.y < 0.25) this.camera.position.y = 0.25;
    this.camera.position.add(ctx.effects.shakeOffset);
    _v1.copy(_v2).addScaledVector(_dir, -30); // look toward where the player aims
    this.camera.lookAt(_v1);

    const targetFov = this.aiming ? 55 : 74;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = lerp(this.camera.fov, targetFov, Math.min(1, 12 * dt));
      this.camera.updateProjectionMatrix();
    }

    // ---- Healing cast -------------------------------------------------------
    if (this.cast) {
      this.cast.t += dt;
      if (this.cast.t >= this.cast.total) {
        const itemId = this.cast.item;
        if (removeItem(ctx.backpack, itemId, 1) > 0) {
          this.heal(ITEMS[itemId].heal);
          sfx.heal();
        }
        const cb = this.cast.onDone;
        this.cast = null;
        if (cb) cb();
      }
    }

    // ---- Weapon -------------------------------------------------------------
    this.updateWeapon(dt, ctx, canAct, moving, sprinting);
    this.bloom = Math.max(0, this.bloom - dt * 2.5);
  }

  updateWeapon(dt, ctx, canAct, moving, sprinting) {
    const w = this.weapon;
    if (!w) return;
    w.cooldown = Math.max(0, w.cooldown - dt);

    if (w.reloading) {
      w.reloadT -= dt;
      if (w.reloadT <= 0) {
        const need = w.def.mag - w.mag;
        w.mag += removeItem(ctx.backpack, w.def.ammo, need);
        w.reloading = false;
      }
      return;
    }

    if (canAct && input.justPressed('KeyR') && w.mag < w.def.mag && countItem(ctx.backpack, w.def.ammo) > 0) {
      w.reloading = true;
      w.reloadT = w.def.reload;
      sfx.reload();
      return;
    }

    const wantsFire = canAct && !sprinting && (w.def.auto ? input.mouseDown : input.mousePressed);
    if (!wantsFire || w.cooldown > 0) return;

    if (w.mag <= 0) {
      sfx.dryFire();
      w.cooldown = 0.3;
      // Auto-reload if we have ammo.
      if (countItem(ctx.backpack, w.def.ammo) > 0) {
        w.reloading = true;
        w.reloadT = w.def.reload;
        sfx.reload();
      }
      return;
    }

    // Fire!
    w.mag--;
    w.cooldown = 60 / w.def.rpm;
    this.recentShot = 1.2;
    this.cancelCast();
    sfx.shoot(w.id);
    ctx.effects.shake(w.def.shake * 0.35);
    this.bloom = Math.min(1, this.bloom + 0.25);

    const muzzlePos = this.muzzle.getWorldPosition(new THREE.Vector3());
    ctx.effects.muzzle(muzzlePos);
    ctx.onShot(this.pos);

    const spreadMul = (this.aiming ? 0.55 : 1) * (moving ? 1.5 : 1) * (1 + this.bloom * 0.8);
    const camPos = this.camera.position;
    const camDir = this.camera.getWorldDirection(new THREE.Vector3());
    const targets = [...ctx.colliderMeshes, ...ctx.enemyTargets()];

    for (let p = 0; p < w.def.pellets; p++) {
      const dir = camDir.clone();
      dir.x += (Math.random() - 0.5) * 2 * w.def.spread * spreadMul;
      dir.y += (Math.random() - 0.5) * 2 * w.def.spread * spreadMul;
      dir.z += (Math.random() - 0.5) * 2 * w.def.spread * spreadMul;
      dir.normalize();

      _ray.set(camPos, dir);
      _ray.near = camPos.distanceTo(this.headPos) + 0.4; // don't hit things behind the player
      _ray.far = w.def.range;
      const hits = _ray.intersectObjects(targets, true);

      let hitPoint = null;
      let hitEnemy = null;
      for (const h of hits) {
        let obj = h.object;
        while (obj && !obj.userData.enemyRef) obj = obj.parent;
        if (obj && obj.userData.enemyRef) {
          if (!obj.userData.enemyRef.alive) continue;
          hitEnemy = obj.userData.enemyRef;
          hitPoint = h.point;
          break;
        }
        if (h.object.userData.isGround && h.point.y > 0.05) continue;
        hitPoint = h.point;
        break;
      }

      const end = hitPoint || _v1.copy(camPos).addScaledVector(dir, w.def.range);
      ctx.effects.tracer(muzzlePos, end);
      if (hitEnemy) {
        hitEnemy.takeDamage(w.def.dmg, ctx.enemyCtx, hitPoint.clone());
        ctx.onHitEnemy();
      } else if (hitPoint) {
        ctx.effects.sparks(hitPoint, 0xccbb88, 4, 3);
      }
    }
    _ray.near = 0;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
}
