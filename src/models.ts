import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { dress } from './art';
import data from './assets/models.glb?inline';

export type Paint = Record<string, string>;
let pack: GLTF;
const scenes = new Map<string, THREE.Group>();

/** The models travel inside the page, so nothing is fetched and the page works from anywhere. */
export async function loadModels() {
  const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  pack = await new GLTFLoader().parseAsync(bytes.buffer, '');
  for (const s of pack.scenes) scenes.set(s.userData.name ?? s.name, s);
}
const source = (name: string) => {
  const s = scenes.get(name);
  if (!s) throw new Error(`No model called ${name}`);
  return s;
};

/** Turns each vertex's material number into a colour, swapping in `paint` where given. */
function colour(geo: THREE.BufferGeometry, scene: THREE.Object3D, paint: Paint) {
  const palette = (scene.userData.palette as [string, number, number, number][]).map(([name, r, g, b]) =>
    // The packs are painted for bright studio light, so unpainted parts are lifted a little.
    paint[name] ? new THREE.Color(paint[name]) : new THREE.Color(r, g, b).multiplyScalar(1.45));
  const ids = geo.getAttribute('_mat'), out = new Float32Array(ids.count * 3);
  for (let i = 0; i < ids.count; i++) palette[Math.round(ids.getX(i))].toArray(out, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  geo.userData = { ids: Uint8Array.from({ length: ids.count }, (_, i) => Math.round(ids.getX(i))), names: scene.userData.palette.map((m: [string]) => m[0]) };
  geo.deleteAttribute('_mat');
}

/** A still model as one flat-shaded geometry, standing on y = 0 and scaled to `tall`. */
export function shape(name: string, tall: number, paint: Paint = {}) {
  const scene = source(name);
  scene.updateMatrixWorld(true);
  let found: THREE.Mesh | undefined;
  scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) found ??= o as THREE.Mesh; });
  const src = found!.geometry, index = src.index!, pos = src.getAttribute('position'), ids = src.getAttribute('_mat');
  const p = new Float32Array(index.count * 3), m = new Uint8Array(index.count), v = new THREE.Vector3();
  for (let i = 0; i < index.count; i++) {
    const k = index.getX(i);
    v.fromBufferAttribute(pos, k).applyMatrix4(found!.matrixWorld).toArray(p, i * 3);
    m[i] = ids.getX(k);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  geo.setAttribute('_mat', new THREE.BufferAttribute(m, 1));
  colour(geo, scene, paint);
  geo.computeBoundingBox();
  const b = geo.boundingBox!, c = b.getCenter(v), k = tall / (b.max.y - b.min.y);
  geo.translate(-c.x, -b.min.y, -c.z).scale(k, k, k);
  geo.computeVertexNormals();
  // Which corners are leaves, for the shader
  const { ids: kinds, names } = geo.userData as { ids: Uint8Array; names: string[] };
  geo.userData.cover = Float32Array.from(kinds, (id) => (/Green|Snow/.test(names[id]) ? 1 : 0));
  return geo;
}

const skin = dress(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { rim: 0.55 });

/** A model with a skeleton. Clips play by name; people have none and are posed by hand. */
export class Rig {
  group = new THREE.Group();
  bones = new Map<string, THREE.Object3D>();
  /** Where the parts painted with `material` are, in the resting pose. */
  points = (material: string) => {
    const out: THREE.Vector3[] = [];
    this.group.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh, ids: Uint8Array | undefined = mesh.geometry?.userData.ids, n = mesh.geometry?.userData.names?.indexOf(material);
      ids?.forEach((id, i) => { if (id === n) out.push(mesh.localToWorld(mesh.getVertexPosition(i, new THREE.Vector3()))); });
    });
    return out;
  };
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private playing = '';

  constructor(name: string, size: number, paint: Paint = {}, measure: 'y' | 'z' = 'y') {
    const scene = source(name), root = clone(scene) as THREE.Group;
    root.traverse((o) => {
      // Three adds suffixes to repeated names, so the original ("UpperArm.L") is the reliable one.
      if (o.userData.name) this.bones.set(o.userData.name.replace('.', ''), o);
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      mesh.geometry = mesh.geometry.clone();
      colour(mesh.geometry, scene, paint);
      mesh.material = skin;
      mesh.castShadow = true;
    });
    root.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(root, true), k = size / (b.max[measure] - b.min[measure]);
    root.scale.multiplyScalar(k);
    root.position.y = -b.min.y * k;
    this.group.add(root);
    this.group.updateMatrixWorld(true);
    // Room for any pose, so a character off to the side is skipped but never blinks out at the edge of the screen.
    root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { m.computeBoundingSphere(); m.boundingSphere!.radius *= 1.7; } });
    this.mixer = new THREE.AnimationMixer(root);
    for (const clip of pack.animations) {
      const [who, what] = clip.name.split('|');
      if (who === name) this.actions.set(what, this.mixer.clipAction(clip));
    }
  }
  play(name: string, speed = 1) {
    const next = this.actions.get(name);
    if (!next) return;
    next.timeScale = speed;
    if (this.playing === name) return;
    const last = this.actions.get(this.playing);
    next.reset().play();
    if (last) next.crossFadeFrom(last, 0.25, false);
    this.playing = name;
  }
  has(name: string) { return this.actions.has(name); }
  update(dt: number) { this.mixer.update(dt); }
}
