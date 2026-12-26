import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Cooking, DISHES, FISH, Fishing, KINDS_FOR_BRIDGE, STICKS_FOR_FIRE, type Fish } from './rules';
import { mix, placeById, PLACES, smooth, VAN, type Place, type PlaceId } from './places';
import { findCast, groundAt, heightAt, place, setPlace, walkable } from './terrain';
import { build, cyl, dress, part, soft } from './art';
import { Dog, makePlayer } from './characters';
import { loadModels, Rig, shape } from './models';
import { castsShadow, createWorld } from './world';
import { createSound } from './sound';
import { BASKET_ROOM, load, stickId, store } from './save';

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
// Let the title appear before the heavy work starts.
await new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done)));
await loadModels();
const touch = matchMedia('(pointer: coarse)').matches;
const canvas = $<HTMLCanvasElement>('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.22;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 500);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.6, 1));
composer.addPass(new OutputPass());

const saved = load();
setPlace(placeById(saved.at)!);
let world = createWorld(scene, place);

// ---------- You and Biscuit ----------
const you = makePlayer(), player = you.group, dog = new Dog();
const hand = you.rig.bones.get('HandR')!;
const rod = new THREE.Group(), rodTip = new THREE.Object3D();
rod.add(build([shape('Rod', 2.3, { Wood: '#8a5a3a', DarkWood: '#6b4a34' }).translate(0, -0.35, 0)]), rodTip);
rodTip.position.y = 1.93;
player.add(rod);
scene.add(player, dog.rig.group);
function arrive() {
  player.position.set(-4.5, heightAt(-4.5, 1), 1);
  dog.rig.group.position.set(-3.4, heightAt(-3.4, 2.4), 2.4);
}
arrive();
const heart = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape().moveTo(0, -0.12).bezierCurveTo(-0.3, 0.08, -0.12, 0.26, 0, 0.1).bezierCurveTo(0.12, 0.26, 0.3, 0.08, 0, -0.12)), new THREE.MeshBasicMaterial({ color: '#ff6f86', side: THREE.DoubleSide, transparent: true }));
heart.visible = false;
scene.add(heart);

// ---------- Tackle ----------
const bobber = new THREE.Group();
bobber.add(build([part(new THREE.SphereGeometry(0.11, 10, 8), '#ef4f33'), part(new THREE.CylinderGeometry(0.112, 0.112, 0.035, 10), '#fff4de'), part(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 6), '#fff4de', [0, 0.12, 0])]));
bobber.visible = false;
scene.add(bobber);
const LINE_POINTS = 14;
const lineGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(LINE_POINTS * 3), 3));
const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#fff4de', transparent: true, opacity: 0.8 }));
line.frustumCulled = false;
scene.add(line);
const trophies = new Map(FISH.map((f) => {
  const rig = new Rig(f.model, 0.8, f.paint, 'z');
  rig.play('Swimming_Normal');
  return [f.id, rig] as const;
}));
/** Little portraits for the logbook, taken from the same models. */
const portraits = new Map<string, string>();
{
  const studio = new THREE.WebGLRenderer({ alpha: true, antialias: true }), set = new THREE.Scene(), lens = new THREE.PerspectiveCamera(19, 1.5, 0.1, 9);
  studio.setSize(240, 160);
  const key = new THREE.DirectionalLight('#fff4e0', 2.6);
  key.position.set(3, 4, 3);
  set.add(new THREE.HemisphereLight('#ffffff', '#c9b8a0', 2.2), key);
  for (const [id, rig] of trophies) {
    set.add(rig.group);
    rig.update(0.3);
    const b = new THREE.Box3().setFromObject(rig.group, true), c = b.getCenter(new THREE.Vector3());
    lens.position.set(c.x + 2.35, c.y + 0.45, c.z + 1.15);
    lens.lookAt(c);
    studio.render(set, lens);
    portraits.set(id, studio.domElement.toDataURL());
    set.remove(rig.group);
  }
  studio.dispose();
  studio.forceContextLoss();
}
for (const { group } of trophies.values()) { group.visible = false; scene.add(group); }

// ---------- Pan ----------
const pan = build([
  part(cyl(0.33, 0.28, 0.07, 16), '#3a3d45'), part(cyl(0.29, 0.29, 0.012, 16), '#55524f', [0, 0.034, 0]), part(cyl(0.022, 0.026, 0.95, 6), '#3a3d45', [0, 0.06, 0.78], [1.5, 0, 0]), part(cyl(0.035, 0.035, 0.24, 7), '#8a5a3a', [0, 0.095, 1.2], [1.5, 0, 0]),
  ...[[-0.17, 0.1], [0.19, -0.06], [0.14, 0.14]].map(([x, z], i) => part(new THREE.IcosahedronGeometry(0.035, 0), i ? '#f0d05a' : '#7fae58', [x, 0.055, z])),
]);
pan.visible = false;
const STEAM = 12, steamGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(STEAM * 3), 3));
const steam = new THREE.Points(steamGeo, new THREE.PointsMaterial({ color: '#fff6ea', size: 0.42, map: soft, alphaMap: soft, transparent: true, opacity: 0.3, depthWrite: false }));
steam.frustumCulled = false;
pan.add(steam);
scene.add(pan);
const browning = dress(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), {}), RAW = new THREE.Color('#ffffff'), DONE = new THREE.Color('#c07a3c');

// ---------- State ----------
interface Seat { x: number; z: number; heading: number; yaw: number; pitch: number; dist: number; lift: number; text: string }
const fishing = new Fishing(), cooking = new Cooking();
const basket = new Map(Object.entries(saved.basket)), cooked = new Set(saved.cooked);
const found = new Set(saved.found);
const places = new Set(saved.places), friends = new Set(saved.friends), sticks = new Set(saved.sticks), fires = new Set(saved.fires);
const keys = new Set<string>();
const target = new THREE.Vector3();
const tip = new THREE.Vector3(), prev = new THREE.Vector3(), look = new THREE.Vector3(), eye = new THREE.Vector3();
let heading = -Math.PI / 2, yaw = Math.PI / 2 - 0.35, pitch = 0.3, dist = 6.5;
let playing = false, holding = false, bridgeOpen = false, travelling = false;
const save = () => store({ at: place.id, found: [...found], places: [...places], friends: [...friends], sticks: [...sticks], fires: [...fires], basket: Object.fromEntries(basket), cooked: [...cooked], light: chosen });
const sticksHere = () => place.sticks.filter((_, i) => sticks.has(stickId(place.id, i))).length;
const fishOf = (p: Place) => FISH.filter((f) => p.waters.some((w) => w.kind === f.water));
let seat: Seat | null = null;
/** Light graphics, for phones and older laptops. */
let chosen = saved.light, light = chosen ?? touch;
let glow = !light, ratio = 1;
let step01 = 0, clock = 0, message = '', messageUntil = 0;
let trophy: Rig | null = null, trophyUntil = 0, heartAge = 9;
let sound: ReturnType<typeof createSound> | null = null;

const say = (text: string, seconds = 3.5) => { message = text; messageUntil = clock + seconds; };
const setText = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };

// ---------- Things you can use with E ----------
interface Thing { x: number; z: number; reach: number; label: () => string | null; use: () => void }

function sit(s: Seat) {
  seat = s;
  fishing.cancel();
  if (s.text) say(s.text, 6);
}
const sitByFire = (text: string) => sit({ x: 0, z: 2.4, heading: Math.PI, yaw: 0.75, pitch: 0.2, dist: 5, lift: 0.14, text });
function discover(name: string, text: string) {
  if (!places.has(name)) { places.add(name); save(); sound?.discover(); }
  say(text, 6);
}
function talk({ name, lines, x, z }: Place['locals'][number]) {
  heading = Math.atan2(x - player.position.x, z - player.position.z);
  const n = chats.get(name) ?? 0;
  chats.set(name, n + 1);
  if (!friends.has(name)) { friends.add(name); save(); sound?.discover(); } else sound?.talk();
  world.chat(name);
  say(`${name}: ${lines[n % lines.length]}`, 8);
}
const chats = new Map<string, number>();

function thingsHere(): Thing[] {
  const p = place;
  return [
    ...p.sticks.map(([x, z], i): Thing => ({
      x, z, reach: 1.7,
      label: () => (world.sticks[i].visible ? 'Pick up the stick' : null),
      use: () => {
        world.sticks[i].visible = false;
        sticks.add(stickId(p.id, i));
        save();
        sound?.pick();
        say(sticksHere() === STICKS_FOR_FIRE ? 'That is enough wood. Back to the fire ring.' : 'A good dry stick.');
      },
    })),
    {
      x: 0, z: 0, reach: 3.4,
      label: () => (fires.has(p.id) ? 'Cook something' : sticksHere() < STICKS_FOR_FIRE ? null : 'Light the campfire'),
      use: () => {
        if (fires.has(p.id)) return openKitchen(); fires.add(p.id); save(); world.lightFire(); sound?.discover(); say('The fire catches. The log looks comfortable.', 5); },
    },
    {
      x: 0, z: 2.5, reach: 2.6,
      label: () => (fires.has(p.id) ? 'Sit by the fire' : null),
      use: () => sitByFire('Stay as long as you like.'),
    },
    { x: VAN.x, z: VAN.z, reach: 3.7, label: () => 'Take the van somewhere', use: openMap },
    ...p.locals.map((l): Thing => ({ x: l.x, z: l.z, reach: 2.8, label: () => `Talk to ${l.name}`, use: () => talk(l) })),
    ...p.spots.map((s): Thing => ({
      x: s.x, z: s.z, reach: s.kind === 'bench' ? 2.6 : 4.5, label: () => s.label,
      use: () => {
        if (s.kind === 'bench') {
          const turn = Math.atan2(s.x, s.z);
          sit({ x: s.x, z: s.z, heading: turn + Math.PI, yaw: turn + 0.25, pitch: 0.16, dist: 5, lift: 0.05, text: '' });
        }
        discover(s.name, s.text);
      },
    })),
  ];
}
let things: Thing[] = [];
const biscuitNear = () => Math.hypot(dog.rig.group.position.x - player.position.x, dog.rig.group.position.z - player.position.z) < 2.4;
function pet() {
  if (!friends.has('Biscuit')) { friends.add('Biscuit'); save(); }
  sound?.bark();
  heartAge = 0;
  say('Biscuit leans against your leg.');
}
function nearest() {
  let best: Thing | null = null, bestD = Infinity;
  for (const t of things) {
    const d = Math.hypot(t.x - player.position.x, t.z - player.position.z);
    if (d < t.reach && d < bestD && t.label()) { best = t; bestD = d; }
  }
  return best;
}

// ---------- Fishing ----------
function press() {
  holding = true;
  if (fishing.phase === 'bite') { fishing.hook(); hideCard(); }
  if (cooking.fish) serve();
}
function castLine() {
  if (fishing.phase !== 'idle' || seat || studio) return;
  const spot = findCast(player.position.x, player.position.z, heading);
  if (!spot) return say('Walk to the edge of the water to cast.');
  hideCard();
  target.set(spot.x, 0, spot.z);
  heading = Math.atan2(spot.x - player.position.x, spot.z - player.position.z);
  fishing.cast(spot.water, found);
  sound?.cast();
}
function onCaught(fish: Fish) {
  const isNew = !found.has(fish.id);
  found.add(fish.id);
  basket.set(fish.id, Math.min(BASKET_ROOM, (basket.get(fish.id) ?? 0) + 1));
  save();
  sound?.caught();
  trophy = trophies.get(fish.id)!;
  trophy.group.visible = true;
  trophyUntil = clock + 4;
  showCard(fish, fish.name, isNew ? 'New in your logbook' : '', fish.note);
  if (place.bridge && !bridgeOpen && found.size >= KINDS_FOR_BRIDGE) {
    bridgeOpen = true;
    world.mendBridge();
    say('You hear a little hammering. The old bridge has been mended.', 8);
  }
}
function showCard(fish: Fish, title: string, news: string, note: string) {
  $('card').innerHTML = `<img src="${portraits.get(fish.id)}" alt=""><strong>${title}</strong>${news ? `<em>${news}</em>` : ''}<p>${note}</p>`;
  $('card').hidden = false;
}
function hideCard() {
  $('card').hidden = true;
  if (trophy) trophy.group.visible = false;
  trophy = null;
}

// ---------- Cooking ----------
function openKitchen() {
  const kitchen = $<HTMLDialogElement>('kitchen');
  if (kitchen.open) return kitchen.close();
  release();
  const have = FISH.filter((f) => basket.get(f.id));
  $('dishes').innerHTML = have.length
    ? have.map((f) => `<button type="button" data-dish="${f.id}"><img src="${portraits.get(f.id)}" alt=""><span><strong>${cooked.has(f.id) ? DISHES[f.id].name : 'Something new'}</strong><small>Uses 1 ${f.name}. You have ${basket.get(f.id)}.</small></span></button>`).join('')
    : '<p>The basket is empty. Catch a fish and bring it back to the fire.</p>';
  kitchen.showModal();
}
/** Dresses a fish for the pan, or puts its own colours back. */
const inPan = (rig: Rig, on: boolean) => rig.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.userData.own ??= m.material; m.material = on ? browning : m.userData.own; } });
function cook(id: string) {
  const fish = FISH.find((f) => f.id === id);
  if (!fish || !basket.get(id)) return;
  hideCard();
  sitByFire('');
  cooking.start(fish);
  const y = heightAt(0, 0) + 0.72, { group } = trophies.get(id)!;
  pan.position.set(0.05, y, 0.78);
  pan.visible = group.visible = true;
  inPan(trophies.get(id)!, true);
  // On its side, a little flattened, in the middle of the pan
  group.position.set(0.17, y + 0.09, 0.68);
  group.rotation.set(0, 0.6, Math.PI / 2);
  group.scale.set(0.36, 0.56, 0.56);
}
/** Takes the pan away. The fish only leaves the basket once the dish is served. */
function clearPan() {
  if (!cooking.fish) return;
  const rig = trophies.get(cooking.fish.id)!;
  cooking.stop();
  pan.visible = rig.group.visible = false;
  inPan(rig, false);
  rig.group.rotation.set(0, 0, 0);
  rig.group.scale.setScalar(1);
}
function serve() {
  const fish = cooking.fish!, how = cooking.doneness, isNew = !cooked.has(fish.id), left = basket.get(fish.id)! - 1;
  clearPan();
  if (left) basket.set(fish.id, left); else basket.delete(fish.id);
  cooked.add(fish.id);
  save();
  sound?.caught();
  const { name, note } = DISHES[fish.id];
  showCard(fish, name, isNew ? 'New dish' : '', `${{ soft: 'Soft and gentle, straight off the pan.', golden: 'Perfectly golden.', toasty: 'A bit toasty. Extra flavour.' }[how]} ${note}`);
  cardUntil = clock + 6;
  heartAge = 0;
  say('Biscuit gets the crispy bit.', 5);
}
let cardUntil = 0;

// ---------- Photo mode ----------
interface Filter { name: string; layers: [string, GlobalCompositeOperation & string, number][] }
// Blend names mean the same thing to CSS and to a canvas, so the picture matches the preview.
const FILTERS: Filter[] = [
  { name: 'Plain', layers: [] },
  { name: 'Golden', layers: [['#ff9d3c', 'soft-light', 0.55], ['#ffd9a0', 'multiply', 0.22]] },
  { name: 'Dusk', layers: [['#6a4bd0', 'soft-light', 0.5], ['#ff9fb0', 'multiply', 0.2]] },
  { name: 'Faded', layers: [['#808080', 'saturation', 0.45], ['#e9d3b4', 'lighten', 0.3]] },
  { name: 'Old film', layers: [['#808080', 'saturation', 1], ['#e8c79a', 'multiply', 0.45]] },
];
const POSES = ['Relaxed', 'Wave', 'Cheer', 'Sit', 'Out of the picture'] as const;
let studio: { filter: number; pose: number } | null = null;
function toggleStudio() {
  if (studio) {
    studio = null;
    player.visible = true;
  } else {
    if (cooking.fish) clearPan();
    if (fishing.phase !== 'idle') fishing.cancel();
    hideCard();
    release();
    studio = { filter: 0, pose: 0 };
  }
  $('hud').classList.toggle('photo', !!studio);
  $('studio').hidden = !studio;
  showStudio();
}
function showStudio() {
  const { filter, pose } = studio ?? { filter: 0, pose: 0 };
  setText($('photo-pose'), `Pose: ${POSES[pose]}`);
  setText($('photo-filter'), `Colour: ${FILTERS[filter].name}`);
  $('tint').innerHTML = FILTERS[filter].layers.map(([color, blend, alpha]) => `<i style="background:${color};mix-blend-mode:${blend};opacity:${alpha}"></i>`).join('');
  player.visible = pose !== 4;
}
let shot: File | null = null;
/** On claude.ai a page cannot start downloads itself, but may ask the site to save a file. Elsewhere the plain link does the job. */
type Saver = { save(file: { filename: string; data: Blob }): Promise<unknown> };
const host = (window as { claude?: { use(name: string): Promise<Saver | null> } }).claude;
let saver: Saver | null = null;
$('shot-save').hidden = !!host;
$('shot-tip').hidden = !host;
host?.use('downloads').then((found) => { saver = found; $('shot-save').hidden = !found; $('shot-tip').hidden = !!found; }).catch(() => { /* the tip to right-click stays */ });
$('shot-save').addEventListener('click', (e) => {
  if (!host) return;
  e.preventDefault();
  if (saver && shot) saver.save({ filename: shot.name, data: shot }).catch(() => { $('shot-tip').hidden = false; });
});
function takePhoto() {
  if (!studio) return;
  draw();
  const k = Math.min(1, 1600 / Math.max(canvas.width, canvas.height)), w = Math.round(canvas.width * k), h = Math.round(canvas.height * k), edge = Math.round(Math.min(w, h) * 0.045);
  const out = document.createElement('canvas'), g = out.getContext('2d')!;
  out.width = w + edge * 2;
  out.height = h + edge * 5;
  g.drawImage(canvas, edge, edge, w, h);
  for (const [color, blend, alpha] of FILTERS[studio.filter].layers) {
    g.globalCompositeOperation = blend;
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.fillRect(edge, edge, w, h);
  }
  // The paper goes on last, behind the picture, so no filter tints it.
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'destination-over';
  g.fillStyle = '#fbf3e2';
  g.fillRect(0, 0, out.width, out.height);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#4a372b';
  g.font = `${Math.round(edge * 1.5)}px "Iowan Old Style", Palatino, Georgia, serif`;
  g.textBaseline = 'middle';
  g.fillText(place.id === 'home' ? place.name : `${place.name}, ${place.country}`, edge * 1.4, h + edge * 3);
  sound?.shutter();
  out.toBlob((blob) => {
    if (!blob) return say('The camera jammed. Try once more.');
    const old = $<HTMLImageElement>('shot-img').src;
    if (old.startsWith('blob:')) URL.revokeObjectURL(old);
    shot = new File([blob], `${place.id}-${Date.now()}.png`, { type: 'image/png' });
    const url = URL.createObjectURL(blob), link = $<HTMLAnchorElement>('shot-save');
    $<HTMLImageElement>('shot-img').src = link.href = url;
    link.download = shot.name;
    $('shot-share').hidden = !!host || !navigator.canShare?.({ files: [shot] });
    $<HTMLDialogElement>('shot').showModal();
  }, 'image/png');
}

// ---------- Logbook ----------
function toggleBook() {
  const book = $<HTMLDialogElement>('book');
  if (book.open) return book.close();
  release();
  const line = (all: string[], have: Set<string>, unknown: string) => all.map((n) => (have.has(n) ? `<li>${n}</li>` : `<li class="unknown">${unknown}</li>`)).join('');
  $('pages').innerHTML = PLACES.map((p) => `<section><h3>${p.name} <small>${p.country}</small></h3><div class="fish">${fishOf(p).map((f) => (found.has(f.id)
    ? `<div><img src="${portraits.get(f.id)}" alt=""><strong>${f.name}</strong><small>${f.note}</small>${cooked.has(f.id) ? `<small class="dish">Cooked: ${DISHES[f.id].name}</small>` : ''}</div>`
    : `<div class="unknown"><img src="${portraits.get(f.id)}" alt=""><strong>Not met yet</strong><small>Lives in the ${f.water}.</small></div>`)).join('')}</div>
    <div class="lists"><div><h4>Found</h4><ul>${line(p.spots.map((s) => s.name), places, 'Somewhere to find')}</ul></div><div><h4>Friends</h4><ul>${line([...p.locals.map((l) => l.name), ...(p.id === 'home' ? ['Biscuit'] : [])], friends, 'Someone to meet')}</ul></div></div></section>`).join('');
  book.showModal();
  // Focus lands on Close at the very end, which would open the book on its last page.
  book.scrollTop = 0;
}

// ---------- Travel ----------
function openMap() {
  const map = $<HTMLDialogElement>('map');
  if (map.open) return map.close();
  if (travelling) return;
  release();
  $('trips').innerHTML = PLACES.map((p) => {
    const here = p.id === place.id, fish = fishOf(p), n = fish.filter((f) => found.has(f.id)).length;
    return `<button type="button" data-place="${p.id}" ${here ? 'disabled' : ''} style="background:linear-gradient(${p.sky.zenith},${p.sky.haze} 58%,${p.water.shallow} 58%,${p.water.deep})"><span><strong>${p.name}</strong><small>${here ? 'You are here' : p.country}</small>${p.blurb}<small>${n} of ${fish.length} fish met</small></span></button>`;
  }).join('');
  map.showModal();
}
/** Dresses the scene for the current place: fire, bridge and sticks as you left them. */
function settle() {
  bridgeOpen = !!place.bridge && (!place.bridge.locked || found.size >= KINDS_FOR_BRIDGE);
  if (bridgeOpen) world.mendBridge();
  if (fires.has(place.id)) world.lightFire();
  place.sticks.forEach((_, i) => { if (sticks.has(stickId(place.id, i))) world.sticks[i].visible = false; });
  things = thingsHere();
  world.ground(player, 0.95);
  world.ground(dog.rig.group, 0.55, 1.1);
  world.setLight(light);
}
settle();
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
async function travel(to: PlaceId) {
  if (travelling || to === place.id) return;
  travelling = true;
  seat = null;
  clearPan();
  fishing.cancel();
  hideCard();
  const next = placeById(to)!, veil = $('veil');
  veil.textContent = `Driving to ${next.name}...`;
  veil.classList.add('on');
  sound?.engine();
  await pause(750);
  try {
    world.dispose();
    setPlace(next);
    world = createWorld(scene, next);
    settle();
    arrive();
    heading = -Math.PI / 2;
    yaw = Math.PI / 2 - 0.35;
    pitch = 0.25;
    aim.copy(player.position);
    camera.position.copy(player.position).add(new THREE.Vector3(5, 3, 1));
    save();
    step(0.02);
    draw();
    await pause(350);
    slowTime = slowFrames = slowRuns = 0;
    say(`${next.id === 'home' ? 'Home again' : `${next.name}, ${next.country}`}. ${next.blurb}`, 6);
  } finally {
    travelling = false;
    veil.classList.remove('on');
  }
}

function goal() {
  const p = place, mine = fishOf(p), met = mine.filter((f) => found.has(f.id)).length, wood = sticksHere();
  const stranger = p.locals.find((l) => !friends.has(l.name)), bench = p.spots[0];
  if (!met) return p.fishHint;
  if (!fires.has(p.id)) return wood < STICKS_FOR_FIRE ? `Gather dry sticks near camp for a fire. ${wood} of ${STICKS_FOR_FIRE}.` : 'You have enough wood to light the campfire.';
  if (p.bridge && !bridgeOpen) return `The bridge east is broken. Meet ${KINDS_FOR_BRIDGE} kinds of fish and help may come. ${found.size} so far.`;
  if (!cooked.size) return basket.size ? 'You have a fish and a fire. Cook something at camp.' : 'The fire is ready for cooking. Bring it a fish.';
  if (stranger) return `${stranger.name} is around camp somewhere. Go and say hello.`;
  if (!places.has(bench.name)) return p.id === 'home' ? 'The bridge is mended. Follow the path east, up the hill.' : 'Follow the path up the hill. There is a bench with a view.';
  if (PLACES.every((q) => q.id === 'home' || !fishOf(q).some((f) => found.has(f.id)))) return 'The camper van can take you abroad. Pick a place when you feel like it.';
  if (p.spots.some((s) => !places.has(s.name))) return 'There is something quiet hidden here. Wander a little.';
  if (met < mine.length) return `${mine.length - met} kinds of fish left to meet here. No hurry.`;
  if (found.size < FISH.length) return 'You know everyone here. The van is ready when you are.';
  return 'You have met everyone, everywhere. The fire is still warm.';
}

// ---------- Input ----------
let drag: { id: number; x: number; y: number; moved: boolean } | null = null;
const stick = { x: 0, y: 0 };
function moveStick(x: number, y: number) {
  const d = Math.max(1, Math.hypot(x, y));
  stick.x = x / d;
  stick.y = y / d;
  $('knob').style.transform = `translate(${stick.x * 36}px, ${stick.y * -36}px)`;
}
function release() { keys.clear(); holding = false; drag = null; moveStick(0, 0); }
const busy = () => $<HTMLDialogElement>('book').open || $<HTMLDialogElement>('map').open || $<HTMLDialogElement>('kitchen').open || $<HTMLDialogElement>('shot').open || travelling;
/** What E does, and what tapping the prompt does. */
function act() {
  if (busy() || studio) return;
  if (cooking.fish) serve();
  else if (seat) seat = null;
  else if (fishing.phase === 'bite') { fishing.hook(); hideCard(); }
  else if (fishing.phase === 'idle') {
    const near = nearest();
    if (near) near.use();
    else if (biscuitNear()) pet();
  }
}
$('prompt').addEventListener('click', () => { if (promptCasts) castLine(); else act(); canvas.focus(); });
let promptCasts = false;
const pad = $('stick');
const steer = (e: PointerEvent) => { const b = pad.getBoundingClientRect(); moveStick((e.clientX - b.left - b.width / 2) / 40, -(e.clientY - b.top - b.height / 2) / 40); };
pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); steer(e); });
pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) steer(e); });
for (const end of ['pointerup', 'pointercancel'] as const) pad.addEventListener(end, () => moveStick(0, 0));
const MOVE: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
canvas.addEventListener('pointerdown', (e) => {
  if (!playing || drag || travelling) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: fishing.phase !== 'idle' };
  if (e.button === 0) press();
});
canvas.addEventListener('pointermove', (e) => {
  if (drag?.id !== e.pointerId || fishing.phase === 'reeling') return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: true };
  yaw -= dx * 0.005;
  pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, 0.02, 1.1);
});
canvas.addEventListener('pointerup', (e) => {
  if (drag?.id !== e.pointerId) return;
  if (!drag.moved && e.button === 0) castLine();
  drag = null;
  holding = false;
});
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { dist = THREE.MathUtils.clamp(dist + e.deltaY * 0.005, 3.5, 11); }, { passive: true });
addEventListener('keydown', (e) => {
  if (!playing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (travelling) return;
  const open = document.querySelector('dialog[open]')?.id, only = (id: string) => !e.repeat && (!open || open === id);
  if (e.code === 'KeyP' && only('')) return toggleStudio();
  if (studio && !open) {
    if (e.code === 'Escape') return toggleStudio();
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); return void (e.repeat || takePhoto()); }
  }
  if (e.code === 'KeyL' && !studio && only('book')) return toggleBook();
  if (e.code === 'KeyT' && !studio && only('map')) return openMap();
  if (e.code === 'KeyM' && !e.repeat) return toggleMute();
  // Leave Space and arrows alone while a button or the logbook has focus.
  if (busy() || e.target instanceof HTMLButtonElement) return;
  if (e.code in MOVE) { keys.add(e.code); e.preventDefault(); }
  if (e.code === 'Space') {
    e.preventDefault();
    if (e.repeat) return;
    const idle = fishing.phase === 'idle';
    press();
    if (idle) castLine();
  }
  if (e.code === 'KeyE' && !e.repeat) act();
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Space') holding = false;
});
addEventListener('blur', release);
document.addEventListener('visibilitychange', () => sound?.pause(document.hidden));

function toggleMute() {
  const muted = sound?.toggleMute() ?? false;
  $('mute').setAttribute('aria-pressed', String(muted));
  $('mute').firstChild!.textContent = muted ? 'Sound off ' : 'Sound on ';
}
$('mute').addEventListener('click', () => { toggleMute(); canvas.focus(); });
$('open-book').addEventListener('click', toggleBook);
$('open-map').addEventListener('click', openMap);
$('open-photo').addEventListener('click', () => { toggleStudio(); canvas.focus(); });
$('photo-done').addEventListener('click', () => { toggleStudio(); canvas.focus(); });
$('photo-take').addEventListener('click', takePhoto);
$('photo-pose').addEventListener('click', () => { if (studio) { studio.pose = (studio.pose + 1) % POSES.length; showStudio(); } });
$('photo-filter').addEventListener('click', () => { if (studio) { studio.filter = (studio.filter + 1) % FILTERS.length; showStudio(); } });
$<HTMLInputElement>('photo-zoom').addEventListener('input', (e) => { dist = 12.5 - Number((e.target as HTMLInputElement).value); });
$('shot-share').addEventListener('click', () => { if (shot) navigator.share({ files: [shot] }).catch(() => { /* the player closed the share sheet */ }); });
$('dishes').addEventListener('click', (e) => {
  const id = (e.target as Element).closest<HTMLElement>('[data-dish]')?.dataset.dish;
  if (!id) return;
  $<HTMLDialogElement>('kitchen').close();
  cook(id);
});
$('detail').addEventListener('click', () => { chosen = !light; setDetail(chosen); save(); canvas.focus(); });
for (const id of ['book', 'map', 'kitchen', 'shot']) $(id).addEventListener('close', () => canvas.focus());
$('trips').addEventListener('click', (e) => {
  const to = (e.target as Element).closest<HTMLElement>('[data-place]')?.dataset.place;
  if (!to) return;
  $<HTMLDialogElement>('map').close();
  void travel(to as PlaceId);
});
$('start').addEventListener('click', () => {
  if (playing) return;
  playing = true;
  sound = createSound();
  $('title').classList.add('gone');
  $('hud').hidden = false;
  canvas.focus();
});

// ---------- Update ----------
const WALK_SPEED = 3.4;

function walk(dt: number) {
  let ix = stick.x, iz = stick.y;
  for (const k of keys) { ix += MOVE[k][0]; iz += MOVE[k][1]; }
  const moving = Math.hypot(ix, iz) > 0.15 && fishing.phase !== 'reeling';
  if (moving) {
    if (seat) seat = null;
    if (cooking.fish) clearPan();
    if (fishing.phase !== 'idle') fishing.cancel();
    const a = Math.atan2(ix, iz), len = WALK_SPEED * dt;
    const dir = yaw + Math.PI - a;
    const dx = Math.sin(dir) * len, dz = Math.cos(dir) * len;
    const p = player.position;
    // Try each axis on its own, so you slide along the shore instead of sticking.
    if (walkable(p.x + dx, p.z, bridgeOpen)) p.x += dx;
    if (walkable(p.x, p.z + dz, bridgeOpen)) p.z += dz;
    for (const t of world.trunks) {
      const ox = p.x - t.x, oz = p.z - t.z, d = Math.hypot(ox, oz), min = t.r + 0.25;
      if (d >= min || d === 0) continue;
      const nx = t.x + (ox / d) * min, nz = t.z + (oz / d) * min;
      if (walkable(nx, nz, bridgeOpen)) { p.x = nx; p.z = nz; }
    }
    heading = dir;
    // Drift the camera round while turning, so the game plays fine without a mouse.
    if (!drag) yaw -= THREE.MathUtils.clamp(ix, -1, 1) * 0.9 * dt;
    if ((step01 += dt * 2.4) > 1) { step01 = 0; sound?.step(); }
  }
  return moving;
}

const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

function pose(dt: number, moving: boolean) {
  const p = player.position;
  if (seat) { p.x = mix(p.x, seat.x, damp(6, dt)); p.z = mix(p.z, seat.z, damp(6, dt)); heading = seat.heading; }
  const floor = groundAt(p.x, p.z, bridgeOpen) + (seat ? seat.lift : 0);
  p.y = mix(p.y, floor, damp(14, dt));
  player.rotation.y = turn(player.rotation.y, heading, damp(10, dt));
  const casting = fishing.phase === 'casting' ? Math.sin(fishing.castProgress * Math.PI) * 1.3 : 0, out = fishing.phase !== 'idle';
  const act = studio && !moving ? POSES[studio.pose] : '';
  if (act) heading = yaw;
  if (act && act !== 'Relaxed') you.update(dt, {
    walk: 0, look: -0.05, sit: act === 'Sit' || !!seat, right: 0.45,
    ...{ left: 0 }, ...(act === 'Wave' ? { left: 2.5 + Math.sin(clock * 9) * 0.25, bendLeft: 0.35 } : act === 'Cheer' ? { left: 2.75, right: 2.75, bendLeft: 0.2, bendRight: 0.2 } : {}),
  });
  else if (cooking.fish) you.update(dt, { walk: 0, sit: true, look: 0.15, right: 0.75 + Math.sin(clock * 5) * 0.03, left: 0.4, bendRight: 0.5, inward: 0.15 });
  else you.update(dt, {
    walk: moving ? 1 : 0, sit: !!seat, look: trophy ? -0.35 : 0,
    right: (out ? 1.05 : seat ? 0.5 : 0.45) + casting,
    left: trophy ? 2.75 : seat ? 0.5 : out ? 0.95 : 0,
  });
  rod.visible = !seat && !studio;
  hand.getWorldPosition(rod.position);
  player.worldToLocal(rod.position);
  rod.rotation.x = mix(rod.rotation.x, out ? 0.75 - fishing.tension * (fishing.phase === 'reeling' ? 0.5 : 0) - casting : 0.35, damp(12, dt));
}

function tackle() {
  bobber.visible = line.visible = fishing.phase !== 'idle';
  if (cooking.fish) {
    browning.color.lerpColors(RAW, DONE, cooking.heat);
    pan.rotation.z = Math.sin(clock * 5) * 0.02;
    for (let i = 0; i < STEAM; i++) {
      const k = (clock * 0.35 + i / STEAM) % 1;
      steamGeo.attributes.position.setXYZ(i, Math.sin(i * 5 + clock) * 0.12 * (1 + k), 0.1 + k * 0.9, Math.cos(i * 3 + clock * 0.8) * 0.12 * (1 + k));
    }
    steamGeo.attributes.position.needsUpdate = true;
    if (Math.floor(clock * 2.2) !== Math.floor((clock - lastDt) * 2.2)) sound?.sizzle();
  }
  if (!bobber.visible) return;
  player.updateMatrixWorld(true);
  rodTip.getWorldPosition(tip);
  let sag = 0.5;
  if (fishing.phase === 'casting') {
    const k = fishing.castProgress;
    bobber.position.lerpVectors(tip, target, k);
    bobber.position.y += Math.sin(k * Math.PI) * 1.6;
  } else if (fishing.phase === 'reeling') {
    const p = fishing.progress * 0.62, side = Math.sin(clock * 2.1) * 0.7 * (1 - fishing.progress);
    const ax = player.position.x - target.x, az = player.position.z - target.z, d = Math.hypot(ax, az) || 1;
    prev.copy(bobber.position);
    bobber.position.set(target.x + ax * p - (az / d) * side, -0.04 + Math.sin(clock * 14) * 0.03, target.z + az * p + (ax / d) * side);
    if (Math.floor(clock * 2.5) !== Math.floor((clock - lastDt) * 2.5)) world.ripple(bobber.position.x, bobber.position.z);
    sag = 0.35 * (1 - fishing.tension);
  } else {
    const dip = fishing.phase === 'bite' ? -0.16 + Math.sin(clock * 22) * 0.07 : Math.sin(clock * 2) * 0.03;
    bobber.position.set(target.x, dip, target.z);
  }
  const pos = lineGeo.attributes.position;
  for (let i = 0; i < LINE_POINTS; i++) {
    const k = i / (LINE_POINTS - 1);
    pos.setXYZ(i, mix(tip.x, bobber.position.x, k), mix(tip.y, bobber.position.y + 0.2, k) - Math.sin(k * Math.PI) * sag, mix(tip.z, bobber.position.z, k));
  }
  pos.needsUpdate = true;
}

function frameCamera(dt: number) {
  if (seat && !drag) { yaw = turn(yaw, seat.yaw, damp(1.6, dt)); pitch = mix(pitch, seat.pitch, damp(1.6, dt)); }
  if (fishing.phase !== 'idle' && !drag) {
    // Look over the shoulder, so the bobber is never hidden behind the player.
    yaw = turn(yaw, heading + Math.PI + 0.55, damp(2.2, dt));
    pitch = mix(pitch, 0.36, damp(2.2, dt));
  }
  let d = seat ? seat.dist : dist;
  look.copy(player.position).setY(player.position.y + 1.35);
  if (fishing.phase !== 'idle') look.lerp(prev.set(target.x, 0.6, target.z), 0.3);
  const back = () => eye.set(look.x + Math.sin(yaw) * Math.cos(pitch) * d, look.y + Math.sin(pitch) * d, look.z + Math.cos(yaw) * Math.cos(pitch) * d);
  back();
  // Step closer rather than sit inside a tree or the van.
  while (d > 2.5 && world.trunks.some((t) => t.r > 0.4 && Math.hypot(t.x - eye.x, t.z - eye.z) < t.r + 1.2)) { d -= 0.5; back(); }
  eye.y = Math.max(eye.y, heightAt(eye.x, eye.z) + 0.6, 0.5);
  camera.position.lerp(eye, damp(9, dt));
  aim.lerp(look, damp(11, dt));
  camera.lookAt(aim);
}
const aim = new THREE.Vector3();

function hud() {
  setText($('goal'), goal());
  setText($('count'), `${found.size}/${FISH.length}`);
  const reeling = fishing.phase === 'reeling';
  $('reel').hidden = !reeling;
  if (reeling) {
    const tight = fishing.tension > 0.72;
    $<SVGElement>('reel-fish').style.left = `${fishing.progress * 88}%`;
    $('tension').style.width = `${fishing.tension * 100}%`;
    $('tension').classList.toggle('tight', tight);
    setText($('reel-tip'), tight ? 'Let go for a moment' : 'Hold to reel');
  }
  $('pan').hidden = !cooking.fish;
  if (cooking.fish) {
    $('pan-mark').style.left = `${cooking.heat * 100}%`;
    setText($('pan-tip'), { soft: 'Sizzling gently...', golden: 'Golden! Take it off when you like.', toasty: 'Getting toasty.' }[cooking.doneness]);
  }
  let text = clock < messageUntil ? message : '';
  const tell = (keyText: string, tapText: string) => (touch ? tapText : keyText);
  promptCasts = false;
  if (fishing.phase === 'bite') text = tell('A bite! Click or press Space', 'A bite! Tap!');
  else if (reeling || studio) text = '';
  else if (cooking.fish) text = tell('Space  Take it off the fire', 'Take it off the fire');
  else if (!text && fishing.phase === 'waiting') text = 'Watch the bobber...';
  else if (!text && fishing.phase === 'idle') {
    const near = seat ? null : nearest();
    const p = player.position;
    if (seat) text = tell('E  Stand up', 'Stand up');
    else if (near) text = tell(`E  ${near.label()}`, near.label()!);
    else if (findCast(p.x, p.z, heading)) { text = tell('Click or press Space to cast', 'Tap to cast'); promptCasts = true; }
    else if (biscuitNear() && !friends.has('Biscuit')) text = tell('E  Pet Biscuit', 'Pet Biscuit');
  }
  setText($('prompt'), text);
}

let lastDt = 0;
function step(dt: number) {
  clock += lastDt = dt;
  const paused = !playing || busy();
  const moving = !paused && walk(dt);
  if (!paused) {
    const event = fishing.update(dt, holding);
    if (event === 'splash') { sound?.splash(); world.ripple(target.x, target.z); }
    if (event === 'bite') { sound?.bite(); world.ripple(target.x, target.z); }
    if (event === 'missed') say('It nibbled and swam off. Cast again whenever you like.');
    if (event === 'slipped') { sound?.slip(); say('It slipped away. Let go when the line turns red, and try again.', 5); }
    if (event === 'caught') onCaught(fishing.fish);
  }
  if (!paused && cooking.update(dt)) serve();
  if (cardUntil && clock > cardUntil && !trophy) { cardUntil = 0; hideCard(); }
  pose(dt, moving);
  tackle();
  if (trophy) {
    trophy.group.position.set(player.position.x, player.position.y + 2.1 + Math.sin(clock * 2) * 0.04, player.position.z);
    trophy.group.rotation.y = clock * 1.2;
    trophy.update(dt);
    if (clock > trophyUntil) hideCard();
  }
  dog.update(dt, player.position, heading, (x, z) => groundAt(x, z, bridgeOpen), (x, z) => walkable(x, z, bridgeOpen));
  heartAge += dt;
  heart.visible = heartAge < 1.6;
  if (heart.visible) {
    heart.position.copy(dog.rig.group.position).setY(dog.rig.group.position.y + 1.05 + heartAge * 0.5);
    heart.quaternion.copy(camera.quaternion);
    heart.material.opacity = Math.min(1, (1.6 - heartAge) * 2);
  }
  world.update(dt, player.position);
  if (playing) {
    frameCamera(dt);
    hud();
    const p = player.position;
    const near = Math.max(...place.waters.map((w) => 1 - smooth(0, 16, w.near(p.x, p.z))));
    const brook = place.waters.find((w) => w.kind === 'stream');
    sound?.update(dt, clock, near, brook ? 1 - smooth(0, 23, brook.near(p.x, p.z)) : 0, fires.has(place.id) ? 1 - smooth(2, 18, Math.hypot(p.x, p.z)) : 0, place.sound);
  } else {
    // Title view: camp in the foreground, drifting slowly.
    const a = 1.15 + Math.sin(clock * 0.07) * 0.12;
    camera.position.set(Math.sin(a) * 12, 4.6, Math.cos(a) * 12);
    aim.set(-3, 2.2, 3);
    camera.lookAt(aim);
  }
}

// ---------- Loop ----------
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 68 : 55;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setPixelRatio(ratio);
  composer.setSize(innerWidth, innerHeight);
}
function draw() { if (glow) composer.render(); else renderer.render(scene, camera); }
addEventListener('resize', resize);
/** Full: glow, sharp picture, long grass. Light: none of the glow, fewer pixels, short grass range. */
function setDetail(on: boolean) {
  light = on;
  glow = !on;
  ratio = Math.min(devicePixelRatio, on ? 1.25 : 1.5);
  world.setLight(on);
  castsShadow(player, !on);
  castsShadow(dog.rig.group, !on);
  setText($('detail'), on ? 'Graphics: light' : 'Graphics: full');
  resize();
}
setDetail(light);
let slowTime = 0, slowFrames = 0, slowRuns = 0;
const timer = new THREE.Timer();
timer.connect(document);
renderer.setAnimationLoop(() => {
  timer.update();
  const raw = Math.max(timer.getDelta(), 0);
  step(Math.min(raw, 0.1));
  draw();
  // Slow machine: switch to light graphics first, then lower the resolution a notch at a time, never below 0.6.
  slowTime += raw;
  if (++slowFrames === 90) {
    // Two slow stretches in a row, because the first seconds in a new place are always busy.
    slowRuns = slowTime / 90 > 1 / 24 && slowTime < 15 ? slowRuns + 1 : 0;
    if (slowRuns > 1) {
      slowRuns = 0;
      if (!light && chosen === null) setDetail(true);
      else if (ratio > 0.6) { ratio = Math.max(0.6, ratio * 0.8); resize(); }
    }
    slowTime = slowFrames = 0;
  }
});

$<HTMLButtonElement>('start').disabled = false;
setText($('start'), 'Step outside');

if (import.meta.env.DEV) {
  Object.assign(window, { game: {
    renderer, scene, camera, player, dog, fishing, basket, settle, found, places, friends, sticks, fires, step, draw, travel, act, cook, serve, toggleStudio, setDetail, world: () => world,
    state: () => ({ at: place.id, phase: fishing.phase, bridgeOpen, light, cooking: cooking.fish?.id ?? null, heat: cooking.heat, studio, basket: Object.fromEntries(basket), cooked: [...cooked], seated: !!seat, ratio, glow, goal: goal(), prompt: $('prompt').textContent, sticks: sticksHere() }),
    face: (y: number, p = pitch, d = dist) => { yaw = y; pitch = p; dist = d; },
    freeze: () => renderer.setAnimationLoop(null),
  } });
}
