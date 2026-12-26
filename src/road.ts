import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { air, box, build, cyl, dress, lit, part, shade, solid } from './art';
import { Drive, HALF, roadTurn, roadX, roadY, TRIP, TUNNEL } from './drive';
import { shape } from './models';
import { noise, smooth, type Place } from './places';
import type { Stage } from './weather';
import { breeze, brush, camper, earth, grassy, mood, sky, TREES, tuft } from './world';

const STEP = 5, COLS = [-125, -95, -70, -52, -38, -28, -21, -16, -12, -9, -7, -5, 0, 5, 7, 9, 12, 16, 21, 28, 38, 52, 70, 95, 125];
const stoneInside = dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { grain: 1 });
/** Indoors: no snow settles here. */
const cosy = dress(new THREE.MeshLambertMaterial({ vertexColors: true }), { grain: 0.4, rim: 0.12 });
/** Countries that drive on the left. */
const LEFT = ['japan', 'scotland'];

/** How far into the mountain a spot is. Negative outside. */
const depth = (z: number) => Math.min(z - TUNNEL[0], TUNNEL[1] - z);
/** `off` is measured from the middle of the road. The sea lies on the plus side, where there is one. */
function landAt(z: number, off: number, sea: boolean) {
  const base = roadY(z), x = roadX(z) + off, a = Math.abs(off), d = depth(z);
  let h = base - 0.14 * (1 - smooth(5, 7, a)) + smooth(6, 28, a) * (noise(x * 0.035 + 7, z * 0.035) * 9 - 3) + smooth(38, 110, a) * 20;
  if (sea && off > 0) h += (-3 - h) * smooth(13, 48, off);
  h += smooth(-30, 6, d) * smooth(6.5, 20, a) * (9 + noise(x * 0.06, z * 0.06) * 16);
  if (d > 0) h = Math.max(h, base + 7.5 + smooth(0, 45, d) * 22 + noise(x * 0.09, z * 0.09) * 6);
  return h;
}

/** One country's half of the way: land, road, trees, sky and light. */
function side(p: Place, second: boolean, title: string) {
  const group = new THREE.Group(), sea = p.id !== 'home', snowy = p.id === 'norway';
  const from = second ? TUNNEL[1] - 45 : -95, to = second ? TRIP + 95 : TUNNEL[0] + 45, rows = Math.round((to - from) / STEP);
  const c = Object.fromEntries(Object.entries(p.ground).map(([k, v]) => [k, new THREE.Color(v)])) as Record<keyof Place['ground'], THREE.Color>, tint = new THREE.Color();
  const paint = (x: number, z: number, off: number, h: number) => {
    tint.lerpColors(c.grassA, c.grassB, noise(x * 0.09 + 3, z * 0.09));
    const rock = Math.max(smooth(11, 24, h + noise(x * 0.3, z * 0.3) * 5) * (snowy ? 0.4 : 0.75), smooth(0, 3, depth(z)) * 0.8), verge = 1 - smooth(5.2, 7.5, Math.abs(off) + noise(x * 0.7, z * 0.7) * 1.4), shore = 1 - smooth(0.4, 1.9, h);
    tint.lerp(c.rock, rock).lerp(c.dirt, verge * 0.8).lerp(c.sand, shore);
    return snowy ? 0 : 1 - Math.max(rock, verge * 0.8, shore);
  };
  // Land, in stretches of 90 metres so that what lies behind you is skipped
  for (let r0 = 0; r0 < rows; r0 += 18) {
    const n = Math.min(18, rows - r0), pos: number[] = [], col: number[] = [], cover: number[] = [], index: number[] = [], W = COLS.length;
    for (let r = 0; r <= n; r++) for (const off of COLS) {
      const z = from + (r0 + r) * STEP, x = roadX(z) + off, h = landAt(z, off, sea);
      cover.push(paint(x, z, off, h));
      pos.push(x, h, z);
      col.push(tint.r, tint.g, tint.b);
    }
    for (let r = 0; r < n; r++) for (let k = 0; k < W - 1; k++) {
      // Leave the mouth of the tunnel open.
      const z = from + (r0 + r) * STEP;
      if (depth(z) <= 0 !== depth(z + STEP) <= 0 && COLS[k] >= -7 && COLS[k + 1] <= 7) continue;
      const a = r * W + k;
      index.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setAttribute('cover', new THREE.Float32BufferAttribute(cover, 1));
    g.setIndex(index);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, earth);
    m.receiveShadow = true;
    group.add(m);
  }
  // The road: dark tar between two strips of gravel, with a slight bulge so rain runs off
  const rp: number[] = [], rc: number[] = [], ri: number[] = [], tar = new THREE.Color('#5d5a60'), edge = new THREE.Color(p.ground.dirt).multiplyScalar(0.8), R = [[-4.9, 1], [-3.6, 1], [-3.5, 0], [0, 0], [3.5, 0], [3.6, 1], [4.9, 1]];
  for (let r = 0; r <= rows; r++) for (const [off, dirt] of R) {
    const z = from + r * STEP;
    rp.push(roadX(z) + off / Math.cos(roadTurn(z)), roadY(z) + 0.05 * (1 - Math.abs(off) / 5), z);
    (dirt ? edge : tar).toArray(rc, rc.length);
  }
  for (let r = 0; r < rows; r++) for (let k = 0; k < 6; k++) { const a = r * 7 + k; ri.push(a, a + 7, a + 1, a + 1, a + 7, a + 8); }
  const rg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)).setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)).setAttribute('cover', new THREE.Float32BufferAttribute(new Float32Array(rp.length / 3), 1));
  rg.setIndex(ri);
  rg.computeVertexNormals();
  const road = new THREE.Mesh(rg, earth);
  road.receiveShadow = true;
  group.add(road);

  // Things along the way, all merged: dashes, roadside posts and wooden poles
  const along: THREE.BufferGeometry[] = [], white = '#f6efe0';
  const put = (g: THREE.BufferGeometry, color: string, z: number, off: number, y: number, turn = 0) => { const t = roadTurn(z); along.push(part(g, color, [roadX(z) + off / Math.cos(t), roadY(z) + y, z], [0, t + turn, 0])); };
  for (let z = from; z < to; z += 7) put(box(0.14, 0.01, 2.6), white, z, 0, 0.058);
  for (let z = from; z < to; z += 14) if (depth(z) < -4) for (const k of [-1, 1]) { put(box(0.12, 0.85, 0.1), white, z, k * 5.6, 0.35); put(box(0.13, 0.12, 0.11), '#d9483f', z, k * 5.6, 0.62); }
  for (let z = from + 6; z < to; z += 42) if (depth(z) < -16) { const y = landAt(z, -10.5, sea) - roadY(z); put(cyl(0.09, 0.13, 7, 6), '#7a5639', z, -10.5, y + 3.3); put(box(1.7, 0.12, 0.12), '#6b4a34', z, -10.5, y + 6.3); put(box(1.2, 0.1, 0.1), '#6b4a34', z, -10.5, y + 5.7); }
  const bits = build(along, solid);
  bits.frustumCulled = false;
  group.add(bits);

  // The mouth of the tunnel
  const mouth = second ? TUNNEL[1] : TUNNEL[0], wall = new THREE.Shape().moveTo(-10, -2).lineTo(10, -2).lineTo(10, 8.5).lineTo(6, 10.6).lineTo(0, 11.6).lineTo(-6, 10.6).lineTo(-10, 8.5).closePath();
  wall.holes.push(new THREE.Path().moveTo(-4.7, -1).lineTo(-4.7, 1.4).absarc(0, 1.4, 4.7, Math.PI, 0, true).lineTo(4.7, -1).closePath());
  const arch = Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * Math.PI; return part(box(0.95, 0.8, 1.5), i % 2 ? '#b8afa4' : '#a59b90', [Math.cos(a) * 5.05, 1.4 + Math.sin(a) * 5.05, 0], [0, 0, a]); });
  const portal = new THREE.Mesh(mergeGeometries([part(new THREE.ExtrudeGeometry(wall, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5), '#958b82'), ...arch]), stoneInside);
  portal.position.set(roadX(mouth), roadY(mouth), mouth);
  group.add(portal);
  const long = TUNNEL[1] - TUNNEL[0], tube = new THREE.CylinderGeometry(4.7, 4.7, long, 22, 16, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 1.4, 0);
  const inside = new THREE.Mesh(mergeGeometries([part(tube, '#8d857f'), ...[-1, 1].map((k) => part(box(0.1, 2.4, long), '#7b7470', [k * 4.7, 0.4, 0]))]), stoneInside);
  inside.position.set(roadX(HALF), roadY(HALF), HALF);
  const lamps = build(Array.from({ length: 10 }, (_, i) => part(box(0.5, 0.08, 1.4), '#ffd99a', [0, 5.95, (i - 4.5) * 8])), lit);
  lamps.position.copy(inside.position);
  group.add(inside, lamps);

  // A sign, painted on a small canvas
  const board = document.createElement('canvas'), g = board.getContext('2d')!;
  board.width = 512; board.height = 160;
  g.fillStyle = '#2f5d4a'; g.fillRect(0, 0, 512, 160);
  g.strokeStyle = '#f8ead0'; g.lineWidth = 7; g.strokeRect(11, 11, 490, 138);
  g.fillStyle = '#f8ead0'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const [big, small] = title.split('|');
  g.font = '600 52px Georgia, serif'; g.fillText(big, 256, 62, 460);
  g.font = '34px Georgia, serif'; g.fillText(small, 256, 114, 460);
  const face = new THREE.CanvasTexture(board);
  face.colorSpace = THREE.SRGBColorSpace;
  const signZ = second ? TUNNEL[1] + 45 : 48, sign = new THREE.Group(), plate = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.44), new THREE.MeshLambertMaterial({ map: face }));
  plate.position.set(0, 2.9, -0.06);
  plate.rotation.y = Math.PI;
  sign.add(plate, build([part(box(4.7, 1.54, 0.08), '#7a5639', [0, 2.9, 0]), ...[-1.5, 1.5].map((x) => part(cyl(0.07, 0.09, 3.6, 6), '#7a5639', [x, 1.2, 0.02]))]));
  sign.position.set(roadX(signZ) - 8.6, landAt(signZ, -8.6, sea), signZ);
  sign.rotation.y = roadTurn(signZ) - 0.15;
  group.add(sign);

  // Trees, bushes and grass
  let seed = second ? 71 : 13;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647, o = new THREE.Object3D(), fields: { mesh: THREE.InstancedMesh; z: number; rich: boolean }[] = [];
  const sow = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, size: [number, number], near: number, far: number, opt: { ground?: boolean; rich?: boolean; shadow?: boolean } = {}) => {
    const LONG = 65;
    for (let z0 = from; z0 < to; z0 += LONG) {
      const at: [THREE.Matrix4, THREE.Color][] = [];
      for (let i = 0; i < count; i++) {
        const z = z0 + rand() * LONG, off = (rand() < 0.5 ? -1 : 1) * (near + (far - near) * rand() ** 1.7), h = landAt(z, off, sea), x = roadX(z) + off;
        if (h < 1.5 || depth(z) > -2 || (Math.abs(z - signZ) < 6 && off < 0 && off > -13) || (!opt.ground && noise(x * 0.04 + 20, z * 0.04) < 0.3)) continue;
        // Bends bring the road nearer than the numbers say.
        if (Math.min(...[-20, -10, 0, 10, 20].map((k) => Math.hypot(roadX(z + k) - x, k))) < near) continue;
        o.position.set(x, h - 0.06, z);
        o.rotation.y = rand() * 7;
        o.scale.setScalar(size[0] + (size[1] - size[0]) * rand());
        o.updateMatrix();
        if (opt.ground) paint(x, z, off, h); else tint.setHSL(0.09, 0.3, 0.84 + rand() * 0.14);
        at.push([o.matrix.clone(), tint.clone()]);
      }
      if (!at.length) continue;
      const mesh = new THREE.InstancedMesh(geo, mat, at.length);
      at.forEach(([m, k], i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, k); });
      mesh.castShadow = !!opt.shadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
      fields.push({ mesh, z: z0 + LONG / 2, rich: !!opt.rich });
    }
  };
  const all = p.trees.filter((t) => t.kind !== 'heather' && t.kind !== 'bamboo'), total = all.reduce((a, t) => a + t.count, 0);
  for (const t of all) {
    const { models, tall, paint: colors } = TREES[t.kind as keyof typeof TREES], low = t.kind === 'shrub';
    for (const m of models) { const geo = shade(shape(m, tall, colors)); sow(geo.setAttribute('cover', new THREE.BufferAttribute(geo.userData.cover, 1)), breeze, Math.ceil((t.count / total) * 62 / models.length), t.size, low ? 7 : 11, 85, { shadow: !low }); }
  }
  if (p.id === 'scotland') sow(shade(build(Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, r = 0.08 + (i % 4) * 0.08; return part(new THREE.ConeGeometry(0.07, 0.42, 4), i % 3 ? '#b27fd4' : '#6f8a55', [Math.cos(a) * r, 0.2, Math.sin(a) * r], [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4]); })).geometry, 0.75, 1.2), brush, 420, [0.8, 1.9], 6.8, 45);
  if (!snowy) sow(tuft(0.42, 0.042, 6), grassy, 1500, [0.7, 1.7], 6.2, 30, { ground: true });
  sow(shade(part(new THREE.IcosahedronGeometry(0.5, 1), p.ground.rock), 0.7, 1.15), solid, 14, [0.4, 2.2], 8, 60, { shadow: true });

  const dome = sky(p), hemi = new THREE.HemisphereLight(p.sky.above, p.sky.below, p.sky.fill), sun = new THREE.DirectionalLight(p.sky.light, p.sky.power), bounce = new THREE.DirectionalLight(p.sky.zenith, 0.55);
  bounce.position.set(-p.sky.sun[0], 0.5, -p.sky.sun[2]);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 150 });
  group.add(dome, hemi, sun, sun.target, bounce);
  let lake: THREE.ShaderMaterial | undefined;
  if (sea) {
    lake = new THREE.ShaderMaterial({
      uniforms: { uTime: air.uTime, uSurface: air.uSurface, uWind: air.uWind, uSun: { value: new THREE.Vector3(...p.sky.sun).normalize() }, uDeep: { value: new THREE.Color(p.water.deep) }, uShallow: { value: new THREE.Color(p.water.shallow) }, uHaze: { value: new THREE.Color(p.sky.haze) }, uZenith: { value: new THREE.Color(p.sky.zenith) }, uGlow: { value: new THREE.Color(p.sky.light) }, uFog: { value: new THREE.Vector2(...p.sky.fog) }, uDull: { value: 0 } },
      vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D uSurface; uniform float uTime, uWind, uDull; uniform vec3 uSun, uDeep, uShallow, uHaze, uZenith, uGlow; uniform vec2 uFog; varying vec3 vAt;
        float swell(vec2 p) { return texture2D(uSurface, p * .021 + uTime * vec2(.006, .003)).b + .5 * texture2D(uSurface, p * .06 - uTime * vec2(.004, .009)).g; }
        void main() {
          vec3 eye = cameraPosition - vAt; float away = length(eye); eye /= away;
          float h = swell(vAt.xz), k = (.5 + uWind * 1.6) / (1. + away * .012);
          vec3 n = normalize(vec3((h - swell(vAt.xz + vec2(.6, 0.))) * k, .35, (h - swell(vAt.xz + vec2(0., .6))) * k));
          float edge = pow(1. - max(dot(eye, n), 0.), 4.);
          vec3 col = mix(mix(uDeep, uShallow, .25 + .3 * h), mix(uHaze, uZenith, .35), .15 + .75 * edge);
          col += uGlow * pow(max(dot(n, normalize(eye + uSun)), 0.), 220.) * 1.6 * (1. - uDull);
          col = mix(col, vec3(.92), smoothstep(1.02, 1.2, h * (.85 + uWind * .3)) * .5);
          gl_FragColor = vec4(mix(col, uHaze, smoothstep(uFog.x, uFog.y, away)), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(260, to - from + 200).rotateX(-Math.PI / 2), lake);
    sheet.position.set(145, 0, (from + to) / 2);
    group.add(sheet);
  }
  return { p, group, sun, dome, fields, stage: { p, sun, hemi, dome: dome.material, lake, puffs: [], cover: 0 } as unknown as Stage };
}

export function createRoad(scene: THREE.Scene, from: Place, to: Place) {
  const root = new THREE.Group(), fog = (scene.fog = new THREE.Fog(from.sky.haze, ...from.sky.fog));
  const halves = [side(from, false, `${to.name}|${to.id === from.id ? 'The long way round' : `${to.country}, straight ahead`}`), side(to, true, `${to.id === 'home' ? 'Home Valley' : to.country}|${LEFT.includes(to.id) ? 'Please keep left' : 'Please keep right'}`)];
  halves.forEach((h) => { h.stage.fog = fog; root.add(h.group); });
  const van = camper(true), body = new THREE.Group(), seat = new THREE.Object3D(), cab = new THREE.Group(), wheel = new THREE.Group();
  body.add(van, cab);
  root.add(body);
  // What you see from the driver's seat
  const dark = '#4a3a34', cream = '#e9dcc4', teal = '#3f9a98';
  const wiper = () => build([part(box(0.012, 0.6, 0.012), '#2b2622', [0, 0.3, 0])], cosy);
  const wipers = [0.42, -0.36].map((x) => { const w = wiper(); w.position.set(x, 1.3, 1.68); cab.add(w); return w; });
  cab.add(build([
    part(box(1.7, 0.2, 0.46), teal, [0, 1.12, 1.46]), part(box(1.7, 0.05, 0.5), cream, [0, 1.235, 1.46]), part(box(1.7, 0.5, 0.05), dark, [0, 0.85, 1.3]),
    ...[-0.86, 0.86].flatMap((x) => [part(box(0.07, 0.95, 0.09), cream, [x, 1.68, 1.5], [-0.2, 0, 0]), part(box(0.07, 0.95, 0.12), cream, [x, 1.68, 0.1]), part(box(0.09, 0.3, 1.9), teal, [x, 1.1, 0.7]), part(box(0.08, 0.06, 1.9), cream, [x, 1.27, 0.7])]),
    part(box(1.8, 0.1, 1.7), cream, [0, 2.16, 0.7]), part(box(0.34, 0.1, 0.05), dark, [0, 2, 1.28], [0.15, 0, 0]),
    // The radio, a sleepy hula fish and two seats
    part(box(0.44, 0.13, 0.04), dark, [0, 1.13, 1.22]), part(box(0.5, 0.14, 0.5), '#b5654a', [0.42, 0.72, 0.42]), part(box(0.5, 0.75, 0.13), '#b5654a', [0.42, 1.05, 0.14], [-0.12, 0, 0]), part(box(0.5, 0.14, 0.5), '#b5654a', [-0.42, 0.72, 0.42]), part(box(0.5, 0.6, 0.13), '#b5654a', [-0.42, 0.98, 0.14], [-0.12, 0, 0]),
  ], cosy), build([part(box(0.24, 0.05, 0.01), '#ffcf7a', [0, 1.14, 1.196])], lit));
  wheel.add(build([part(new THREE.TorusGeometry(0.19, 0.018, 7, 22), dark), part(box(0.36, 0.03, 0.02), dark), part(box(0.03, 0.18, 0.02), dark, [0, -0.09, 0]), part(cyl(0.05, 0.05, 0.03, 10), cream, [0, 0, 0], [1.57, 0, 0])], cosy));
  wheel.position.set(0.42, 1.24, 1.1);
  wheel.rotation.x = 0.5;
  seat.position.set(0.42, 1.62, 0.5);
  cab.add(wheel, seat);
  const beam = new THREE.SpotLight('#ffe9b8', 0, 60, 0.55, 0.7, 1.2);
  beam.position.set(0, 1.1, 2.1);
  beam.target.position.set(0, 0.2, 24);
  body.add(beam, beam.target);
  scene.add(root);

  const drive = new Drive(LEFT.includes(from.id) ? 1.7 : -1.7);
  let half = halves[0], roll = 0, spin = 0, light = false;
  const enter = () => { mood(half.p); halves.forEach((h) => { h.group.visible = h === half; }); (drive as { lane: number }).lane = LEFT.includes(half.p.id) ? 1.7 : -1.7; };
  enter();
  return {
    drive, body, seat, from, to,
    get stage() { return half.stage; },
    get place() { return half.p; },
    get left() { return Math.max(0, TRIP - drive.z); },
    setLight(on: boolean) {
      light = on;
      air.uReach.value = on ? 30 : 62;
      air.uFine.value = on ? 0 : 1;
      for (const h of halves) { h.sun.shadow.mapSize.setScalar(on ? 1024 : 2048); h.sun.shadow.map?.dispose(); h.sun.shadow.map = null; }
    },
    update(dt: number, gas: number, steer: number, grip: number, inside: boolean, gloom: number) {
      const bump = drive.update(dt, gas, steer, grip), t = (air.uTime.value += dt), { x, z, heading, speed } = drive;
      const now = halves[z < HALF ? 0 : 1];
      if (now !== half) { half = now; enter(); }
      half.stage.cover = smooth(TUNNEL[0] - 3, TUNNEL[0] + 9, z) * (1 - smooth(TUNNEL[1] - 9, TUNNEL[1] + 2, z));
      const rough = (drive.onGrass ? 0.05 : 0.008) * Math.min(1, speed / 6), up = roadY(z + 1.2), down = roadY(z - 1.2);
      roll += (steer * speed * 0.0035 - roll) * (1 - Math.exp(-5 * dt));
      body.position.set(x, (up + down) / 2 + 0.04 + Math.sin(t * 23) * rough + Math.sin(t * 37) * rough * 0.6, z);
      body.rotation.set(-Math.atan((up - down) / 2.4) + Math.sin(t * 19) * rough * 0.5, heading, roll + Math.sin(t * 29) * rough * 0.5, 'YXZ');
      spin += (speed * dt) / 0.36;
      for (const w of van.userData.wheels as THREE.Object3D[]) w.rotation.set(spin, w.userData.front ? -steer * 0.35 : 0, 0, 'YXZ');
      wheel.rotation.z += (steer * 1.4 - wheel.rotation.z) * (1 - Math.exp(-7 * dt));
      const wet = Math.max(air.uRain.value, 0) > 0.05 && !half.stage.cover;
      wipers.forEach((w) => { w.rotation.z = 1.35 - (wet ? (0.5 + 0.5 * Math.sin(t * 5.5)) * 1.9 : 0); });
      van.visible = !inside;
      cab.visible = inside;
      beam.intensity = 90 * Math.max(half.stage.cover, half.p.sky.night ? 0.9 : 0, gloom);
      const { sun, dome } = half;
      dome.position.set(x, 0, z);
      sun.target.position.set(Math.round(x / 2) * 2, 5, Math.round((z + 18) / 2) * 2);
      sun.position.copy(sun.target.position).addScaledVector(air.uSunDir.value, 80);
      air.uFoot.value.set(x, body.position.y, z);
      const far = Math.min(fog.far + 40, light ? 130 : 260);
      for (const f of half.fields) f.mesh.visible = f.z > z - 60 && f.z - z < (f.mesh.material === grassy ? air.uReach.value + 35 : far);
      return bump;
    },
    dispose() {
      scene.remove(root);
      root.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); const k = (m.material as THREE.MeshLambertMaterial | undefined)?.map; if (k) k.dispose(); });
      for (const h of halves) h.sun.shadow.map?.dispose();
      beam.dispose();
    },
  };
}
export type Road = ReturnType<typeof createRoad>;
