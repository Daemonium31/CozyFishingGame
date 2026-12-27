import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise } from './places';

export type Vec3 = [number, number, number];

/** One coloured piece of a merged low-poly mesh. */
export function part(geo: THREE.BufferGeometry, color: string, pos: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1]) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  place(g, pos, rot, scale);
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  const c = new THREE.Color(color), colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}
export function place(g: THREE.BufferGeometry, pos: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1]) {
  return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
}

// ---------- Textures, all drawn here at start-up ----------
const SIZE = 512, SMALL = 256;
const cycle = (v: number) => ((v % 1) + 1) % 1;
function tile(size: number, pixels: (out: Uint8Array) => void) {
  const data = new Uint8Array(size * size * 4).fill(255);
  pixels(data);
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
/** Noise that repeats every `n` cells (`m` the other way), so a tile has no seams. */
function tiled(u: number, v: number, n: number, seed: number, m = n) {
  const x = u * n, y = v * m, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const h = (a: number, b: number) => cycle(Math.sin((a % n) * 127.1 + (b % m) * 311.7 + seed * 74.7) * 43758.5453);
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return (h(ix, iy) * (1 - sx) + h(ix + 1, iy) * sx) * (1 - sy) + (h(ix, iy + 1) * (1 - sx) + h(ix + 1, iy + 1) * sx) * sy;
}
/** Red: grass strokes. Green: sand, soil and bark grain. Blue: soft clouds. */
const surface = tile(SIZE, (out) => {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#6e6e6e';
  g.fillRect(0, 0, SIZE, SIZE);
  g.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * SIZE, y = Math.random() * SIZE, a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5, l = 7 + Math.random() * 13, k = Math.round(50 + (i / 9000) * 130 + Math.random() * 60);
    g.strokeStyle = `rgba(${k},${k},${k},.75)`;
    g.lineWidth = 1 + Math.random() * 1.6;
    // Strokes that cross an edge are drawn again on the far side.
    for (const ox of [-SIZE, 0, SIZE]) for (const oy of [-SIZE, 0, SIZE]) {
      if (x + ox < -20 || x + ox > SIZE + 20 || y + oy < -20 || y + oy > SIZE + 20) continue;
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
      g.stroke();
    }
  }
  const strokes = g.getImageData(0, 0, SIZE, SIZE).data;
  for (let i = 0; i < SIZE * SIZE; i++) {
    const u = (i % SIZE) / SIZE, v = Math.floor(i / SIZE) / SIZE;
    out[i * 4] = strokes[i * 4];
    out[i * 4 + 1] = 255 * (tiled(u, v, 61, 1) * 0.25 + tiled(u, v, 29, 2) * 0.35 + tiled(u, v, 11, 3) * 0.4);
    out[i * 4 + 2] = 255 * (tiled(u, v, 4, 4) * 0.5 + tiled(u, v, 9, 5) * 0.28 + tiled(u, v, 19, 6) * 0.14 + tiled(u, v, 41, 7) * 0.08);
  }
});
/** Distance to the nearest and second nearest of n x n scattered points, wrapping at the edges. */
function cells(n: number, seed: number) {
  const at = Float32Array.from({ length: n * n * 2 }, (_, i) => cycle(Math.sin(i * 91.7 + seed * 13.1) * 43758.5453));
  return (u: number, v: number): [number, number] => {
    const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y);
    let a = 9, b = 9;
    for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
      const k = (((iy + dy + n) % n) * n + ((ix + dx + n) % n)) * 2, d = Math.hypot(ix + dx + at[k] - x, iy + dy + at[k + 1] - y);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return [a, b];
  };
}
/** Heights that catch the light. Red: cracked rock. Green: pebbly soil. Blue: wood, with the grain running upward. Alpha: rippled sand. */
const relief = tile(SIZE, (out) => {
  const slabs = cells(7, 1), stones = cells(23, 2), clamp = (k: number) => Math.max(0, Math.min(1, k));
  for (let i = 0; i < SIZE * SIZE; i++) {
    const u = (i % SIZE) / SIZE, v = Math.floor(i / SIZE) / SIZE, rough = tiled(u, v, 37, 11), slow = tiled(u, v, 6, 12);
    const [a, b] = slabs(cycle(u + rough * 0.012), cycle(v + slow * 0.05)), [c] = stones(u, v);
    out[i * 4] = 255 * clamp(clamp((b - a) * 6) * 0.55 + rough * 0.25 + tiled(u, v, 90, 13) * 0.2);
    out[i * 4 + 1] = 255 * clamp(clamp(1.02 - c * (1.5 + tiled(u, v, 11, 17) * 4.2)) * (0.45 + slow * 0.55) + rough * 0.3);
    out[i * 4 + 2] = 255 * clamp(tiled(u + slow * 0.03, v, 26, 14, 2) * 0.55 + tiled(u + slow * 0.03, v, 83, 15, 5) * 0.45);
    out[i * 4 + 3] = 255 * (0.42 + 0.42 * Math.sin((v * 17 + slow * 1.6 + tiled(u, v, 3, 16) * 1.2) * Math.PI * 2) + rough * 0.16);
  }
});
/** Red and green: the slope of small waves. Blue: broken foam. */
export const waves = tile(SMALL, (out) => {
  const all = Array.from({ length: 22 }, (_, i) => { const a = i * 2.4, f = 2 + (i % 11); return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), i * 1.7, 1 / Math.sqrt(f)]; });
  for (let i = 0; i < SMALL * SMALL; i++) {
    const u = (i % SMALL) / SMALL, v = Math.floor(i / SMALL) / SMALL;
    let sx = 0, sy = 0;
    for (const [fx, fy, at, amp] of all) { const k = Math.cos((u * fx + v * fy) * Math.PI * 2 + at) * amp; sx += k * fx; sy += k * fy; }
    out[i * 4] = 128 + Math.max(-1, Math.min(1, sx / 16)) * 127;
    out[i * 4 + 1] = 128 + Math.max(-1, Math.min(1, sy / 16)) * 127;
    out[i * 4 + 2] = 255 * (1 - Math.abs(tiled(u, v, 13, 8) * 0.65 + tiled(u, v, 31, 9) * 0.35 - 0.5) * 2);
  }
});

/** Shared by every material: the breeze, passing cloud shadows and the glow of the sky on edges. */
export const air = { uTime: { value: 0 }, uSurface: { value: surface }, uRelief: { value: relief }, uClouds: { value: 0.2 }, uRim: { value: new THREE.Color() }, uReach: { value: 60 },
  /** 1 for bumps, mirrored water and other close-up work, 0 for light graphics. */ uFine: { value: 1 },
  /** Nothing solid is drawn nearer than this, so you never see the inside of your own head. */ uBare: { value: 0 },
  /** 1 where bare ground is snow. */ uSnow: { value: 0 },
  /** Weather, 0 to 1. The wind is 0.3 on an ordinary day. */ uWind: { value: 0.3 }, uWet: { value: 0 }, uFrost: { value: 0 }, uRain: { value: 0 }, uHaze: { value: new THREE.Color() },
  /** Where you stand, so the grass parts. */ uFoot: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunGlow: { value: new THREE.Color() } };

interface Finish {
  /** How far tips drift in the breeze. */ sway?: number;
  /** Strength of the bark, leaf and stone grain. */ grain?: number;
  /** Sky light catching the edges, for characters. */ rim?: number;
  /** Shrinks away at this many times `uReach`, so things can be skipped far off without popping. */ fades?: number;
  /** Dissolves at that distance instead of shrinking. */ melts?: boolean;
  /** Sunlight shining through, for leaves and grass. */ glow?: number;
  /** Trees: needs a `cover` attribute, 1 for leaves and 0 for bark. */ tree?: boolean;
  /** Painted ground: needs a `cover` attribute, 1 for grass and 0 for bare. */ ground?: boolean;
}
/** Tilts the surface to follow a height, so grain and pebbles catch the light. */
const DENT = `
vec3 dent(vec3 n, float h) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, n), b = cross(n, px);
  float size = dot(px, a);
  // Seen edge-on there is no slope to work from, and dividing by nothing would blacken the whole picture.
  vec3 t = abs(size) * n - sign(size) * (dFdx(h) * a + dFdy(h) * b);
  float l = dot(t, t);
  return l > 1e-20 ? t * inversesqrt(l) : n;
}`;
/** Adds texture and moving light to one of Three's own materials. */
export function dress<M extends THREE.Material>(m: M, { sway = 0, grain = 0, rim = 0, fades = 0, glow = 0, melts = false, tree = false, ground = false }: Finish) {
  const covered = tree || ground;
  const windy = sway > 0.05;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air);
    s.vertexShader = `uniform float uTime, uReach, uWind; uniform vec3 uFoot; uniform sampler2D uSurface; varying vec3 vSpot, vOwn; ${melts ? 'varying float vGone;' : ''} ${windy ? 'varying float vGust;' : ''} ${covered ? 'attribute float cover; varying float vCover;' : ''}\n` + s.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vOwn = position; ${covered ? 'vCover = cover;' : ''}
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz;
          ${melts ? 'vGone' : 'float gone'} = ${fades ? `smoothstep(uReach * ${(fades * 0.7).toFixed(2)}, uReach * ${(fades * 0.97).toFixed(2)}, distance(root.xz, cameraPosition.xz))` : '0.'};
          ${melts ? '' : 'transformed *= 1. - gone;'}
          float blow = .4 + uWind * 2., bend = position.y * ${sway.toFixed(4)} * blow, gust = .6 + .8 * sin(uTime * .5 + root.x * .06 + root.z * .04);
          ${windy ? `// Gusts roll over the field as bands: they bend the grass and turn its pale side up.
          float roll = smoothstep(.42, .72, texture2D(uSurface, root.xz * .011 - uTime * vec2(.021, .012)).b);
          vGust = roll * smoothstep(.02, .4, position.y); gust += roll;
          vec3 lean = vec3(.86, 0., .5) * (.18 + roll * .55) * blow, off = vec3(root.x - uFoot.x, 0., root.z - uFoot.z);
          float push = smoothstep(.85, .12, length(off)) * smoothstep(1.2, .4, abs(root.y - uFoot.y));
          lean = mix(lean, off / max(length(off), .01) * 1.5, push);
          // Into the turned space of this one tuft
          transformed += (lean * mat3(instanceMatrix)) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz) * position.y * position.y * 1.3;
          transformed.y *= 1. - push * .5;` : ''}
          transformed.x += sin(uTime * 1.3 + root.x * .35 + root.z * .2) * bend * gust;
          transformed.z += cos(uTime * 1.0 + root.z * .3) * bend * .6 * gust;
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 spot = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          spot = instanceMatrix * spot;
        #endif
        vSpot = (modelMatrix * spot).xyz;`);
    s.fragmentShader = `uniform sampler2D uSurface, uRelief; uniform float uTime, uClouds, uFine, uBare, uSnow, uWet, uFrost; uniform vec3 uHaze, uRim, uSunDir, uSunGlow; varying vec3 vSpot, vOwn; ${melts ? 'varying float vGone;' : ''} ${windy ? 'varying float vGust;' : ''} ${covered ? 'varying float vCover;' : ''}\n` + s.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>${DENT}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float away = distance(vSpot, cameraPosition), high = 0., shine = 0., puddle = 0.;
        ${ground || windy ? '' : `if (away < uBare${sway ? ' * 2.6' : ''}) discard;`}
        ${melts ? 'if (fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < vGone) discard;' : ''}
        ${ground ? 'vec2 slope = vec2(0.);' : ''}
        ${ground ? `
        float blades = texture2D(uSurface, vSpot.xz * .29).r * .6 + texture2D(uSurface, vSpot.zx * .113).r * .4;
        float dust = texture2D(uSurface, vSpot.xz * .21).g * .7 + texture2D(uSurface, vSpot.zx * .57).g * .3;
        float broad = texture2D(uSurface, vSpot.xz * .017).b;
        vec3 lush = mix(vec3(.7, .8, .68), vec3(1.24, 1.18, 1.), smoothstep(.22, .74, blades));
        diffuseColor.rgb *= mix(vec3(.8 + dust * .4), lush, vCover) * (.8 + .4 * broad);
        if (uFine > .5) {
          vec4 near = texture2D(uRelief, vSpot.xz * .31), wide = texture2D(uRelief, vSpot.zx * .083);
          float bare = 1. - vCover;
          float sand = bare * smoothstep(1.75, .9, vSpot.y), stone = bare * smoothstep(8., 13., vSpot.y), soil = bare * (1. - max(sand, stone));
          float snow = bare * uSnow * smoothstep(.3, .7, vSpot.y);
          soil *= 1. - snow; sand *= 1. - snow; stone *= 1. - snow;
          diffuseColor.rgb *= 1. + soil * (near.g - .3) * .45 + sand * (near.a - .5) * .16 + stone * (wide.r * .5 + near.r * .5 - .6) * .45;
          // Measured a finger's width to each side, which stays smooth however near you look.
          vec4 mixed = vec4(stone * .05, soil * .055, 0., sand * .022 + snow * .012);
          float leaf = vCover * .03, here = dot(near, mixed) + texture2D(uSurface, vSpot.xz * .29).r * leaf;
          vec2 east = vSpot.xz + vec2(.014, 0.), north = vSpot.xz + vec2(0., .014);
          slope = vec2(dot(texture2D(uRelief, east * .31), mixed) + texture2D(uSurface, east * .29).r * leaf, dot(texture2D(uRelief, north * .31), mixed) + texture2D(uSurface, north * .29).r * leaf) - here;
          slope *= smoothstep(45., 12., away) / .014;
          // Snow crystals and wet sand glitter as you move.
          float spark = fract(sin(dot(floor(vSpot.xz * 34.), vec2(12.99, 78.23))) * 43758.5);
          shine = snow * smoothstep(16., 3., away) * smoothstep(.975, 1., fract(spark + dot(normalize(cameraPosition - vSpot), vec3(2.3, 3.1, 1.7))));
        }
        // Damp ground along the waterline
        diffuseColor.rgb *= mix(vec3(1.), vec3(.7, .72, .76), smoothstep(.34, .06, vSpot.y) * step(-.4, vSpot.y));` : ''}
        ${grain ? `if (uFine > .5 && away < 40.) {
          // The paint tells us what a thing is made of: brown is wood, grey is stone.
          vec3 w = abs(cross(dFdx(vOwn), dFdy(vOwn))); w /= max(w.x, max(w.y, w.z)) + 1e-12; w = w * w * w; w /= w.x + w.y + w.z + .0001;
          vec3 q = vOwn * .62;
          vec4 r = texture2D(uRelief, q.zy) * w.x + texture2D(uRelief, q.xz) * w.y + texture2D(uRelief, q.xy) * w.z;
          vec3 c = diffuseColor.rgb; float top = max(c.r, max(c.g, c.b)), sat = (top - min(c.r, min(c.g, c.b))) / max(top, .001);
          float wood = smoothstep(.35, .6, sat) * step(c.b, c.g) * step(c.g, c.r) * smoothstep(.72, .45, top) * smoothstep(.2, .34, c.g / max(c.r, .001));
          ${tree ? 'wood *= 1. - vCover;' : ''}
          float stone = ${tree ? '0. *' : ''} smoothstep(.36, .2, sat) * smoothstep(.7, .45, top), near = smoothstep(40., 22., away);
          diffuseColor.rgb *= 1. + near * (wood * (r.b - .5) * 1.1 + stone * (r.r - .6) * .8);
          high = near * (wood * r.b * .035 + stone * r.r * .06);
          ${tree ? `vec4 l = texture2D(uSurface, q.zy * 1.3) * w.x + texture2D(uSurface, q.xz * 1.3) * w.y + texture2D(uSurface, q.xy * 1.3) * w.z;
          diffuseColor.rgb *= 1. + near * vCover * (l.r - .45) * 1.1;
          high += near * vCover * l.r * .1;` : ''}
        }
        diffuseColor.rgb *= 1. + ${grain.toFixed(2)} * (texture2D(uSurface, mat2(.32, .21, -.24, .36) * vOwn.xy + vOwn.z * .23).g + texture2D(uSurface, mat2(.41, -.3, .27, .44) * vOwn.zy + vOwn.x * .19).g - 1.);` : ''}
        ${windy ? 'diffuseColor.rgb *= 1. + vGust * .32;' : ''}
        diffuseColor.rgb *= 1. - uClouds * smoothstep(.46, .66, texture2D(uSurface, vSpot.xz * .0055 + uTime * vec2(.0035, .0018)).b);
        ${ground || grain ? `if (uWet > .01) {
          // Rain darkens everything, and stands in the dips of bare ground.
          diffuseColor.rgb *= 1. - uWet * ${ground ? '(.4 - .2 * vCover)' : '.2'};
          ${ground ? 'puddle = smoothstep(.35, 1., uWet) * (1. - vCover) * smoothstep(.56, .63, texture2D(uSurface, vSpot.xz * .034).b) * smoothstep(.4, .7, vSpot.y); slope *= 1. - puddle;' : ''}
        }` : ''}
        ${rim ? '' : `if (uFrost > .01) {
          // Fresh snow lies on whatever faces the sky.
          ${windy ? 'float lies = smoothstep(.04, .3, vOwn.y) * .8;' : `vec3 face = normalize(cross(dFdx(vSpot), dFdy(vSpot)) + 1e-9);
          float lies = smoothstep(.42, .72, face.y * sign(dot(face, cameraPosition - vSpot)) + (texture2D(uSurface, vSpot.xz * .13).b - .5) * .7);`}
          ${ground ? 'lies *= smoothstep(.2, .55, vSpot.y) * (1. - puddle);' : ''}
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .9, .97), lies * smoothstep(.0, .75, uFrost + (texture2D(uSurface, vSpot.xz * .071).b - .5) * .6 * (1. - uFrost)) * .93);
        }`}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${glow ? 'normal = normalize(vNormal);' : ''}
        ${ground ? 'normal = normalize(normal - (viewMatrix * vec4(slope.x, 0., slope.y, 0.)).xyz);' : ''}
        ${grain ? 'if (uFine > .5 && away < 45.) normal = dent(normal, high * smoothstep(45., 12., away));' : ''}`)
      .replace('#include <opaque_fragment>', `${glow ? `outgoingLight += diffuseColor.rgb * uSunGlow * pow(max(dot(normalize(vSpot - cameraPosition), uSunDir), 0.), 3.) * ${glow.toFixed(2)};` : ''}
        ${ground ? `outgoingLight += shine * .8;
        outgoingLight = mix(outgoingLight, uHaze * (.75 + .25 * texture2D(uSurface, vSpot.xz * .4 + uTime * .05).b), puddle * (.3 + .6 * pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.)));` : ''}
        ${rim ? `outgoingLight += uRim * pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.) * ${rim.toFixed(2)};` : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => [sway, grain, rim, fades, glow, melts, tree, ground].join();
  return m;
}
export const solid = dress(new THREE.MeshLambertMaterial({ vertexColors: true }), { grain: 0.45 });
/** Brighter than white, so lamps and windows bloom. */
export const lit = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.2, 2.2, 2.2) });

export function build(parts: THREE.BufferGeometry[], material: THREE.Material = solid) {
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  mesh.castShadow = mesh.receiveShadow = material === solid;
  return mesh;
}
/** Darkens the underside and warms the top, so foliage has depth without extra lights. */
export function shade(g: THREE.BufferGeometry, low = 0.68, high = 1.18) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const k = low + (high - low) * ((p.getY(i) - min.y) / (max.y - min.y));
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return g;
}
/** A lumpy ball: snow, clouds, islands. */
export function lump(r: number, rough = 0.35, detail = 2) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r;
    const k = 1 + (noise(x * 2.3 + z * 1.7 + r * 9, y * 2.3 - z * 1.3 + 20) - 0.5) * rough;
    p.setXYZ(i, x * r * k, y * r * k, z * r * k);
  }
  return g;
}
export const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
export const cyl = (top: number, bottom: number, h: number, sides = 7) => new THREE.CylinderGeometry(top, bottom, h, sides);

/** Loose leaves over a low-poly crown, in the colours of the crown underneath. */
export function leaves(tree: THREE.BufferGeometry, count: number, size: number) {
  const { ids, names } = tree.userData as { ids: Uint8Array; names: string[] }, p = tree.attributes.position, c = tree.attributes.color;
  const [A, B, C, N, T, S, at] = Array.from({ length: 7 }, () => new THREE.Vector3()), faces: number[] = [], sums: number[] = [], mid = new THREE.Vector3();
  let sum = 0;
  for (let i = 0; i < p.count; i += 3) {
    if (!/Green|Snow/.test(names[ids[i]])) continue;
    A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A);
    faces.push(i);
    sums.push((sum += B.cross(C).length()));
    mid.add(A);
  }
  if (!faces.length) return null;
  mid.divideScalar(faces.length);
  const pos: number[] = [], nrm: number[] = [], col: number[] = [];
  let f = 0;
  for (let k = 0; k < count; k++) {
    while (sums[f] < ((k + 0.5) / count) * sum) f++;
    const i = faces[f], u = cycle(Math.sin(k * 12.9) * 4375.8), v = cycle(Math.sin(k * 78.2) * 4375.8), s = u + v > 1 ? [1 - u, 1 - v] : [u, v], turn = k * 2.4;
    A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A);
    at.copy(A).addScaledVector(B, s[0]).addScaledVector(C, s[1]);
    N.crossVectors(B, C).normalize();
    // A leaf hugs the crown and lifts at its tip.
    B.normalize(); S.crossVectors(N, B);
    T.copy(B).multiplyScalar(Math.cos(turn)).addScaledVector(S, Math.sin(turn)).addScaledVector(N, 0.35 + u * 0.7).normalize();
    S.crossVectors(T, N).normalize();
    const long = size * (0.7 + v * 0.6), light = 0.82 + u * 0.42;
    N.lerp(A.copy(at).sub(mid).normalize(), 0.6).normalize();
    for (const [along, side] of [[0, 0], [0.5, 0.3], [1, 0], [0, 0], [1, 0], [0.5, -0.3]]) {
      A.copy(at).addScaledVector(T, along * long).addScaledVector(S, side * long);
      pos.push(A.x, A.y, A.z); nrm.push(N.x, N.y, N.z); col.push(c.getX(i) * light, c.getY(i) * light, c.getZ(i) * light);
    }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
}

/** Many copies of one shape, of which only those near the player, and not behind the camera, are drawn. */
export interface Field { mesh: THREE.InstancedMesh; spots: { x: number; z: number; matrix: THREE.Matrix4; color: THREE.Color }[]; reach: number; /** Left out of light graphics. */ rich?: boolean }
/** What the camera can see, laid flat on the ground: a wedge from `x`, `z` towards `dx`, `dz`. `edge` is the cosine of half its angle. */
export interface Wedge { x: number; z: number; dx: number; dz: number; edge: number }
/** `view`: only what stands in it is planted. Things that cast shadows ignore it, since a shadow can fall into the picture from behind. */
export function refill({ mesh, spots, reach }: Field, x: number, z: number, far: number, view?: Wedge) {
  let n = 0;
  const r = (reach * far + 3) ** 2;
  const v = mesh.castShadow ? undefined : view;
  for (const s of spots) {
    if ((s.x - x) ** 2 + (s.z - z) ** 2 >= r) continue;
    if (v) {
      const a = s.x - v.x, b = s.z - v.z;
      if (a * v.dx + b * v.dz < Math.hypot(a, b) * v.edge) continue;
    }
    mesh.setMatrixAt(n, s.matrix);
    mesh.setColorAt(n++, s.color);
  }
  mesh.count = n;
  // Send only the part that is in use to the graphics card
  for (const a of [mesh.instanceMatrix, mesh.instanceColor]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
}

export const soft = tile(SMALL, (out) => { for (let i = 0; i < SMALL * SMALL; i++) out.fill(Math.max(0, 1 - Math.hypot((i % SMALL) - 127.5, Math.floor(i / SMALL) - 127.5) / 127) ** 1.6 * 255, i * 4, i * 4 + 3); });
/** Soft dark patches that ground whoever stands above them. */
export function contactShadows(room: number) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1d1a24', alphaMap: soft, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), room);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const o = new THREE.Object3D(), who: [THREE.Object3D, number, number][] = [];
  return { mesh, add(thing: THREE.Object3D, wide: number, long = wide) { who.push([thing, wide, long]); mesh.count = who.length; }, update() {
    who.forEach(([t, wide, long], i) => { o.position.copy(t.position); o.position.y += 0.04; o.rotation.y = t.rotation.y; o.scale.set(wide, 1, long); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
    mesh.instanceMatrix.needsUpdate = true;
  } };
}

/** Sunbeams that lean along the light, or low banks of mist. Both are flat cards that turn to face you. */
export function veils(kind: 'beam' | 'mist', at: Vec3[], color: THREE.ColorRepresentation, strength: number, lean: THREE.Vector3) {
  const beam = kind === 'beam', m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: beam ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { ...air, uColor: { value: new THREE.Color(color) }, uStrength: { value: strength }, uLean: { value: lean } },
    vertexShader: `uniform vec3 uLean; varying vec2 vUv; varying float vNear, vId;
      void main() {
        vUv = uv; vec3 root = instanceMatrix[3].xyz, eye = cameraPosition - root; vId = root.x * .37 + root.z * .21;
        vec3 up = ${beam ? 'uLean' : 'vec3(0., 1., 0.)'}, side = normalize(cross(up, eye));
        vec3 p = root + side * position.x * ${beam ? '(2.2 + fract(vId) * 2.) * (1. + uv.y * .5)' : '(22. + fract(vId) * 14.)'} + up * position.y * ${beam ? '17.' : '(3.2 + fract(vId) * 2.)'};
        vNear = length(cameraPosition - p);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `uniform sampler2D uSurface; uniform vec3 uColor; uniform float uStrength, uTime; varying vec2 vUv; varying float vNear, vId;
      void main() {
        float a = smoothstep(0., .5, vUv.x) * smoothstep(1., .5, vUv.x) * smoothstep(${beam ? '2., 9.' : '6., 22.'}, vNear);
        ${beam ? 'a *= smoothstep(0., .25, vUv.y) * smoothstep(1., .45, vUv.y) * (.6 + .4 * sin(uTime * .35 + vId * 9.)) * (.7 + .3 * sin(vUv.x * 19. + vId * 5.));'
          : 'a *= smoothstep(0., .3, vUv.y) * smoothstep(1., .35, vUv.y) * smoothstep(.25, .8, texture2D(uSurface, vec2(vUv.x * .5 + vId + uTime * .006, vUv.y * .16 + vId)).b + .12);'}
        gl_FragColor = vec4(uColor, a * uStrength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), at.length);
  at.forEach((v, i) => m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...v)));
  m.frustumCulled = false;
  m.renderOrder = 4;
  return m;
}
