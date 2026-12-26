import { smooth } from './places';

/** The road between two campsites runs along z, from 0 to TRIP. Halfway it goes through a mountain, which hides the change of country. */
export const TRIP = 900, TUNNEL = [410, 490] as const, HALF = (TUNNEL[0] + TUNNEL[1]) / 2;
const straight = (z: number) => smooth(45, 130, Math.abs(z - HALF));
export const roadX = (z: number) => straight(z) * (26 * Math.sin(z * 0.011) + 10 * Math.sin(z * 0.027 + 1));
export const roadY = (z: number) => 5.4 + straight(z) * (1.7 * Math.sin(z * 0.017) + 0.5 * Math.sin(z * 0.05));
/** Which way the road points at z. */
export const roadTurn = (z: number) => Math.atan((roadX(z + 1) - roadX(z - 1)) / 2);
/** Metres from the middle of the road. Plus is the left-hand side as you drive. */
export const offRoad = (x: number, z: number) => (x - roadX(z)) * Math.cos(roadTurn(z));

/** A forgiving van: it cannot turn round, tip over or get stuck, and without steering it follows its own lane. */
export class Drive {
  z = 4;
  heading = roadTurn(4);
  /** Metres per second. */ speed = 0;
  x: number;
  /** Where it really moves. On a wet road this lags behind the way it points. */ private going = this.heading;
  constructor(readonly lane: number) { this.x = roadX(4) + lane; }
  get off() { return offRoad(this.x, this.z); }
  get onGrass() { return Math.abs(this.off) > 3.5; }
  get slide() { return Math.abs(this.heading - this.going) * this.speed; }
  /** `gas` and `steer` run from -1 to 1. Returns true on a bump against the edge. */
  update(dt: number, gas: number, steer: number, grip: number) {
    const top = this.onGrass ? 7 : 17, along = roadTurn(this.z);
    if (gas > 0) this.speed += gas * 5.5 * (0.45 + 0.55 * grip) * Math.max(0, 1 - this.speed / top) * dt;
    else this.speed -= (gas < 0 ? 10 * grip : 1) * dt;
    if (this.speed > top) this.speed += (top - this.speed) * (1 - Math.exp(-2.5 * dt));
    this.speed = Math.max(0, this.speed);
    const rolling = Math.min(1, this.speed / 5);
    if (Math.abs(steer) > 0.05) this.heading -= steer * 0.95 * rolling * dt;
    else {
      const home = along + Math.max(-0.3, Math.min(0.3, (this.lane - this.off) * 0.07));
      this.heading += (home - this.heading) * (1 - Math.exp(-2.6 * rolling * dt));
    }
    this.heading = Math.max(along - 0.8, Math.min(along + 0.8, this.heading));
    this.going += (this.heading - this.going) * (1 - Math.exp(-(1.2 + 11 * grip ** 2) * dt));
    this.x += Math.sin(this.going) * this.speed * dt;
    this.z += Math.cos(this.going) * this.speed * dt;
    const edge = this.z > TUNNEL[0] - 8 && this.z < TUNNEL[1] + 4 ? 2.9 : 7.5, off = this.off;
    if (Math.abs(off) <= edge) return false;
    this.x = roadX(this.z) + (Math.sign(off) * edge) / Math.cos(roadTurn(this.z));
    this.heading = this.going = roadTurn(this.z) - Math.sign(off) * 0.12;
    const hard = this.speed > 5;
    this.speed *= Math.exp(-4 * dt);
    return hard;
  }
}
