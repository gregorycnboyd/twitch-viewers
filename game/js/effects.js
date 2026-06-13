// Combat visual effects: tracers, muzzle flashes, sparks, explosions,
// floating damage numbers (HTML overlay) and screen shake.

import * as THREE from 'three';

const _v = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

export class Effects {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.tracers = [];     // {mesh, life}
    this.particles = [];   // {mesh, vel, life, maxLife, gravity}
    this.flashes = [];     // {light, life}
    this.rings = [];       // {mesh, life, maxLife, maxScale}
    this.texts = [];       // {el, pos, vy, life}
    this.trauma = 0;
    this.shakeOffset = new THREE.Vector3();
    this.textLayer = document.getElementById('fx-layer');

    this.tracerMat = new THREE.MeshBasicMaterial({
      color: 0xffd28a, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.particleGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
  }

  tracer(from, to) {
    const dir = _v.copy(to).sub(from);
    const len = dir.length();
    if (len < 0.5) return;
    const geo = new THREE.CylinderGeometry(0.02, 0.02, len, 4, 1);
    const mesh = new THREE.Mesh(geo, this.tracerMat.clone());
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.quaternion.setFromUnitVectors(Y_AXIS, dir.normalize());
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.06 });
  }

  muzzle(pos) {
    const light = new THREE.PointLight(0xffc060, 8, 7);
    light.position.copy(pos);
    this.scene.add(light);
    this.flashes.push({ light, life: 0.05 });
  }

  sparks(pos, color = 0xffaa44, count = 8, speed = 5) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 2, Math.random() * 1.2, (Math.random() - 0.5) * 2,
      ).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      const life = 0.25 + Math.random() * 0.3;
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life, maxLife: life, gravity: 9 });
    }
  }

  explosion(pos) {
    this.sparks(pos, 0xffa030, 26, 11);
    this.sparks(pos, 0xff5020, 14, 7);
    const light = new THREE.PointLight(0xff8030, 30, 25);
    light.position.copy(pos).y += 0.5;
    this.scene.add(light);
    this.flashes.push({ light, life: 0.25 });

    const ringGeo = new THREE.RingGeometry(0.4, 0.7, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffc080, transparent: true, opacity: 0.8, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos).y = 0.15;
    this.scene.add(ring);
    this.rings.push({ mesh: ring, life: 0.45, maxLife: 0.45, maxScale: 9 });
    this.shake(1.0);
  }

  robotDeath(pos) {
    this.sparks(pos, 0x66ccff, 18, 8);
    this.sparks(pos, 0xff4444, 8, 5);
    const light = new THREE.PointLight(0x66aaff, 14, 12);
    light.position.copy(pos);
    this.scene.add(light);
    this.flashes.push({ light, life: 0.18 });
  }

  damageText(worldPos, text, color = '#ffd166') {
    if (!this.textLayer || this.texts.length > 24) return;
    const el = document.createElement('div');
    el.className = 'dmg-text';
    el.textContent = text;
    el.style.color = color;
    this.textLayer.appendChild(el);
    this.texts.push({
      el,
      pos: worldPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.4, (Math.random() - 0.5) * 0.6)),
      vy: 1.6,
      life: 0.9,
    });
  }

  shake(amount) {
    this.trauma = Math.min(1.2, this.trauma + amount);
  }

  update(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        t.mesh.material.dispose();
        this.tracers.splice(i, 1);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.material.opacity = p.life / p.maxLife;
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.scene.remove(f.light);
        this.flashes.splice(i, 1);
      }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      const s = 1 + t * r.maxScale;
      r.mesh.scale.set(s, s, s);
      r.mesh.material.opacity = 0.8 * (1 - t);
    }
    // Floating damage numbers (projected to screen space).
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        t.el.remove();
        this.texts.splice(i, 1);
        continue;
      }
      t.pos.y += t.vy * dt;
      _v.copy(t.pos).project(this.camera);
      if (_v.z > 1 || _v.z < -1) {
        t.el.style.display = 'none';
      } else {
        t.el.style.display = 'block';
        t.el.style.left = `${(_v.x * 0.5 + 0.5) * window.innerWidth}px`;
        t.el.style.top = `${(-_v.y * 0.5 + 0.5) * window.innerHeight}px`;
        t.el.style.opacity = Math.min(1, t.life * 2);
      }
    }
    // Screen shake decay.
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    const s = this.trauma * this.trauma * 0.35;
    this.shakeOffset.set(
      (Math.random() - 0.5) * s,
      (Math.random() - 0.5) * s,
      (Math.random() - 0.5) * s * 0.5,
    );
  }

  dispose() {
    for (const t of this.tracers) { this.scene.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.dispose(); }
    for (const p of this.particles) { this.scene.remove(p.mesh); p.mesh.material.dispose(); }
    for (const f of this.flashes) this.scene.remove(f.light);
    for (const r of this.rings) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); }
    for (const t of this.texts) t.el.remove();
    this.tracers = []; this.particles = []; this.flashes = []; this.rings = []; this.texts = [];
  }
}
