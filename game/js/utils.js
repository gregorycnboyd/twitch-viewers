// Small shared helpers.

// Deterministic seeded RNG (mulberry32).
export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const randRange = (rng, lo, hi) => lo + rng() * (hi - lo);

export function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Compass direction label from a world-space XZ delta (−Z is north).
export function compassDir(dx, dz) {
  const angle = Math.atan2(dx, -dz);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(angle / (Math.PI / 4) + 8) % 8];
}

// Push a circle (XZ) out of a set of axis-aligned boxes. Boxes are
// {minX, maxX, minZ, maxZ}. Mutates and returns pos ({x, z}).
export function resolveCircleVsBoxes(pos, radius, boxes) {
  for (const b of boxes) {
    const cx = clamp(pos.x, b.minX, b.maxX);
    const cz = clamp(pos.z, b.minZ, b.maxZ);
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        pos.x = cx + (dx / d) * radius;
        pos.z = cz + (dz / d) * radius;
      } else {
        // Center is inside the box: push out along the shallowest axis.
        const pushLeft = pos.x - b.minX + radius;
        const pushRight = b.maxX - pos.x + radius;
        const pushBack = pos.z - b.minZ + radius;
        const pushFront = b.maxZ - pos.z + radius;
        const m = Math.min(pushLeft, pushRight, pushBack, pushFront);
        if (m === pushLeft) pos.x = b.minX - radius;
        else if (m === pushRight) pos.x = b.maxX + radius;
        else if (m === pushBack) pos.z = b.minZ - radius;
        else pos.z = b.maxZ + radius;
      }
    }
  }
  return pos;
}
