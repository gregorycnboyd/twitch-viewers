// Procedural raid map: terrain, ruins, props, containers, extraction beacons,
// and spawn placements. Returns everything the raid needs to run.

import * as THREE from 'three';
import { RAID } from './data.js';
import { randRange } from './utils.js';

const WALL_H = 3.2;
const WALL_T = 0.35;

function makeGroundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#4c5440';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const shade = Math.random();
    g.fillStyle = shade < 0.5
      ? `rgba(${64 + Math.random() * 26 | 0}, ${72 + Math.random() * 26 | 0}, ${50 + Math.random() * 16 | 0}, 0.5)`
      : `rgba(${84 + Math.random() * 22 | 0}, ${76 + Math.random() * 18 | 0}, ${60 + Math.random() * 14 | 0}, 0.35)`;
    const s = 2 + Math.random() * 9;
    g.fillRect(Math.random() * 512, Math.random() * 512, s, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(26, 26);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildWorld(scene, rng) {
  const group = new THREE.Group();
  scene.add(group);

  const colliders = [];        // {minX, maxX, minZ, maxZ}
  const colliderMeshes = [];   // meshes bullets / line-of-sight rays can hit
  const containers = [];       // {type, pos: Vector3, mesh}
  const lootSpots = [];        // Vector3 positions for ground loot
  const enemySpawns = [];      // {type, pos: Vector3}
  const claimed = [];          // placement rects {x, z, r} to avoid overlap

  const half = RAID.mapHalf;

  // ---- Materials -----------------------------------------------------------
  const matConcrete = new THREE.MeshStandardMaterial({ color: 0x8a8578, roughness: 0.95 });
  const matConcreteDark = new THREE.MeshStandardMaterial({ color: 0x6b675e, roughness: 0.95 });
  const matRust = new THREE.MeshStandardMaterial({ color: 0x7a4a30, roughness: 0.8, metalness: 0.3 });
  const matRock = new THREE.MeshStandardMaterial({ color: 0x5d5a55, roughness: 1.0, flatShading: true });
  const matWood = new THREE.MeshStandardMaterial({ color: 0x6e5333, roughness: 0.9 });
  const matRoad = new THREE.MeshStandardMaterial({ color: 0x33342f, roughness: 1.0 });
  const containerMats = [0x3f5a48, 0x59443c, 0x40506b, 0x6b6240].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0.35 }),
  );

  // ---- Lighting & sky ------------------------------------------------------
  scene.background = new THREE.Color(0x2a3a4e);
  scene.fog = new THREE.Fog(0x2a3a4e, 55, 235);

  const hemi = new THREE.HemisphereLight(0x7d94b0, 0x5a5448, 1.6);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(0xffc790, 2.6);
  sun.position.set(70, 95, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -130;
  sun.shadow.camera.right = 130;
  sun.shadow.camera.top = 130;
  sun.shadow.camera.bottom = -130;
  sun.shadow.camera.far = 300;
  sun.shadow.bias = -0.0008;
  group.add(sun);
  group.add(sun.target);

  // ---- Ground & roads ------------------------------------------------------
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(half * 2 + 80, half * 2 + 80),
    new THREE.MeshStandardMaterial({ map: makeGroundTexture(), roughness: 1.0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.userData.isGround = true;
  group.add(ground);
  colliderMeshes.push(ground);

  for (const horizontal of [true, false]) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 8), matRoad);
    road.rotation.x = -Math.PI / 2;
    if (!horizontal) road.rotation.z = Math.PI / 2;
    road.position.y = 0.02;
    road.receiveShadow = true;
    group.add(road);
  }

  // ---- Placement helpers ---------------------------------------------------
  function isFree(x, z, r) {
    if (Math.abs(x) > half - 6 || Math.abs(z) > half - 6) return false;
    for (const c of claimed) {
      const dx = x - c.x, dz = z - c.z;
      if (dx * dx + dz * dz < (r + c.r) * (r + c.r)) return false;
    }
    return true;
  }
  function claim(x, z, r) { claimed.push({ x, z, r }); }

  function findSpot(r, minDist, maxDist, tries = 60) {
    for (let i = 0; i < tries; i++) {
      const a = rng() * Math.PI * 2;
      const d = randRange(rng, minDist, maxDist);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (isFree(x, z, r)) return { x, z };
    }
    return null;
  }

  function box(w, h, d, x, y, z, mat, { collide = true, shadow = true } = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    if (shadow) { mesh.castShadow = true; mesh.receiveShadow = true; }
    group.add(mesh);
    if (collide) {
      colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
      colliderMeshes.push(mesh);
    }
    return mesh;
  }

  // ---- Container props -----------------------------------------------------
  function addContainer(type, x, z, yaw = 0) {
    let mesh;
    if (type === 'crate') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), matWood);
      mesh.position.set(x, 0.45, z);
    } else if (type === 'locker') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.0, 0.6), matConcreteDark);
      mesh.position.set(x, 1.0, z);
    } else { // military
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.8, 0.9),
        new THREE.MeshStandardMaterial({ color: 0x4a5d3a, roughness: 0.6, metalness: 0.4 }),
      );
      mesh.position.set(x, 0.4, z);
    }
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    containers.push({ type, pos: new THREE.Vector3(x, mesh.position.y, z), mesh });
  }

  // ---- Buildings -----------------------------------------------------------
  function addBuilding(cx, cz) {
    const w = randRange(rng, 8, 14);
    const d = randRange(rng, 7, 11);
    claim(cx, cz, Math.max(w, d) * 0.75 + 2);

    // Floor slab
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), matConcreteDark);
    floor.position.set(cx, 0.06, cz);
    floor.receiveShadow = true;
    group.add(floor);

    // Walls with a door gap on 1–2 sides. Sides: 0=+Z, 1=−Z, 2=+X, 3=−X.
    const doorSides = new Set([Math.floor(rng() * 4)]);
    if (rng() < 0.6) doorSides.add(Math.floor(rng() * 4));
    const doorW = 2.0;

    for (let side = 0; side < 4; side++) {
      const alongX = side < 2;                  // walls 0,1 run along the X axis
      const len = alongX ? w : d;
      const sign = side % 2 === 0 ? 1 : -1;
      const off = (alongX ? d : w) / 2 * sign;
      const wallY = WALL_H / 2;
      if (doorSides.has(side)) {
        const gapCenter = randRange(rng, -len / 2 + doorW, len / 2 - doorW);
        const leftLen = gapCenter - doorW / 2 + len / 2;
        const rightLen = len / 2 - (gapCenter + doorW / 2);
        if (leftLen > 0.3) {
          const c = -len / 2 + leftLen / 2;
          if (alongX) box(leftLen, WALL_H, WALL_T, cx + c, wallY, cz + off, matConcrete);
          else box(WALL_T, WALL_H, leftLen, cx + off, wallY, cz + c, matConcrete);
        }
        if (rightLen > 0.3) {
          const c = len / 2 - rightLen / 2;
          if (alongX) box(rightLen, WALL_H, WALL_T, cx + c, wallY, cz + off, matConcrete);
          else box(WALL_T, WALL_H, rightLen, cx + off, wallY, cz + c, matConcrete);
        }
        // Lintel above the door
        if (alongX) box(doorW, WALL_H - 2.3, WALL_T, cx + gapCenter, 2.3 + (WALL_H - 2.3) / 2, cz + off, matConcrete, { collide: false });
        else box(WALL_T, WALL_H - 2.3, doorW, cx + off, 2.3 + (WALL_H - 2.3) / 2, cz + gapCenter, matConcrete, { collide: false });
      } else if (alongX) {
        box(len, WALL_H, WALL_T, cx, wallY, cz + off, matConcrete);
      } else {
        box(WALL_T, WALL_H, len, cx + off, wallY, cz, matConcrete);
      }
    }

    // Roof on some buildings; others are ruins open to the sky.
    if (rng() < 0.55) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.25, d + 0.4), matConcreteDark);
      roof.position.set(cx, WALL_H + 0.12, cz);
      roof.castShadow = true;
      roof.receiveShadow = true;
      group.add(roof);
      colliderMeshes.push(roof); // blocks line of sight / bullets from above angles
    }

    // Interior loot
    const inX = () => cx + randRange(rng, -w / 2 + 1.4, w / 2 - 1.4);
    const inZ = () => cz + randRange(rng, -d / 2 + 1.4, d / 2 - 1.4);
    addContainer(rng() < 0.5 ? 'locker' : 'crate', inX(), inZ());
    if (rng() < 0.5) addContainer('crate', inX(), inZ());
    lootSpots.push(new THREE.Vector3(inX(), 0, inZ()));
    if (rng() < 0.6) lootSpots.push(new THREE.Vector3(inX(), 0, inZ()));

    // A Tick pack guards some buildings.
    if (rng() < 0.6) {
      const n = 2 + Math.floor(rng() * 3);
      for (let i = 0; i < n; i++) {
        enemySpawns.push({
          type: 'tick',
          pos: new THREE.Vector3(cx + randRange(rng, -w / 2 - 4, w / 2 + 4), 0, cz + randRange(rng, -d / 2 - 4, d / 2 + 4)),
        });
      }
    }
    return { cx, cz, w, d };
  }

  // ---- Military outposts ---------------------------------------------------
  function addOutpost(cx, cz) {
    claim(cx, cz, 12);
    // Low barrier ring with gaps
    const n = 8;
    for (let i = 0; i < n; i++) {
      if (i % 4 === 0) continue; // entries
      const a = (i / n) * Math.PI * 2;
      const bx = cx + Math.cos(a) * 7;
      const bz = cz + Math.sin(a) * 7;
      box(2.6, 1.1, 1.0, bx, 0.55, bz, matConcreteDark);
    }
    addContainer('military', cx, cz);
    if (rng() < 0.7) addContainer('military', cx + 2.2, cz + 1.5);
    addContainer('crate', cx - 2.5, cz + 2);
    lootSpots.push(new THREE.Vector3(cx + 1.5, 0, cz - 2.5));
    enemySpawns.push({ type: 'sentinel', pos: new THREE.Vector3(cx + 4, 0, cz - 4) });
    if (rng() < 0.6) enemySpawns.push({ type: 'wasp', pos: new THREE.Vector3(cx - 6, 0, cz + 6) });
  }

  // ---- Shipping containers (axis-aligned so AABB collision stays honest) ----
  function addShipping(x, z, rotated) {
    claim(x, z, 5);
    const w = rotated ? 2.5 : 6.2;
    const d = rotated ? 6.2 : 2.5;
    const mat = containerMats[Math.floor(rng() * containerMats.length)];
    box(w, 2.6, d, x, 1.3, z, mat);
    if (rng() < 0.35) box(w, 2.6, d, x, 1.3 + 2.6, z, containerMats[Math.floor(rng() * containerMats.length)]);
    if (rng() < 0.5) addContainer('crate', x + (rotated ? 2.6 : 0), z + (rotated ? 0 : 2.6));
    lootSpots.push(new THREE.Vector3(x - (rotated ? 2.4 : 0), 0, z - (rotated ? 0 : 2.4)));
  }

  // ---- Rocks and dead trees ------------------------------------------------
  function addRock(x, z) {
    const r = randRange(rng, 1.0, 2.6);
    claim(x, z, r + 1);
    const geo = new THREE.IcosahedronGeometry(r, 0);
    const posAttr = geo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      posAttr.setXYZ(
        i,
        posAttr.getX(i) * (0.8 + rng() * 0.4),
        posAttr.getY(i) * (0.55 + rng() * 0.3),
        posAttr.getZ(i) * (0.8 + rng() * 0.4),
      );
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, matRock);
    mesh.position.set(x, r * 0.35, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    colliderMeshes.push(mesh);
    colliders.push({ minX: x - r * 0.8, maxX: x + r * 0.8, minZ: z - r * 0.8, maxZ: z + r * 0.8 });
  }

  function addTree(x, z) {
    claim(x, z, 1.5);
    const h = randRange(rng, 4, 7);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, h, 6), matRust);
    trunk.position.set(x, h / 2, z);
    trunk.castShadow = true;
    group.add(trunk);
    colliderMeshes.push(trunk);
    colliders.push({ minX: x - 0.3, maxX: x + 0.3, minZ: z - 0.3, maxZ: z + 0.3 });
    for (let i = 0; i < 3; i++) {
      const bl = randRange(rng, 1, 2.2);
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, bl, 5), matRust);
      branch.position.set(x, h * randRange(rng, 0.5, 0.9), z);
      branch.rotation.set(randRange(rng, 0.6, 1.4), rng() * Math.PI * 2, 0);
      group.add(branch);
    }
  }

  // ---- Perimeter mountains ---------------------------------------------------
  const perimeterCount = 34;
  for (let i = 0; i < perimeterCount; i++) {
    const a = (i / perimeterCount) * Math.PI * 2 + rng() * 0.12;
    const d = half + randRange(rng, 14, 34);
    const s = randRange(rng, 14, 30);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(s, s * randRange(rng, 1.1, 1.7), 6), matRock);
    cone.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    group.add(cone);
  }

  // ---- Layout ----------------------------------------------------------------
  claim(0, 0, 4); // keep the crossroads clear

  // Central settlement: buildings around the crossroads.
  const buildingCount = 7;
  for (let i = 0; i < buildingCount; i++) {
    const spot = findSpot(10, 12, 52);
    if (spot) addBuilding(spot.x, spot.z);
  }

  // Two military outposts further out.
  for (let i = 0; i < 2; i++) {
    const spot = findSpot(12, 55, 85);
    if (spot) addOutpost(spot.x, spot.z);
  }

  for (let i = 0; i < 9; i++) {
    const spot = findSpot(5, 14, 95);
    if (spot) addShipping(spot.x, spot.z, rng() < 0.5);
  }
  for (let i = 0; i < 16; i++) {
    const spot = findSpot(3, 10, half - 10);
    if (spot) addRock(spot.x, spot.z);
  }
  for (let i = 0; i < 14; i++) {
    const spot = findSpot(2, 10, half - 10);
    if (spot) addTree(spot.x, spot.z);
  }

  // Standalone containers and ground loot scattered in the open.
  for (let i = 0; i < 4; i++) {
    const spot = findSpot(2, 12, 90);
    if (spot) { claim(spot.x, spot.z, 2); addContainer(rng() < 0.6 ? 'crate' : 'locker', spot.x, spot.z); }
  }
  for (let i = 0; i < 18; i++) {
    const spot = findSpot(1, 8, half - 12);
    if (spot) lootSpots.push(new THREE.Vector3(spot.x, 0, spot.z));
  }

  // Roaming Wasps and a couple of extra Tick packs in the wild.
  for (let i = 0; i < 4; i++) {
    const spot = findSpot(1, 25, 90);
    if (spot) enemySpawns.push({ type: 'wasp', pos: new THREE.Vector3(spot.x, 0, spot.z) });
  }
  for (let i = 0; i < 2; i++) {
    const spot = findSpot(1, 30, 95);
    if (spot) {
      for (let k = 0; k < 3; k++) {
        enemySpawns.push({
          type: 'tick',
          pos: new THREE.Vector3(spot.x + randRange(rng, -4, 4), 0, spot.z + randRange(rng, -4, 4)),
        });
      }
    }
  }

  // ---- Player spawn & extraction beacons ------------------------------------
  const spawnAngle = rng() * Math.PI * 2;
  const playerSpawn = new THREE.Vector3(Math.cos(spawnAngle) * (half - 14), 0, Math.sin(spawnAngle) * (half - 14));

  const extractions = [];
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0x39e6a0, transparent: true, opacity: 0.22,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  for (let i = 0; i < 2; i++) {
    // Opposite-ish side of the map from the player, far apart from each other.
    const a = spawnAngle + Math.PI + (i === 0 ? -0.7 : 0.7) + randRange(rng, -0.25, 0.25);
    const d = randRange(rng, half - 35, half - 15);
    const pos = new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d);

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.6, 70, 16, 1, true), beaconMat.clone());
    pillar.position.copy(pos).y = 35;
    group.add(pillar);

    const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.0, 40), beaconMat.clone());
    ring.material.opacity = 0.65;
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos).y = 0.08;
    group.add(ring);

    const light = new THREE.PointLight(0x39e6a0, 10, 30);
    light.position.copy(pos).y = 3;
    group.add(light);

    extractions.push({ pos, radius: 5, pillar, ring });
  }

  // Keep enemies away from the player's insertion point (beyond any sight range).
  const safeSpawns = enemySpawns.filter((s) => s.pos.distanceTo(playerSpawn) > 50);

  return {
    group, colliders, colliderMeshes, containers, lootSpots,
    enemySpawns: safeSpawns, extractions, playerSpawn,
    bounds: half,
    dispose() {
      scene.remove(group);
      group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
        }
      });
    },
  };
}
