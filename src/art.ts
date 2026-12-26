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
const SIZE = 256;
const cycle = (v: number) => ((v % 1) + 1) % 1;
function tile(pixels: (out: Uint8Array) => void) {
  const data = new Uint8Array(SIZE * SIZE * 4).fill(255);
  pixels(data);
  const t = new THREE.DataTexture(data, SIZE, SIZE);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
/** Noise that repeats every `n` cells, so a tile has no seams. */
function tiled(u: number, v: number, n: number, seed: number) {
  const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const h = (a: number, b: number) => cycle(Math.sin((a % n) * 127.1 + (b % n) * 311.7 + seed * 74.7) * 43758.5453);
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return (h(ix, iy) * (1 - sx) + h(ix + 1, iy) * sx) * (1 - sy) + (h(ix, iy + 1) * (1 - sx) + h(ix + 1, iy + 1) * sx) * sy;
}
/** Red: grass strokes. Green: sand, soil and bark grain. Blue: soft clouds. */
const surface = tile((out) => {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#6e6e6e';
  g.fillRect(0, 0, SIZE, SIZE);
  g.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * SIZE, y = Math.random() * SIZE, a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5, l = 7 + Math.random() * 13, k = Math.round(50 + (i / 2600) * 130 + Math.random() * 60);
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
/** Red and green: the slope of small waves. Blue: broken foam. */
export const waves = tile((out) => {
  const all = Array.from({ length: 22 }, (_, i) => { const a = i * 2.4, f = 2 + (i % 11); return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), i * 1.7, 1 / Math.sqrt(f)]; });
  for (let i = 0; i < SIZE * SIZE; i++) {
    const u = (i % SIZE) / SIZE, v = Math.floor(i / SIZE) / SIZE;
    let sx = 0, sy = 0;
    for (const [fx, fy, at, amp] of all) { const k = Math.cos((u * fx + v * fy) * Math.PI * 2 + at) * amp; sx += k * fx; sy += k * fy; }
    out[i * 4] = 128 + Math.max(-1, Math.min(1, sx / 16)) * 127;
    out[i * 4 + 1] = 128 + Math.max(-1, Math.min(1, sy / 16)) * 127;
    out[i * 4 + 2] = 255 * (1 - Math.abs(tiled(u, v, 13, 8) * 0.65 + tiled(u, v, 31, 9) * 0.35 - 0.5) * 2);
  }
});

/** Shared by every material: the breeze, passing cloud shadows and the glow of the sky on edges. */
export const air = { uTime: { value: 0 }, uSurface: { value: surface }, uClouds: { value: 0.2 }, uRim: { value: new THREE.Color() }, uReach: { value: 60 } };

interface Finish {
  /** How far tips drift in the breeze. */ sway?: number;
  /** Strength of the bark, leaf and stone grain. */ grain?: number;
  /** Sky light catching the edges, for characters. */ rim?: number;
  /** Shrinks away at this many times `uReach`, so things can be skipped far off without popping. */ fades?: number;
  /** Painted ground: needs a `cover` attribute, 1 for grass and 0 for bare. */ ground?: boolean;
}
/** Adds texture and moving light to one of Three's own materials. */
export function dress<M extends THREE.Material>(m: M, { sway = 0, grain = 0, rim = 0, fades = 0, ground = false }: Finish) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air);
    s.vertexShader = `uniform float uTime, uReach; varying vec3 vSpot, vOwn; ${ground ? 'attribute float cover; varying float vCover;' : ''}\n` + s.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vOwn = position; ${ground ? 'vCover = cover;' : ''}
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz;
          ${fades ? `transformed *= 1. - smoothstep(uReach * ${(fades * 0.7).toFixed(2)}, uReach * ${(fades * 0.97).toFixed(2)}, distance(root.xz, cameraPosition.xz));` : ''}
          float bend = position.y * ${sway.toFixed(4)}, gust = .6 + .8 * sin(uTime * .5 + root.x * .06 + root.z * .04);
          transformed.x += sin(uTime * 1.3 + root.x * .35 + root.z * .2) * bend * gust;
          transformed.z += cos(uTime * 1.0 + root.z * .3) * bend * .6 * gust;
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 spot = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          spot = instanceMatrix * spot;
        #endif
        vSpot = (modelMatrix * spot).xyz;`);
    s.fragmentShader = `uniform sampler2D uSurface; uniform float uTime, uClouds; uniform vec3 uRim; varying vec3 vSpot, vOwn; ${ground ? 'varying float vCover;' : ''}\n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${ground ? `
        float blades = texture2D(uSurface, vSpot.xz * .29).r * .6 + texture2D(uSurface, vSpot.zx * .113).r * .4;
        float dust = texture2D(uSurface, vSpot.xz * .21).g * .7 + texture2D(uSurface, vSpot.zx * .57).g * .3;
        float broad = texture2D(uSurface, vSpot.xz * .017).b;
        vec3 lush = mix(vec3(.7, .8, .68), vec3(1.24, 1.18, 1.), smoothstep(.22, .74, blades));
        diffuseColor.rgb *= mix(vec3(.8 + dust * .4), lush, vCover) * (.8 + .4 * broad);
        // Damp ground along the waterline
        diffuseColor.rgb *= mix(vec3(1.), vec3(.7, .72, .76), smoothstep(.34, .06, vSpot.y) * step(-.4, vSpot.y));` : ''}
        ${grain ? `diffuseColor.rgb *= 1. + ${grain.toFixed(2)} * (texture2D(uSurface, mat2(.32, .21, -.24, .36) * vOwn.xy + vOwn.z * .23).g + texture2D(uSurface, mat2(.41, -.3, .27, .44) * vOwn.zy + vOwn.x * .19).g - 1.);` : ''}
        diffuseColor.rgb *= 1. - uClouds * smoothstep(.46, .66, texture2D(uSurface, vSpot.xz * .0055 + uTime * vec2(.0035, .0018)).b);`)
      .replace('#include <opaque_fragment>', `${rim ? `outgoingLight += uRim * pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.) * ${rim.toFixed(2)};` : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => [sway, grain, rim, fades, ground].join();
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

/** Many copies of one shape, of which only those near the player are drawn. */
export interface Field { mesh: THREE.InstancedMesh; spots: { x: number; z: number; matrix: THREE.Matrix4; color: THREE.Color }[]; reach: number }
export function refill({ mesh, spots, reach }: Field, x: number, z: number, far: number) {
  let n = 0;
  const r = (reach * far) ** 2;
  for (const s of spots) if ((s.x - x) ** 2 + (s.z - z) ** 2 < r) { mesh.setMatrixAt(n, s.matrix); mesh.setColorAt(n++, s.color); }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

export const soft = tile((out) => { for (let i = 0; i < SIZE * SIZE; i++) out.fill(Math.max(0, 1 - Math.hypot((i % SIZE) - 127.5, Math.floor(i / SIZE) - 127.5) / 127) ** 1.6 * 255, i * 4, i * 4 + 3); });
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
