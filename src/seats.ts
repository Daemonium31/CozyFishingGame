/** Something in the landscape you can sit on. `pos` holds the corners of its triangles, before it is turned and scaled. */
export interface Perch { x: number; y: number; z: number; turn: number; size: number; name: string; pos: ArrayLike<number>; wide: number; deep: number }

/** How high the shape is at a spot, looking straight down on its triangles. */
export function surface(pos: ArrayLike<number>, x: number, z: number) {
  let top = -Infinity;
  for (let i = 0; i < pos.length; i += 9) {
    const ax = pos[i], az = pos[i + 2], bx = pos[i + 3] - ax, bz = pos[i + 5] - az, cx = pos[i + 6] - ax, cz = pos[i + 8] - az, d = bx * cz - cx * bz;
    if (Math.abs(d) < 1e-9) continue;
    const u = ((x - ax) * cz - cx * (z - az)) / d, v = (bx * (z - az) - (x - ax) * bz) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    top = Math.max(top, pos[i + 1] + u * (pos[i + 4] - pos[i + 1]) + v * (pos[i + 7] - pos[i + 1]));
  }
  return top;
}

/** The place to sit on the side nearest to you, facing out: the first spot in from the edge that is level enough and not too high. */
export function seatOn(p: Perch, fromX: number, fromZ: number) {
  const c = Math.cos(p.turn), s = Math.sin(p.turn), dx = (fromX - p.x) / p.size, dz = (fromZ - p.z) / p.size;
  const x = dx * c - dz * s, z = dx * s + dz * c;
  // On a log you sit across it, anywhere along its length. On a rock you face straight out.
  const alongX = p.wide > p.deep * 1.6, alongZ = p.deep > p.wide * 1.6, clamp = (v: number, by: number) => Math.max(-by, Math.min(by, v));
  const ox = alongX ? clamp(x, p.wide * 0.6) : 0, oz = alongZ ? clamp(z, p.deep * 0.6) : 0;
  const ux = alongX ? 0 : alongZ ? Math.sign(x) || 1 : x, uz = alongZ ? 0 : alongX ? Math.sign(z) || 1 : z, n = Math.hypot(ux, uz) || 1;
  const vx = ux / n, vz = uz / n, high = (r: number) => surface(p.pos, ox + (vx * r) / p.size, oz + (vz * r) / p.size) * p.size;
  for (let r = Math.hypot(p.wide, p.deep) * p.size; r >= 0; r -= 0.05) {
    const top = high(r);
    if (top < 0.24 || top > 1.1 || Math.abs(high(r - 0.2) - top) > 0.13) continue;
    const lx = ox * p.size + vx * (r - 0.14), lz = oz * p.size + vz * (r - 0.14);
    return { x: p.x + lx * c + lz * s, y: p.y + top, z: p.z - lx * s + lz * c, heading: Math.atan2(vx * c + vz * s, vz * c - vx * s) };
  }
  return null;
}
