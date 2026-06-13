// ARC machines: meshes built from primitives, simple state-machine AI
// (idle/patrol -> alert -> combat), enemy projectiles, deaths and salvage.

import * as THREE from 'three';
import { ENEMY_TYPES } from './data.js';
import { resolveCircleVsBoxes, randRange, clamp } from './utils.js';
import { sfx } from './audio.js';

const _ray = new THREE.Raycaster();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

const BODY_MAT = () => new THREE.MeshStandardMaterial({ color: 0x4a5158, roughness: 0.45, metalness: 0.75 });
const DARK_MAT = () => new THREE.MeshStandardMaterial({ color: 0x2c3136, roughness: 0.5, metalness: 0.7 });
const EYE_MAT = () => new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2211, emissiveIntensity: 1.2 });

function buildTick() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), BODY_MAT());
  body.position.y = 0.5;
  body.castShadow = true;
  g.add(body);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), EYE_MAT());
  eye.position.set(0, 0.55, 0.32);
  g.add(eye);
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.6, 5), DARK_MAT());
    const a = (i / 6) * Math.PI * 2 + 0.3;
    leg.position.set(Math.cos(a) * 0.32, 0.3, Math.sin(a) * 0.32);
    leg.rotation.z = Math.cos(a) * 0.7;
    leg.rotation.x = -Math.sin(a) * 0.7;
    leg.castShadow = true;
    g.add(leg);
    legs.push(leg);
  }
  g.userData.parts = { body, eye, legs };
  return g;
}

function buildWasp() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.95, 8), BODY_MAT());
  body.rotation.x = Math.PI / 2; // nose forward (+Z)
  body.position.y = 0;
  body.castShadow = true;
  g.add(body);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), EYE_MAT());
  eye.position.set(0, 0.05, 0.42);
  g.add(eye);
  const rotors = [];
  for (const [x, z] of [[-0.42, -0.25], [0.42, -0.25], [-0.42, 0.25], [0.42, 0.25]]) {
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 8), DARK_MAT());
    rotor.position.set(x, 0.22, z);
    g.add(rotor);
    rotors.push(rotor);
  }
  g.userData.parts = { body, eye, rotors };
  return g;
}

function buildSentinel() {
  const g = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 1.0), BODY_MAT());
  torso.position.y = 2.0;
  torso.castShadow = true;
  g.add(torso);
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.06), EYE_MAT());
  eye.position.set(0, 2.25, 0.52);
  g.add(eye);
  const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.3, 8), DARK_MAT());
  cannon.rotation.x = Math.PI / 2;
  cannon.position.set(0.6, 2.45, 0.6);
  cannon.castShadow = true;
  g.add(cannon);
  const legs = [];
  for (const x of [-0.5, 0.5]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.5, 0.55), DARK_MAT());
    leg.position.set(x, 0.75, 0);
    leg.castShadow = true;
    g.add(leg);
    legs.push(leg);
  }
  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.3, 0.7), DARK_MAT());
  shoulder.position.y = 2.7;
  g.add(shoulder);
  g.userData.parts = { torso, eye, cannon, legs };
  return g;
}

const BUILDERS = { tick: buildTick, wasp: buildWasp, sentinel: buildSentinel };

let nextId = 1;

export class Enemy {
  constructor(type, pos, rng) {
    this.id = nextId++;
    this.type = type;
    this.def = ENEMY_TYPES[type];
    this.hp = this.def.hp;
    this.alive = true;
    this.dying = 0;
    this.group = BUILDERS[type]();
    this.group.position.copy(pos);
    this.group.position.y = type === 'wasp' ? 3.0 : 0;
    this.group.userData.enemyRef = this;
    this.home = pos.clone();
    this.state = 'idle';
    this.lastKnown = null;       // last known player position
    this.lostTimer = 0;
    this.attackCd = randRange(rng, 0.5, 1.5);
    this.losTimer = rng() * 0.25;
    this.hasLOS = false;
    this.wanderTarget = null;
    this.wanderTimer = rng() * 3;
    this.flashTimer = 0;
    this.pendingLunge = 0;
    this.burstLeft = 0;
    this.burstTimer = 0;
    this.orbitDir = rng() < 0.5 ? 1 : -1;
    this.animT = rng() * 10;
    this.announced = false;
  }

  get pos() { return this.group.position; }

  eyePos(out) {
    return out.copy(this.pos).setY(this.type === 'wasp' ? this.pos.y : this.def.eyeHeight);
  }

  takeDamage(amount, ctx, hitPos) {
    if (!this.alive) return;
    this.hp -= amount;
    this.flashTimer = 0.12;
    // Getting shot reveals the player even without line of sight.
    this.lastKnown = ctx.playerPos.clone();
    if (this.state === 'idle') this.state = 'alert';
    ctx.effects.damageText(hitPos || _v1.copy(this.pos).setY(this.pos.y + 1.2), String(Math.round(amount)));
    ctx.effects.sparks(hitPos || this.pos, 0xffcc66, 5, 4);
    sfx.hit();
    if (this.hp <= 0) this.die(ctx);
  }

  die(ctx) {
    this.alive = false;
    this.dying = 0.9;
    ctx.effects.robotDeath(_v1.copy(this.pos).setY(this.pos.y + 0.6));
    sfx.kill();
    ctx.loot.spawnSalvage(this.pos, this.def.drops);
    ctx.onKill(this);
  }

  checkLOS(ctx) {
    const dist = this.pos.distanceTo(ctx.playerPos);
    if (dist > this.def.sight) { this.hasLOS = false; return; }
    this.eyePos(_v1);
    _v2.copy(ctx.playerPos).y += 1.2;
    const dir = _v2.sub(_v1);
    const len = dir.length();
    _ray.set(_v1, dir.normalize());
    _ray.far = len - 0.4;
    const hits = _ray.intersectObjects(ctx.colliderMeshes, false);
    this.hasLOS = !hits.some((h) => !h.object.userData.isGround);
  }

  moveToward(target, speed, dt, ctx, faceTarget = null) {
    _v1.copy(target).sub(this.pos);
    _v1.y = 0;
    const d = _v1.length();
    if (d > 0.05) {
      _v1.normalize();
      this.pos.x += _v1.x * speed * dt;
      this.pos.z += _v1.z * speed * dt;
      resolveCircleVsBoxes(this.pos, this.def.radius, ctx.colliders);
      const b = ctx.bounds - 2;
      this.pos.x = clamp(this.pos.x, -b, b);
      this.pos.z = clamp(this.pos.z, -b, b);
    }
    const face = faceTarget || target;
    const targetYaw = Math.atan2(face.x - this.pos.x, face.z - this.pos.z);
    let dy = targetYaw - this.group.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    const turnRate = this.type === 'sentinel' ? 2.2 : 8;
    this.group.rotation.y += clamp(dy, -turnRate * dt, turnRate * dt);
    return d;
  }

  facingPlayer(ctx, tolerance = 0.45) {
    const targetYaw = Math.atan2(ctx.playerPos.x - this.pos.x, ctx.playerPos.z - this.pos.z);
    let dy = targetYaw - this.group.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    return Math.abs(dy) < tolerance;
  }

  update(dt, ctx) {
    this.animT += dt;
    const parts = this.group.userData.parts;

    if (!this.alive) {
      // Death animation: sink, tilt, flicker, then remove.
      this.dying -= dt;
      this.group.rotation.x += dt * 2.2;
      this.group.position.y -= dt * (this.type === 'wasp' ? 4 : 0.7);
      parts.eye.material.emissiveIntensity = Math.random() * 1.5;
      return this.dying <= 0 ? 'remove' : 'dying';
    }

    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      parts.eye.material.emissiveIntensity = 3.0;
    } else {
      parts.eye.material.emissiveIntensity = this.state === 'idle' ? 0.9 : 2.0;
    }

    // Perception (staggered to spread raycasts over frames).
    this.losTimer -= dt;
    if (this.losTimer <= 0) {
      this.losTimer = 0.22;
      this.checkLOS(ctx);
    }
    const dist = this.pos.distanceTo(ctx.playerPos);

    if (ctx.playerAlive && this.hasLOS && dist < this.def.sight) {
      if (this.state !== 'combat' && !this.announced) {
        this.announced = true;
        sfx.alert();
        ctx.onMessage(`${this.def.name} has spotted you!`);
      }
      this.state = 'combat';
      this.lastKnown = ctx.playerPos.clone();
      this.lostTimer = 0;
    } else if (this.state === 'combat') {
      this.lostTimer += dt;
      if (this.lostTimer > 6) this.state = this.lastKnown ? 'alert' : 'idle';
    }

    this.attackCd -= dt;

    if (this.state === 'combat' && ctx.playerAlive) {
      this.updateCombat(dt, dist, ctx);
    } else if (this.state === 'alert' && this.lastKnown) {
      const d = this.moveToward(this.lastKnown, this.def.speed * 0.8, dt, ctx);
      if (d < 1.5) { this.state = 'idle'; this.lastKnown = null; this.announced = false; }
    } else {
      this.updateIdle(dt, ctx);
    }

    this.animate(dt, parts);
    return 'alive';
  }

  updateIdle(dt, ctx) {
    this.wanderTimer -= dt;
    if (this.wanderTimer <= 0 || !this.wanderTarget) {
      this.wanderTimer = 2.5 + Math.random() * 4;
      this.wanderTarget = this.home.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 14, 0, (Math.random() - 0.5) * 14),
      );
    }
    const d = this.moveToward(this.wanderTarget, this.def.speed * 0.35, dt, ctx);
    if (d < 0.8) this.wanderTarget = null;
  }

  updateCombat(dt, dist, ctx) {
    if (this.type === 'tick') {
      if (this.pendingLunge > 0) {
        this.pendingLunge -= dt;
        this.moveToward(ctx.playerPos, this.def.speed * 1.6, dt, ctx);
        if (this.pendingLunge <= 0 && this.pos.distanceTo(ctx.playerPos) < this.def.attackRange * 1.3) {
          ctx.damagePlayer(this.def.dmg, this.pos);
        }
      } else if (dist > this.def.attackRange) {
        this.moveToward(ctx.playerPos, this.def.speed, dt, ctx);
      } else if (this.attackCd <= 0) {
        this.attackCd = this.def.attackCooldown;
        this.pendingLunge = 0.3; // short telegraph, then bite
      }
    } else if (this.type === 'wasp') {
      // Orbit at preferred range.
      _v2.copy(this.pos).sub(ctx.playerPos);
      _v2.y = 0;
      const a = Math.atan2(_v2.z, _v2.x) + this.orbitDir * 0.5;
      const target = _v1.set(
        ctx.playerPos.x + Math.cos(a) * this.def.prefRange,
        0,
        ctx.playerPos.z + Math.sin(a) * this.def.prefRange,
      );
      this.moveToward(target, this.def.speed, dt, ctx, ctx.playerPos);
      if (this.attackCd <= 0 && this.hasLOS) {
        this.attackCd = this.def.attackCooldown;
        ctx.fireProjectile(this, 0x66ccff, 0.12);
      }
    } else { // sentinel
      if (this.burstLeft > 0) {
        this.burstTimer -= dt;
        if (this.burstTimer <= 0) {
          this.burstTimer = 0.18;
          this.burstLeft--;
          ctx.fireProjectile(this, 0xff5533, 0.2);
        }
      } else if (dist > this.def.prefRange) {
        this.moveToward(ctx.playerPos, this.def.speed, dt, ctx);
      } else {
        this.moveToward(this.pos, 0, dt, ctx, ctx.playerPos); // stand and turn
        if (this.attackCd <= 0 && this.hasLOS && this.facingPlayer(ctx)) {
          this.attackCd = this.def.attackCooldown;
          this.burstLeft = this.def.burst;
          this.burstTimer = 0;
        }
      }
    }
  }

  animate(dt, parts) {
    if (this.type === 'tick') {
      const speed = this.state === 'combat' ? 22 : 8;
      parts.legs.forEach((leg, i) => {
        leg.rotation.y = Math.sin(this.animT * speed + i * 1.1) * 0.35;
      });
      parts.body.position.y = 0.5 + Math.sin(this.animT * speed) * 0.03;
    } else if (this.type === 'wasp') {
      parts.rotors.forEach((r) => { r.rotation.y += dt * 40; });
      this.group.position.y = 3.0 + Math.sin(this.animT * 2.2) * 0.25;
    } else {
      const gait = Math.sin(this.animT * 3) * 0.1;
      parts.legs[0].position.z = gait;
      parts.legs[1].position.z = -gait;
      parts.torso.position.y = 2.0 + Math.abs(gait) * 0.3;
    }
  }
}

export class EnemyManager {
  constructor(scene, rng) {
    this.scene = scene;
    this.rng = rng;
    this.enemies = [];
    this.projectiles = [];  // {pos, vel, dmg, life, mesh}
    this.projGeo = new THREE.SphereGeometry(0.13, 6, 6);
  }

  spawn(type, pos) {
    const e = new Enemy(type, pos, this.rng);
    this.scene.add(e.group);
    this.enemies.push(e);
    return e;
  }

  spawnFromWorld(world) {
    for (const s of world.enemySpawns) this.spawn(s.type, s.pos);
  }

  aliveCount() {
    return this.enemies.filter((e) => e.alive).length;
  }

  // Gunshots and explosions attract nearby machines.
  alertAt(pos, radius) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.pos.distanceTo(pos) < Math.min(radius, e.def.hearing)) {
        if (e.state === 'idle') e.state = 'alert';
        e.lastKnown = pos.clone();
      }
    }
  }

  fireProjectile(enemy, color, radius) {
    sfx.enemyShoot();
    const mesh = new THREE.Mesh(
      this.projGeo,
      new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.95 }),
    );
    mesh.scale.setScalar(radius / 0.13);
    const from = enemy.eyePos(new THREE.Vector3());
    mesh.position.copy(from);
    this.scene.add(mesh);
    const target = this._target.copy(this._playerPos).setY(this._playerPos.y + 1.1);
    // Slight inaccuracy so projectiles are dodgeable.
    target.x += (Math.random() - 0.5) * 1.2;
    target.z += (Math.random() - 0.5) * 1.2;
    const vel = target.sub(from).normalize().multiplyScalar(enemy.def.projSpeed);
    this.projectiles.push({ pos: mesh.position, vel, dmg: enemy.def.dmg, life: 4, mesh });
  }

  _target = new THREE.Vector3();
  _playerPos = new THREE.Vector3();

  update(dt, ctx) {
    this._playerPos.copy(ctx.playerPos);
    ctx.fireProjectile = (enemy, color, radius) => this.fireProjectile(enemy, color, radius);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const status = e.update(dt, ctx);
      if (status === 'remove') {
        this.scene.remove(e.group);
        e.group.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) o.material.dispose();
        });
        this.enemies.splice(i, 1);
      }
    }

    // Keep ticks from stacking inside each other.
    const ticks = this.enemies.filter((e) => e.alive && e.type === 'tick');
    for (let i = 0; i < ticks.length; i++) {
      for (let j = i + 1; j < ticks.length; j++) {
        const a = ticks[i].pos, b = ticks[j].pos;
        const dx = b.x - a.x, dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < 1 && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = (1 - d) * 0.5;
          a.x -= (dx / d) * push; a.z -= (dz / d) * push;
          b.x += (dx / d) * push; b.z += (dz / d) * push;
        }
      }
    }

    // Enemy projectiles.
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      let dead = p.life <= 0 || p.pos.y < 0.02;

      if (!dead) {
        // Hit a wall? (cheap AABB check below wall height)
        if (p.pos.y < 3.4) {
          for (const b of ctx.colliders) {
            if (p.pos.x > b.minX && p.pos.x < b.maxX && p.pos.z > b.minZ && p.pos.z < b.maxZ) {
              dead = true;
              break;
            }
          }
        }
      }
      if (!dead && ctx.playerAlive) {
        // Hit the player capsule?
        const px = ctx.playerPos.x, pz = ctx.playerPos.z;
        const dy = p.pos.y - clamp(p.pos.y, ctx.playerPos.y + 0.2, ctx.playerPos.y + 1.7);
        const dx = p.pos.x - px, dz = p.pos.z - pz;
        if (dx * dx + dz * dz + dy * dy < 0.45 * 0.45) {
          ctx.damagePlayer(p.dmg, p.pos);
          dead = true;
        }
      }
      if (dead) {
        ctx.effects.sparks(p.pos, 0xff8866, 4, 3);
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  raycastTargets() {
    return this.enemies.filter((e) => e.alive).map((e) => e.group);
  }

  dispose() {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
      e.group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
    }
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    this.enemies = [];
    this.projectiles = [];
    this.projGeo.dispose();
  }
}
