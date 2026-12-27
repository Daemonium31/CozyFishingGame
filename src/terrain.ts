import type { Water } from './rules';
import { mix, noise, PLACES, smooth, type Place } from './places';

export const WORLD_SIZE = 260;

/** The campsite you are at. Everything below answers for this one. */
export let place: Place = PLACES[0];
export const setPlace = (p: Place) => { place = p; };

/** Ground height. Water sits at y = 0, so anything below that is under water. */
export function heightAt(x: number, z: number) {
  const r = Math.hypot(x, z);
  let h = 1 + noise(x * 0.06, z * 0.06) * 1.1 + noise(x * 0.2, z * 0.2) * 0.25;
  h = mix(1.25, h, smooth(5, 14, r));
  h += smooth(place.size - 2, place.size + 40, r) * (17 + 14 * noise(x * 0.045 + 9, z * 0.045)) * place.rim;
  h += place.hill.h * Math.exp(-((x - place.hill.x) ** 2 + (z - place.hill.z) ** 2) / 380);
  for (const w of place.waters) h = mix(w.bed, h, w.land(x, z));
  return h;
}

export function onBridge(x: number, z: number) {
  const b = place.bridge;
  return !!b && Math.abs(z - b.z) < 1.15 && Math.abs(x - b.x) < b.half;
}
export function deckHeight(x: number) {
  const b = place.bridge!;
  return 1.15 + b.arch * Math.cos(((x - b.x) / b.half) * (Math.PI / 2));
}
export function groundAt(x: number, z: number, bridgeOpen: boolean) {
  const h = heightAt(x, z);
  return bridgeOpen && onBridge(x, z) ? Math.max(h, deckHeight(x)) : h;
}
export const walkable = (x: number, z: number, bridgeOpen: boolean) =>
  Math.hypot(x, z) < place.size && (heightAt(x, z) > 0.12 || (bridgeOpen && onBridge(x, z)));

/** Swimmers and boats may go a little further out than walkers. */
const afloat = (x: number, z: number, deep: number) => Math.hypot(x, z) < place.size + 18 && heightAt(x, z) < deep;
export const wet = (x: number, z: number) => afloat(x, z, 0.12);
/** Whether a boat fits here, pointing this way: enough water under the middle and under the bow. */
export const sailable = (x: number, z: number, heading: number) => afloat(x, z, -0.4) && afloat(x + Math.sin(heading) * 1.5, z + Math.cos(heading) * 1.5, -0.3);
/** The nearest dry spot a step away from a boat, if there is one. */
export function landing(x: number, z: number, free: (x: number, z: number) => boolean) {
  for (let d = 1; d <= 4.5; d += 0.5) for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
    const lx = x + Math.sin(a) * d, lz = z + Math.cos(a) * d;
    if (walkable(lx, lz, false) && free(lx, lz)) return { x: lx, z: lz };
  }
  return null;
}

/** Finds water to cast into, trying straight ahead first and then turning either way. */
export function findCast(x: number, z: number, heading: number): { x: number; z: number; water: Water | string[] } | null {
  for (let turn = 0; turn <= Math.PI; turn += 0.25) {
    for (const side of [1, -1]) {
      const a = heading + turn * side;
      for (const d of [6.5, 5.5, 4.5, 3.5]) {
        const tx = x + Math.sin(a) * d, tz = z + Math.cos(a) * d;
        if (heightAt(tx, tz) > -0.45) continue;
        const wettest = place.waters.reduce((a, b) => (b.land(tx, tz) < a.land(tx, tz) ? b : a));
        return { x: tx, z: tz, water: wettest.fish ?? wettest.kind };
      }
    }
  }
  return null;
}
