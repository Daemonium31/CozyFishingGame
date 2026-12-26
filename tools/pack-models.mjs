// Slims the source models in /models and packs them into src/assets/models.glb.
// Run with: npm run pack   (only needed after changing the lists below)
import { readFileSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, joinPrimitives, mergeDocuments, prune, quantize, resample, simplify, transformPrimitive, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Matrix4 } from 'three';

const N = '_nature_pa', F = '_cute_fish', M = '_medieval_', S = '_survival_', A = '_animals_p';
/** name: [file, share of triangles to keep, animations to keep] */
const PICK = {
  ...Object.fromEntries(['CommonTree_1', 'CommonTree_2', 'BirchTree_1', 'BirchTree_3', 'PineTree_1', 'PineTree_2', 'PineTree_4', 'PineTree_Snow_1', 'PineTree_Snow_2', 'PineTree_Snow_4', 'Willow_1', 'PalmTree_1', 'PalmTree_2', 'PalmTree_3'].map((n) => [n, [n + N, 0.34]])),
  ...Object.fromEntries(['CommonTree_3', 'CommonTree_5', 'Bush_1', 'BushBerries_1', 'Bush_Snow_1', 'Plant_1', 'Plant_3', 'Plant_4', 'Plant_5', 'Flowers', 'Lilypad', 'TreeStump_Moss', 'WoodLog', 'WoodLog_Moss'].map((n) => [n, [n + N, 0.5]])),
  ...Object.fromEntries(['Rock_1', 'Rock_3', 'Rock_5', 'Rock_Moss_1', 'Rock_Moss_4', 'Rock_Snow_1', 'Rock_Snow_4', 'Grass', 'Grass_2'].map((n) => [n, [n + N, 1]])),
  Bamboo: ['Bamboo_4_crops_pac', 0.6], Mushroom: ['Mushroom_4_crops_pac', 0.3],
  Bonfire: ['Bonfire' + M, 0.7], Barrel: ['Barrel' + M, 0.3], Crate: ['Crate' + M, 0.5], Cart: ['Cart' + M, 0.5], Bench: ['Bench_1' + M, 0.8],
  Tent: ['Tent' + S, 0.8], Backpack: ['Backpack' + S, 0.4], Pot: ['Pot' + S, 0.8],
  Boat: ['Boat_ships_pac', 1], SailBoat: ['BoatWSail_ships_pac', 0.7], Dock: ['Dock_Long' + F, 0.4], Rod: ['FishingRod_Lvl2' + F, 0.7],
  Adventurer: ['Adventurer_modular_m', 0.45], Casual: ['Casual_modular_m', 0.6], Casual2: ['Casual2_modular_m', 0.6], Beach: ['Beach_modular_m', 0.6], Farmer: ['Farmer_modular_m', 0.6], Woman: ['Casual_modular_w', 0.6], Hiker: ['Adventurer_modular_w', 0.5],
  Dog: ['ShibaInu' + A, 0.8, ['Idle', 'Idle_2', 'Walk', 'Gallop', 'Eating']], Fox: ['Fox' + A, 0.8, ['Idle', 'Idle_2', 'Walk']],
  Stag: ['Stag' + A, 0.6, ['Idle', 'Walk', 'Eating']], Deer: ['Deer' + A, 0.7, ['Idle', 'Walk', 'Eating']],
  Bull: ['Bull' + A, 0.6, ['Idle', 'Idle_2', 'Walk', 'Eating']],
  Whale: ['Whale_fish_pack', 1, ['Swim']], Dolphin: ['Dolphin_fish_pack', 1, ['Swim']],
  ...Object.fromEntries(['YellowTang', 'Turbot', 'Koi', 'Tetra', 'CoralGrouper', 'BlueGoldfish', 'CardinalFish', 'Tuna', 'Goldfish', 'FlowerHorn', 'ArmoredCatfish', 'ParrotFish', 'RedSnapper', 'ButterflyFish', 'Sunfish', 'Betta', 'Humphead', 'Flatfish'].map((n) => [n, [n + F, 0.6, ['Swimming_Normal']]])),
};

/** People come as separate head, body, legs and feet, with a bone for every finger joint. One mesh and 19 or so bones draw far faster. */
function oneBody(doc, nodes) {
  const [first, ...rest] = nodes, skin = first.getSkin(), joints = skin.listJoints(), inverse = skin.getInverseBindMatrices().getArray();
  // A part may have been fitted from a different spot. Move its points so that every part shares the first one's fitting.
  const at = (m, i) => new Matrix4().fromArray(m, i * 16);
  for (const n of rest) {
    const other = n.getSkin(), m = other.getInverseBindMatrices().getArray(), move = at(inverse, 0).invert().multiply(at(m, 0));
    if (other.listJoints().some((j, i) => j !== joints[i] || at(inverse, i).multiply(move).elements.some((v, k) => Math.abs(v - m[i * 16 + k]) > 0.02))) throw new Error(`${n.getName()} has a skeleton of its own`);
    for (const p of n.getMesh().listPrimitives()) transformPrimitive(p, move.elements);
  }
  const keep = (j) => (/^(Index|Middle|Ring|Pinky|Thumb)/.test(j.getName()) ? keep(j.getParentNode()) : j);
  const kept = [...new Set(joints.map(keep))], to = joints.map((j) => kept.indexOf(keep(j)));
  const prims = nodes.flatMap((n) => n.getMesh().listPrimitives());
  for (const p of prims) p.setAttribute('JOINTS_0', p.getAttribute('JOINTS_0').clone().setArray(new Uint8Array(p.getAttribute('JOINTS_0').getArray()).map((j) => to[j])));
  const body = joinPrimitives(prims), matrices = new Float32Array(kept.flatMap((j) => { const i = joints.indexOf(j) * 16; return [...inverse.slice(i, i + 16)]; }));
  prims.forEach((p) => p.dispose());
  first.getMesh().addPrimitive(body);
  rest.forEach((n) => { n.getMesh().dispose(); n.dispose(); });
  joints.forEach((j) => skin.removeJoint(j));
  kept.forEach((j) => skin.addJoint(j));
  skin.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setBuffer(doc.getRoot().listBuffers()[0]).setArray(matrices));
  joints.filter((j) => !kept.includes(j)).forEach((j) => j.dispose());
}

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const out = new Document();
for (const [name, [file, keep, clips = []]] of Object.entries(PICK)) {
  const doc = await io.readBinary(new Uint8Array(readFileSync(new URL(`../models/${file}.glb`, import.meta.url))));
  const root = doc.getRoot();
  for (const a of root.listAnimations()) {
    const clip = a.getName().split('|').pop();
    if (clips.includes(clip)) a.setName(`${name}|${clip}`);
    else { a.listChannels().forEach((c) => c.dispose()); a.listSamplers().forEach((s) => s.dispose()); a.dispose(); }
  }
  // Each vertex keeps only its material's number. The game paints from the palette, so models can be recoloured.
  const materials = root.listMaterials(), buffer = root.listBuffers()[0];
  const palette = materials.map((m) => [m.getName(), ...m.getBaseColorFactor().slice(0, 3).map((v) => +v.toFixed(4))]);
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const semantic of prim.listSemantics()) if (!/^(POSITION|JOINTS_0|WEIGHTS_0)$/.test(semantic)) prim.setAttribute(semantic, null);
      const id = materials.indexOf(prim.getMaterial());
      prim.setAttribute('_MAT', doc.createAccessor().setType('SCALAR').setBuffer(buffer).setArray(new Uint8Array(prim.getAttribute('POSITION').getCount()).fill(id)));
      prim.setMaterial(null);
    }
    const prims = mesh.listPrimitives();
    if (prims.length > 1) {
      const joined = joinPrimitives(prims);
      prims.forEach((p) => p.dispose());
      mesh.addPrimitive(joined);
    }
  }
  const worn = root.listNodes().filter((n) => n.getSkin() && n.getMesh());
  if (worn.length > 1) oneBody(doc, worn);
  await doc.transform(weld(), ...(keep < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: keep, error: 0.02 })] : []), resample());
  root.listMaterials().forEach((m) => m.dispose());
  root.listScenes()[0].setName(name).setExtras({ palette });
  mergeDocuments(out, doc);
}
await out.transform(prune({ keepAttributes: true, keepExtras: true }), dedup(), quantize({ quantizePosition: 12 }), unpartition());
await io.write(new URL('../src/assets/models.glb', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1').replaceAll('%20', ' '), out);
