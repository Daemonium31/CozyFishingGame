import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { deckHeight, heightAt, walkable, WORLD_SIZE } from './terrain';
import { halfView, mix, noise, smooth, VAN, type Place, type Spot, type TreeKind } from './places';
import { air, box, build, contactShadows, cyl, dress, leaves, lit, refill, veils, type Field, lump, part, place, shade, soft, solid, waves, type Vec3 } from './art';
import { packed } from './film';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createFire } from './flame';
import type { Stage } from './weather';
import { Animal, Person } from './characters';
import type { Perch } from './seats';
import { Rig, shape, type Paint } from './models';

const time = air.uTime;
let seed = 7;
/** Seeded, so each place is the same on every visit. */
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const leafy = (o: Parameters<typeof dress>[1]) => dress(new THREE.MeshLambertMaterial({ vertexColors: true }), o);
export const breeze = leafy({ sway: 0.012, grain: 0.6, tree: true, glow: 0.25 }), brush = leafy({ sway: 0.012, grain: 0.5, fades: 1.45 }), grassy = leafy({ sway: 0.16, fades: 1, glow: 0.5 });
// Only close to you, and only with full graphics: loose leaves on the trees, bending blades, and what lies on the ground
const thin = (o: Parameters<typeof dress>[1]) => dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), o);
const CROWN = 0.62, LAWN = 0.3, FLOOR = 0.42;
export const crown = thin({ sway: 0.014, fades: CROWN, glow: 0.8, melts: true }), lawn = thin({ sway: 0.2, fades: LAWN, glow: 0.6 }), litter = thin({ fades: FLOOR, glow: 0.2 }), gravel = leafy({ grain: 0.8, fades: FLOOR });

/** Soft round specks instead of squares, and never huge when one drifts past the camera. */
function specks(color: THREE.ColorRepresentation, size: number, opacity = 1) {
  const m = new THREE.PointsMaterial({ color, size, opacity, transparent: true, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize = min(gl_PointSize, 16.);\n#include <logdepthbuf_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', 'if (length(gl_PointCoord - .5) > .5) discard;\n#include <clipping_planes_fragment>');
  };
  return m;
}

function pathDistance(p: Place, x: number, z: number) {
  let best = Infinity;
  for (const path of p.paths) for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i], dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

export interface Trunk { x: number; z: number; r: number }

function painter(p: Place) {
  const c = Object.fromEntries(Object.entries(p.ground).map(([k, v]) => [k, new THREE.Color(v)])) as Record<keyof Place['ground'], THREE.Color>;
  /** Paints `out`, and returns how grassy the spot is, from 0 to 1. */
  return (out: THREE.Color, x: number, z: number, h: number) => {
    let bare = 0;
    const lay = (color: THREE.Color, k: number) => { out.lerp(color, k); bare = Math.max(bare, k); };
    out.lerpColors(c.grassA, c.grassB, noise(x * 0.09 + 3, z * 0.09));
    lay(c.rock, smooth(11, 24, h + noise(x * 0.3, z * 0.3) * 5) * (p.id === 'norway' ? 0.35 : p.id === 'scotland' ? 0.3 : 0.8));
    lay(c.dirt, (1 - smooth(0.7, 2.1, pathDistance(p, x, z) + noise(x, z) * 0.7)) * 0.85);
    lay(c.dirt, (1 - smooth(3.5, 6.5, Math.hypot(x, z) + noise(x, z))) * 0.7);
    lay(c.sand, 1 - (p.id === 'philippines' ? smooth(0.9, 1.75, h) : smooth(0.25, 0.85, h)));
    lay(c.bed, 1 - smooth(-0.9, 0, h));
    return p.id === 'norway' ? 0 : 1 - bare;
  };
}

export const earth = dress(new THREE.MeshLambertMaterial({ vertexColors: true }), { ground: true });
/** The land, in 25 tiles that share their points, so the ones behind you are skipped and no seams show. */
function ground(paint: ReturnType<typeof painter>, trunks: Trunk[]) {
  const N = 180, TILES = 5, geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, N, N).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3), cover = new Float32Array(pos.count), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = heightAt(x, z);
    pos.setY(i, h);
    cover[i] = paint(c, x, z, h);
    c.offsetHSL(0, 0, (rand() - 0.5) * 0.025);
    // Soft shade gathers under the trees.
    let near = 9;
    for (const t of trunks) near = Math.min(near, (t.x - x) ** 2 + (t.z - z) ** 2);
    c.multiplyScalar(0.72 + 0.28 * smooth(0, 9, near)).toArray(colors, i * 3);
  }
  geo.computeVertexNormals();
  const color = new THREE.BufferAttribute(colors, 3), grass = new THREE.BufferAttribute(cover, 1), all = geo.index!.array, wide = N / TILES;
  return Array.from({ length: TILES * TILES }, (_, k) => {
    const tx = k % TILES, tz = Math.floor(k / TILES), index: number[] = [];
    for (let row = tz * wide; row < (tz + 1) * wide; row++) for (let i = (row * N + tx * wide) * 6; i < (row * N + (tx + 1) * wide) * 6; i++) index.push(all[i]);
    const g = new THREE.BufferGeometry().setAttribute('position', pos).setAttribute('normal', geo.attributes.normal).setAttribute('color', color).setAttribute('cover', grass);
    g.setIndex(index);
    const step = WORLD_SIZE / TILES, x = (tx + 0.5) * step - WORLD_SIZE / 2, z = (tz + 0.5) * step - WORLD_SIZE / 2;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, 14, z), step * 0.95);
    const mesh = new THREE.Mesh(g, earth);
    mesh.receiveShadow = true;
    return mesh;
  });
}

/** Rings on the water: x, z, how wide the ring is, how strong. The box holds them all, so water outside it does no work. */
const RIPPLES = 8, ripples = { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4()) }, rippled = { value: new THREE.Vector4() };

/** `land` is the ground on the same grid, so its heights need not be worked out again. */
function water(p: Place, land: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  // Lies in the XY plane and is laid flat by turning the mesh, because the mirror expects that.
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 180, 180);
  const pos = geo.attributes.position, depth = new Float32Array(pos.count), flow = new Float32Array(pos.count), runs = p.waters.filter((w) => w.runs), still = p.waters.filter((w) => !w.runs);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = -pos.getY(i);
    depth[i] = -land.getY(i);
    // The current is strongest in a river, and dies away where it meets still water.
    flow[i] = (1 - smooth(1.5, 5.5, Math.min(...runs.map((w) => w.near(x, z))))) * still.reduce((k, w) => k * smooth(-4, 1, w.near(x, z)), 1);
  }
  // Keep only the triangles near water; the rest of the sheet is buried in the hills.
  const all = geo.index!.array, wet: number[] = [];
  for (let i = 0; i < all.length; i += 3)
    if (Math.max(depth[all[i]], depth[all[i + 1]], depth[all[i + 2]]) > -0.3) wet.push(all[i], all[i + 1], all[i + 2]);
  geo.setIndex(wet);
  // Boxes around the wet parts, to tell whether any water is in view
  const pools = new Map<string, THREE.Box3>(), corner = new THREE.Vector3();
  for (const i of wet) {
    const key = `${Math.floor(pos.getX(i) / 20)},${Math.floor(pos.getY(i) / 20)}`;
    if (!pools.has(key)) pools.set(key, new THREE.Box3());
    pools.get(key)!.expandByPoint(corner.set(pos.getX(i), 0, -pos.getY(i)));
  }
  for (const b of pools.values()) b.expandByScalar(1.5);
  geo.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
  geo.setAttribute('flow', new THREE.BufferAttribute(flow, 1));
  const color = (v: string) => ({ value: new THREE.Color(v) });
  const mirror = new Reflector(geo, { textureWidth: 1024, textureHeight: 1024, clipBias: 0.02, multisample: 0 }), glass = mirror.material as THREE.ShaderMaterial;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uMirror: glass.uniforms.tDiffuse, uMirrorAt: glass.uniforms.textureMatrix, uFine: air.uFine,
      uTime: time, uRipples: ripples, uRippled: rippled, uSun: { value: new THREE.Vector3(...p.sky.sun).normalize() }, uHaze: color(p.sky.haze), uGlow: color(p.sky.light),
      uWavesMap: { value: waves }, uSurface: air.uSurface, uZenith: color(p.sky.zenith), uShallow: color(p.water.shallow), uDeep: color(p.water.deep), uSheen: color(p.water.sheen), uRain: air.uRain, uWind: air.uWind, uDull: { value: 0 },
      uFlow: { value: new THREE.Vector2(...p.flow) }, uFog: { value: new THREE.Vector2(...p.sky.fog) }, uWaves: { value: p.sound.waves ? 1 : 0 }, uNight: { value: p.sky.night ? 1 : 0 },
    },
    vertexShader: `
      attribute float depth; attribute float flow;
      uniform mat4 uMirrorAt; varying vec4 vMirror;
      varying vec3 vWorld; varying float vDepth; varying float vFlow;
      void main() {
        vMirror = uMirrorAt * vec4(position, 1.);
        vDepth = depth; vFlow = flow;
        vWorld = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
      }`,
    fragmentShader: `
      uniform float uTime, uWaves, uNight, uFine, uRain, uWind, uDull; uniform sampler2D uWavesMap, uSurface, uMirror; varying vec4 vMirror; uniform vec3 uZenith, uSun, uHaze, uGlow, uShallow, uDeep, uSheen; uniform vec2 uFog, uFlow; uniform vec4 uRipples[${RIPPLES}], uRippled;
      varying vec3 vWorld; varying float vDepth; varying float vFlow;
      vec2 wave(vec2 p, vec2 dir, float freq, float speed) { return dir * cos(dot(p, dir) * freq + uTime * speed); }
      /** Rings where drops land: each cell of a grid gets one, again and again, somewhere new. */
      vec2 rings(vec2 p, float t) {
        vec2 c = floor(p), out2 = vec2(0.);
        float own = fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5), k = fract(t + own), turn = floor(t + own);
        vec2 at = .25 + .5 * fract(sin(vec2(dot(c + turn, vec2(269.5, 183.3)), dot(c - turn, vec2(113.5, 71.9)))) * 43758.5), d = p - c - at;
        float r = length(d);
        return step(own, uRain) * normalize(d + 1e-4) * sin((r - k * .42) * 46.) * smoothstep(.1, .0, abs(r - k * .42)) * (1. - k);
      }
      /** Waves spreading from whatever touched the water: which way they lean (xy) and how high they stand (z). */
      vec3 spread(vec2 p) {
        vec3 all = vec3(0.);
        for (int i = 0; i < ${RIPPLES}; i++) {
          vec4 k = uRipples[i];
          vec2 d = p - k.xy;
          float r = length(d) + 1e-4, off = r - k.z, wide = off > 0. ? .1 + k.z * .05 : .22 + k.z * .3;
          // Crisp in front, a few fainter waves following inside. The waves grow longer as they travel.
          float body = k.w * exp(-off * off / (wide * wide)), turn = off * 19. / (1. + k.z * .3);
          all += body * vec3(d / r * cos(turn), sin(turn));
        }
        return all;
      }
      void main() {
        // Point q is carried along by the current. The two are mixed by strength, never stretched, so a river can meet a lake.
        vec2 p = vWorld.xz, q = p - uFlow * uTime * 1.3;
        p += .5 * vec2(sin(p.y * .37), cos(p.x * .31));
        vec2 slope = wave(p, vec2(.8, .6), 1.1, .9) + wave(p, vec2(-.5, .86), 1.9, 1.2)
          + .7 * wave(p, vec2(.2, -.98), 3.7, 1.7) + .5 * wave(p, vec2(-.95, -.3), 6.1, 2.1);
        vec3 toEye = cameraPosition - vWorld;
        float dist = length(toEye);
        vec3 eye = toEye / dist;
        // Two sheets of small waves sliding over each other
        vec2 chop = texture2D(uWavesMap, p * .16 + uTime * vec2(.017, .011)).rg + texture2D(uWavesMap, p.yx * .071 - uTime * vec2(.009, .013)).rg - 1.;
        chop = mix(chop, texture2D(uWavesMap, q * .19).rg + texture2D(uWavesMap, q.yx * .083 + .4).rg - 1., vFlow);
        vec2 fine = (slope * .035 + chop * (.16 + .08 * uWaves) * (.5 + uWind * 1.7)) / (1. + dist * .03);
        if (uRain > .02 && dist < 45.) fine += (rings(p * 1.7, uTime * 1.6) + rings(p * 2.9 + 7.3, uTime * 1.9)) * .34 * smoothstep(45., 12., dist);
        float crest = 0.;
        if (all(greaterThan(vWorld.xz, uRippled.xy)) && all(lessThan(vWorld.xz, uRippled.zw))) {
          vec3 s = spread(vWorld.xz) * smoothstep(70., 15., dist);
          fine += s.xy * .3;
          crest = s.z;
        }
        vec3 n = normalize(vec3(fine.x, 1., fine.y));
        float edge = pow(1. - max(dot(eye, n), 0.), 3.);
        vec3 col = mix(uShallow, uDeep, smoothstep(0., mix(1.6, 2.2, uWaves), vDepth));
        // The sky, mirrored
        vec3 up = reflect(-eye, n);
        vec3 above = mix(uHaze, uZenith, smoothstep(.0, .55, abs(up.y)));
        above = mix(above, vec3(1.), .5 * (1. - uNight) * (1. - uDull) * smoothstep(.5, .72, texture2D(uSurface, up.xz / (abs(up.y) + .25) * .09 + uTime * .0016).b));
        above += uGlow * pow(max(dot(up, uSun), 0.), 24.) * .5;
        if (uFine > .5) {
          // The real hills, trees and sky, stretched by the waves the way water smears them
          vec2 at = vMirror.xy / vMirror.w + fine * vec2(.22, .5);
          above = min((texture2D(uMirror, at).rgb * 2. + texture2D(uMirror, at + fine.yx * .12).rgb + texture2D(uMirror, at + vec2(0., fine.y * .3)).rgb) * .25, vec3(3.));
          col = mix(col, above, .1 + edge * .8);
          // Sparks of sun on the wave tops
          vec2 tips = texture2D(uWavesMap, p * .83 + uTime * vec2(.03, -.02)).rg + texture2D(uWavesMap, p.yx * .57 - uTime * vec2(.02, .035)).rg - 1.;
          vec3 facet = normalize(vec3(fine.x + tips.x * .28, 1., fine.y + tips.y * .28));
          col += uGlow * pow(max(dot(reflect(-eye, facet), uSun), 0.), 260.) * 2.6 * smoothstep(90., 20., dist);
        } else col = mix(col, mix(above, uSheen, .3), .06 + edge * .72);
        col *= 1. + crest * .3;
        // Caustic net in the shallows
        float net = 1.15 * abs(sin(p.x * 1.9 + slope.y * .8 + chop.x * 2.) + sin(p.y * 2.1 + slope.x * .8 + chop.y * 2.));
        col += uGlow * smoothstep(.22, .0, net) * smoothstep(1.4, .1, vDepth) * .13 * (1. - uNight);
        col += uGlow * pow(max(dot(up, uSun), 0.), 420.) * 2.2;
        // Northern lights, stretched across the fjord
        col += (1. - uDull) * uNight * vec3(.1, .6, .42) * edge * (.16 + .16 * sin(vWorld.z * .07 + slope.x * .5 + uTime * .2));
        float lap = vDepth + sin(uTime * .9 + p.x * 1.1 + p.y * .8) * .035 - uWaves * (.12 + .12 * sin(uTime * .7 + vWorld.z * .08));
        float foam = smoothstep(.16, .03, lap) * smoothstep(-.14, .0, lap);
        float roll = uWaves * smoothstep(.93, 1., sin(vDepth * 5. + uTime * .9 + sin(vWorld.z * .15) * 1.2)) * smoothstep(1.7, .3, vDepth);
        vec2 run = vec2(dot(q, uFlow.yx), dot(q, uFlow));
        float streak = vFlow * smoothstep(.965, 1., sin(run.x * 2.3 + sin(run.y * .5) * 1.4) * sin(run.y * .45 + run.x));
        float lace = smoothstep(.42, .8, texture2D(uWavesMap, p * .23 + slope * .02).b);
        col = mix(col, mix(vec3(1.), uHaze, .25), foam * (.45 + .45 * lace) + streak * .3 + roll * (.2 + .5 * lace) + lace * .22 * smoothstep(.9, .15, vDepth));
        col = mix(col, uHaze, smoothstep(uFog.x, uFog.y, dist));
        gl_FragColor = vec4(col, mix(.5, .94, smoothstep(0., 1.1, vDepth)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const reflect = mirror.onBeforeRender;
  mirror.onBeforeRender = () => { /* drawn on its own, before the frame: see `prepare` below */ };
  mirror.getRenderTarget().resolveDepthBuffer = false;
  Object.assign(mirror.getRenderTarget().texture, packed);
  mirror.material = mat;
  mirror.rotation.x = -Math.PI / 2;
  mirror.renderOrder = 1;
  if (!p.sound.waves) return { sheets: [mirror], mirror, reflect, pools: [...pools.values()] };
  // Open water carries on past the edge of the land, out into the haze.
  const far = new THREE.CircleGeometry(290, 48), n = far.attributes.position.count;
  far.setAttribute('depth', new THREE.BufferAttribute(new Float32Array(n).fill(2.2), 1));
  far.setAttribute('flow', new THREE.BufferAttribute(new Float32Array(n), 1));
  const sea = new THREE.Mesh(far, mat);
  sea.position.y = -0.7;
  sea.rotation.x = -Math.PI / 2;
  return { sheets: [mirror, sea], mirror, reflect, pools: [new THREE.Box3(new THREE.Vector3(-290, -0.7, -290), new THREE.Vector3(290, 0, 290))] };
}

export function sky(p: Place) {
  const color = (v: string) => ({ value: new THREE.Color(v) });
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uSun: { value: new THREE.Vector3(...p.sky.sun).normalize() }, uHaze: color(p.sky.haze), uZenith: color(p.sky.zenith), uGlow: color(p.sky.glow), uNight: { value: p.sky.night ? 1 : 0 }, uTime: time, uSurface: air.uSurface, uGrey: { value: 0 }, uFlash: { value: 0 }, uDeck: { value: new THREE.Color() } },
    vertexShader: `varying vec3 vDir;
      // As far away as can be, so it can be drawn last, only where nothing covers it
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }`,
    fragmentShader: `uniform vec3 uSun, uHaze, uZenith, uGlow, uDeck; uniform float uTime, uNight, uGrey, uFlash; uniform sampler2D uSurface; varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = mix(uHaze, uZenith, smoothstep(.02, .6, d.y));
        // High, thin cloud
        vec2 high = d.xz / (abs(d.y) + .22);
        float wisp = smoothstep(.42, .8, texture2D(uSurface, high * vec2(.13, .05) + uTime * .0012).b * .7 + texture2D(uSurface, high * vec2(.31, .16)).b * .3);
        col = mix(col, mix(uHaze, vec3(1.), .55), wisp * .6 * smoothstep(.03, .3, d.y) * (1. - uNight * .85));
        float s = max(dot(d, uSun), 0.);
        col += uGlow * (pow(s, 6.) * .24 + pow(s, 60.) * .4) * mix(1., .35, uNight);
        col = mix(col, mix(vec3(1.8, 1.5, 1.05), vec3(1.5, 1.6, 1.8), uNight), smoothstep(.9985, .9992, s));
        if (uNight > .5) {
          float star = hash(floor(d * 150.));
          col += step(.9978, star) * smoothstep(.05, .4, d.y) * (.55 + .45 * sin(uTime * 2. + star * 900.));
          vec2 q = d.zx / (d.y + .22);
          float bend = q.y * 1.1 + sin(q.x * 1.4 + uTime * .09) * .55 + sin(q.x * 3.1 - uTime * .13) * .2;
          float curtain = smoothstep(.55, 0., abs(bend + 1.9)) + .7 * smoothstep(.4, 0., abs(bend + .7));
          float rays = .55 + .45 * sin(q.x * 17. + sin(q.x * 5. + uTime * .3) * 2.5) * sin(q.x * 7.3 - uTime * .25);
          vec3 tint = mix(vec3(.12, 1., .55), vec3(.55, .3, 1.), smoothstep(.25, .8, d.y + .12 * sin(q.x * 2.)));
          col += tint * curtain * rays * smoothstep(.06, .3, d.y) * .8;
        }
        // Low cloud covers everything: heavy underneath, brighter where it is thin
        float heap = texture2D(uSurface, high * .085 + uTime * vec2(.0022, .001)).b * .6 + texture2D(uSurface, high * .24 - uTime * .0016).b * .4;
        vec3 deck = uDeck * mix(1., .55 + .95 * heap, smoothstep(.0, .35, d.y));
        col = mix(col, deck, smoothstep(.0, 1., uGrey) * (.75 + .25 * uGrey)) + uFlash * vec3(.5, .55, .75) * (.4 + heap);
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

export const TREES: Record<Exclude<TreeKind, 'heather'>, { models: string[]; tall: number; paint: Paint; r?: number }> = {
  pine: { models: ['PineTree_1', 'PineTree_2', 'PineTree_4'], tall: 4.6, paint: { Wood: '#7a5a42', Green: '#5f9363' } },
  snowPine: { models: ['PineTree_Snow_1', 'PineTree_Snow_2', 'PineTree_Snow_4'], tall: 4.8, paint: { Wood: '#6a5a58', Green: '#4f8078', Snow: '#f4f9ff' } },
  amber: { models: ['CommonTree_1', 'CommonTree_2', 'CommonTree_5'], tall: 4.4, paint: { Wood: '#7d5a40', Green: '#e79a43' } },
  olive: { models: ['CommonTree_2', 'CommonTree_3', 'CommonTree_5'], tall: 4.4, paint: { Wood: '#7d5a40', Green: '#a5b355', DarkGreen: '#8da24e' } },
  birch: { models: ['BirchTree_1', 'BirchTree_3'], tall: 5, paint: { White: '#f2ebe0', Black: '#4a423e', Green: '#d9c04f', DarkGreen: '#c4a540' } },
  willow: { models: ['CommonTree_3', 'CommonTree_1'], tall: 5, paint: { Wood: '#7d654a', Green: '#a9c46a', DarkGreen: '#93b35c' } },
  cherry: { models: ['CommonTree_1', 'CommonTree_2', 'CommonTree_5'], tall: 4.4, paint: { Wood: '#6b4c48', Green: '#f7a9c1' } },
  cherryPale: { models: ['CommonTree_1', 'CommonTree_3', 'CommonTree_5'], tall: 4.4, paint: { Wood: '#6b4c48', Green: '#fcd9e3', DarkGreen: '#f8c4d4' } },
  palm: { models: ['PalmTree_1', 'PalmTree_2', 'PalmTree_3'], tall: 5.4, paint: { Wood: '#a88460', Green: '#6fbf57', DarkGreen: '#4fa351', Coconuts: '#7a5136' }, r: 0.25 },
  shrub: { models: ['Bush_1', 'Plant_4', 'Plant_3'], tall: 0.95, paint: { Green: '#64b558', DarkGreen: '#4ba05a' }, r: 0.3 },
  bamboo: { models: ['Bamboo'], tall: 5.4, paint: { Green: '#a3c46a', DarkGreen: '#7fae58' }, r: 0.15 },
};

export const tuft = (tall: number, w: number, n: number) => {
  const g = build(Array.from({ length: n }, (_, i) => {
    const a = i * 2.4;
    // One triangle seen from both sides; fuller blades cost far too much at this number.
    const blade = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, 0, tall, 0, w, 0, 0, -w, 0, 0, 0, tall, 0], 3));
    return part(blade, '#ffffff', [Math.cos(a) * w * 2.7, 0, Math.sin(a) * w * 2.7], [Math.sin(a) * 0.3, a * 1.7, -Math.cos(a) * 0.3]);
  })).geometry;
  const nrm = g.attributes.normal;
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
  return shade(g, 0.6, 1.42);
};

/** `lean` leaves out what light graphics never shows. Most of the work of building a place goes into that. */
function plants(scene: THREE.Group, p: Place, paint: ReturnType<typeof painter>, lean: boolean) {
  const trunks: Trunk[] = [], fields: Field[] = [], perches: Perch[] = [], o = new THREE.Object3D(), tint = new THREE.Color();
  const keep: { x: number; z: number }[] = [...p.spots, ...p.locals, VAN];
  const clear = (x: number, z: number, room: number) => Math.hypot(x, z) > 7.5 + room && pathDistance(p, x, z) > 1.4 + room
    && keep.every((k) => Math.hypot(x - k.x, z - k.z) > 3.5 + room) && p.sticks.every(([sx, sz]) => Math.hypot(x - sx, z - sz) > 1 + room);

  /** Scatters copies of one shape. With `near`, only copies around the player are drawn, out to that many times the reach of the grass. */
  function scatter(geo: THREE.BufferGeometry, mat: THREE.Material, count: number, size: readonly [number, number], fits: (x: number, z: number, h: number) => boolean,
    opt: { shadows?: boolean; matchGround?: boolean; reach?: number; lift?: number; near?: number; rich?: boolean; coat?: THREE.BufferGeometry | null; seat?: string; placed?: (x: number, z: number, s: number) => void } = {}) {
    if (lean && opt.rich) return;
    const box = opt.seat && new THREE.Box3().setFromBufferAttribute(geo.attributes.position as THREE.BufferAttribute), pos = geo.attributes.position.array;
    const spots: Field['spots'] = [];
    for (let tries = 0; spots.length < count && tries < count * 40; tries++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * (opt.reach ?? 118), x = Math.cos(a) * r, z = Math.sin(a) * r, h = heightAt(x, z);
      if (!fits(x, z, h)) continue;
      const s = mix(size[0], size[1], rand());
      o.position.set(x, opt.lift ?? h - 0.05, z);
      o.rotation.y = rand() * Math.PI * 2;
      o.scale.setScalar(s);
      o.updateMatrix();
      if (opt.matchGround) paint(tint, x, z, h); else tint.setHSL(0.09, 0.3, 0.84 + rand() * 0.14);
      spots.push({ x, z, matrix: o.matrix.clone(), color: tint.clone() });
      if (box) perches.push({ x, y: o.position.y, z, turn: o.rotation.y, size: s, name: opt.seat === 'rock' && box.max.y * s > 0.85 ? 'boulder' : opt.seat!, pos, wide: box.max.x, deep: box.max.z });
      opt.placed?.(x, z, s);
    }
    if (opt.coat) {
      const mesh = new THREE.InstancedMesh(mergeVertices(opt.coat), crown, spots.length), field = { mesh, spots, reach: CROWN, rich: true };
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
      refill(field, 0, 0, 1);
      fields.push(field);
    }
    // Blades and petals share many corners, and each only has to be worked out once.
    if (opt.near) geo = mergeVertices(geo);
    // Things that are always drawn are split into quarters, so whatever lies behind you is skipped.
    for (const part of opt.near ? [spots] : [0, 1, 2, 3].map((q) => spots.filter((s) => (s.x > 0 ? 1 : 0) + (s.z > 0 ? 2 : 0) === q))) {
      if (!part.length) continue;
      const mesh = new THREE.InstancedMesh(geo, mat, part.length), field = { mesh, spots: part, reach: opt.near ?? Infinity, rich: opt.rich };
      mesh.castShadow = opt.shadows ?? false;
      mesh.receiveShadow = true;
      scene.add(mesh);
      refill(field, 0, 0, 1);
      if (opt.near) { mesh.frustumCulled = false; fields.push(field); }
    }
  }

  const palms = p.id === 'philippines';
  for (const t of p.trees) {
    if (t.kind === 'heather') {
      // Wiry stems with bells at the tips, in three purples
      for (const bells of ['#b27fd4', '#c99be0', '#8f62bd']) scatter(shade(build(Array.from({ length: 13 }, (_, i) => {
        const a = i * 2.4, r = 0.05 + (i % 4) * 0.075, tall = 0.3 + ((i * 7) % 5) * 0.05, tilt: Vec3 = [Math.sin(a) * r * 1.9, 0, -Math.cos(a) * r * 1.9], at = (y: number): Vec3 => [Math.cos(a) * r * (1 + y), y, Math.sin(a) * r * (1 + y)];
        return [part(new THREE.ConeGeometry(0.035, tall, 3), '#6f8a55', at(tall * 0.45), tilt), part(new THREE.ConeGeometry(0.05, tall * 0.85, 4), bells, at(tall * 0.95), tilt)];
      }).flat()).geometry, 0.75, 1.2), brush, t.count / 3, t.size, (x, z, h) => h > 0.6 && h < 26 && Math.hypot(x, z) > 6.5 && pathDistance(p, x, z) > 1.5 && Math.hypot(x - VAN.x, z - VAN.z) > 2.5 && noise(x * 0.07 + 11, z * 0.07 + 5) > 0.46, { near: 1.45, reach: 84 });
      continue;
    }
    const { models, tall, paint: colors, r = 0.35 } = TREES[t.kind], low = t.kind === 'shrub';
    for (const m of models) for (const tree of [shade(shape(m, tall, colors))]) scatter(tree.setAttribute('cover', new THREE.BufferAttribute(tree.userData.cover, 1)), breeze, Math.ceil(t.count / models.length), t.size, (x, z, h) =>
      h > (palms ? 0.7 : 0.95) && h < 34 && clear(x, z, low ? 0.6 : 1.8) && trunks.every((q) => (q.x - x) ** 2 + (q.z - z) ** 2 > (low ? 3 : 11))
      && (Math.hypot(x, z) > p.size - 2 || noise(x * 0.05 + 20, z * 0.05) > (palms ? 0.3 : 0.42)
        // Willows and bamboo keep to the water's edge.
        || t.kind === 'willow' || t.kind === 'bamboo') && (t.kind !== 'willow' || p.waters.some((w) => w.near(x, z) < 8)),
      { shadows: true, coat: lean || t.kind === 'palm' || t.kind === 'bamboo' ? null : leaves(tree, low ? 260 : 2200, low ? 0.09 : t.kind.toLowerCase().includes('pine') ? 0.2 : 0.17), placed: (x, z, s) => trunks.push({ x, z, r: r * s + 0.25 }) });
  }

  const snowy = p.id === 'norway';
  for (const [m, n] of snowy ? [['Rock_Snow_1', 40], ['Rock_Snow_4', 60]] as const : [['Rock_1', 25], ['Rock_3', 40], ['Rock_5', 40], ['Rock_Moss_1', 20], ['Rock_Moss_4', 35]] as const)
    scatter(shade(shape(m, 0.75, { Rock: p.ground.rock, Snow: '#f4f9ff', Green: p.ground.grassA }), 0.8, 1.15), solid, n, [0.5, 1.9], (x, z, h) => h > -0.2 && clear(x, z, 0.4) && Math.abs(z - (p.bridge?.z ?? 99)) > 3, { shadows: true, seat: 'rock' });

  // Undergrowth from the model packs
  const wild: [string, number, number, Paint][] = snowy ? [['Bush_Snow_1', 0.8, 60, { Green: '#4f8078', Snow: '#f4f9ff' }], ['WoodLog', 0.6, 8, { Wood: '#6b5a52' }]] : [
    ['Bush_1', 0.85, 60, { Green: palms ? '#5fb35c' : '#7ea855' }], ['BushBerries_1', 0.85, 30, { Green: '#6f9d57', Berry: p.id === 'japan' ? '#f27f9f' : '#d9463c' }],
    ['Plant_1', 0.4, 90, { Green: '#7fae58' }], ['Plant_3', 0.65, 70, { DarkGreen: '#5f9a5a' }], ['Plant_5', 0.8, 45, { Yellow: '#c5cf6c', Pink: p.flowers[2] }],
    ['Flowers', 0.6, 120, { Green: '#7fae58', Cyan: p.flowers[0], Yellow: '#ffd86b' }], ['WoodLog_Moss', 0.55, 9, { Green: '#7fae58' }], ['TreeStump_Moss', 0.55, 14, { Green: '#7fae58' }],
  ];
  for (const [m, tall, n, colors] of wild) scatter(shade(shape(m, tall, colors), 0.8, 1.15), brush, n, [0.7, 1.35], (x, z, h) => h > 0.85 && h < 16 && clear(x, z, 0.2) && noise(x * 0.1 + tall * 50, z * 0.1) > 0.4, { coat: !lean && m.startsWith('Bush') ? leaves(shape(m, tall, colors), 420, 0.085) : null, shadows: m.startsWith('Bush') || m.includes('Log'), reach: 90, near: 1.45, seat: m.includes('Log') ? 'log' : m.includes('Stump') ? 'stump' : undefined });

  // Grass takes the colour of the ground beneath it and lightens toward the tips.
  if (!snowy) for (const [n, reach] of [[9000, 92], [5000, 34]]) scatter(tuft(0.42, 0.042, 6), grassy, n, [0.6, 1.5], (x, z, h) => h > (palms ? 1.5 : 0.75) && h < 14 && Math.hypot(x, z) > 4.6 && Math.hypot(x + 3.6, z + 2.9) > 1.9 && Math.hypot(x - 4.4, z + 4.6) > 2.3 && Math.hypot(x - VAN.x, z - VAN.z) > 2 && pathDistance(p, x, z) > 1.1 && noise(x * 0.13, z * 0.13 + 50) > 0.28, { matchGround: true, reach, near: 1 });
  // Close to you the grass turns into single blades that bend.
  const blade = (w: number, tall: number) => {
    const at = (k: number, side: number) => [side * w * (1 - k * 0.75), tall * k * (1 - k * 0.12), tall * 0.42 * k * k], v: number[] = [];
    for (const [a, b] of [[0, 0.4], [0.4, 0.75]]) v.push(...at(a, -1), ...at(a, 1), ...at(b, 1), ...at(a, -1), ...at(b, 1), ...at(b, -1));
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...v, ...at(0.75, -1), ...at(0.75, 1), ...at(1, 0)], 3));
  };
  const upright = (g: THREE.BufferGeometry) => { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; };
  const open = (x: number, z: number) => Math.hypot(x, z) > 4.6 && Math.hypot(x + 3.6, z + 2.9) > 1.9 && Math.hypot(x - 4.4, z + 4.6) > 2.3 && Math.hypot(x - VAN.x, z - VAN.z) > 2;
  if (!snowy) scatter(shade(upright(build(Array.from({ length: 11 }, (_, i) => part(blade(0.008 + (i % 3) * 0.003, 0.3 + ((i * 5) % 7) * 0.055), '#ffffff', [Math.cos(i * 2.4) * 0.05 * (i % 4), 0, Math.sin(i * 2.4) * 0.05 * (i % 4)], [0, i * 2.4, 0]))).geometry), 0.42, 1.55), lawn, 46000, [0.6, 1.3],
    (x, z, h) => h > (palms ? 1.5 : 0.7) && h < 14 && open(x, z) && pathDistance(p, x, z) > 0.9 && noise(x * 0.13, z * 0.13 + 50) > 0.2, { matchGround: true, reach: 62, near: LAWN, rich: true });
  // Pebbles along paths and shores, and whatever the trees have dropped
  scatter(shade(build(Array.from({ length: 5 }, (_, i) => part(lump(0.034 + (i % 3) * 0.024, 0.5, 0), i % 2 ? p.ground.rock : '#a39a90', [Math.cos(i * 2.4) * 0.11 * i, 0.012, Math.sin(i * 2.4) * 0.11 * i], [i, i * 2, 0], [1.2, 0.6, 1]))).geometry, 0.7, 1.15), gravel, 1500, [0.45, 1.2],
    (x, z, h) => { const d = pathDistance(p, x, z), r = Math.hypot(x, z); return (h > -0.35 && h < 0.75 && noise(x * 0.3, z * 0.3) > 0.4) || (h > 0.5 && ((d > 0.7 && d < 2) || (r > 3 && r < 6.5)) && noise(x, z) > 0.35); }, { reach: 74, near: FLOOR, rich: true });
  const fallen = { home: ['#e79a43', '#c9703a', '#d9c04f'], japan: ['#f7a9c1', '#fcd9e3', '#ffffff'], norway: ['#6b5a52', '#7a5a42', '#4f8078'], philippines: ['#fff4df', '#f6b8a0', '#a88460'], scotland: ['#d9a648', '#b0703a', '#a78fc0'] }[p.id];
  scatter(upright(build(Array.from({ length: 7 }, (_, i) => part(new THREE.CircleGeometry(0.04 + (i % 3) * 0.012, 4), fallen[i % 3], [Math.cos(i * 2.4) * 0.16 * Math.sqrt(i), 0.065, Math.sin(i * 2.4) * 0.16 * Math.sqrt(i)], [-1.57 + Math.sin(i * 7) * 0.4, Math.sin(i * 3) * 0.4, i], [1, 0.55, 1]))).geometry), litter, 2200, [0.6, 1.2],
    (x, z, h) => h > 0.5 && h < 14 && (palms ? h < 1.8 : trunks.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 14)), { reach: 74, near: FLOOR, rich: true });
  if (!snowy) {
    // Ferns: arching fronds with leaflets down both sides
    const frond = (turn: number) => Array.from({ length: 9 }, (_, i) => { const k = (i + 1) / 10; return [-1, 1].map((s) => part(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.022, 0, 0, 0.022, s * 0.2 * Math.sin(k * 2.6 + 0.35), 0.01, 0.05], 3)), i % 2 ? '#6f9d4e' : '#5d8a48', [0, Math.sin(k * 2.2) * 0.34, k * 0.62])).map((g) => place(g, [0, 0, 0], [0, turn, 0])); }).flat();
    scatter(shade(upright(build(Array.from({ length: 8 }, (_, i) => frond(i * 0.785 + (i % 3) * 0.2)).flat()).geometry), 0.7, 1.25), crown, 420, [0.8, 1.7], (x, z, h) => h > 0.8 && h < 16 && clear(x, z, 0) && trunks.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 9), { reach: 80, near: CROWN, rich: true });
  }
  if (!palms) scatter(shade(shape('Grass', 1.5, { Green: snowy ? '#b9c2b6' : '#b7ab5f' }), 0.7, 1.15), grassy, 220, [0.6, 1.15], (x, z, h) =>
    h > -0.35 && h < 0.3 && noise(x * 0.14, z * 0.14 + 80) > 0.5 && Math.abs(z - (p.bridge?.z ?? 99)) > 3, { reach: 90, near: 1 });
  // Flowers grow in drifts, thickest near you, with a few strays between.
  for (const petal of p.flowers) for (const drift of snowy ? [false] : [false, true]) scatter(build([
    part(cyl(0.012, 0.018, 0.3, 3), '#7fae58', [0, 0.15, 0]),
    ...[0, 1, 2, 3, 4].map((i) => part(new THREE.ConeGeometry(0.052, 0.05, 4, 1, true), petal, [Math.cos(i * 1.257) * 0.06, 0.32, Math.sin(i * 1.257) * 0.06], [0, 0, 0], [1, 0.5, 1])),
    part(new THREE.ConeGeometry(0.035, 0.05, 4, 1, true), '#ffd86b', [0, 0.345, 0]),
  ]).geometry, grassy, drift ? 1900 : 330, [0.55, 1.15], (x, z, h) => h > 0.8 && h < 12 && pathDistance(p, x, z) > 1.1 && Math.hypot(x, z) > 5.2 && (drift ? noise(x * 0.055 + petal.charCodeAt(1) * 3, z * 0.055 + petal.charCodeAt(2)) > 0.66 : noise(x * 0.17 + petal.charCodeAt(1), z * 0.17) > 0.55), { reach: drift ? 74 : 88, near: 1, rich: drift });
  if (p.id === 'home' || p.id === 'japan') scatter(shape('Lilypad', 0.16, { Green: '#79a758', Pink: '#fbb9cb' }), solid, 34, [0.7, 1.4], (x, z, h) => h < -0.4 && p.waters[0].near(x, z) < -2.5 && noise(x * 0.3, z * 0.3) > 0.5 && (p.id === 'japan' || x < -30), { reach: 65, lift: 0.02 });
  // Places to rest: broad flat boulders, fallen trunks and stumps, beside the water and along the paths
  const flat = shape(snowy ? 'Rock_Snow_4' : 'Rock_3', 0.5, { Rock: p.ground.rock, Snow: '#f4f9ff', Green: p.ground.grassA }), wood = { Wood: snowy ? '#6b5a52' : '#8f6a4a', Green: '#7fae58' };
  for (const [seat, geo, n] of [['rock', flat.scale(1.5, 1, 1.25), 16], ['log', shape('WoodLog', 0.55, wood), 12], ['stump', shape('TreeStump_Moss', 0.5, wood), 12]] as const)
    scatter(shade(geo, 0.8, 1.15), solid, n, [0.9, 1.2], (x, z, h) => {
      const shore = Math.min(...p.waters.map((w) => w.near(x, z))), path = pathDistance(p, x, z);
      return h > 0.5 && h < 9 && ((shore > 0.5 && shore < 5) || path < 3.6) && clear(x, z, 0.5) && trunks.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + 1.6) && perches.every((q) => Math.hypot(q.x - x, q.z - z) > 3);
    }, { shadows: true, reach: 72, seat });
  return { trunks, fields, perches };
}

function spotMesh(s: Spot): THREE.Object3D {
  const c = (x: number) => Math.cos(x), n = (x: number) => Math.sin(x);
  switch (s.kind) {
    case 'bench': return build([place(shape('Bench', 0.95, { Wood: '#b98a5e' }), [0, 0, 0], [0, Math.PI, 0]), place(shape('Barrel', 0.6, { Wood: '#a87b52', DarkWood: '#7a5639' }), [1.9, 0, 0.2])]);
    case 'mushrooms': return build(Array.from({ length: 11 }, (_, i) => {
      const a = (i / 11) * Math.PI * 2;
      return place(shape('Mushroom', 0.35 + rand() * 0.5, { Red: '#ef7d5b', Mushroom1: '#f7ecd8' }), [c(a) * 1.8, 0, n(a) * 1.8], [0, a, 0]);
    }));
    case 'boat': return build([shape('SailBoat', 1.25, { Sail: '#fbeed3', DarkWood: '#b0523f', LightWood: '#d9a26c' })]);
    case 'fox': return build([
      part(box(0.9, 0.5, 0.9), '#a7aaa4', [0, 0.25, 0]), part(new THREE.IcosahedronGeometry(0.3, 1), '#d5d7d0', [0, 0.85, 0], [0, 0, 0], [0.8, 1.25, 1]),
      part(new THREE.IcosahedronGeometry(0.2, 1), '#d5d7d0', [0, 1.32, 0.12], [0, 0, 0], [0.95, 0.9, 1.1]), part(new THREE.ConeGeometry(0.08, 0.22, 5), '#d5d7d0', [0, 1.28, 0.36], [1.57, 0, 0]),
      ...[-1, 1].map((k) => part(new THREE.ConeGeometry(0.08, 0.24, 4), '#d5d7d0', [k * 0.11, 1.53, 0.08])), part(new THREE.ConeGeometry(0.12, 0.7, 6), '#d5d7d0', [0, 0.95, -0.35], [-0.35, 0, 0]),
      part(new THREE.TorusGeometry(0.2, 0.06, 5, 10), '#d8412f', [0, 1.12, 0.06], [1.4, 0, 0]),
    ]);
    case 'snowman': return build([
      part(lump(0.62, 0.12), '#f7fbff', [0, 0.5, 0]), part(lump(0.44, 0.12), '#f7fbff', [0, 1.28, 0]), part(lump(0.31, 0.1), '#f7fbff', [0, 1.88, 0]),
      part(new THREE.ConeGeometry(0.05, 0.32, 5), '#f08a3c', [0, 1.88, 0.42], [1.57, 0, 0]), part(new THREE.TorusGeometry(0.29, 0.08, 6, 12), '#c2433f', [0, 1.62, 0], [1.57, 0, 0]),
      part(box(0.14, 0.5, 0.06), '#c2433f', [0.14, 1.38, 0.38]), part(cyl(0.36, 0.36, 0.04, 12), '#3a3f55', [0, 2.12, 0]), part(cyl(0.22, 0.24, 0.34, 12), '#3a3f55', [0, 2.3, 0]), part(cyl(0.245, 0.245, 0.08, 12), '#f0bd52', [0, 2.18, 0]),
      ...[-0.1, 0.1].map((x) => part(new THREE.IcosahedronGeometry(0.035), '#23252e', [x, 1.97, 0.27])), ...[1.15, 1.32].map((y) => part(new THREE.IcosahedronGeometry(0.04), '#23252e', [0, y, 0.43])),
      ...[-1, 1].map((k) => part(cyl(0.02, 0.035, 0.9, 4), '#6b4a34', [k * 0.75, 1.45, 0], [0, 0, k * -1.1])),
    ]);
    case 'stones': return build(Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2 + 0.3, tall = 1.5 + rand() * 1.5;
      return shade(part(lump(0.5, 0.5), i % 3 ? '#9a96a0' : '#8b8d86', [c(a) * 4.3, tall * 0.42, n(a) * 4.3], [rand() * 0.16, -a, rand() * 0.16], [0.55, tall, 0.95]), 0.7, 1.15);
    }));
    case 'lookout': return build([
      ...[0, 1, 2].map((i) => part(cyl(0.025, 0.035, 1.35, 5), '#7a5639', [c(i * 2.1) * 0.2, 0.62, n(i * 2.1) * 0.2], [n(i * 2.1) * -0.3, 0, c(i * 2.1) * 0.3])),
      part(cyl(0.05, 0.08, 0.75, 9), '#c9a045', [0, 1.36, 0], [1.4, 0, 0]), part(cyl(0.085, 0.085, 0.06, 9), '#8a6a2a', [0, 1.3, -0.37], [1.4, 0, 0]), part(box(0.7, 0.07, 0.4), '#a87b52', [0.95, 0.42, 0.1]), ...[-0.28, 0.28].map((x) => part(box(0.06, 0.42, 0.34), '#8a6242', [0.95 + x, 0.2, 0.1])),
    ]);
    case 'castle': return build([
      part(box(1.2, 0.35, 1.2), '#f0d9a2', [0, 0.18, 0]), part(cyl(0.28, 0.34, 0.6, 8), '#f0d9a2', [0, 0.6, 0]), part(new THREE.ConeGeometry(0.3, 0.3, 8), '#e6c88a', [0, 1.05, 0]),
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([x, z]) => [part(cyl(0.18, 0.22, 0.65, 8), '#f0d9a2', [x * 0.6, 0.32, z * 0.6]), part(new THREE.ConeGeometry(0.2, 0.24, 8), '#e6c88a', [x * 0.6, 0.77, z * 0.6])]),
      part(new THREE.SphereGeometry(0.13, 8, 5, 0, 7, 0, 1.6), '#f7a9c1', [0, 0.16, 0.62], [1.57, 0, 0], [1, 0.5, 1]), part(cyl(0.01, 0.01, 0.4, 3), '#7a5639', [0, 1.35, 0]), part(box(0.22, 0.13, 0.01), '#e2603f', [0.11, 1.48, 0]),
      part(new THREE.TorusGeometry(1.15, 0.1, 5, 18), '#e0c288', [0, 0.02, 0], [1.57, 0, 0]),
    ]);
  }
}

/** A little wooden radio with a lit dial. */
export function radioModel() {
  const g = new THREE.Group();
  g.add(build([
    part(box(0.52, 0.3, 0.17), '#9a5f38', [0, 0.17, 0]), part(box(0.48, 0.26, 0.02), '#f3e3c0', [0, 0.17, 0.085]), part(cyl(0.095, 0.095, 0.02, 14), '#5a4030', [-0.12, 0.15, 0.098], [1.57, 0, 0]),
    ...[0, 1, 2].map((i) => part(box(0.15, 0.008, 0.01), '#d8b98a', [-0.12, 0.11 + i * 0.04, 0.111])),
    ...[0.08, 0.18].map((x) => part(cyl(0.028, 0.028, 0.03, 10), '#b34f2b', [x, 0.09, 0.105], [1.57, 0, 0])), part(cyl(0.006, 0.006, 0.55, 4), '#c9ccd2', [0.31, 0.55, -0.05], [0, 0, -0.35]), part(new THREE.TorusGeometry(0.16, 0.014, 5, 12, 3.14), '#5a4030', [0, 0.32, 0]),
  ]), build([part(box(0.2, 0.07, 0.01), '#ffcf7a', [0.12, 0.2, 0.1])], lit));
  return g;
}
/** Opened over people when it rains. */
function umbrella(color: string) {
  const m = build([part(new THREE.ConeGeometry(0.72, 0.3, 9, 1, true), color, [0, 0.22, 0]), part(new THREE.ConeGeometry(0.71, 0.27, 9, 1, true).scale(-1, 1, 1), '#3a2a20', [0, 0.21, 0]), part(cyl(0.012, 0.012, 0.85, 5), '#7a5639', [0, -0.1, 0])]);
  m.visible = false;
  return m;
}

/** `road`: without the awning, and with wheels that turn. */
export function camper(road = false) {
  const cream = '#fbf0dc', teal = '#3f9a98', dark = '#39343a';
  const van = new THREE.Group(), AXLES = [-1.2, 1.2];
  const tyre = (x: number, z: number, y = 0.36) => [part(cyl(0.36, 0.36, 0.24, 12), dark, [x, y, z], [0, 0, 1.57]), part(cyl(0.18, 0.18, 0.26, 10), cream, [x, y, z], [0, 0, 1.57]), ...[0, 1, 2].map((i) => part(box(0.27, 0.05, 0.3), '#c9b48f', [x, y, z], [i * 1.05, 0, 0]))];
  if (road) van.userData.wheels = AXLES.flatMap((z) => [-0.82, 0.82].map((x) => { const w = build(tyre(0, 0, 0)); w.position.set(x, 0.36, z); w.userData.front = z > 0; van.add(w); return w; }));
  van.add(build([
    part(box(1.75, 0.75, 3.9), teal, [0, 0.8, 0]), part(box(1.7, 0.85, 3.45), cream, [0, 1.55, -0.2]), part(box(1.76, 0.08, 3.92), cream, [0, 1.17, 0]),
    part(box(1.6, 0.6, 0.06), dark, [0, 1.6, 1.51], [-0.18, 0, 0]), part(box(1.45, 0.1, 2.9), teal, [0, 2.02, -0.3]),
    ...[-0.95, 0.15].flatMap((z) => [-0.86, 0.86].map((x) => part(box(0.04, 0.45, 0.85), dark, [x, 1.6, z]))),
    ...(road ? [] : AXLES.flatMap((z) => [-0.82, 0.82].flatMap((x) => tyre(x, z)))),
    part(box(1.8, 0.14, 0.12), cream, [0, 0.5, 1.97]), part(cyl(0.2, 0.2, 0.04, 12), cream, [0, 0.98, 1.96], [1.57, 0, 0]),
    // Luggage, a surfboard and an awning
    place(shape('Crate', 0.4, { Wood: '#c99a66', DarkWood: '#8a6242' }), [-0.35, 2.07, -1]), place(shape('Backpack', 0.45, { Green: '#c25a3b' }), [0.3, 2.07, -1.1]), part(lump(0.22, 0.2, 1), '#e0a94a', [0.25, 2.2, -0.4], [0, 0, 0], [1, 0.7, 1.5]),
    part(new THREE.IcosahedronGeometry(0.3, 1), '#f3a65b', [-0.35, 2.12, 0.4], [0, 0, 0], [0.8, 0.13, 3]),
    ...Array.from({ length: road ? 0 : 6 }, (_, i) => part(box(0.96, 0.03, 0.34), i % 2 ? cream : '#e2725b', [1.32, 1.86, -1.05 + i * 0.34], [0, 0, -0.16])),
    ...(road ? [] : [-1.15, 0.75]).map((z) => part(cyl(0.02, 0.02, 1.8, 4), '#8a6242', [1.75, 0.88, z])),
  ]));
  van.add(build([-0.6, 0.6].map((x) => part(new THREE.SphereGeometry(0.13, 10, 6), '#ffe9b0', [x, 0.9, 1.95], [0, 0, 0], [1, 1, 0.4])), lit));
  return van;
}

/** Lights strung between two posts. */
function stringLights(from: Vec3, to: Vec3, colors: string[]) {
  const g = new THREE.Group(), bulbs: THREE.BufferGeometry[] = [], wire: THREE.BufferGeometry[] = [part(cyl(0.05, 0.07, from[1], 5), '#7a5639', [from[0], from[1] / 2, from[2]]), part(cyl(0.05, 0.07, to[1], 5), '#7a5639', [to[0], to[1] / 2, to[2]])];
  const at = (k: number) => new THREE.Vector3(mix(from[0], to[0], k), mix(from[1], to[1], k) - Math.sin(k * Math.PI) * 0.55, mix(from[2], to[2], k));
  for (let i = 0; i < 12; i++) {
    const a = at(i / 12), b = at((i + 1) / 12), d = b.clone().sub(a), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    wire.push(part(cyl(0.012, 0.012, d.length(), 3), '#4a3a30', [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], [q.x, q.y, q.z]));
    if (i) bulbs.push(part(new THREE.IcosahedronGeometry(0.065, 1), colors[i % colors.length], [a.x, a.y - 0.08, a.z]));
  }
  g.add(build(wire), build(bulbs, lit));
  return g;
}

/** Birds or butterflies: pairs of flapping triangles in one mesh. */
function flock(count: number, size: number, colors: string[], where: (i: number, t: number, out: THREE.Vector3) => void, flap: number) {
  const pos = new Float32Array(count * 18), geo = new THREE.BufferGeometry(), col = new Float32Array(count * 18), c = new THREE.Color();
  for (let i = 0; i < count * 6; i++) c.set(colors[Math.floor(i / 6) % colors.length]).toArray(col, i * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  return { mesh, update(t: number) {
    for (let i = 0; i < count; i++) {
      where(i, t, a); where(i, t + 0.05, b);
      const h = Math.atan2(b.x - a.x, b.z - a.z), fx = Math.sin(h) * size, fz = Math.cos(h) * size, up = Math.sin(t * flap + i * 1.9) * size * 0.8;
      for (const side of [0, 1]) {
        const k = side ? 1 : -1, j = i * 18 + side * 9;
        pos.set([a.x + fx * 0.5, a.y, a.z + fz * 0.5, a.x - fx * 0.4, a.y, a.z - fz * 0.4, a.x + fz * k * 1.2 - fx * 0.15, a.y + up, a.z - fx * k * 1.2 - fz * 0.15], j);
      }
    }
    geo.attributes.position.needsUpdate = true;
  } };
}

/** Two humps, a long neck and a tartan ribbon. She keeps her distance, and her manners. */
function lochMonster() {
  const skin = '#5f8a86', hump = (r: number, z: number) => shade(part(lump(r, 0.08), skin, [0, 0, z], [0, 0, 0], [0.8, 1, 1.25]), 0.7, 1.15);
  const spine = [[0, 0.1, 1.6], [0, 1, 2.15], [0, 1.9, 2.25], [0, 2.6, 2.4]] as const;
  return build([hump(0.85, 0.5), hump(0.62, -1.1), hump(0.34, -2.2),
    ...spine.slice(1).map(([, y, z], i) => { const [, y0, z0] = spine[i]; return part(cyl(0.24 - i * 0.03, 0.31 - i * 0.03, Math.hypot(y - y0, z - z0) + 0.2, 9), skin, [0, (y + y0) / 2, (z + z0) / 2], [Math.atan2(z - z0, y - y0), 0, 0]); }),
    part(lump(0.3, 0.05), skin, [0, 2.75, 2.6], [0, 0, 0], [0.85, 0.8, 1.35]), ...[-1, 1].flatMap((k) => [part(new THREE.IcosahedronGeometry(0.05, 1), '#20262c', [k * 0.2, 2.84, 2.78]), part(new THREE.IcosahedronGeometry(0.016, 1), '#ffffff', [k * 0.225, 2.87, 2.81]), part(new THREE.ConeGeometry(0.05, 0.16, 5), '#c79be0', [k * 0.12, 3.02, 2.52])]),
    part(new THREE.TorusGeometry(0.235, 0.07, 5, 12), '#c8453f', [0, 1.75, 2.24], [1.5, 0, 0]),
  ]);
}

const HIGHLAND: Paint = { Main: '#b5652f', Main_Light: '#d6934f', Muzzle: '#e6bd97', Horns: '#efe3c4', Hooves: '#4a3a30' };

const BIRDS = {
  duck: () => build([part(lump(0.26, 0.1, 1), '#f7f1e4', [0, 0.1, 0], [0, 0, 0], [0.8, 0.6, 1.25]), part(lump(0.13, 0.05, 1), '#4f8a62', [0, 0.36, 0.22]), part(new THREE.ConeGeometry(0.05, 0.14, 4), '#f0a53c', [0, 0.34, 0.38], [1.57, 0, 0]), part(new THREE.ConeGeometry(0.08, 0.2, 4), '#d9cdb8', [0, 0.2, -0.32], [-1.1, 0, 0])]),
  crane: () => build([part(lump(0.32, 0.1, 1), '#ffffff', [0, 1.05, 0], [0.2, 0, 0], [0.75, 0.7, 1.4]), part(new THREE.ConeGeometry(0.2, 0.5, 6), '#2f3038', [0, 1.02, -0.48], [-1.9, 0, 0]), part(cyl(0.035, 0.06, 0.75, 6), '#ffffff', [0, 1.5, 0.42], [0.22, 0, 0]), part(cyl(0.05, 0.06, 0.3, 6), '#2f3038', [0, 1.62, 0.44], [0.22, 0, 0]),
    part(lump(0.09, 0.05, 1), '#ffffff', [0, 1.92, 0.54]), part(lump(0.06, 0.05, 1), '#d8412f', [0, 1.99, 0.53]), part(new THREE.ConeGeometry(0.025, 0.26, 4), '#8a8f80', [0, 1.9, 0.74], [1.57, 0, 0]), ...[-0.08, 0.08].map((x) => part(cyl(0.018, 0.018, 0.9, 4), '#4a4c50', [x, 0.45, 0]))]),
  turtle: () => build([part(new THREE.SphereGeometry(0.42, 9, 5, 0, 7, 0, 1.6), '#6f8f4f', [0, 0.1, 0], [0, 0, 0], [1, 0.62, 1.2]), part(cyl(0.44, 0.4, 0.1, 9), '#d9c98a', [0, 0.09, 0], [0, 0, 0], [1, 1, 1.2]), part(lump(0.13, 0.05, 1), '#94b56a', [0, 0.2, 0.62]), ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => part(lump(0.16, 0.05, 1), '#94b56a', [x * 0.42, 0.06, z * 0.34], [0, x * z * 0.7, 0], [1.3, 0.3, 0.6]))]),
};

export function castsShadow(who: THREE.Object3D, on: boolean) {
  who.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = on && (o as THREE.Mesh).material !== lit; });
}

/** Hands the light of a place to every material. */
export function mood(p: Place) {
  air.uRim.value.set(p.sky.haze).multiplyScalar(p.sky.night ? 0.5 : 0.28);
  air.uClouds.value = p.air.clouds;
  air.uSnow.value = p.id === 'norway' ? 1 : 0;
  air.uSunDir.value.set(...p.sky.sun).normalize();
  air.uSunGlow.value.set(p.sky.light).multiplyScalar(p.sky.night ? 0.3 : 1);
}

export function createWorld(scene: THREE.Scene, p: Place, lean: boolean) {
  seed = 7 + p.id.length * 31;
  const root = new THREE.Group();
  scene.add(root);
  scene.fog = new THREE.Fog(p.sky.haze, ...p.sky.fog);
  const sunDir = new THREE.Vector3(...p.sky.sun).normalize(), dome = sky(p), paint = painter(p);
  const { trunks, fields, perches } = plants(root, p, paint, lean);
  const land = ground(paint, trunks), lake = water(p, land[0].geometry.attributes.position);
  const reflect = lake.reflect as unknown as (this: Reflector, r: THREE.WebGLRenderer, s: THREE.Scene, c: THREE.Camera) => void;
  root.add(dome, ...land, ...lake.sheets);
  const hemi = new THREE.HemisphereLight(p.sky.above, p.sky.below, p.sky.fill);
  root.add(hemi);
  // Sky light from the far side, so shaded faces keep their shape
  const bounce = new THREE.DirectionalLight(p.sky.zenith, 0.55);
  bounce.position.set(-p.sky.sun[0], 0.5, -p.sky.sun[2]);
  root.add(bounce);
  mood(p);
  const sun = new THREE.DirectionalLight(p.sky.light, p.sky.power);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.06;
  // Redrawn only when asked: see `prepare` and `update`
  sun.shadow.autoUpdate = false;
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 130 });
  root.add(sun, sun.target);

  let light = false, lastX = Infinity, lastZ = Infinity, beat = false, mirrored = false, wedge = 0;
  const mirrorEye = new THREE.Quaternion(), stood = new THREE.Vector3(), planted = new THREE.Vector3();
  const facing = new THREE.Vector3(), faced = new THREE.Vector3(), seen = new THREE.Frustum(), lens = new THREE.Matrix4();
  const shadows = contactShadows(24);
  root.add(shadows.mesh);

  const at = <T extends THREE.Object3D>(o: T, x: number, z: number, turn = 0, y = heightAt(x, z)) => {
    o.position.set(x, y, z);
    o.rotation.y = turn;
    root.add(o);
    return o;
  };
  const lamp = (x: number, y: number, z: number, color: string, power: number, reach: number) => {
    const l = new THREE.PointLight(color, power, reach, 1.6);
    l.position.set(x, y, z);
    root.add(l);
    return l;
  };

  // ----- Camp -----
  at(build([shape('Tent', 2.1, { Green: p.tent[0], LightGreen: p.tent[1], DarkWood: '#7a5639', Black: '#4a3a34' })]), 4.4, -4.6, -0.75);
  trunks.push({ x: 4.4, z: -4.6, r: 2 });
  const bench = place(shape('WoodLog', 0.62, { Wood: '#9a6f4b', Mushroom_Top: '#ef7d5b', Mushroom_Bottom: '#f7ecd8' }), [0, 0, 0], [0, Math.PI / 2, 0]), long = new THREE.Box3().setFromBufferAttribute(bench.attributes.position as THREE.BufferAttribute).max;
  const log: Perch = { x: 0, y: heightAt(0, 2.5), z: 2.5, turn: 0, size: 1, name: 'log', pos: bench.attributes.position.array.slice(), wide: long.x, deep: long.z };
  perches.push(log);
  at(build([bench]), 0, 2.5);
  at(build([place(shape('Bonfire', 0.36, { Wood: '#7a5136', WoodSide: '#c99a66', Stone_Dark: '#857b6f', Stone_Light: '#a59b8c' }))]), 0, 0);
  trunks.push({ x: 0, z: 0, r: 0.95 });
  // Kettle on a tripod, a blanket with a picnic, and things left lying about by someone on holiday
  at(build([
    ...[0, 2.1, 4.2].map((a) => part(cyl(0.02, 0.03, 2, 4), '#5a4030', [Math.cos(a) * 0.42, 0.92, Math.sin(a) * 0.42], [Math.sin(a) * -0.44, 0, Math.cos(a) * 0.44])),
    part(cyl(0.01, 0.01, 0.5, 3), '#4a3a34', [0, 1.55, 0]), place(shape('Pot', 0.24, { Black: '#4a4f58', Grey: '#7d8590' }), [0, 1.12, 0]),
  ]), 0, 0);
  at(build([
    part(box(2, 0.03, 1.6), '#e2725b', [0, 0.05, 0]), ...[-0.6, 0, 0.6].map((x) => part(box(0.18, 0.035, 1.6), '#fbf0dc', [x, 0.052, 0])), ...[-0.4, 0.4].map((z) => part(box(2, 0.036, 0.16), '#fbf0dc', [0, 0.053, z])),
    part(cyl(0.3, 0.24, 0.26, 10), '#c99a66', [0.5, 0.2, -0.3]), part(new THREE.TorusGeometry(0.24, 0.025, 5, 12, 3.14), '#a87b52', [0.5, 0.32, -0.3]), part(lump(0.1, 0.1, 1), '#d9463c', [0.42, 0.36, -0.3]), part(lump(0.1, 0.1, 1), '#e8b84a', [0.6, 0.35, -0.24]),
    part(cyl(0.18, 0.18, 0.03, 10), '#ffffff', [-0.35, 0.09, 0.15]), part(cyl(0.07, 0.06, 0.12, 8), '#3f9a98', [-0.7, 0.13, -0.2]), part(cyl(0.07, 0.06, 0.12, 8), '#f0bd52', [-0.15, 0.13, -0.4]),
  ]), -3.6, -2.9, 0.5);
  at(build([place(shape('Crate', 0.6, { Wood: '#c99a66', DarkWood: '#8a6242' })), place(shape('Barrel', 0.85, { Wood: '#a87b52', DarkWood: '#7a5639' }), [0.85, 0, 0.1])]), 1.6, -5.6, 0.4);
  const bulbs = p.id === 'japan' ? ['#ff9a7a', '#ffd9a0'] : p.id === 'norway' ? ['#ffd27a'] : ['#ffd27a', '#ff9f6b', '#fff0c0'];
  at(stringLights([-3, 2.9, -5.2], [2, 3, -7.4], bulbs), 0, 0);
  at(stringLights([-3, 2.9, -5.2], [-6.2, 2.7, -0.6], bulbs), 0, 0);
  at(camper(), VAN.x, VAN.z, -1.9);
  for (const k of [-1, 0, 1]) trunks.push({ x: VAN.x + Math.sin(-1.9) * k * 1.15, z: VAN.z + Math.cos(-1.9) * k * 1.15, r: 1 });

  // ----- Radio -----
  const radioSet = at(radioModel(), -2.55, -1.5, 0.5);

  // ----- Fire -----
  const fire = at(new THREE.Group(), 0, 0);
  fire.visible = false;
  const blaze = createFire();
  fire.add(blaze.group);
  // Always present at zero, because adding a light later would stall while shaders rebuild.
  const glow = lamp(0, heightAt(0, 0) + 1.1, 0, '#ff9a4a', 0, p.sky.night ? 22 : 16);

  const stickMesh = build([part(cyl(0.05, 0.07, 1), '#8a6242', [0, 0.1, 0], [0, 0.4, Math.PI / 2]), part(cyl(0.03, 0.05, 0.5), '#9c7250', [0.15, 0.14, 0.12], [0, -0.7, Math.PI / 2])]);
  const sticks = p.sticks.map(([x, z]) => at(stickMesh.clone(), x, z, x));

  // ----- Bridge -----
  const planks: THREE.Object3D[] = [], b = p.bridge;
  if (b) {
    const plank = build([part(box(0.62, 0.1, 2.5), b.wood)]), post = build([part(cyl(0.09, 0.11, 1.5), b.post, [0, 0.2, 0]), part(cyl(0.13, 0.13, 0.08), b.post, [0, 0.97, 0])]);
    const n = Math.floor((b.half - 0.3) / 0.68);
    const rail: THREE.BufferGeometry[] = [];
    for (let i = -n; i <= n; i++) {
      const x = b.x + i * 0.68, gap = b.locked && Math.abs(i) <= 6, y = Math.max(deckHeight(x), heightAt(x, b.z) + 0.03);
      const add = (o: THREE.Object3D, dy: number, z: number) => {
        o.position.set(x, y + dy, b.z + z);
        o.visible = !gap;
        if (gap) { o.userData.delay = (i + 7) * 0.09; planks.push(o); }
        root.add(o);
      };
      add(plank.clone(), -0.06, 0);
      if (i % 4 === 0) for (const side of [-1.25, 1.25]) add(post.clone(), 0, side);
      if (!b.locked && i < n) {
        const y2 = Math.max(deckHeight(x + 0.68), heightAt(x + 0.68, b.z) + 0.03);
        for (const side of [-1.25, 1.25]) rail.push(part(box(0.72, 0.09, 0.09), b.post, [x + 0.34, (y + y2) / 2 + 0.82, b.z + side], [0, 0, Math.atan2(y2 - y, 0.68)]));
      }
    }
    if (rail.length) root.add(build(rail));
  }

  // ----- Places to find -----
  for (const s of p.spots) {
    const m = at(spotMesh(s), s.x, s.z, s.kind === 'bench' ? Math.atan2(s.x, s.z) : s.kind === 'boat' ? 0.8 : s.kind === 'castle' ? 1.2 : s.kind === 'lookout' ? 1.57 : 0);
    if (s.kind === 'mushrooms') (m as THREE.Mesh).material = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ff8a50', emissiveIntensity: 0.3 });
  }

  // ----- Landmarks -----
  const bobbing: THREE.Object3D[] = [];
  /** The boat of this place. `sit` and `dog` say how high you sit, and where Biscuit does. */
  const boat = new THREE.Group(), oars: THREE.Object3D[] = [];
  const float = (o: THREE.Object3D, turn: number, sit = 0.18, dog: [number, number] = [0.2, 0.95]) => {
    at(boat, ...p.boat, turn, 0).add(o);
    Object.assign(boat.userData, { sit, dog, oars });
    boat.rotation.order = 'YXZ';
    bobbing.push(boat);
    for (const side of [-1, 1]) {
      const lock = new THREE.Group(), oar = build([part(cyl(0.028, 0.034, 2.3, 6), '#c9a36b', [0.55, 0, 0], [0, 0, 1.57]), part(box(0.5, 0.03, 0.17), '#e6c88a', [1.8, 0, 0])]);
      lock.position.set(side * (sit > 0.18 ? 0.5 : 0.72), sit + 0.62, 0.22);
      lock.scale.x = side;
      lock.add(oar);
      boat.add(lock);
      oars.push(oar);
    }
  };
  /** The wooden rowing boat, with a dry floor and a thwart to sit on. */
  const rowboat = (wood: string, dark: string) => build([shape('Boat', 0.75, { Wood: wood, DarkWood: dark }), part(cyl(0.62, 0.5, 0.05, 12), dark, [0, 0.2, 0], [0, 0, 0], [1, 1, 2.05]), part(box(1.35, 0.06, 0.3), wood, [0, 0.55, -0.2])]);
  const stoneLamp = (x: number, z: number) => {
    at(build([part(box(0.5, 0.18, 0.5), '#a7aaa4', [0, 0.09, 0]), part(cyl(0.11, 0.14, 0.7, 6), '#b7bab3', [0, 0.5, 0]), part(box(0.42, 0.1, 0.42), '#a7aaa4', [0, 0.88, 0]), part(new THREE.ConeGeometry(0.42, 0.28, 4), '#8f938c', [0, 1.32, 0], [0, 0.785, 0]), part(lump(0.07, 0, 0), '#8f938c', [0, 1.5, 0])]), x, z);
    const f = at(build([part(box(0.26, 0.24, 0.26), '#ffd79a', [0, 1.05, 0])], lit), x, z);
    return f;
  };
  if (p.id === 'home') {
    float(rowboat('#c98d5c', '#8a5a3a'), 0.9);
    at(build([shape('Cart', 1.9, { Wood: '#b98a5e', DarkWood: '#7a5639', Red: '#d9604a', Beige: '#fbf0dc', Stone_Dark: '#8f8577' })]), 14.8, 5.6, -2.3);
    trunks.push({ x: 14.8, z: 5.6, r: 1.2 });
  } else if (p.id === 'japan') {
    // The mountain: a hand-shaped slope with a ragged snow line
    const hill = new THREE.LatheGeometry(Array.from({ length: 26 }, (_, i) => new THREE.Vector2(11 + 124 * (1 - i / 25) ** 1.45, (i / 25) * 74)), 72).toNonIndexed();
    const q = hill.attributes.position, colors = new Float32Array(q.count * 3), c = new THREE.Color();
    for (let i = 0; i < q.count; i++) {
      const a = Math.atan2(q.getZ(i), q.getX(i)), y = q.getY(i);
      
      c.set('#8fa6cc').lerp(new THREE.Color('#ffffff'), smooth(42, 46, y + 7 * Math.sin(a * 13 + Math.sin(a * 4) * 2) + 4 * Math.sin(a * 29))).lerp(new THREE.Color(p.sky.haze), 0.45 * (1 - smooth(0, 70, y))).toArray(colors, i * 3);
    }
    hill.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    hill.computeVertexNormals();
    const fuji = at(new THREE.Mesh(hill, new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, flatShading: true })), -232, -50, 0, -6);
    fuji.renderOrder = -1;
    const red = '#d8412f';
    at(build([
      ...[-1.6, 1.6].flatMap((x) => [part(cyl(0.17, 0.21, 4.6, 9), red, [x, 1.6, 0], [0, 0, x * -0.025]), part(cyl(0.27, 0.27, 0.35, 9), '#3a3538', [x * 1.03, -0.3, 0])]),
      part(box(4.6, 0.24, 0.32), red, [0, 3.85, 0]), part(box(5.2, 0.2, 0.42), '#3a3538', [0, 4.12, 0]), part(box(3.7, 0.2, 0.22), red, [0, 3.05, 0]), part(box(0.34, 0.6, 0.16), '#f0bd52', [0, 3.45, 0]),
    ]), -25, 8, 0.9, 0);
    for (const k of [-1.6, 1.6]) trunks.push({ x: -25 + Math.cos(0.9) * k, z: 8 - Math.sin(0.9) * k, r: 0.2 });
    // A small shrine on the island
    at(build([
      part(box(2.6, 0.3, 2.2), '#a7aaa4', [0, 0.15, 0]), part(box(1.8, 1.4, 1.4), '#f7ecdc', [0, 1, 0]), ...[-0.95, 0.95].flatMap((x) => [-0.75, 0.75].map((z) => part(cyl(0.08, 0.08, 1.5, 6), red, [x, 1.05, z]))),
      part(box(0.7, 1.05, 0.06), '#8a5a3a', [0, 0.85, 0.72]), part(new THREE.ConeGeometry(2.15, 1.05, 4), '#4a5a72', [0, 2.3, 0], [0, 0.785, 0], [1, 1, 0.85]), part(box(1.3, 0.12, 0.16), '#3a4658', [0, 2.75, 0]),
    ]), -39.5, -4, 1.57);
    trunks.push({ x: -39.5, z: -4, r: 1.6 });
    for (const [x, z] of [[-9.6, -7.2], [-9.6, -3.4], [-33.2, -8], [8, -7], [19, -17]]) stoneLamp(x, z);
    float(rowboat('#c98d5c', '#8a5a3a'), 0.5);
    // Mei's easel
    at(build([...[-0.3, 0.3].map((x) => part(cyl(0.025, 0.025, 1.6, 4), '#a87b52', [x, 0.75, 0], [0.12, 0, 0])), part(cyl(0.025, 0.025, 1.5, 4), '#a87b52', [0, 0.7, -0.3], [-0.25, 0, 0]), part(box(1, 0.75, 0.04), '#fffaf0', [0, 1.15, 0.08], [0.12, 0, 0]), part(new THREE.ConeGeometry(0.3, 0.32, 3), '#9fb6d4', [0, 1.12, 0.1], [0, 0, 0], [1, 1, 0.05])]), 7.8, -1.7, 1.57);
  } else if (p.id === 'norway') {
    // Peaks beyond the fjord, low enough to leave the sky to the lights
    const peaks = Array.from({ length: 26 }, (_, i) => {
      const a = (i / 26) * Math.PI * 2, d = 170 + (i % 3) * 24, h = 30 + ((i * 7) % 5) * 7;
      const g = new THREE.ConeGeometry(38 + ((i * 3) % 4) * 7, h, 7, 6), q = g.attributes.position;
      for (let v = 0; v < q.count; v++) if (q.getY(v) < h / 2 - 1) { const k = 1 + (noise(q.getX(v) * 0.12 + i * 9, q.getZ(v) * 0.12 + q.getY(v) * 0.1) - 0.5) * 0.6; q.setX(v, q.getX(v) * k); q.setZ(v, q.getZ(v) * k); }
      return shade(part(g, '#8593ab', [Math.cos(a) * d, h / 2 - 4, Math.sin(a) * d], [0, i, 0]), 0.45, 1.25);
    });
    root.add(new THREE.Mesh(build(peaks).geometry, new THREE.MeshLambertMaterial({ vertexColors: true, fog: false })));
    const [cx, cz] = [16, 14], red = '#b23a35';
    at(build([
      part(box(5.4, 0.5, 4.2), '#6f7b8c', [0, 0.15, 0]), part(box(5, 2.3, 3.8), red, [0, 1.5, 0]), part(new THREE.CylinderGeometry(2.2, 2.2, 5, 3, 1), red, [0, 2.8, 0], [0, 0, 1.5708], [0.5, 1, 0.95]),
      ...[-1, 1].flatMap((k) => [part(box(5.8, 0.14, 2.9), '#6b4a3a', [0, 3.35, k * 1.18], [k * 0.72, 0, 0]), part(box(5.9, 0.24, 2.95), '#f4f9ff', [0, 3.52, k * 1.2], [k * 0.72, 0, 0])]),
      ...[-2.52, 2.52].flatMap((x) => [-1.9, 1.9].map((z) => part(box(0.16, 2.3, 0.16), '#fbf6ec', [x, 1.5, z]))), part(box(0.95, 1.7, 0.08), '#fbf6ec', [0, 1.2, 1.92]), part(box(0.75, 1.5, 0.1), '#3f6f7a', [0, 1.15, 1.94]),
      part(box(0.6, 1.5, 0.6), '#7d8590', [1.4, 4.2, -0.6]), part(box(0.7, 0.16, 0.7), '#f4f9ff', [1.4, 5, -0.6]), ...[-1.55, 1.55].map((x) => part(box(1.05, 1.05, 0.06), '#fbf6ec', [x, 1.65, 1.91])),
      part(box(2.4, 0.16, 1.2), '#8a6242', [0, 0.35, 2.5]), ...[0, 1, 2].map((i) => part(cyl(0.13, 0.13, 1, 7), '#8a6242', [-1.9 + i * 0.28, 0.55, 2.25], [1.57, 0, 0])),
    ]), cx, cz, -2.3);
    at(build([...[-1.55, 1.55].flatMap((x) => [-0.21, 0.21].flatMap((dx) => [-0.21, 0.21].map((dy) => part(box(0.36, 0.36, 0.05), '#ffcf7a', [x + dx, 1.65 + dy, 1.95])))), part(new THREE.IcosahedronGeometry(0.11, 1), '#ffe2a0', [0, 2.35, 2.05])], lit), cx, cz, -2.3);
    lamp(cx + Math.sin(-2.3) * 3.4, heightAt(cx, cz) + 2, cz + Math.cos(-2.3) * 3.4, '#ffb45e', 26, 15);
    trunks.push({ x: cx, z: cz, r: 3.3 });
    float(rowboat('#4f8a9a', '#fbf6ec'), 0.4);
    lamp(1, heightAt(1, -6) + 2.6, -6, '#ffc070', 9, 11);
  } else if (p.id === 'scotland') {
    // The old tower on its island: a broken drum of stone, one good wall and no roof
    const stone = '#a19a9c', tower: THREE.BufferGeometry[] = [];
    for (let row = 0; row < 13; row++) for (let i = 0; i < 14; i++) {
      const a = ((i + (row % 2) / 2) / 14) * Math.PI * 2, wall = 7.5 + Math.sin(a + 1) * 4 + Math.sin(a * 5) * 0.8;
      if (row > wall || (row < 3 && i === 2)) continue;
      tower.push(shade(part(box(1.16, 0.6, 0.62), (i + row * 3) % 5 ? stone : '#8d8f86', [Math.cos(a) * 2.5, row * 0.61 + 0.2, Math.sin(a) * 2.5], [0, Math.PI / 2 - a, 0]), 0.86, 1.08));
    }
    at(build([...tower, ...Array.from({ length: 12 }, (_, i) => part(lump(0.3 + (i % 3) * 0.12, 0.5, 1), stone, [Math.cos(i * 2.4) * (3.3 + (i % 4) * 0.5), 0.1, Math.sin(i * 2.4) * (3.3 + (i % 4) * 0.5)]))]), -40, -15, 0.4);
    at(build([part(box(5.6, 1.5, 0.5), stone, [0, 0.6, 0]), part(box(1.2, 1.1, 0.5), stone, [-2.1, 1.7, 0]), part(box(1, 0.7, 0.5), '#8d8f86', [1.4, 1.5, 0])]), -36.6, -18, 0.9);
    trunks.push({ x: -40, z: -15, r: 3 }, { x: -36.6, z: -18, r: 1.7 });
    // A dry stone wall with a gap for the path
    for (let i = 0; i < 26; i++) {
      const x = 11 + i * 0.85, z = 21 - i * 0.25;
      if (i < 5) continue;
      at(build([part(lump(0.42, 0.4, 1), i % 2 ? stone : '#8d8f86', [0, 0.2, 0], [0, i, 0], [1.15, 0.8, 0.9]), part(lump(0.34, 0.4, 1), i % 3 ? '#b0a9aa' : stone, [0.2, 0.62, 0], [0, i * 2, 0], [1.2, 0.7, 0.9])]), x, z);
      trunks.push({ x, z, r: 0.45 });
    }
    // Fergus's jetty and boat
    at(build([...Array.from({ length: 11 }, (_, i) => part(box(0.44, 0.07, 1.5), i % 2 ? '#8a7462' : '#978170', [-i * 0.5, 0.6, 0])), ...[0, 2.4, 4.9].flatMap((x) => [-0.7, 0.7].map((z) => part(cyl(0.08, 0.1, 2.4, 6), '#6b5648', [-x, -0.2, z])))]), -16.2, 13, 0.15, 0);
    float(rowboat('#4f6f8a', '#e9e2d4'), 0.3);
    lamp(1, heightAt(1, -6) + 2.6, -6, '#ffc070', 0, 1);
  } else {
    // Limestone islands with green caps
    const rock: THREE.BufferGeometry[] = [], green: THREE.BufferGeometry[] = [];
    for (const [x, z, r, h] of [[-62, -34, 9, 24], [-78, -8, 7, 17], [-50, -58, 6, 15], [-70, 30, 10, 27], [-98, -38, 13, 34], [-52, 52, 7, 16], [-105, 18, 11, 24], [-88, 62, 12, 30], [-46, -20, 3, 7]]) {
      trunks.push({ x, z, r: r * 1.05 });
      rock.push(place(shade(part(lump(1, 0.75), '#b9b8a8'), 0.72, 1.1), [x, h * 0.12, z], [0, x, 0], [r * 1.1, h * 0.88, r * 1.1]));
      const surf = new THREE.Mesh(new THREE.RingGeometry(r * 0.7, r * 1.32, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e9fffa', transparent: true, opacity: 0.55, depthWrite: false }));
      surf.position.set(x, 0.06, z);
      surf.renderOrder = 2;
      root.add(surf);
      for (let i = 0; i < 5; i++) { const a = i * 1.3 + x, k = i ? 0.55 : 0; green.push(place(shade(part(lump(1, 0.6, 1), i % 2 ? '#6fb85a' : '#59a552')), [x + Math.cos(a) * r * k, h * (i ? 0.8 : 0.93), z + Math.sin(a) * r * k], [0, a, 0], [r * 0.55, h * 0.15, r * 0.55])); }
    }
    root.add(build(rock), build(green));
    // Kiko's outrigger
    float(build([
      part(lump(1, 0.05), '#fbf6ec', [0, 0.25, 0], [0, 0, 0], [0.5, 0.42, 3.1]), part(box(0.72, 0.08, 4.4), '#2f9aa3', [0, 0.55, 0]), ...[-1.1, 1.1].map((z) => part(cyl(0.04, 0.04, 4.6, 5), '#c9a36b', [0, 0.75, z], [0, 0, 1.57])),
      ...[-2.2, 2.2].map((x) => part(cyl(0.06, 0.06, 4.6, 6), '#e6c88a', [x, 0.25, 0], [1.57, 0, 0])), ...[-0.35, 0.35].flatMap((x) => [-0.9, 0.9].map((z) => part(cyl(0.03, 0.03, 1.75, 4), '#c9a36b', [x, 1.4, z]))), part(box(1.1, 0.06, 2.3), '#f2784b', [0, 2.28, 0]), part(box(1.12, 0.065, 0.5), '#fbf6ec', [0, 2.28, 0]),
    ]), 0.35, 0.3, [0.6, 1.55]);
    // Beach umbrella and mat
    at(build([part(cyl(0.035, 0.035, 2.4, 5), '#fbf6ec', [0, 1.2, 0], [0.12, 0, 0]), ...Array.from({ length: 8 }, (_, i) => part(new THREE.ConeGeometry(1.35, 0.55, 2, 1, true, i * 0.7854, 0.7854), i % 2 ? '#fbf6ec' : '#f2784b', [0, 2.35, 0.14], [0.12, 0, 0])), part(box(0.9, 0.04, 1.9), '#ffd75e', [0.9, 0.04, 0.3]), part(lump(0.16, 0.05, 1), '#7a5136', [0.1, 0.12, 0.7])]), -10, -4, 0.6);
    lamp(1, heightAt(1, -6) + 2.6, -6, '#ffc070', 0, 1);
  }

  // ----- Life -----
  const idleTurn = ({ x, z, faces = [0, 0] }: Place['locals'][number]) => Math.atan2(faces[0] - x, faces[1] - z);
  const people = p.locals.map((l) => {
    const who = new Person(l.look);
    at(who.group, l.x, l.z, idleTurn(l));
    trunks.push({ x: l.x, z: l.z, r: 0.35 });
    return { ...l, who, greet: 0, chat: 0 };
  });
  for (const l of p.locals) if (l.look.doing === 'knit') at(build([
    part(box(0.56, 0.06, 0.5), '#c4553f', [0, 0.38, -0.05]), part(box(0.56, 0.5, 0.05), '#c4553f', [0, 0.66, -0.31], [-0.2, 0, 0]),
    ...[-0.28, 0.28].flatMap((x) => [part(cyl(0.02, 0.02, 0.78, 5), '#8a6242', [x, 0.28, -0.05], [0.75, 0, 0]), part(cyl(0.02, 0.02, 0.78, 5), '#8a6242', [x, 0.28, -0.05], [-0.75, 0, 0])]),
    part(cyl(0.2, 0.15, 0.22, 10), '#c99a66', [0.62, 0.12, 0.1]), part(lump(0.1, 0.1, 1), '#7fa6d4', [0.57, 0.26, 0.12]), part(lump(0.09, 0.1, 1), '#f0bd52', [0.68, 0.26, 0.06]),
  ]), l.x, l.z, idleTurn(l));
  const stand = (x: number, z: number) => walkable(x, z, false) && trunks.every((t) => (t.x - x) ** 2 + (t.z - z) ** 2 > t.r * t.r);
  const animals = p.wild.map((w) => { const a = new Animal(w.model, w.tall, w, stand, w.model === 'Bull' ? HIGHLAND : {}); root.add(a.rig.group); return a; });
  const nessie = p.swimmer?.model === 'Nessie' && lochMonster();
  if (nessie) root.add(nessie);
  const swimmer = p.swimmer && !nessie && new Rig(p.swimmer.model, p.swimmer.long, p.swimmer.model === 'Whale' ? { Top: '#46597a', Bottom: '#cfdbe8' } : { Top: '#7fa6c4', Bottom: '#f4f9ff' }, 'z');
  if (swimmer) { root.add(swimmer.group); swimmer.play('Swim', 0.7); }
  const waders = (p.birds?.at ?? []).map(([x, z], i) => {
    const m = BIRDS[p.birds!.kind]();
    return { m: at(m, x, z, i * 2, Math.max(0, heightAt(x, z))), x, z };
  });
  const gulls = p.id === 'norway' ? null : flock(7, 0.75, [p.id === 'philippines' ? '#ffffff' : '#5a4a48'], (i, t, out) => out.set(Math.cos(t * 0.12 + i * 0.35) * (34 + i * 2) - 14, 19 + Math.sin(t * 0.4 + i) * 1.6 + i * 0.5, Math.sin(t * 0.12 + i * 0.35) * (30 + i * 2.4)), 6);
  const flutter = p.id === 'norway' ? null : flock(9, 0.11, ['#ffb35c', '#fff3d6', '#f08aa8', '#8fc4e8'], (i, t, out) => {
    const x = Math.cos(i * 2.4) * (7 + i) + Math.sin(t * 0.5 + i * 2) * 1.8, z = Math.sin(i * 2.4) * (7 + i) + Math.cos(t * 0.43 + i) * 1.8;
    out.set(x, Math.max(0.2, heightAt(x, z)) + 0.8 + Math.sin(t * 1.9 + i * 3) * 0.35, z);
  }, 17);
  for (const f of [gulls, flutter]) if (f) root.add(f.mesh);
  const clouds = Array.from({ length: p.sky.night ? 0 : 9 }, (_, i) => {
    // Heaps of soft round puffs, sunlit on top and tinted by the haze below
    const n = 46, at = new Float32Array(n * 3), tints = new Float32Array(n * 3), wide = 14 + rand() * 12, low = new THREE.Color(p.sky.haze).lerp(new THREE.Color(p.sky.cloud), 0.35), c = new THREE.Color();
    for (let j = 0; j < n; j++) {
      const x = (rand() + rand() - 1) * wide, up = rand() * 9 * (1 - (x / wide) ** 2);
      at.set([x, up, (rand() - 0.5) * 9], j * 3);
      c.copy(low).lerp(new THREE.Color(p.sky.cloud), smooth(0, 6, up)).toArray(tints, j * 3);
    }
    const m = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('color', new THREE.BufferAttribute(tints, 3)), new THREE.PointsMaterial({ size: 17, alphaMap: soft, vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, fog: false }));
    const a = (i / 9) * Math.PI * 2;
    m.position.set(Math.cos(a) * (150 + rand() * 60), 58 + rand() * 32, Math.sin(a) * (150 + rand() * 60));
    m.renderOrder = -1;
    root.add(m);
    return m;
  });
  // Dark shapes circling under the surface, showing where to cast
  const shoal: { x: number; z: number; m: THREE.Mesh }[] = [];
  const shadow = new THREE.CircleGeometry(0.3, 10).rotateX(-Math.PI / 2).scale(0.42, 1, 1.4), dark = new THREE.MeshBasicMaterial({ color: '#0d2a33', transparent: true, opacity: 0.34, depthWrite: false });
  for (let i = 0; i < 5000 && shoal.length < 24; i++) {
    const x = (rand() - 0.5) * 100, z = (rand() - 0.5) * 130, h = heightAt(x, z);
    if (h > -0.7 || !p.waters.some((w) => w.near(x, z) > -7 && w.near(x, z) < 0) || shoal.some((s) => Math.hypot(s.x - x, s.z - z) < 5)) continue;
    const m = new THREE.Mesh(shadow, dark);
    m.renderOrder = 2;
    root.add(m);
    shoal.push({ x, z, m });
  }

  // ----- Light in the air -----
  const beams: Vec3[] = [], mist: Vec3[] = [];
  for (let i = 0; i < 4000 && (beams.length < p.air.beams || mist.length < p.air.mist); i++) {
    const x = (rand() - 0.5) * 110, z = (rand() - 0.5) * 110, h = heightAt(x, z), far = Math.hypot(x, z);
    if (beams.length < p.air.beams && h > 0.6 && far > 8 && far < 45 && trunks.some((t) => Math.hypot(t.x - x, t.z - z) < 3)) beams.push([x, h - 0.5, z]);
    else if (mist.length < p.air.mist && h < 0.2 && far > 20 && mist.every((m) => Math.hypot(m[0] - x, m[2] - z) > 9)) mist.push([x, 0.05, z]);
  }
  const haze = [...(beams.length ? [veils('beam', beams, p.sky.light, p.sky.night ? 0.05 : 0.1, sunDir)] : []), ...(mist.length ? [veils('mist', mist, p.sky.haze, 0.5, sunDir)] : [])];
  if (haze.length) root.add(...haze);

  // ----- Petals, snow or motes around the player -----
  const { count, fall, sway } = p.drift, motePos = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) motePos[i] = rand() * 40;
  const moteGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(moteGeo, specks(p.drift.color, p.drift.size, 0.85));
  motes.frustumCulled = false;
  root.add(motes);
  const tallness = fall ? 11 : 6;

  const rings = ripples.value.map(() => ({ x: 0, z: 0, age: 9, big: 1 }));
  let nextRing = 0, bridgeAge = -1, fireSize = 0, fuel = 1, leap = 4;
  const ripple = (x: number, z: number, big = 1) => { rings[nextRing++ % RIPPLES] = { x, z, age: 0, big }; };

  people.forEach((w) => shadows.add(w.who.group, 0.95));
  const shelters = people.map((w, i) => { const m = umbrella(['#d9604a', '#3f9a98', '#e8b84a'][(i + p.id.length) % 3]); m.position.set(0.1, w.look.doing === 'knit' ? 1.75 : 2.05, 0); w.who.group.add(m); return m; });
  animals.forEach((a) => shadows.add(a.rig.group, a.tall * 0.6, a.tall * 1.3));
  return {
    /** Grounds someone from outside, like the player. */
    ground: shadows.add,
    /** Light graphics: shorter grass range, softer shadows that only move when you do, no beams. */
    setLight(on: boolean) {
      light = on;
      lastX = Infinity;
      air.uReach.value = on ? 30 : 62;
      air.uFine.value = on ? 0 : 1;
      for (const f of fields) if (f.rich) f.mesh.visible = !on;
      sun.shadow.mapSize.setScalar(on ? 1024 : 2048);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.needsUpdate = true;
      const reach = on ? 28 : 38;
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
      sun.shadow.camera.updateProjectionMatrix();
      for (const h of haze) h.visible = !on || p.id === 'scotland';
      // Whoever moves would leave their shadow behind, so they keep only the soft patch under them.
      for (const who of [...people.map((w) => w.who.group), ...animals.map((a) => a.rig.group), ...(swimmer ? [swimmer.group] : [])]) castsShadow(who, !on);
    },
    place: p, lean, trunks, perches, log, sticks, people, ripple,
    /** Before each frame: plants what the camera can see, then draws what the water mirrors. Grass, mist and specks are left out: nobody misses them in a rippled picture. */
    prepare(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
      const { x, z } = air.uFoot.value;
      camera.getWorldDirection(facing);
      // 0.08 more than you see, for the width of a plant
      const half = halfView(camera.fov, camera.aspect, Math.asin(facing.y)) + 0.08;
      facing.setY(0).normalize();
      if (Math.hypot(x - lastX, z - lastZ) > 3 || camera.position.distanceTo(planted) > 3 || half + facing.angleTo(faced) > wedge) {
        lastX = x;
        lastZ = z;
        faced.copy(facing);
        planted.copy(camera.position);
        // Some room to turn before the next time, and starting far enough behind you for 3 steps any way plus half a tree
        wedge = Math.min(Math.PI, half + 0.28);
        const back = wedge < 1.5 ? 6 / Math.sin(wedge) : 6, view = { x: planted.x - facing.x * back, z: planted.z - facing.z * back, dx: facing.x, dz: facing.z, edge: Math.cos(wedge) };
        for (const f of fields) refill(f, x, z, air.uReach.value + 3, view);
      }
      if (light) return;
      // Shadows and mirror take turns, one per frame. Walking or turning would show it, so then they keep up.
      beat = !beat;
      if (beat || stood.distanceToSquared(air.uFoot.value) > 1e-6) sun.shadow.needsUpdate = true;
      stood.copy(air.uFoot.value);
      camera.updateMatrixWorld();
      seen.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const wet = lake.pools.some((b) => seen.intersectsBox(b));
      if (!wet || (beat && mirrored && camera.quaternion.angleTo(mirrorEye) < 0.02)) { mirrored &&= wet; return; }
      mirrored = true;
      mirrorEye.copy(camera.quaternion);
      const skip = [...fields.filter((f) => f.reach !== CROWN).map((f) => f.mesh), ...lake.sheets, ...haze, motes, ...shoal.map((s) => s.m)].filter((o) => o.visible);
      for (const o of skip) o.visible = false;
      lake.mirror.updateMatrixWorld();
      reflect.call(lake.mirror, renderer, scene, camera);
      for (const o of skip) o.visible = true;
    },
    mendBridge() { bridgeAge = 0; },
    lightFire() { fire.visible = true; },
    /** How well the fire burns: 1 on a dry day, 0 when the rain has put it out. */
    feed(k: number) { fuel = k; },
    stage: { p, fog: scene.fog as THREE.Fog, sun, hemi, dome: dome.material, lake: lake.mirror.material, puffs: clouds, cover: 0 } as unknown as Stage,
    radio: radioSet,
    boat,
    chat(name: string) { const w = people.find((q) => q.name === name); if (w) w.chat = 5; },
    dispose() {
      scene.remove(root);
      root.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
      sun.shadow.map?.dispose();
      lake.mirror.getRenderTarget().dispose();
    },
    update(dt: number, player: THREE.Vector3) {
      const t = (time.value += dt);
      dome.position.copy(player);
      air.uFoot.value.copy(player);
      // Snap the shadow area to whole steps so shadow edges do not crawl while walking.
      const snap = light ? 6 : 2, sx = Math.round(player.x / snap) * snap, sz = Math.round(player.z / snap) * snap;
      if (sx !== sun.target.position.x || sz !== sun.target.position.z || lastX === Infinity) {
        sun.target.position.set(sx, 0, sz);
        sun.position.copy(sun.target.position).addScaledVector(sunDir, 65);
        sun.shadow.needsUpdate = true;
      }
      shadows.update();
      const wet = air.uRain.value > 0.12;
      for (const m of shelters) if (m.visible !== wet) m.visible = wet;
      if (fire.visible) {
        fireSize += (fuel - fireSize) * (1 - Math.exp(-1.6 * dt));
        blaze.size.value = fireSize;
        blaze.update(t);
        glow.intensity = fireSize * (p.sky.night ? 24 : 5) * (1 + Math.sin(t * 8) * 0.07 + Math.sin(t * 13.7) * 0.07);
      }
      if (bridgeAge >= 0 && bridgeAge < 3) {
        bridgeAge += dt;
        for (const o of planks) {
          const k = Math.min(1, Math.max(0, (bridgeAge - o.userData.delay) * 2.5));
          if (k > 0) o.visible = true;
          o.scale.setScalar(k * (1 + Math.sin(k * Math.PI) * 0.2) || 0.001);
        }
      }
      for (const w of people) {
        const near = Math.hypot(player.x - w.x, player.z - w.z), g = w.who.group, sits = w.look.doing === 'knit';
        w.chat -= dt;
        const to = !sits && (near < 5 || w.chat > 0) ? Math.atan2(player.x - w.x, player.z - w.z) : idleTurn(w) + Math.sin(t * 0.15 + w.x) * (sits ? 0 : 0.2);
        g.rotation.y += Math.atan2(Math.sin(to - g.rotation.y), Math.cos(to - g.rotation.y)) * (1 - Math.exp(-4 * dt));
        // A wave when you come close, once each time.
        if (near < 7 && w.greet <= 0 && w.chat <= 0) w.greet = 1.8; else if (near > 12) w.greet = 0;
        const waving = w.greet > 0.1;
        if (waving) w.greet = Math.max(0.1, w.greet - dt);
        if (near > 60) continue;
        const pose = w.who.pastime();
        // Wave with whichever hand is free, and talk with it too.
        if (waving) Object.assign(pose, { left: 2.5 + Math.sin(t * 11) * 0.3, bendLeft: 0.3, inward: 0, look: 0 });
        else if (w.chat > 0) Object.assign(pose, { left: 0.7 + Math.sin(t * 3.1) * 0.25, bendLeft: 1 + Math.sin(t * 4.3) * 0.3, look: Math.sin(t * 5) * 0.06 });
        w.who.update(dt, pose);
      }
      for (const a of animals) if (Math.hypot(a.rig.group.position.x - player.x, a.rig.group.position.z - player.z) < 75) a.update(dt, heightAt);
      if (nessie && p.swimmer) {
        // Up for a look around, then under again for a while.
        const a = t * 0.035, up = smooth(0.1, 0.75, Math.sin(t * 0.16 + 1));
        nessie.position.set(p.swimmer.x + Math.cos(a) * 7, -3.4 + up * 3.35 + Math.sin(t * 0.9) * 0.07, p.swimmer.z + Math.sin(a) * 12);
        nessie.rotation.set(Math.sin(t * 0.7) * 0.03, Math.atan2(-Math.sin(a) * 7, Math.cos(a) * 12), 0);
        nessie.visible = up > 0;
        if (up > 0.05 && (leap -= dt) < 0) { ripple(nessie.position.x, nessie.position.z, 3.2); leap = 1.6; }
      }
      if (swimmer && p.swimmer) {
        const s = p.swimmer, whale = s.model === 'Whale', a = t * (whale ? 0.05 : 0.16), r = whale ? 13 : 7, beat = Math.sin(t * (whale ? 0.35 : 1.5));
        swimmer.group.position.set(s.x + Math.cos(a) * r, whale ? -2.6 + Math.max(0, beat) * 2.1 : -1.1 + Math.max(0, beat) * 2, s.z + Math.sin(a) * r * 1.6);
        const g = swimmer.group.position;
        swimmer.group.rotation.set(-Math.cos(t * (whale ? 0.35 : 1.5)) * (whale ? 0.12 : 0.55) * (beat > -0.2 ? 1 : 0), Math.atan2(-Math.sin(a), Math.cos(a) * 1.6), 0, 'YXZ');
        swimmer.update(dt);
        if ((leap -= dt) < 0 && Math.abs(g.y) < 0.35) { ripple(g.x, g.z, whale ? 4 : 1.6); leap = 1; }
      }
      waders.forEach(({ m, x, z }, i) => {
        if (p.birds!.kind === 'duck') { const a = t * 0.13 + i * 2; m.position.set(x + Math.cos(a) * 2.2, Math.sin(t * 1.6 + i) * 0.025, z + Math.sin(a) * 2.2); m.rotation.y = -a; }
        else if (p.birds!.kind === 'turtle') { const a = t * 0.05 + i * 3; m.position.set(x + Math.cos(a) * 1.6, 0, z + Math.sin(a) * 1.6); m.position.y = Math.max(0, heightAt(m.position.x, m.position.z)); m.rotation.set(0, -a, Math.sin(t * 2.4) * 0.05); }
        else m.rotation.set(Math.max(0, Math.sin(t * 0.4 + i * 2) - 0.7) * 1.6, i * 2 + Math.sin(t * 0.2 + i) * 0.5, 0);
      });
      bobbing.forEach((o, i) => { o.position.y = Math.sin(t * 1.1 + i) * 0.04 - 0.04; o.rotation.z = Math.sin(t * 0.9 + i) * 0.035; });
      gulls?.update(t);
      flutter?.update(t);
      for (const c of clouds) { c.position.x += dt * 0.5; if (c.position.x > 220) c.position.x = -220; }
      shoal.forEach(({ x, z, m }, i) => { const a = t * (0.35 + (i % 3) * 0.1) + i; m.position.set(x + Math.cos(a) * 1.1, 0.03, z + Math.sin(a) * 1.1); m.rotation.y = -a + Math.sin(t * 5 + i) * 0.12; });
      const box = rippled.value.set(1e4, 1e4, -1e4, -1e4);
      rings.forEach((o, i) => {
        const left = Math.max(0, 1 - (o.age += dt) / 2.6), wide = (0.12 + o.age * 0.9) * o.big, reach = wide * 1.12 + 0.25;
        ripples.value[i].set(o.x, o.z, wide, left * left * Math.min(1, o.age * 9));
        if (left) box.set(Math.min(box.x, o.x - reach), Math.min(box.y, o.z - reach), Math.max(box.z, o.x + reach), Math.max(box.w, o.z + reach));
      });
      for (let i = 0; i < count; i++) {
        const j = i * 3;
        motePos[j] += (sway + Math.sin(t * 0.7 + i) * sway * 0.8) * dt;
        motePos[j + 1] += (Math.sin(t * 0.9 + i * 1.7) * 0.12 - fall * (0.8 + (i % 5) * 0.1)) * dt;
        // Wrap around the player, so a few are always nearby.
        motePos[j] = player.x - 20 + THREE.MathUtils.euclideanModulo(motePos[j] - player.x + 20, 40);
        motePos[j + 1] = player.y + THREE.MathUtils.euclideanModulo(motePos[j + 1] - player.y, tallness);
        motePos[j + 2] = player.z - 20 + THREE.MathUtils.euclideanModulo(motePos[j + 2] - player.z + 20, 40);
      }
      moteGeo.attributes.position.needsUpdate = true;
    },
  };
}
export type World = ReturnType<typeof createWorld>;
