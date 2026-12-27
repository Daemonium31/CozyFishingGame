import * as THREE from 'three';
import { Rig, shape, type Paint } from './models';
import type { Look } from './places';
import { build, cyl, part, solid, type Vec3 } from './art';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export interface Pose {
  walk: number; sit: boolean; right: number; left: number; look: number;
  /** Elbows, from 0 (straight) to about 2 (hand at the shoulder). Left out, they hang easy. */
  bendRight?: number; bendLeft?: number;
  /** How far the hands turn in toward each other. */
  inward?: number;
  /** Leaning into a turn. */ tilt?: number;
  /** Lying forward in the water, in radians. */ swim?: number;
  /** Sitting: how far the thighs fold up, a quarter turn on an ordinary seat and more on a low one. */ fold?: number;
  /** Sitting high enough for the feet to swing. */ dangle?: boolean;
}
export const REST: Pose = { walk: 0, sit: false, right: 0, left: 0, look: 0 };

/** How far the thighs fold on a seat of ordinary height. */
export const FOLD = 1.45;
const WOMEN = new Set(['Woman', 'Hiker']);
type Parts = () => THREE.BufferGeometry[];
const ball = (r: number, color: string, at: Vec3, size: Vec3 = [1, 1, 1]) => part(new THREE.IcosahedronGeometry(r, 1), color, at, [0, 0, 0], size);
const mug = (color: string): Parts => () => [part(cyl(0.05, 0.042, 0.1, 10), color, [0, 0.02, 0]), part(cyl(0.043, 0.043, 0.01, 10), '#6b3f2c', [0, 0.068, 0]), part(new THREE.TorusGeometry(0.03, 0.009, 4, 8), color, [0.06, 0.02, 0])];
const scarf = (color: string, stripe: string): Parts => () => [
  part(new THREE.TorusGeometry(0.105, 0.042, 6, 12), color, [0, 0, 0.0], [1.5, 0, 0], [1, 1, 1.1]),
  ...[0, 1, 2, 3].map((i) => part(new THREE.BoxGeometry(0.085, 0.075, 0.03), i % 2 ? stripe : color, [0.06, -0.07 - i * 0.072, 0.135], [-0.06, 0, 0.05])),
];
/** Things worn round the neck, measured from the base of the neck. */
const NECK: Record<string, Parts> = {
  shawl: () => [part(new THREE.CylinderGeometry(0.1, 0.225, 0.17, 12, 1, true), '#a9688a', [0, -0.055, 0], [0, 0, 0], [1, 1, 0.72]), part(new THREE.TorusGeometry(0.219, 0.014, 4, 14), '#f0d9e2', [0, -0.135, 0], [1.57, 0, 0], [1, 0.72, 1]), ball(0.028, '#f0bd52', [0, -0.04, 0.12])],
  redScarf: scarf('#d9483f', '#fbf0dc'), blueScarf: scarf('#e0a13f', '#39445c'), tartan: scarf('#2f6b52', '#b5403c'),
  shells: () => Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * Math.PI * 2; return ball(0.021, i % 3 ? '#fff4df' : '#f2784b', [Math.sin(a) * 0.1, -0.03 - (1 + Math.cos(a)) * 0.035, Math.cos(a) * 0.1 + 0.02]); }),
  bandana: () => [part(new THREE.TorusGeometry(0.095, 0.028, 5, 12), '#f0bd52', [0, -0.01, 0.0], [1.5, 0, 0]), part(new THREE.ConeGeometry(0.085, 0.13, 3), '#f0bd52', [0, -0.09, 0.125], [Math.PI - 0.25, 0, 0], [1, 1, 0.3])],
};
/** Things held in a hand. They stay upright while the arm moves. */
const HELD: Record<string, Parts> = {
  tea: mug('#6fa08a'), cocoa: mug('#d9483f'),
  knitting: () => [part(new THREE.BoxGeometry(0.2, 0.17, 0.03), '#e59a7a', [0.1, -0.06, 0.02]), part(new THREE.BoxGeometry(0.2, 0.035, 0.034), '#fbf0dc', [0.1, -0.05, 0.02]), ...[-1, 1].map((k) => part(cyl(0.006, 0.006, 0.32, 4), '#c9a36b', [0.1 + k * 0.03, 0.05, 0.02], [0, 0, k * 1.05]))],
  hammer: () => [part(cyl(0.015, 0.018, 0.34, 6), '#a87b52', [0, 0.1, 0.05], [0.5, 0, 0]), part(new THREE.BoxGeometry(0.065, 0.065, 0.17), '#7d8590', [0, 0.25, 0.13], [0.5, 0, 0])],
  brush: () => [part(cyl(0.007, 0.009, 0.24, 5), '#c98d5c', [0, 0.05, 0.05], [1.0, 0, 0]), part(new THREE.ConeGeometry(0.014, 0.05, 5), '#7fa6d4', [0, 0.12, 0.17], [1.0, 0, 0])],
  palette: () => [part(cyl(0.13, 0.13, 0.014, 12), '#c99a66', [0, 0.02, 0.05]), ...['#f3a9bb', '#7fa6d4', '#ffffff', '#6fb35c', '#f0bd52'].map((c, i) => ball(0.022, c, [Math.cos(i * 1.1) * 0.085, 0.032, 0.05 + Math.sin(i * 1.1) * 0.085], [1, 0.45, 1]))],
  coconut: () => [ball(0.085, '#7a5136', [0, 0.02, 0.03]), part(cyl(0.062, 0.062, 0.012, 9), '#fffaf0', [0, 0.092, 0.03]), part(cyl(0.007, 0.007, 0.16, 4), '#f2784b', [0.02, 0.15, 0.03], [0, 0, -0.3]), part(new THREE.ConeGeometry(0.055, 0.035, 7), '#ffd75e', [-0.035, 0.16, 0.03])],
  rod: () => [part(cyl(0.005, 0.014, 2.1, 5), '#8a5a3a', [0, 0.72, 0.62], [0.78, 0, 0]), part(cyl(0.032, 0.032, 0.05, 8), '#d9c08a', [0, 0.03, 0.02], [0, 0, 1.57])],
  book: () => [...[-1, 1].map((k) => part(new THREE.BoxGeometry(0.13, 0.012, 0.18), '#fffaf0', [0.08 + k * 0.064, 0.02, 0.03], [0.5, 0, k * 0.2])), part(new THREE.BoxGeometry(0.27, 0.01, 0.2), '#5a4b7a', [0.08, 0.0, 0.03], [0.5, 0, 0])],
};
/** What people do with themselves when nobody is talking to them. `t` runs in seconds. */
const DOING: Record<string, (t: number) => Partial<Pose>> = {
  knit: (t) => ({ sit: true, right: 0.55 + Math.sin(t * 5) * 0.05, left: 0.55 - Math.sin(t * 5) * 0.05, bendRight: 1.25, bendLeft: 1.25, inward: 0.55, look: 0.28 }),
  mend: (t) => ({ right: 0.7 + Math.max(0, Math.sin(t * 5)) * 0.7 * Math.max(0, Math.sign(Math.sin(t * 0.7))), bendRight: 1.0, look: 0.22 }),
  sip: (t) => { const k = Math.max(0, Math.sin(t * 0.6) - 0.72) * 3.5; return { right: 0.45 + k * 0.45, bendRight: 1.45 + k * 0.6, inward: k * 0.3, look: -k * 0.12 }; },
  paint: (t) => ({ right: 1.1 + Math.sin(t * 2.1) * 0.14, bendRight: 0.6 + Math.sin(t * 1.3) * 0.12, left: 0.5, bendLeft: 1.2 }),
  fish: (t) => ({ right: 0.75 + Math.sin(t * 0.8) * 0.05, bendRight: 0.75, left: 0.7, bendLeft: 0.8, inward: 0.3 }),
  read: (t) => ({ right: 0.6, left: 0.6, bendRight: 1.15, bendLeft: 1.15, inward: 0.45, look: 0.3 + Math.sin(t * 0.5) * 0.05 }),
};

/** A person. The source models have skeletons but no movement, so every pose here is made in code. */
export class Person {
  rig: Rig;
  group: THREE.Group;
  private joints = new Map<string, { bone: THREE.Object3D; parent: THREE.Quaternion; rest: THREE.Quaternion; angle: THREE.Vector2 }>();
  private hips: THREE.Object3D;
  private hipRest: number;
  private stride = 0;
  private thigh = 0;
  private fold = FOLD;
  /** From standing (0) to sitting (1), and the same eased at both ends. */
  sat = 0;
  eased = 0;
  /** How far the hips are behind the feet, so the feet can stay where they are while you sit down. */
  get back() { return this.thigh * Math.sin(this.fold * this.eased); }
  private time = Math.random() * 9;
  private eyes?: THREE.Mesh;
  private eyeTall = 1;
  private held: { thing: THREE.Mesh; hand: THREE.Object3D; elbow: THREE.Object3D }[] = [];

  constructor(private look: Look) {
    // The drawn-on eyes are painted away: `face` gives everyone livelier ones.
    const woman = WOMEN.has(look.model), bare = look.paint.Skin ?? `#${new THREE.Color(...(woman ? [0.71, 0.48, 0.275] : [0.9, 0.61, 0.35]) as Vec3).getHexString()}`;
    this.rig = new Rig(look.model, look.tall ?? 1.72, { ...look.paint, ...(woman ? { Brown: bare } : { Eye: bare, Eyebrows: bare }) });
    this.group = this.rig.group;
    // A slightly large head reads better from a distance, and looks friendlier.
    this.rig.bones.get('Head')!.scale.setScalar(1.14);
    this.group.updateMatrixWorld(true);
    for (const name of ['UpperArmL', 'UpperArmR', 'LowerArmL', 'LowerArmR', 'UpperLegL', 'UpperLegR', 'LowerLegL', 'LowerLegR', 'Head', 'Torso']) {
      const bone = this.rig.bones.get(name)!;
      this.joints.set(name, { bone, parent: bone.parent!.getWorldQuaternion(new THREE.Quaternion()), rest: bone.quaternion.clone(), angle: new THREE.Vector2() });
    }
    this.thigh = this.joints.get('UpperLegL')!.bone.getWorldPosition(v).distanceTo(this.joints.get('LowerLegL')!.bone.getWorldPosition(w));
    this.hips = this.group.children[0];
    this.hipRest = this.hips.position.y;
    this.face(look);
    if (look.neck) {
      const m = build(NECK[look.neck]());
      this.rig.bones.get('Neck')!.getWorldPosition(m.position);
      this.attach('Torso', m);
    }
    for (const [side, what] of [['R', look.right], ['L', look.left]] as const) {
      if (!what) continue;
      const thing = build(HELD[what]());
      this.group.add(thing);
      this.held.push({ thing, hand: this.rig.bones.get(`Hand${side}`)!, elbow: this.rig.bones.get(`LowerArm${side}`)! });
    }
    this.update(1, REST);
  }

  /** Fixes something to a bone at a spot given in the standing pose. */
  attach(bone: string, thing: THREE.Object3D) {
    this.group.updateMatrixWorld(true);
    this.group.add(thing);
    this.rig.bones.get(bone)!.attach(thing);
  }

  /** Eyes that blink, brows, a smile, warm cheeks, and whatever is on their head. */
  private face({ model, hat, hatColor: color = '#7b6a43', glasses, flower, beard, brow = '#4a3428' }: Look) {
    const top = new THREE.Box3().setFromObject(this.group, true).max.y, neck = this.rig.bones.get('Head')!.getWorldPosition(new THREE.Vector3()).y;
    // The painted eyes tell us where a face is. They are repainted as skin, and ours go on top.
    const spots = this.rig.points(WOMEN.has(model) ? 'Brown' : 'Eye').filter((p) => p.y > neck && p.z > 0.04 && Math.abs(p.x) < 0.12);
    const mean = (f: (p: THREE.Vector3) => number) => spots.reduce((n, p) => n + f(p), 0) / spots.length;
    const ex = mean((p) => Math.abs(p.x)), ey = mean((p) => p.y) - 0.004, ez = Math.max(...spots.map((p) => p.z)) - 0.004;
    const sides = [-1, 1];
    this.eyes = build(sides.flatMap((k) => [ball(0.0155, '#2b211f', [k * ex, 0, 0], [0.92, 1.4, 0.5]), ball(0.005, '#ffffff', [k * ex + 0.004, 0.008, 0.0072])]), solid);
    this.eyes.castShadow = false;
    this.eyes.position.set(0, ey, ez);
    this.attach('Head', this.eyes);
    this.eyeTall = this.eyes.scale.y;

    const dome = (r: number) => new THREE.SphereGeometry(r, 14, 7, 0, 7, 0, 1.6), h = top - 0.09;
    const hats: Record<string, Parts> = {
      brim: () => [part(cyl(0.29, 0.31, 0.03, 14), color, [0, h, 0.01]), part(cyl(0.135, 0.18, 0.15, 14), color, [0, h + 0.08, 0.01]), part(cyl(0.181, 0.184, 0.035, 14), '#6b3f2c', [0, h + 0.03, 0.01])],
      cap: () => [part(dome(0.178), color, [0, h - 0.03, 0.01], [0, 0, 0], [1, 1.02, 1.14]), part(new THREE.CylinderGeometry(0.13, 0.13, 0.016, 12, 1, false, -1.57, 3.14), color, [0, h - 0.025, 0.12], [0.12, 0, 0], [1.05, 1, 1.25]), ball(0.016, color, [0, h + 0.152, 0.01])],
      beanie: () => [part(dome(0.178), color, [0, h - 0.03, 0.01], [0, 0, 0], [1, 1.1, 1.14]), part(cyl(0.183, 0.183, 0.06, 14), '#f6efe2', [0, h - 0.015, 0.01], [0, 0, 0], [1, 1, 1.14]), ball(0.052, '#f6efe2', [0, h + 0.185, 0.01])],
      bun: () => [ball(0.085, color, [0, h + 0.02, -0.08]), part(new THREE.TorusGeometry(0.05, 0.012, 4, 10), '#e0a94a', [0, h - 0.01, -0.065], [1.2, 0, 0])],
      flatCap: () => [part(dome(0.185), color, [0, h - 0.02, 0.01], [0.1, 0, 0], [1, 0.85, 1.15]), part(cyl(0.115, 0.12, 0.018, 12), color, [0, h - 0.015, 0.125], [0.22, 0, 0]), ball(0.016, color, [0, h + 0.075, 0])],
    };
    const wear = [
      ...sides.flatMap((k) => [
        part(new THREE.BoxGeometry(0.036, 0.0085, 0.008), brow, [k * ex, ey + 0.043, ez + 0.003], [0, 0, k * -0.16]),
        ball(0.015, '#e8957c', [k * (ex + 0.015), ey - 0.04, ez - 0.011], [1.1, 0.65, 0.4]),
      ]),
      part(new THREE.TorusGeometry(0.022, 0.0042, 4, 9, 2.5), '#8a4238', [0, ey - 0.057, ez + 0.003], [0, 0, Math.PI + 0.32]),
      ...(glasses ? [...sides.map((k) => part(new THREE.TorusGeometry(0.032, 0.0042, 4, 14), '#7a5a3a', [k * (ex + 0.002), ey - 0.002, ez + 0.016])), part(new THREE.BoxGeometry(0.022, 0.005, 0.005), '#7a5a3a', [0, ey, ez + 0.018])] : []),
      ...(beard ? [ball(0.066, beard, [0, ey - 0.092, ez - 0.032], [1.1, 0.75, 0.75]), ...sides.map((k) => ball(0.024, beard, [k * 0.02, ey - 0.042, ez + 0.002], [1.2, 0.45, 0.5]))] : []),
      ...(flower ? [...[0, 1, 2, 3, 4].map((i) => ball(0.026, flower, [0.15, ey + 0.055 + Math.sin(i * 1.257) * 0.03, 0.03 + Math.cos(i * 1.257) * 0.03], [0.45, 1, 1])), ball(0.017, '#ffd86b', [0.161, ey + 0.055, 0.03])] : []),
      ...(hat ? hats[hat]() : []),
    ];
    this.attach('Head', build(wear));
  }

  private bend(name: string, x: number, z: number, k: number, second = Z) {
    const j = this.joints.get(name)!;
    j.angle.x += (x - j.angle.x) * k;
    j.angle.y += (z - j.angle.y) * k;
    // Angles are given in the body's own axes, then carried into the bone's.
    q.setFromAxisAngle(X, j.angle.x).multiply(r.setFromAxisAngle(second, j.angle.y));
    j.bone.quaternion.copy(j.parent).invert().multiply(q).multiply(j.parent).multiply(j.rest);
  }

  /** Whatever this person does when left alone. */
  pastime(): Pose { return { ...REST, ...(this.look.doing ? DOING[this.look.doing](this.time) : {}) }; }

  /** `right` and `left` raise the arms forward, from 0 (down) to about 1.6 (straight ahead) and beyond. */
  update(dt: number, p: Pose) {
    this.time += dt;
    this.stride += dt * 7.5 * p.walk;
    const k = damp(12, dt), s = Math.sin(this.stride) * 0.62 * p.walk, breathe = Math.sin(this.time * 1.7) * 0.03;
    const knee = (v: number) => ((1 + v) / 2) ** 2 * 1.15 * p.walk;
    const c = Math.cos(this.stride);
    // Standing still, weight drifts from one leg to the other.
    const lean = p.walk || p.sit ? 0 : Math.sin(this.time * 0.42) * 0.035;
    // Sitting down takes a second, getting up a little less. Knees, hips and back all follow the same curve.
    this.sat = Math.min(1, Math.max(0, this.sat + (p.sit ? dt / 1.05 : -dt / 0.8)));
    if (p.sit) this.fold = p.fold ?? FOLD;
    const e = this.eased = this.sat * this.sat * (3 - 2 * this.sat), up = 1 - e, a = this.fold * e, bow = Math.sin(Math.PI * this.sat) * 0.5;
    const legs = this.sat ? Math.max(k, Math.min(1, this.sat * 4)) : k, kick = p.dangle ? Math.sin(this.time * 1.9) * 0.16 * e : 0;
    this.bend('UpperLegL', -s * up - a, -lean - 0.06 * e, legs);
    this.bend('UpperLegR', s * up - a, -lean + 0.06 * e, legs);
    this.bend('LowerLegL', knee(c) * up + Math.max(0, a - 0.1 * e) + kick, 0, legs);
    this.bend('LowerLegR', knee(-c) * up + Math.max(0, a - 0.1 * e) - kick, 0, legs);
    const down = 1.22, easy = p.sit ? 0.7 : 0.25 + p.walk * 0.4, inward = p.inward ?? 0;
    this.bend('UpperArmL', -p.left + (p.left ? 0 : s * 0.8) + breathe, -down - inward * 0.3, k);
    this.bend('UpperArmR', -p.right + (p.right ? 0 : -s * 0.8) + breathe, down + inward * 0.3, k);
    this.bend('LowerArmL', inward, -(p.bendLeft ?? easy), k, Y);
    this.bend('LowerArmR', inward, p.bendRight ?? easy, k, Y);
    this.bend('Head', breathe + p.look - bow * 0.5, Math.sin(this.time * 0.31) * 0.05 - lean, k);
    this.bend('Torso', p.walk * p.walk * 0.07 + breathe * 0.5 + bow, lean, k);
    const drop = -this.thigh * (1 - Math.cos(a)) + Math.sin(this.stride) ** 2 * 0.045 * p.walk * up;
    // Hips swing with each step, and the whole body leans into a turn.
    this.hips.rotation.y += (s * 0.16 - this.hips.rotation.y) * k;
    this.hips.rotation.z += ((p.tilt ?? 0) - this.hips.rotation.z) * k * 0.5;
    this.hips.rotation.x += ((p.swim ?? 0) - this.hips.rotation.x) * k;
    this.hips.position.z = -0.95 * Math.sin(this.hips.rotation.x);
    this.hips.position.y += (this.hipRest + drop - this.hips.position.y) * legs;
    // A quick blink every few seconds, now and then a double one.
    const blink = this.time % 4.1;
    this.eyes!.scale.y = this.eyeTall * (blink < 0.13 || (blink > 0.3 && blink < 0.4 && this.time % 12.3 < 4.1) ? 0.12 : 1);
    if (this.held.length) this.group.updateMatrixWorld(true);
    for (const { thing, hand, elbow } of this.held) {
      hand.getWorldPosition(v);
      // The hand bone is at the wrist. The palm is a little further on.
      thing.position.copy(v).add(v.sub(elbow.getWorldPosition(w)).setLength(0.1));
      this.group.worldToLocal(thing.position);
    }
  }
}
const q = new THREE.Quaternion(), r = new THREE.Quaternion(), v = new THREE.Vector3(), w = new THREE.Vector3();

export const PLAYER: Look = {
  model: 'Adventurer', hat: 'brim', hatColor: '#8a784d', tall: 1.75, neck: 'bandana',
  paint: { Green: '#c25a3b', LightGreen: '#e8c77f', Grey: '#4e5a63', Black: '#3b3a40', Brown2: '#7a5136', Hair: '#5a3b28' },
};
export function makePlayer() {
  const p = new Person(PLAYER);
  const pack = build([shape('Backpack', 0.5, { Green: '#5f7a50', LightGreen: '#8aa06a' })]);
  pack.position.set(0, 0.92, -0.24);
  pack.rotation.y = Math.PI;
  p.attach('Torso', pack);
  return p;
}

/** An animal that potters about near its home spot. */
export class Animal {
  rig: Rig;
  private goal = new THREE.Vector2();
  private wait = Math.random() * 6;
  private heading = Math.random() * 6;
  private act = 'Idle';
  constructor(model: string, public tall: number, private home: { x: number; z: number }, private canStand: (x: number, z: number) => boolean, paint: Paint = {}) {
    this.rig = new Rig(model, tall, paint);
    if (model === 'Bull') {
      // A Highland cow is mostly fringe.
      const head = this.rig.bones.get('Head')!, b = new THREE.Box3().setFromPoints(this.rig.points('Eye_Black')), e = b.getCenter(new THREE.Vector3());
      const hair = build(Array.from({ length: 13 }, (_, i) => part(new THREE.ConeGeometry(0.035 * tall, 0.3 * tall, 4), i % 3 ? '#c9793a' : '#dc9850', [((i % 7) - 3) * 0.05 * tall, e.y + (0.06 - (i > 6 ? 0.05 : 0)) * tall, b.max.z + (i > 6 ? 0.03 : 0) * tall], [Math.PI + 0.25, 0, ((i % 7) - 3) * 0.06])));
      hair.castShadow = false;
      this.rig.group.add(hair);
      head.attach(hair);
    }
    this.rig.group.position.set(home.x, 0, home.z);
    this.goal.set(home.x, home.z);
  }
  update(dt: number, height: (x: number, z: number) => number) {
    const p = this.rig.group.position, dx = this.goal.x - p.x, dz = this.goal.y - p.z, d = Math.hypot(dx, dz);
    if (d > 0.2) {
      const step = Math.min(d, 0.9 * dt);
      this.heading = Math.atan2(dx, dz);
      const nx = p.x + (dx / d) * step, nz = p.z + (dz / d) * step;
      if (this.canStand(nx, nz)) { p.x = nx; p.z = nz; } else this.goal.set(p.x, p.z);
      this.rig.play('Walk', 0.9);
    } else {
      this.rig.play(this.act);
      if ((this.wait -= dt) < 0) {
        this.wait = 4 + Math.random() * 8;
        const a = Math.random() * 7, r = Math.random() * 5;
        this.goal.set(this.home.x + Math.cos(a) * r, this.home.z + Math.sin(a) * r);
        this.act = ['Idle', 'Eating', 'Idle_2'][Math.floor(Math.random() * 3)];
        if (!this.rig.has(this.act)) this.act = 'Idle';
      }
    }
    p.y = height(p.x, p.z);
    this.rig.group.rotation.y += Math.atan2(Math.sin(this.heading - this.rig.group.rotation.y), Math.cos(this.heading - this.rig.group.rotation.y)) * damp(5, dt);
    this.rig.update(dt);
  }
}

/** Biscuit keeps close, sits when you stop, and never gets lost. */
export class Dog {
  rig = new Rig('Dog', 0.85);
  constructor() {
    // A red bandana, tied round the neck bone
    const neck = this.rig.bones.get('Neck2') ?? this.rig.bones.get('Neck');
    if (neck) {
      const m = build([part(new THREE.TorusGeometry(0.115, 0.022, 5, 12), '#d9483f', [0, 0, 0], [1.15, 0, 0]), part(new THREE.ConeGeometry(0.08, 0.13, 3), '#d9483f', [0, -0.085, 0.1], [Math.PI - 0.3, 0, 0], [1, 1, 0.3])]);
      this.rig.group.updateMatrixWorld(true);
      neck.getWorldPosition(m.position);
      this.rig.group.add(m);
      neck.attach(m);
    }
  }
  update(dt: number, player: THREE.Vector3, heading: number, height: (x: number, z: number) => number, canStand: (x: number, z: number) => boolean, room = 1.1) {
    const p = this.rig.group.position;
    const tx = player.x - Math.sin(heading) * room + Math.cos(heading) * room, tz = player.z - Math.cos(heading) * room - Math.sin(heading) * room;
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d > 14) p.set(player.x, 0, player.z);
    else if (d > (this.moving ? 0.5 : 1.8)) {
      this.moving = true;
      const speed = d > 3.5 ? 6.2 : 3, step = Math.min(d, (this.pace += (speed - this.pace) * damp(5, dt)) * dt), nx = p.x + (dx / d) * step, nz = p.z + (dz / d) * step;
      if (canStand(nx, nz)) { p.x = nx; p.z = nz; }
      this.rig.play(speed > 4 ? 'Gallop' : 'Walk', speed > 4 ? 1 : 1.7);
      this.heading = Math.atan2(dx, dz);
    } else { this.moving = false; this.pace = 0; this.rig.play('Idle_2'); }
    p.y = height(p.x, p.z);
    const g = this.rig.group.rotation;
    g.y += Math.atan2(Math.sin(this.heading - g.y), Math.cos(this.heading - g.y)) * damp(8, dt);
    this.rig.update(dt);
  }
  /** Rides along at a spot in the boat. */
  ride(dt: number, spot: THREE.Vector3, heading: number) {
    this.rig.group.position.copy(spot);
    this.rig.group.rotation.y = this.heading = heading;
    this.moving = false;
    this.rig.play('Idle_2');
    this.rig.update(dt);
  }
  private moving = false;
  private pace = 0;
  private heading = 0;
}
