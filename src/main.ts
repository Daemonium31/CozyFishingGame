import * as THREE from 'three';
import { createFilm } from './film';
import { Cooking, DISHES, effects, FISH, Fishing, KINDS_FOR_BRIDGE, outlook, SKIES, SKY_NAMES, STICKS_FOR_FIRE, type Fish, type Sky } from './rules';
import { band, CITIES, REGIONS, seek, STATIONS, tuned, type Region } from './stations';
import { createWeather } from './weather';
import { createRoad, type Road } from './road';
import { mix, placeById, PLACES, smooth, VAN, type Place, type PlaceId } from './places';
import { findCast, groundAt, heightAt, landing, onBridge, place, sailable, setPlace, walkable, wet } from './terrain';
import { air, build, cyl, dress, part, soft } from './art';
import { Dog, FOLD, makePlayer } from './characters';
import { seatOn, type Perch } from './seats';
import { Swimmer } from './fish';
import { loadModels, shape } from './models';
import { castsShadow, createWorld } from './world';
import { createSound } from './sound';
import { BASKET_ROOM, load, stickId, store } from './save';

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
// Let the title appear before the heavy work starts.
await new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done)));
await loadModels();
const touch = matchMedia('(pointer: coarse)').matches;
const canvas = $<HTMLCanvasElement>('view');
const saved = load();
/** Whether the canvas smooths edges itself, which can only be chosen now. Light graphics needs it. Full smooths its own picture, so there it would be wasted work. */
const canvasSmooths = saved.light ?? touch;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: canvasSmooths, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.22;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 500);
const film = createFilm(renderer);

setPlace(placeById(saved.at)!);
let world = createWorld(scene, place, canvasSmooths);
/** While you drive, there is a road instead of a campsite. */
let road: Road | null = null;
const forecast = saved.weather, dial = saved.radio, records = saved.records;
const weather = createWeather(scene, matchMedia('(prefers-reduced-motion: reduce)').matches);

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
const trophies = new Map(FISH.map((f) => [f.id, new Swimmer(f)] as const));
/** Little portraits for the logbook, taken from the same models. */
const portraits = new Map<string, string>();
{
  const studio = new THREE.WebGLRenderer({ alpha: true, antialias: true }), set = new THREE.Scene(), lens = new THREE.PerspectiveCamera(19, 1.5, 0.1, 9);
  studio.setSize(360, 240);
  const key = new THREE.DirectionalLight('#fff4e0', 1.9);
  key.position.set(3, 4, 3);
  set.add(new THREE.HemisphereLight('#ffffff', '#c9b8a0', 1.5), key);
  for (const [id, rig] of trophies) {
    set.add(rig.group);
    rig.update(0.3);
    const b = new THREE.Box3().setFromObject(rig.group, true), c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
    lens.position.set(c.x + 3, c.y + 0.35, c.z + 0.75);
    lens.lookAt(c);
    // Fill the frame, whether it is long like an eel or tall like an idol.
    lens.fov = THREE.MathUtils.radToDeg(2 * Math.atan((Math.max(size.y, size.z / 1.5) * 0.54) / 3.1));
    lens.updateProjectionMatrix();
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
const steam = new THREE.Points(steamGeo, new THREE.PointsMaterial({ color: '#fff6ea', size: 0.42, alphaMap: soft, transparent: true, opacity: 0.3, depthWrite: false }));
steam.frustumCulled = false;
pan.add(steam);
scene.add(pan);
const browning = dress(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), {}), RAW = new THREE.Color('#ffffff'), DONE = new THREE.Color('#c07a3c');

// ---------- State ----------
/** `y` is where your feet would be if you sat there with them on the ground. Without a `yaw` the camera stays where it is. */
interface Seat { x: number; y: number; z: number; heading: number; yaw?: number; pitch: number; dist: number; text: string }
const fishing = new Fishing(), cooking = new Cooking();
fishing.weather = forecast;
const basket = new Map(Object.entries(saved.basket)), cooked = new Set(saved.cooked);
const found = new Set(saved.found);
const places = new Set(saved.places), friends = new Set(saved.friends), sticks = new Set(saved.sticks), fires = new Set(saved.fires);
const keys = new Set<string>();
const target = new THREE.Vector3();
const tip = new THREE.Vector3(), prev = new THREE.Vector3(), look = new THREE.Vector3(), eye = new THREE.Vector3();
let heading = -Math.PI / 2, yaw = Math.PI / 2 - 0.35, pitch = 0.3, dist = 6.5;
let playing = false, holding = false, bridgeOpen = false, travelling = false;
const save = () => store({ at: place.id, found: [...found], places: [...places], friends: [...friends], sticks: [...sticks], fires: [...fires], basket: Object.fromEntries(basket), cooked: [...cooked], light: chosen, inside, records, weather: forecast, radio: dial });
const sticksHere = () => place.sticks.filter((_, i) => sticks.has(stickId(place.id, i))).length;
const fishOf = (p: Place) => FISH.filter((f) => p.waters.some((w) => !w.fish && w.kind === f.water));
let seat: Seat | null = null;
/** The seat you are walking to, sitting on or getting up from, with where your feet go and which way round to walk there. */
let perch: { seat: Seat; x: number; z: number; ground: number; lift: number; fold: number; via: { x: number; z: number } | null; ready: boolean; since: number; held: boolean } | null = null;
const seated = () => !!seat && !!perch?.ready;
/** In the water, wading or swimming, rather than on land or up on a bridge. */
let low = false;
/** Rowing the boat, and how fast it glides. */
let rowing = false, glide = 0, stroke = 0;
/** Out of your depth. */
const deep = () => low && heightAt(player.position.x, player.position.z) < -1;
const free = (x: number, z: number) => world.trunks.every((t) => Math.hypot(x - t.x, z - t.z) > t.r + 0.25);
/** The storm has put out the fire at this campsite. */
let doused = false, nextSky = 60;
/** Light graphics, for phones and older laptops. */
let chosen = saved.light, light = canvasSmooths;
let glow = !light, ratio = 1;
/** Seeing through your own eyes. Photo mode always steps outside. */
let inside = saved.inside;
const throughEyes = () => inside && playing && !studio;
let step01 = 0, clock = 0, message = '', messageUntil = 0;
let trophy: Swimmer | null = null, trophyUntil = 0, heartAge = 9;
let sound: ReturnType<typeof createSound> | null = null;

const say = (text: string, seconds = 3.5) => { message = text; messageUntil = clock + seconds; };
const setText = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };

// ---------- Boat and water ----------
function board() {
  rowing = true;
  low = false;
  glide = 0;
  fishing.cancel();
  sound?.paddle();
  say(touch ? 'Row with your left thumb. Tap to fish from the boat.' : 'Row with W A S D. Space casts from the boat, E takes you ashore.', 6);
}
const shoreHere = () => landing(world.boat.position.x, world.boat.position.z, free);
/** Onto dry land if it is near. Otherwise over the side. */
function leaveBoat() {
  const b = world.boat, side = b.rotation.y + Math.PI / 2, to = shoreHere() ?? { x: b.position.x + Math.sin(side) * 1.6, z: b.position.z + Math.cos(side) * 1.6 };
  fishing.cancel();
  hideCard();
  rowing = false;
  speed.set(0, 0);
  player.position.set(to.x, player.position.y, to.z);
  low = wet(to.x, to.z);
  if (low) plunge();
}
function plunge() {
  sound?.splash();
  world.ripple(player.position.x, player.position.z, 1.6);
  say(place.id === 'norway' ? 'Cold! Wonderfully, terribly cold.' : place.id === 'philippines' ? 'Warm as a bath. You can see your toes.' : 'The water takes your weight. Swim wherever you like.', 5);
}

// ---------- Things you can use with E ----------
interface Thing { x: number; z: number; reach: number; label: () => string | null; use: () => void }

function sit(s: Seat) {
  seat = s;
  fishing.cancel();
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading), p = player.position, x = s.x + fx * STEP, z = s.z + fz * STEP;
  const ground = groundAt(x, z, bridgeOpen), rise = s.y - ground, ahead = (p.x - s.x) * fx + (p.z - s.z) * fz, side = (p.x - s.x) * fz - (p.z - s.z) * fx < 0 ? -1.6 : 1.6;
  // Coming from behind, or from across the fire, you walk round.
  const via = ahead < 0.2 || ahead > 2.6 ? { x: s.x + fx * 0.4 + fz * side, z: s.z + fz * 0.4 - fx * side } : null;
  perch = { seat: s, x, z, ground, via, lift: Math.max(0, rise), fold: rise < 0 ? Math.acos(Math.max(-0.5, Math.cos(FOLD) + rise / STEP)) : FOLD, ready: false, since: clock, held: true };
  if (s.text) say(s.text, 6);
}
/** From the hips to the feet on the ground, when seated. */
const STEP = 0.46;
const sitByFire = (text: string) => { const at = seatOn(world.log, 0, 0)!; sit({ ...at, y: at.y - SEAT_HIGH, yaw: 0.75, pitch: 0.2, dist: 5, text }); };
/** How high a seat is when your feet just reach the ground. */
const SEAT_HIGH = 0.36;
let resting: { x: number; z: number; thing: Thing | null } = { x: NaN, z: 0, thing: null };
/** The rock, trunk or stump beside you, if there is a good spot on it. */
function restHere() {
  const { x, z } = player.position;
  if (Math.hypot(x - resting.x, z - resting.z) < 0.05) return resting.thing;
  resting = { x, z, thing: null };
  if (deep()) return null;
  const away = (p: Perch) => Math.hypot(p.x - x, p.z - z) - Math.max(p.wide, p.deep) * p.size;
  for (const p of world.perches.filter((p) => away(p) < 1.3).sort((a, b) => away(a) - away(b))) {
    // The side you are on first, then a little round either way
    for (const by of [0, 0.6, -0.6, 1.2, -1.2]) {
      const dx = x - p.x, dz = z - p.z, at = seatOn(p, p.x + dx * Math.cos(by) + dz * Math.sin(by), p.z + dz * Math.cos(by) - dx * Math.sin(by));
      if (!at) continue;
      const ground = groundAt(at.x + Math.sin(at.heading) * STEP, at.z + Math.cos(at.heading) * STEP, false), high = at.y - ground;
      if (high < 0.15 || high > 1 || ground < -0.35) continue;
      const s: Seat = { ...at, y: at.y - SEAT_HIGH, pitch: 0.2, dist: 5, text: '' };
      return resting.thing = { x: at.x, z: at.z, reach: 9, label: () => `Sit on the ${p.name}`, use: () => sit(s) };
    }
  }
  return resting.thing;
}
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
  const remark = SKY_TALK[forecast.sky];
  // Every other time they would rather talk about the weather, like anyone.
  say(`${name}: ${remark && n % 2 ? remark[(n >> 1) % remark.length] : lines[(remark ? n >> 1 : n) % lines.length]}`, 8);
}
const chats = new Map<string, number>();
const SKY_TALK: Partial<Record<Sky, string[]>> = {
  rain: ['Rain on a tent is the best music there is.', 'Look at the rings on the water. The fish love this.'],
  storm: ['Quite a show tonight! Your fire will be fine again once it passes.', 'Something big and purple swims in the lagoon on nights like this, they say.'],
  fog: ['I heard you before I saw you! The shy ones come close in fog.', 'If you get lost, walk towards the smell of dinner.'],
  snow: ['Mind your step, it is deeper than it looks.', 'The fish are sleepy when it snows. Give them time.'],
  cloudy: ['Grey sky, good fishing. That is what my grandmother said.'],
};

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
      label: () => (doused ? (effects(forecast).cook ? 'Light the fire again' : 'Look at the soaked campfire') : fires.has(p.id) ? 'Cook something' : sticksHere() < STICKS_FOR_FIRE ? null : 'Light the campfire'),
      use: () => {
        if (doused) {
          if (!effects(forecast).cook) return say('Too wet to light. The storm will pass, or you can ask the sky for better weather.', 5);
          doused = false;
          sound?.discover();
          return say('It takes a little coaxing, then it catches.', 4);
        }
        if (fires.has(p.id)) return openKitchen();
        fires.add(p.id);
        if (!effects(forecast).cook) { save(); world.lightFire(); doused = true; return say('The sticks are stacked and ready. They will burn once the storm has passed.', 6); }
        save(); world.lightFire(); sound?.discover(); say('The fire catches. The log looks comfortable.', 5); },
    },
    {
      x: 0, z: 2.5, reach: 2.6,
      label: () => (fires.has(p.id) ? (doused ? 'Sit on the log' : 'Sit by the fire') : null),
      use: () => sitByFire('Stay as long as you like.'),
    },
    { get x() { return world.boat.position.x; }, get z() { return world.boat.position.z; }, reach: 4, label: () => 'Get in the boat', use: board },
    { x: VAN.x, z: VAN.z, reach: 3.7, label: () => 'Drive the van somewhere', use: openMap },
    { x: world.radio.position.x, z: world.radio.position.z, reach: 1.9, label: () => (dial.on ? 'Tune the radio' : 'Turn on the radio'), use: () => { dial.on = true; openRadio(); } },
    ...p.locals.map((l): Thing => ({ x: l.x, z: l.z, reach: 2.8, label: () => `Talk to ${l.name}`, use: () => talk(l) })),
    ...p.spots.map((s): Thing => ({
      x: s.x, z: s.z, reach: s.kind === 'bench' ? 2.6 : 4.5, label: () => s.label,
      use: () => {
        if (s.kind === 'bench') {
          const turn = Math.atan2(s.x, s.z);
          sit({ x: s.x, z: s.z, heading: turn + Math.PI, yaw: turn + 0.25, pitch: 0.16, dist: 5, y: heightAt(s.x, s.z) + 0.05, text: '' });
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
  say(forecast.sky === 'storm' ? 'Biscuit hides under your coat. Only the tail sticks out.' : forecast.sky === 'snow' ? 'Biscuit has a snowflake on the nose.' : 'Biscuit leans against your leg.');
}
const overboard: Thing = { x: 0, z: 0, reach: 0, label: () => (shoreHere() ? 'Step ashore' : 'Go for a swim'), use: leaveBoat };
function nearest() {
  if (rowing) return overboard;
  let best: Thing | null = null, bestD = Infinity;
  for (const t of things) {
    const d = Math.hypot(t.x - player.position.x, t.z - player.position.z);
    if (d < t.reach && d < bestD && t.label()) { best = t; bestD = d; }
  }
  return best ?? restHere();
}

// ---------- Fishing ----------
function press() {
  holding = true;
  if (fishing.phase === 'bite') { fishing.hook(); hideCard(); }
  if (cooking.fish) serve();
}
function castLine() {
  if (fishing.phase !== 'idle' || perch || studio || road) return;
  if (deep()) return say('Your hands are full of water. Swim to the shore or climb in the boat to cast.');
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
  const long = fishing.length, best = long > (records[fish.id] ?? 0);
  if (best) records[fish.id] = long;
  save();
  sound?.caught();
  trophy = trophies.get(fish.id)!;
  trophy.group.visible = true;
  // Close to its true size, with small ones helped a little so you can see them.
  trophy.group.scale.setScalar(0.98 * Math.sqrt(long / 85));
  trophyUntil = clock + 4;
  showCard(fish, fish.name, `${long} cm. ${isNew ? 'New in your logbook!' : best ? 'Your longest yet!' : ''}`, fish.note);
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
  if (trophy) { trophy.group.visible = false; trophy.group.scale.setScalar(1); }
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
const inPan = (rig: Swimmer, on: boolean) => rig.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.userData.own ??= m.material; m.material = on ? browning : m.userData.own; } });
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
  group.scale.set(0.3, 0.44, 0.44);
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
    if (inside) heading = yaw + Math.PI;
  } else {
    if (cooking.fish) clearPan();
    if (fishing.phase !== 'idle') fishing.cancel();
    hideCard();
    release();
    studio = { filter: 0, pose: 0 };
  }
  $('hud').classList.toggle('photo', !!studio);
  $('studio').hidden = !studio;
  if (studio && inside) pitch = Math.max(0.12, Math.min(pitch, 0.5));
  showStudio();
  resize();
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
  g.fillStyle = '#f1f6f4';
  g.fillRect(0, 0, out.width, out.height);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#17414f';
  g.font = `${Math.round(edge * 1.5)}px Caprasimo, Georgia, serif`;
  g.textBaseline = 'middle';
  g.fillText(place.id === 'home' ? place.name : `${place.name}, ${place.country}`, edge * 1.4, h + edge * 3);
  sound?.shutter();
  // Not `toBlob`: that waits until the browser is idle, which took up to 7 seconds with the game running.
  const blob = new Blob([Uint8Array.from(atob(out.toDataURL('image/png').split(',')[1] ?? ''), (c) => c.charCodeAt(0))], { type: 'image/png' });
  if (!blob.size) return say('The camera jammed. Try once more.');
  const old = $<HTMLImageElement>('shot-img').src;
  if (old.startsWith('blob:')) URL.revokeObjectURL(old);
  shot = new File([blob], `${place.id}-${Date.now()}.png`, { type: 'image/png' });
  const url = URL.createObjectURL(blob), link = $<HTMLAnchorElement>('shot-save');
  $<HTMLImageElement>('shot-img').src = link.href = url;
  link.download = shot.name;
  $('shot-share').hidden = !!host || !navigator.canShare?.({ files: [shot] });
  $<HTMLDialogElement>('shot').showModal();
}

// ---------- Logbook ----------
const WHEN: Record<Sky, string> = { clear: 'sunshine', cloudy: 'clouds', rain: 'rain', storm: 'a storm', fog: 'fog', snow: 'snow' };
function toggleBook() {
  const book = $<HTMLDialogElement>('book');
  if (book.open) return book.close();
  release();
  const line = (all: string[], have: Set<string>, unknown: string) => all.map((n) => (have.has(n) ? `<li>${n}</li>` : `<li class="unknown">${unknown}</li>`)).join('');
  $('pages').innerHTML = PLACES.map((p) => `<section><h3>${p.name} <small>${p.country}</small></h3><div class="fish">${fishOf(p).map((f) => (found.has(f.id)
    ? `<div><img src="${portraits.get(f.id)}" alt=""><strong>${f.name}</strong><small><i>${f.latin}</i></small><small>${f.note}</small>${records[f.id] ? `<small>Longest: ${records[f.id]} cm</small>` : ''}${cooked.has(f.id) ? `<small class="dish">Cooked: ${DISHES[f.id].name}</small>` : ''}</div>`
    : `<div class="unknown"><img src="${portraits.get(f.id)}" alt=""><strong>Not met yet</strong><small>Lives in the ${f.water}.${f.when ? ` Comes with ${f.when.map((w) => WHEN[w]).join(' or ')}.` : ''}</small></div>`)).join('')}</div>
    <div class="lists"><div><h4>Found</h4><ul>${line(p.spots.map((s) => s.name), places, 'Somewhere to find')}</ul></div><div><h4>Friends</h4><ul>${line([...p.locals.map((l) => l.name), ...(p.id === 'home' ? ['Biscuit'] : [])], friends, 'Someone to meet')}</ul></div></div></section>`).join('');
  book.showModal();
  // Focus lands on Close at the very end, which would open the book on its last page.
  book.scrollTop = 0;
}

// ---------- Travel ----------
/** A small drawing of what stands behind the water at each place. The waterline is at 70. */
const VIEWS: Record<PlaceId, string> = {
  home: '<path fill="#a9a257" d="M0 70V44C40 18 80 26 120 40S200 22 240 34V70z"/><path fill="#6d8238" d="M0 70V58C60 46 120 62 240 52V70z"/><path fill="#5a3a26" d="M58 42h4v20h-4zM186 40h4v20h-4z"/><path fill="#d0722c" d="M42 44c-4-14 8-22 18-20 12-2 22 8 18 20zM170 42c-4-14 8-22 18-20 12-2 22 8 18 20z"/><path fill="#2f5b3a" d="M108 60 120 24l12 36z"/>',
  japan: '<path fill="#6f86ab" d="M46 70 106 20h20L190 70z"/><path fill="#fff" d="m88 35 18-15h20l19 15-11 5-9-6-9 8-9-7-8 6z"/><path fill="#6f8a5a" d="M0 70V60C40 52 60 66 110 66S200 56 240 60V70z"/><path fill="#5a3a26" d="M26 40h4v26h-4z"/><path fill="#f3a9bd" d="M4 46c-6-16 10-24 24-22 16-4 30 8 24 22z"/><path fill="none" stroke="#c8382c" stroke-width="5" d="M152 72Q186 46 220 72"/>',
  norway: '<path fill="none" stroke="#63e0a6" stroke-width="9" stroke-linecap="round" opacity=".55" d="M20 26C70 4 110 34 160 14s60 4 70 0"/><path fill="#31487a" d="M0 70V46L34 24 62 48 98 16 140 54 176 26 240 60V70z"/><path fill="#dfe9f7" d="M34 24 22 31.8 29 31 34 36 39 31.5 44 32.6zM98 16 86 26.7 93 25 98 31 104 25.5 110 26.9zM176 26 165 34.6 171 33 176 39 183 33 191 34z"/><path fill="#b8372b" d="M190 54h26v16h-26z"/><path fill="#eef4fb" d="m185 55 18-13 18 13z"/><path fill="#f7c548" d="M199 58h7v7h-7z"/>',
  philippines: '<path fill="#5f8f74" d="M92 70C90 34 100 16 112 18s14 14 20 52z"/><path fill="#4b7d5f" d="M126 70c0-26 6-42 20-42s22 20 26 42z"/><path fill="#3f6f58" d="M196 70c0-20 6-30 14-30s14 12 16 30z"/><path fill="#f0dca6" d="M0 70V62C30 56 56 62 76 70z"/><path fill="none" stroke="#7a5534" stroke-width="4" d="M26 62Q30 42 42 30"/><path fill="none" stroke="#2f8a4c" stroke-width="5" stroke-linecap="round" d="M42 30Q28 20 18 32M42 30Q42 14 26 14M42 30Q54 14 64 24M42 30Q58 28 62 42"/>',
  scotland: '<path fill="#8a7ba6" d="M0 70V40C50 14 90 30 130 44S210 26 240 40V70z"/><path fill="#6b5587" d="M0 70V58C60 44 130 66 240 50V70z"/><path fill="#4d4a55" d="M172 60V26h5v5h5v-5h6v5h5v-5h5v34z"/><path fill="#2b2a33" d="M182 40h6v9h-6z"/><path fill="#fff" opacity=".35" d="M0 62C60 54 150 68 240 60v6H0z"/>',
};
function openMap() {
  const map = $<HTMLDialogElement>('map');
  if (map.open) return map.close();
  if (travelling || road) return;
  release();
  $('trips').innerHTML = PLACES.map((p) => {
    const here = p.id === place.id, fish = fishOf(p), n = fish.filter((f) => found.has(f.id)).length;
    return `<button type="button" data-place="${p.id}"><svg viewBox="0 0 240 84" preserveAspectRatio="xMidYMax slice" aria-hidden="true" style="background:linear-gradient(${p.sky.zenith},${p.sky.haze} 70%)">${VIEWS[p.id]}<path fill="${p.water.shallow}" d="M0 70h240v14H0z"/></svg><span><strong>${p.name}</strong><small>${here ? 'You are here' : p.country}, ${n} of ${fish.length} fish met</small>${here ? 'Go for a little drive and come back.' : p.blurb}</span></button>`;
  }).join('');
  map.showModal();
}
/** Dresses the scene for the current place: fire, bridge and sticks as you left them. */
function settle() {
  bridgeOpen = !!place.bridge && (!place.bridge.locked || found.size >= KINDS_FOR_BRIDGE);
  if (bridgeOpen) world.mendBridge();
  if (fires.has(place.id)) world.lightFire();
  doused = fires.has(place.id) && !effects(forecast).cook;
  place.sticks.forEach((_, i) => { if (sticks.has(stickId(place.id, i))) world.sticks[i].visible = false; });
  things = thingsHere();
  world.ground(player, 0.95);
  world.ground(dog.rig.group, 0.55, 1.1);
  world.setLight(light);
}
settle();
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Under a dark screen: whatever was there goes, and something new is built. */
async function change(caption: string, build: () => void) {
  travelling = true;
  const veil = $('veil');
  veil.textContent = caption;
  veil.classList.add('on');
  await pause(750);
  try {
    build();
    weather.update(0, forecast, (road ?? world).stage, camera, light, true);
    step(0.02);
    draw();
    await pause(350);
    slowTime = slowFrames = slowRuns = 0;
  } finally {
    travelling = false;
    veil.classList.remove('on');
  }
}
/** Out onto the road. `direct` leaves the drive out. */
async function travel(to: PlaceId, direct = false) {
  if (travelling || road) return;
  seat = perch = null;
  clearPan();
  fishing.cancel();
  hideCard();
  release();
  const next = placeById(to)!;
  sound?.engine();
  if (direct) return arriveAt(next);
  await change('Packing the van...', () => {
    world.dispose();
    road = createRoad(scene, place, next);
    road.setLight(light);
    player.visible = rod.visible = bobber.visible = line.visible = heart.visible = false;
    dog.rig.play('Idle_2');
    road.body.add(dog.rig.group);
    gaze = 0; tip01 = 0; pitch = 0.2;
    chase.set(NaN, 0, 0);
    $('hud').classList.add('driving');
    message = '';
  });
  resize();
}
async function arriveAt(next: Place) {
  sound?.park();
  const same = next === place;
  await change(road ? 'Parking under the trees...' : same ? 'Growing the grass...' : `Driving to ${next.name}...`, () => {
    if (road) road.dispose(); else world.dispose();
    road = null;
    scene.add(dog.rig.group);
    dog.rig.group.rotation.set(0, 0, 0);
    player.visible = true;
    $('hud').classList.remove('driving');
    hint = '';
    setPlace(next);
    rowing = low = swam = false;
    world = createWorld(scene, next, light);
    settle();
    arrive();
    heading = -Math.PI / 2;
    yaw = Math.PI / 2 - 0.35;
    pitch = 0.25;
    aim.copy(player.position);
    camera.position.copy(player.position).add(new THREE.Vector3(5, 3, 1));
    save();
  });
  resize();
  say(same ? 'Back at camp. The kettle is still warm.' : `${next.id === 'home' ? 'Home again' : `${next.name}, ${next.country}`}. ${next.blurb}`, 6);
}

// ---------- Driving ----------
/** Where you look, away from straight ahead. */
let gaze = 0, tip01 = 0;
const chase = new THREE.Vector3(NaN, 0, 0), seatAt = new THREE.Vector3();
function honk() { sound?.horn(); if (Math.random() < 0.5) setTimeout(() => sound?.bark(), 500); }
function stepRoad(r: Road, dt: number) {
  const paused = busy() || !!studio;
  let steerX = stick.x, gas = stick.y;
  for (const k of keys) { steerX += MOVE[k][0]; gas += MOVE[k][1]; }
  steerX = paused ? 0 : THREE.MathUtils.clamp(steerX, -1, 1);
  gas = paused ? 0 : THREE.MathUtils.clamp(gas, -1, 1);
  const { grip } = effects(forecast), d = r.drive, was = r.place, covered = r.stage.cover;
  // A dark day calls for headlights.
  const gloom = Math.max(weather.now.dark, weather.now.fog * 0.8, weather.now.grey * 0.35);
  if (r.update(paused ? 0 : dt, gas, steerX, covered > 0.5 ? 1 : grip, inside, gloom)) { sound?.bump(); say('A soft bump. The van does not mind.', 2.5); }
  if (r.place !== was && r.to !== r.from) say(`${r.to.id === 'home' ? 'Welcome home' : `Welcome to ${r.to.country}`}. ${r.place.id === 'japan' || r.place.id === 'scotland' ? 'They drive on the left here.' : 'They drive on the right here.'}`, 6);
  const g = dog.rig.group;
  g.position.set(-0.42, 0.72, 0.42);
  g.rotation.set(0, inside ? 0.25 + Math.sin(clock * 0.5) * 0.35 : -1.25, 0);
  if (!inside) g.position.set(-0.62, 0.92, 0.55);
  dog.rig.update(dt);
  if (!drag) gaze *= Math.exp(-1.2 * dt * Math.min(1, d.speed / 4));
  r.body.updateMatrixWorld(true);
  air.uBare.value = 0;
  if (inside) {
    r.seat.getWorldPosition(seatAt);
    camera.position.copy(seatAt);
    const a = d.heading + gaze + (d.heading - camYaw(d.heading)) * 0.2, down = 0.1 + tip01;
    camera.lookAt(aim.set(seatAt.x + Math.sin(a) * 5, seatAt.y - down * 5 - Math.sin(r.body.rotation.x) * 5, seatAt.z + Math.cos(a) * 5));
  } else {
    const a = camYaw(d.heading) + gaze, far = 7.6, body = r.body.position, tight = r.stage.cover;
    eye.set(body.x - Math.sin(a) * far, body.y + 2.9 + tip01 * 7 - tight * 0.4, body.z - Math.cos(a) * far);
    eye.y = Math.max(eye.y, body.y + 0.8);
    if (tight > 0.05) { eye.x = body.x - Math.sin(a) * far * 0.8; }
    if (Number.isNaN(chase.x)) chase.copy(eye); else chase.lerp(eye, damp(12, dt));
    camera.position.copy(chase);
    camera.lookAt(aim.set(body.x + Math.sin(d.heading) * 3, body.y + 1.5, body.z + Math.cos(d.heading) * 3));
  }
  if (!paused && r.left <= 0) void arriveAt(r.to);
  sound?.drive(paused ? 0 : d.speed, Math.max(0, gas), d.onGrass ? 1 : 0, Math.min(1, d.slide));
  const sea = r.place.id === 'home' ? 0 : 0.35;
  sound?.update(dt, clock, sea * (1 - covered), 0, 0, r.place.sound, { wind: forecast.wind * (1 - covered) + d.speed * 0.012, rain: weather.now.rain * (1 - covered * 0.9) }, dial, 1);
  setText($('goal'), `${r.to === r.from ? 'A little round trip' : `On the way to ${r.to.name}`}. ${Math.ceil(r.left / 10) * 10} m to go.`);
  setText($('speed'), String(Math.round(d.speed * 3.6)));
  setText($('on-air'), dial.on ? onAir() : 'Radio off');
  const parked = clock >= messageUntil && d.speed < 1 && !paused;
  showPrompt(clock < messageUntil ? message : parked ? (touch ? 'Push the stick up to drive' : 'W  Drive     A D  Steer     Space  Horn') : grip < 0.7 && Math.abs(steerX) > 0.5 && d.speed > 11 ? 'Easy now, the road is slippery.' : '', !parked);
}
/** The chase camera swings round a little later than the van. */
let trail = 0;
const camYaw = (h: number) => (trail = Math.abs(h - trail) > 1.5 ? h : trail + (h - trail) * damp(3.2, lastDt));

// ---------- Weather ----------
function showWeather() {
  $('skies').innerHTML = SKIES.map((s) => `<label><input type="radio" name="sky" value="${s}" ${s === forecast.sky ? 'checked' : ''}><span>${SKY_NAMES[s]}</span></label>`).join('');
  $<HTMLInputElement>('strength').value = String(forecast.strength);
  $<HTMLInputElement>('wind').value = String(forecast.wind);
  $<HTMLInputElement>('auto').checked = forecast.auto;
  showOutlook();
}
function showOutlook() {
  const shy = fishOf(place).filter((f) => f.when?.includes(forecast.sky) && !found.has(f.id)).length;
  $<HTMLInputElement>('strength').disabled = forecast.sky === 'clear';
  $('outlook').innerHTML = [...outlook(forecast), ...(shy ? ['Someone new swims here in this weather.'] : [])].map((t) => `<li>${t}</li>`).join('');
}
function openWeather() {
  const d = $<HTMLDialogElement>('sky');
  if (d.open) return d.close();
  if (travelling) return;
  release();
  showWeather();
  d.showModal();
}
/** What happens when the weather turns, whoever turned it. */
function weatherTurned() {
  if (road || !fires.has(place.id)) return;
  if (!effects(forecast).cook && !doused) {
    doused = true;
    if (cooking.fish) clearPan();
    say('The rain puts the fire out with a long hiss.', 5);
    sound?.sizzle();
  }
}
$('sky').addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === 'sky') { forecast.sky = t.value as Sky; forecast.auto = false; $<HTMLInputElement>('auto').checked = false; }
  else if (t.id === 'auto') { forecast.auto = t.checked; nextSky = 45; }
  else if (t.id === 'strength') forecast.strength = Number(t.value);
  else if (t.id === 'wind') forecast.wind = Number(t.value);
  showOutlook();
  weatherTurned();
  save();
});
function drift(dt: number) {
  if (!forecast.auto || (nextSky -= dt) > 0) return;
  nextSky = 80 + Math.random() * 80;
  // Snow only where it belongs, and nothing changes in the middle of a catch.
  const cold = (road?.place ?? place).id !== 'philippines', likely: Sky[] = ['clear', 'clear', 'cloudy', 'rain', 'rain', 'storm', 'fog', ...(cold ? ['snow' as Sky] : [])];
  if (fishing.phase !== 'idle' || cooking.fish) { nextSky = 5; return; }
  const next = likely.filter((s) => s !== forecast.sky);
  forecast.sky = next[Math.floor(Math.random() * next.length)];
  forecast.strength = 0.3 + Math.random() * 0.7;
  forecast.wind = forecast.sky === 'storm' ? 0.8 : 0.1 + Math.random() * 0.6;
  say({ clear: 'The sun comes out.', cloudy: 'Clouds drift in.', rain: 'It begins to rain.', storm: 'Thunder, somewhere behind the hills.', fog: 'Fog rolls in.', snow: 'The first snowflakes.' }[forecast.sky], 4);
  weatherTurned();
  save();
}

// ---------- Radio ----------
const onAir = () => { const { station: s, clear } = tuned(dial); return clear > 0.55 ? `${s.fm.toFixed(2)} ${s.name}` : `${dial.fm.toFixed(2)} FM, only static`; };
let radioShown = 0;
function showRadio() {
  const { station: s, clear } = tuned(dial), [low, high] = band(dial.region), at = (fm: number) => ((fm - low) / (high - low)) * 100, live = sound?.live() ?? 'none', own = `the game plays its own song: ${sound?.title(s) ?? ''}`;
  $<HTMLInputElement>('tune').min = String(low);
  $<HTMLInputElement>('tune').max = String(high);
  $<HTMLInputElement>('live').checked = dial.live;
  setText($('fm'), dial.fm.toFixed(2));
  $('needle').style.left = `${at(dial.fm)}%`;
  $<HTMLInputElement>('tune').value = String(dial.fm);
  $<HTMLInputElement>('tune').setAttribute('aria-valuetext', `${dial.fm.toFixed(2)} FM`);
  $<HTMLInputElement>('volume').value = String(dial.volume);
  setText($('station'), !dial.on ? 'The radio is off' : clear > 0.55 ? s.name : clear ? 'Almost there...' : 'Static');
  setText($('song'), !dial.on ? 'Turn it on to listen.' : clear > 0.55 ? `${s.kind}. ${!dial.live ? `Live is off, so ${own}` : live === 'on' ? 'You are hearing the real broadcast.' : live === 'joining' ? 'Calling the station...' : live === 'blocked' ? `This page may not reach live radio, so ${own}` : live === 'failed' ? `The broadcast does not answer, so ${own}` : `No live stream found, so ${own}`}` : clear ? 'Something is hiding in the noise. Turn a little further.' : 'Turn the dial until you hear music.');
  $('radio-on').setAttribute('aria-pressed', String(dial.on));
  setText($('radio-on'), dial.on ? 'Turn off' : 'Turn on');
  for (const b of $('regions').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.region === dial.region));
  const list = STATIONS.filter((q) => q.region === dial.region);
  if ($('presets').dataset.region !== dial.region) {
    $('presets').dataset.region = dial.region;
    $('presets').innerHTML = list.map((q) => `<button type="button" data-fm="${q.fm}"><strong>${q.fm.toFixed(2)}</strong> ${q.name}${q.url ? ' <small>live</small>' : ''}</button>`).join('');
    $('marks').innerHTML = Array.from({ length: Math.floor((high - low) / 4) + 1 }, (_, i) => Math.ceil(low) + i * 4).map((n) => `<b style="left:${at(n)}%">${n}</b>`).join('') + list.map((q) => `<i style="left:${at(q.fm)}%"></i>`).join('');
  }
}
function openRadio() {
  const d = $<HTMLDialogElement>('radio');
  if (d.open) return d.close();
  if (travelling) return;
  release();
  showRadio();
  d.showModal();
  $('tune').focus();
}
function tuneTo(fm: number) { dial.fm = Math.round(THREE.MathUtils.clamp(fm, ...band(dial.region)) * 20) / 20; dial.on = true; showRadio(); save(); }
const regionButtons = (list: readonly Region[]) => list.map((r) => `<button type="button" data-region="${r}">${r}</button>`).join('');
$('regions').innerHTML = `<span>Indonesia</span>${regionButtons(CITIES)}<span>Abroad</span>${regionButtons(REGIONS.slice(CITIES.length))}`;
$('radio').addEventListener('click', (e) => {
  const b = (e.target as Element).closest('button');
  if (!b) return;
  if (b.dataset.region) { dial.region = b.dataset.region as Region; const [low, high] = band(dial.region); tuneTo(dial.fm < low || dial.fm > high ? seek(dial.region, low, 1) : dial.fm); }
  if (b.dataset.fm || b.id === 'radio-on') sound?.retryLive();
  if (b.dataset.fm) tuneTo(Number(b.dataset.fm));
  if (b.id === 'seek-down') tuneTo(seek(dial.region, dial.fm, -1));
  if (b.id === 'seek-up') tuneTo(seek(dial.region, dial.fm, 1));
  if (b.id === 'radio-on') { dial.on = !dial.on; showRadio(); save(); }
});
$('tune').addEventListener('input', (e) => tuneTo(Number((e.target as HTMLInputElement).value)));
$('live').addEventListener('change', (e) => { dial.live = (e.target as HTMLInputElement).checked; sound?.retryLive(); showRadio(); save(); });
$('volume').addEventListener('input', (e) => { dial.volume = Number((e.target as HTMLInputElement).value); save(); });

function goal() {
  const p = place, mine = fishOf(p), met = mine.filter((f) => found.has(f.id)).length, wood = sticksHere();
  const stranger = p.locals.find((l) => !friends.has(l.name)), bench = p.spots[0];
  if (!met) return p.fishHint;
  if (!fires.has(p.id)) return wood < STICKS_FOR_FIRE ? `Gather dry sticks near camp for a fire. ${wood} of ${STICKS_FOR_FIRE}.` : 'You have enough wood to light the campfire.';
  if (p.bridge && !bridgeOpen) return `The bridge east is broken. Meet ${KINDS_FOR_BRIDGE} kinds of fish and help may come, ${found.size} so far. Or get your feet wet.`;
  if (!cooked.size) return basket.size ? 'You have a fish and a fire. Cook something at camp.' : 'The fire is ready for cooking. Bring it a fish.';
  if (stranger) return `${stranger.name} is around camp somewhere. Go and say hello.`;
  if (!places.has(bench.name)) return p.id === 'home' ? 'The bridge is mended. Follow the path east, up the hill.' : 'Follow the path up the hill. There is a bench with a view.';
  if (PLACES.every((q) => q.id === 'home' || !fishOf(q).some((f) => found.has(f.id)))) return 'The camper van can take you abroad. Pick a place when you feel like it.';
  if (p.spots.some((s) => !places.has(s.name))) return 'There is something quiet hidden here. Wander a little.';
  const shy = mine.filter((f) => !found.has(f.id) && f.when);
  if (met < mine.length - shy.length) { const n = mine.length - met; return `${n} ${n === 1 ? 'kind' : 'kinds'} of fish left to meet here. No hurry.`; }
  if (shy.length) { const f = shy[0]; return f.when!.includes(forecast.sky) ? `Good weather for a shy one. Try the ${f.water}.` : `Someone in the ${f.water} only comes with ${f.when!.map((w) => WHEN[w]).join(' or ')}. You can choose the weather.`; }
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
function release() { if (document.pointerLockElement) document.exitPointerLock(); keys.clear(); holding = false; drag = null; moveStick(0, 0); }
const busy = () => $<HTMLDialogElement>('book').open || $<HTMLDialogElement>('map').open || $<HTMLDialogElement>('kitchen').open || $<HTMLDialogElement>('shot').open || $<HTMLDialogElement>('sky').open || $<HTMLDialogElement>('radio').open || travelling;
/** What E does, and what tapping the prompt does. */
function act() {
  if (busy() || studio || road) return;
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
  // A click beside the open menu only closes it.
  if (!playing || drag || travelling || $('more').matches(':popover-open')) return;
  // Holding the pointer fails while the browser is still deciding about the lock, so it is one or the other.
  if (e.pointerType === 'mouse' && throughEyes() && !road) grabMouse(); else canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: fishing.phase !== 'idle' };
  if (e.button === 0) press();
});
/** In first person the mouse looks around by itself. Where a browser refuses, dragging still works. */
function grabMouse() {
  if (!throughEyes() || document.pointerLockElement) return;
  const dragInstead = () => { if (drag) canvas.setPointerCapture(drag.id); };
  try { Promise.resolve(canvas.requestPointerLock()).catch(dragInstead); } catch { dragInstead(); }
}
const lowest = () => (throughEyes() ? -1.25 : 0.02), steepest = () => (throughEyes() ? 1.05 : 1.1);
canvas.addEventListener('pointermove', (e) => {
  if (document.pointerLockElement === canvas) {
    yaw -= e.movementX * 0.0024;
    pitch = THREE.MathUtils.clamp(pitch + e.movementY * 0.0022, lowest(), steepest());
    return;
  }
  if (drag?.id !== e.pointerId || fishing.phase === 'reeling') return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: true };
  if (road) { gaze = THREE.MathUtils.clamp(gaze - dx * 0.005, -2.6, 2.6); tip01 = THREE.MathUtils.clamp(tip01 + dy * 0.003, -0.25, 0.6); return; }
  yaw -= dx * 0.005;
  pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, lowest(), steepest());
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
  hurry = e.shiftKey;
  if (!playing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (travelling) return;
  const open = document.querySelector('dialog[open]')?.id, only = (id: string) => !e.repeat && (!open || open === id);
  if (e.code === 'KeyC' && !studio && only('sky')) return openWeather();
  if (e.code === 'KeyR' && !studio && only('radio')) return openRadio();
  if (road && ['KeyP', 'KeyT', 'KeyE'].includes(e.code)) return;
  if (e.code === 'KeyP' && only('')) return toggleStudio();
  if (studio && !open) {
    if (e.code === 'Escape') return toggleStudio();
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); return void (e.repeat || takePhoto()); }
  }
  if (e.code === 'KeyL' && !studio && only('book')) return toggleBook();
  if (e.code === 'KeyT' && !studio && only('map')) return openMap();
  if (e.code === 'KeyM' && !e.repeat) return toggleMute();
  if (e.code === 'KeyV' && !studio && only('')) return toggleView();
  // Leave Space and arrows alone while a button or the logbook has focus.
  if (busy() || e.target instanceof HTMLButtonElement) return;
  if (e.code in MOVE) { keys.add(e.code); e.preventDefault(); }
  if (e.code === 'Space') {
    e.preventDefault();
    if (e.repeat) return;
    if (road) return honk();
    const idle = fishing.phase === 'idle';
    press();
    if (idle) castLine();
  }
  if (e.code === 'KeyE' && !e.repeat) act();
});
addEventListener('keyup', (e) => {
  hurry = e.shiftKey;
  keys.delete(e.code);
  if (e.code === 'Space') holding = false;
});
addEventListener('blur', release);
document.addEventListener('visibilitychange', () => sound?.pause(document.hidden));

let hurry = false;
function showView() {
  $('view-mode').setAttribute('aria-pressed', String(inside));
  $('view-mode').firstChild!.textContent = inside ? 'Step back ' : 'First person ';
}
function toggleView() {
  inside = !inside;
  // Start by looking where you were facing, and step back out to a comfortable angle.
  if (road) { gaze = tip01 = 0; chase.set(NaN, 0, 0); }
  else if (inside) { yaw = heading + Math.PI; pitch = 0.08; grabMouse(); }
  else { if (document.pointerLockElement) document.exitPointerLock(); pitch = 0.3; }
  showView();
  resize();
  save();
}
$('view-mode').addEventListener('click', () => { toggleView(); canvas.focus(); });
function toggleMute() {
  const muted = sound?.toggleMute() ?? false;
  $('mute').setAttribute('aria-pressed', String(muted));
  $('mute').firstChild!.textContent = muted ? 'Sound off ' : 'Sound on ';
}
$('mute').addEventListener('click', () => { toggleMute(); });
$('more').addEventListener('click', (e) => { if (!(e.target as Element).closest('#detail, #mute')) $('more').hidePopover(); });
$('more').addEventListener('toggle', (e) => { if ((e as ToggleEvent).newState === 'closed') canvas.focus(); });
$('open-book').addEventListener('click', toggleBook);
$('open-map').addEventListener('click', openMap);
$('open-sky').addEventListener('click', openWeather);
$('open-radio').addEventListener('click', openRadio);
$('horn').addEventListener('click', () => { honk(); canvas.focus(); });
$('next-station').addEventListener('click', () => { tuneTo(seek(dial.region, dial.fm, 1)); canvas.focus(); });
$('skip').addEventListener('click', () => { if (road && !travelling) void arriveAt(road.to); canvas.focus(); });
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
$('detail').addEventListener('click', () => {
  chosen = !light;
  setDetail(chosen);
  save();
  // What light graphics left out has to be planted first.
  if (!light && world.lean) void travel(place.id, true);
});
// A phone may take the picture away while you are in another app. The shadows are not drawn again by themselves.
canvas.addEventListener('webglcontextrestored', () => setDetail(light));
// Full screen, and on its side where the phone allows that. An iPhone only does it from the home screen.
const page = document.documentElement, whole = $('whole'), iPhone = touch && !page.requestFullscreen;
whole.hidden = !(document.fullscreenEnabled || (iPhone && self === top)) || matchMedia('(display-mode: standalone)').matches;
async function fillScreen() {
  if (iPhone) return say('Tap Share, then Add to Home Screen. Opened from there, the game fills the screen.', 9);
  if (document.fullscreenElement) return document.exitFullscreen();
  await page.requestFullscreen({ navigationUI: 'hide' });
  if (touch) await (screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }).lock?.('landscape');
}
const tryFill = () => { fillScreen().catch(() => { /* the browser said no, and the game plays fine in its window */ }); };
whole.addEventListener('click', tryFill);
document.addEventListener('fullscreenchange', () => setText(whole, document.fullscreenElement ? 'Leave full screen' : 'Full screen'));
for (const id of ['book', 'map', 'kitchen', 'shot', 'sky', 'radio']) $(id).addEventListener('close', () => canvas.focus());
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
  if (touch && !whole.hidden && !iPhone) tryFill();
  $('title').classList.add('gone');
  showView();
  resize();
  $('hud').hidden = false;
  canvas.focus();
});

// ---------- Update ----------
const WALK_SPEED = 3.4;
const speed = new THREE.Vector2(), wish = new THREE.Vector2();
let pace = 0, tilt = 0, lean = 0;

function walk(dt: number) {
  let ix = stick.x, iz = stick.y;
  for (const k of keys) { ix += MOVE[k][0]; iz += MOVE[k][1]; }
  if (throughEyes()) {
    // Arrows turn your head; A and D step sideways.
    const spin = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    ix -= spin;
    yaw -= spin * 1.7 * dt;
  }
  const push = Math.min(1, Math.hypot(ix, iz)), wants = push > 0.15 && fishing.phase !== 'reeling';
  const a = Math.atan2(ix, iz), dir = yaw + Math.PI - a;
  if (rowing) return row(dt, wants ? push : 0, dir, ix);
  const drag01 = deep() ? 0.68 : low ? 0.8 : 1;
  if (wants) wish.set(Math.sin(dir), Math.cos(dir)).multiplyScalar(WALK_SPEED * push * (hurry ? 1.65 : 1) * effects(forecast).pace * drag01); else wish.set(0, 0);
  // Ease into a walk and out of it again.
  speed.lerp(wish, damp(wants ? 7 : 10, dt));
  pace = speed.length() / WALK_SPEED;
  const moving = pace > 0.04;
  if (perch) {
    speed.set(0, 0);
    // A key you were already holding when you sat down does not get you up again.
    if (!wants) perch.held = false;
    else if (!perch.held && seat) { seat = null; if (cooking.fish) clearPan(); }
  }
  if (wants) {
    if (fishing.phase !== 'idle') fishing.cancel();
  }
  if (moving && !perch) {
    const dx = speed.x * dt, dz = speed.y * dt;
    const p = player.position;
    // Try each axis on its own, so you slide along the shore instead of sticking.
    if (canGo(p.x + dx, p.z)) p.x += dx;
    if (canGo(p.x, p.z + dz)) p.z += dz;
    for (const t of world.trunks) {
      const ox = p.x - t.x, oz = p.z - t.z, d = Math.hypot(ox, oz), min = t.r + 0.25;
      if (d >= min || d === 0) continue;
      const nx = t.x + (ox / d) * min, nz = t.z + (oz / d) * min;
      if (canGo(nx, nz)) { p.x = nx; p.z = nz; }
    }
    const was = low;
    low = wet(p.x, p.z) && (low || !(bridgeOpen && onBridge(p.x, p.z)));
    if (deep() && !swam) { swam = true; plunge(); } else if (!low) swam = false;
    if (low !== was) sound?.paddle();
    if (wants) heading = dir;
    // Drift the camera round while turning, so the game plays fine without a mouse.
    if (!drag && !inside) yaw -= THREE.MathUtils.clamp(ix, -1, 1) * 0.9 * dt;
    if ((step01 += dt * (low ? 1.3 : 2.4) * pace) > 1) { step01 = 0; if (low) { sound?.paddle(); world.ripple(p.x, p.z); } else sound?.step(); }
  }
  if (throughEyes() && !perch && fishing.phase === 'idle') heading = yaw + Math.PI;
  return moving && !perch;
}

let swam = false;
/** From land you may walk on or into the water, but never off the side of a bridge. */
const canGo = (x: number, z: number) => {
  const p = player.position, up = !low && bridgeOpen && onBridge(p.x, p.z) && heightAt(p.x, p.z) < 0.12;
  return walkable(x, z, bridgeOpen && !low) || (!up && wet(x, z));
};
/** A boat turns slowly and glides on. It only ever goes the way its bow points. */
function row(dt: number, push: number, dir: number, ix: number) {
  const b = world.boat, at = b.position, off = Math.atan2(Math.sin(dir - b.rotation.y), Math.cos(dir - b.rotation.y));
  if (push && fishing.phase !== 'idle') fishing.cancel();
  if (push) b.rotation.y += THREE.MathUtils.clamp(off, -1.5 * dt, 1.5 * dt);
  glide = mix(glide, push * (hurry ? 5.6 : 4) * Math.max(0, Math.cos(off)), damp(push ? 1.3 : 0.7, dt));
  const h = b.rotation.y, nx = at.x + Math.sin(h) * glide * dt, nz = at.z + Math.cos(h) * glide * dt;
  if (sailable(nx, nz, h) && world.trunks.every((t) => Math.hypot(nx - t.x, nz - t.z) > t.r + 0.8)) { at.x = nx; at.z = nz; } else glide = 0;
  if (push && !drag && !inside) yaw -= THREE.MathUtils.clamp(ix, -1, 1) * 0.9 * dt;
  const before = Math.floor(stroke / (Math.PI * 2));
  if (push) stroke += dt * (hurry ? 4.6 : 3.4);
  if (Math.floor(stroke / (Math.PI * 2)) !== before) { sound?.paddle(); for (const k of [-1, 1]) world.ripple(at.x + Math.cos(h) * k * 1.7, at.z - Math.sin(h) * k * 1.7, 0.7); }
  const pull = damp(6, dt), oars = b.userData.oars as THREE.Object3D[];
  for (const o of oars) {
    o.rotation.y = mix(o.rotation.y, push ? Math.sin(stroke) * 0.55 : 0.2, pull);
    o.rotation.z = mix(o.rotation.z, push ? -0.24 + Math.cos(stroke) * 0.16 : -0.05, pull);
  }
  pace = push;
  speed.set(0, 0);
  if (fishing.phase === 'idle') heading = throughEyes() && !push ? yaw + Math.PI : h;
  return false;
}

const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** Walks you to the seat, turns you round, and keeps your feet in place while you sit down and get up. Returns how briskly you walk. */
function settleDown(dt: number) {
  if (!perch) return 0;
  const p = player.position, s = perch.seat;
  if (!seat && (!perch.ready || you.eased < 0.1)) { perch = null; return 0; }
  if (!perch.ready) {
    const to = perch.via ?? perch, dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), go = Math.min(d, 2.4 * dt);
    if (d > 0.001) { p.x += (dx / d) * go; p.z += (dz / d) * go; }
    for (const t of world.trunks) {
      const ox = p.x - t.x, oz = p.z - t.z, o = Math.hypot(ox, oz);
      if (o < t.r && o) { p.x = t.x + (ox / o) * t.r; p.z = t.z + (oz / o) * t.r; }
    }
    heading = perch.via || d > 0.35 ? Math.atan2(dx, dz) : s.heading;
    if (perch.via && d < 0.3) perch.via = null;
    const off = player.rotation.y - s.heading;
    // Never stuck on the way: after a while you simply sit.
    if ((!perch.via && d < 0.04 && Math.cos(off) > 0.97) || clock - perch.since > 4) { perch.ready = true; perch.since = clock; low = false; }
    return d > 0.04 ? 0.65 : 0.2;
  }
  p.x = mix(p.x, perch.x - Math.sin(s.heading) * you.back, damp(24, dt));
  p.z = mix(p.z, perch.z - Math.cos(s.heading) * you.back, damp(24, dt));
  heading = s.heading;
  return 0;
}

function pose(dt: number, moving: boolean) {
  const p = player.position, stroll = settleDown(dt), sits = seated();
  const swims = !rowing && deep();
  // Stretched out while you swim, nearly upright while you tread water. Through your own eyes always upright.
  lean = mix(lean, swims ? (throughEyes() ? 0.2 : moving ? 1.2 : 0.4) : 0, damp(4, dt));
  const b = world.boat;
  if (rowing) p.set(b.position.x - Math.sin(b.rotation.y) * 0.2, 0, b.position.z - Math.cos(b.rotation.y) * 0.2);
  // Afloat, your chin stays just above the water.
  const floor = rowing ? b.position.y + b.userData.sit - (onBridge(p.x, p.z) ? 0.25 : 0) : low ? Math.max(heightAt(p.x, p.z), 0.12 - 1.5 * Math.cos(lean) + Math.sin(clock * 1.6) * 0.03) : perch?.ready ? perch.ground + perch.lift * you.eased : groundAt(p.x, p.z, bridgeOpen);
  p.y = mix(p.y, floor, damp(rowing ? 9 : swims ? 6 : 14, dt));
  const was = player.rotation.y;
  player.rotation.y = turn(was, heading, damp(throughEyes() ? 30 : 10, dt));
  tilt = mix(tilt, dt && !inside ? THREE.MathUtils.clamp(((player.rotation.y - was) / dt) * -0.035 * pace, -0.16, 0.16) : 0, damp(7, dt));
  const casting = fishing.phase === 'casting' ? Math.sin(fishing.castProgress * Math.PI) * 1.3 : 0, out = fishing.phase !== 'idle';
  const act = studio && !moving ? POSES[studio.pose] : '';
  if (act) heading = yaw;
  if (act && act !== 'Relaxed') you.update(dt, {
    walk: 0, look: -0.05, sit: act === 'Sit' || sits, fold: perch?.fold, right: 0.45,
    ...{ left: 0 }, ...(act === 'Wave' ? { left: 2.5 + Math.sin(clock * 9) * 0.25, bendLeft: 0.35 } : act === 'Cheer' ? { left: 2.75, right: 2.75, bendLeft: 0.2, bendRight: 0.2 } : {}),
  });
  else if (swims) {
    const k = clock * (moving ? 3.1 : 2.2), arms = moving ? 2 + Math.cos(k) * 0.8 : 1.1 + Math.sin(k) * 0.25;
    you.update(dt, { walk: moving ? 0.55 : 0.25, sit: false, look: -lean * 0.75, swim: lean, right: arms, left: arms, bendRight: 0.3 - Math.sin(k) * 0.25, bendLeft: 0.3 - Math.sin(k) * 0.25, inward: moving ? -0.8 + Math.cos(k) * 0.8 : -0.5 });
  }
  else if (rowing && !out && !trophy) {
    const k = pace ? Math.sin(stroke) : 0;
    you.update(dt, { walk: 0, sit: true, look: 0.05, tilt: 0, right: 0.62 + k * 0.2, left: 0.62 + k * 0.2, bendRight: 0.8 - k * 0.45, bendLeft: 0.8 - k * 0.45, inward: 0.35 });
  }
  else if (cooking.fish && sits) you.update(dt, { walk: 0, sit: true, fold: perch?.fold, look: 0.15, right: 0.75 + Math.sin(clock * 5) * 0.03, left: 0.4, bendRight: 0.5, inward: 0.15 });
  else you.update(dt, {
    walk: moving ? Math.min(pace, 1.6) : stroll, tilt, sit: sits || rowing, fold: perch?.fold, dangle: (perch?.lift ?? 0) > 0.16, look: trophy ? -0.35 : 0,
    right: (out ? 1.05 : sits ? 0.52 : throughEyes() ? 0.8 : 0.45) + casting,
    left: trophy ? (throughEyes() ? 1.2 : 2.75) : sits ? 0.52 : out ? 0.95 : 0,
    // Hands on your knees
    ...(sits && !trophy ? { bendRight: 0.22, bendLeft: 0.22, inward: 0.12 } : {}),
  });
  rod.visible = !perch && !studio && !swims && !(rowing && !out);
  hand.getWorldPosition(rod.position);
  player.worldToLocal(rod.position);
  // Held up to your own eyes a rod would look like a fence post, so it slims down and leans aside.
  const slim = throughEyes() ? 0.38 : 1;
  rod.scale.set(slim, 1, slim);
  rod.rotation.z = throughEyes() && !out ? -0.22 : 0;
  rod.rotation.x = mix(rod.rotation.x, out ? 0.75 - fishing.tension * (fishing.phase === 'reeling' ? 0.5 : 0) - casting : throughEyes() ? 0.62 : 0.35, damp(12, dt));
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
    const beat = fishing.phase === 'bite' ? 0.45 : 2.4;
    if (Math.floor(clock / beat) !== Math.floor((clock - lastDt) / beat)) world.ripple(target.x, target.z, beat < 1 ? 0.9 : 0.45);
  }
  const pos = lineGeo.attributes.position;
  for (let i = 0; i < LINE_POINTS; i++) {
    const k = i / (LINE_POINTS - 1);
    pos.setXYZ(i, mix(tip.x, bobber.position.x, k), mix(tip.y, bobber.position.y + 0.2, k) - Math.sin(k * Math.PI) * sag, mix(tip.z, bobber.position.z, k));
  }
  pos.needsUpdate = true;
}

const headBone = you.rig.bones.get('Head')!, brow = new THREE.Vector3();
/** The camera sits between your eyes. Your own hat and head are too near to be drawn, but still cast a shadow. */
function lookThroughEyes(dt: number) {
  if (fishing.phase === 'casting' || (fishing.phase !== 'idle' && !drag && !document.pointerLockElement)) {
    yaw = turn(yaw, heading + Math.PI, damp(3, dt));
    pitch = mix(pitch, 0.14, damp(2.2, dt));
  }
  if (seat && perch && !drag && (!perch.ready || you.sat < 1)) { yaw = turn(yaw, seat.heading + Math.PI, damp(3, dt)); pitch = mix(pitch, 0.12, damp(3, dt)); }
  headBone.getWorldPosition(brow);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), p = player.position;
  // Follow the head up and down only softly: a bobbing view makes people queasy.
  eye.set(p.x + fx * 0.1, mix(camera.position.y, brow.y + 0.12, damp(10, dt)), p.z + fz * 0.1);
  if (Math.abs(eye.y - brow.y) > 1.5) eye.y = brow.y + 0.12;
  camera.position.copy(eye);
  aim.set(eye.x + fx * Math.cos(pitch), eye.y - Math.sin(pitch), eye.z + fz * Math.cos(pitch));
  camera.lookAt(aim);
}
function frameCamera(dt: number) {
  air.uBare.value = throughEyes() ? 0.42 + Math.max(0, pitch - 0.5) * 1.1 : 0; // looking down, your own chest would be cut open
  if (throughEyes()) return lookThroughEyes(dt);
  if (seat && !drag) { if (seat.yaw !== undefined) yaw = turn(yaw, seat.yaw, damp(1.6, dt)); pitch = mix(pitch, seat.pitch, damp(1.6, dt)); }
  if (fishing.phase !== 'idle' && !drag) {
    // Look over the shoulder, so the bobber is never hidden behind the player.
    yaw = turn(yaw, heading + Math.PI + 0.55, damp(2.2, dt));
    pitch = mix(pitch, 0.36, damp(2.2, dt));
  }
  let d = near01 = mix(near01, seat ? Math.min(seat.dist, dist) : dist, damp(seat || perch ? 1.8 : 12, dt));
  look.copy(player.position).setY(Math.max(player.position.y + 1.35, 0.7));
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
/** How far the camera stands off, easing in when you sit. */
let near01 = 6.5;

let hint = '', hintAt = 0;
/** Shows the prompt. Something you can do gets a float, with its key on it. Something said does not. */
function showPrompt(text: string, said: boolean) {
  const el = $('prompt');
  if (el.dataset.text === text) return;
  el.classList.toggle('say', said);
  el.classList.toggle('bite', fishing.phase === 'bite');
  el.dataset.text = text;
  el.replaceChildren(...text.split(/ {5}/).map((part) => {
    const [, key, rest] = part.match(/^(Space|[A-Z](?: [A-Z])*) {2}(.*)$/) ?? [];
    if (!part || said) return part;
    const box = document.createElement('kbd'), span = document.createElement('span');
    box.className = 'float';
    box.textContent = key ?? '';
    span.append(box, rest ?? part);
    return span;
  }));
}
function hud() {
  const now = goal();
  if (now !== hint) { hint = now; hintAt = clock; setText($('goal'), now); }
  // The hint steps aside once you have had time to read it. Opening the menu brings it back.
  $('goal').classList.toggle('read', clock - hintAt > 12);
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
  let text = clock < messageUntil ? message : '', said = !!text;
  const tell = (keyText: string, tapText: string) => (touch ? tapText : keyText);
  promptCasts = false;
  if (fishing.phase === 'bite') { text = tell('Space  A bite! Hook it', 'A bite! Tap'); said = false; }
  else if (reeling || studio) text = '';
  else if (cooking.fish) { text = tell('Space  Take it off the fire', 'Take it off the fire'); said = false; }
  else if (!text && fishing.phase === 'waiting') { text = 'Watch the bobber'; said = true; }
  else if (!text && fishing.phase === 'idle') {
    const near = perch ? null : nearest();
    const p = player.position;
    // Any step gets you up as well, so the hint does not stay in your view.
    if (perch) text = seat && (touch || clock - perch.since < 6) ? tell('E  Stand up', 'Stand up') : '';
    else if (near) text = tell(`E  ${near.label()}${rowing || ((near.use === board || near === resting.thing) && !deep() && findCast(p.x, p.z, heading)) ? '     Space  Fish' : ''}`, near.label()!);
    else if (!deep() && findCast(p.x, p.z, heading)) { text = tell('Space  Cast', 'Tap to cast'); promptCasts = true; }
    else if (biscuitNear() && !friends.has('Biscuit')) text = tell('E  Pet Biscuit', 'Pet Biscuit');
  }
  showPrompt(text, said);
}

let lastDt = 0;
function step(dt: number) {
  clock += lastDt = dt;
  const struck = weather.update(dt, forecast, (road ?? world).stage, camera, light);
  if (struck) sound?.thunder(0.5 + Math.random() * 1.6);
  drift(playing && !busy() ? dt : 0);
  if ($<HTMLDialogElement>('radio').open && clock - radioShown > 1) { radioShown = clock; showRadio(); }
  if (road) return stepRoad(road, dt);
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
  const { cook: burn } = effects(forecast);
  if (!paused && cooking.update(dt, burn)) serve();
  world.feed(doused ? 0 : 0.35 + 0.65 * burn);
  if (cardUntil && clock > cardUntil && !trophy) { cardUntil = 0; hideCard(); }
  pose(dt, moving);
  tackle();
  if (trophy) {
    trophy.group.position.set(player.position.x, player.position.y + 2.4 + Math.sin(clock * 2) * 0.04, player.position.z);
    if (throughEyes()) camera.getWorldDirection(trophy.group.position).multiplyScalar(1.7).add(camera.position).y -= 0.25;
    // Turns right round from outside; held up to your eyes it stays side-on, where a fish looks its best.
    trophy.group.rotation.y = throughEyes() ? yaw + Math.PI / 2 + Math.sin(clock * 1.2) * 0.5 : clock * 1.2;
    trophy.update(dt);
    if (clock > trophyUntil) hideCard();
  }
  if (rowing) {
    const b = world.boat, [up, fore] = b.userData.dog as [number, number];
    dog.ride(dt, prev.set(b.position.x + Math.sin(b.rotation.y) * fore, b.position.y + up, b.position.z + Math.cos(b.rotation.y) * fore), b.rotation.y);
  } else {
    // Biscuit paddles after you, and takes the bridge when you do.
    const d = dog.rig.group.position, dry = !low && bridgeOpen;
    dog.update(dt, player.position, heading, (x, z) => (dry && onBridge(x, z) ? groundAt(x, z, true) : Math.max(heightAt(x, z), -0.5)), (x, z) => walkable(x, z, dry) || (wet(x, z) && !(dry && onBridge(d.x, d.z))), low ? 1.7 : 1.1);
  }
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
    const near = Math.max(...place.waters.map((w) => 1 - smooth(0, 16, w.near(p.x, p.z)))), brook = Math.max(...place.waters.map((w) => (w.runs ? 1 - smooth(0, 23, w.near(p.x, p.z)) : 0)));
    sound?.update(dt, clock, near, brook, fires.has(place.id) && !doused ? 1 - smooth(2, 18, Math.hypot(p.x, p.z)) : 0, place.sound, { wind: weather.now.wind, rain: weather.now.rain }, dial, 0.45 + 0.55 * (1 - smooth(4, 40, Math.hypot(p.x - world.radio.position.x, p.z - world.radio.position.z))));
  } else {
    // Title view: camp in the foreground, drifting slowly.
    const a = 1.15 + Math.sin(clock * 0.07) * 0.12;
    camera.position.set(Math.sin(a) * 12, 4.6, Math.cos(a) * 12);
    // Aimed low, because the lake of the title covers the bottom half.
    aim.set(-3, -0.8, 3);
    camera.lookAt(aim);
  }
}

// ---------- Loop ----------
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = (camera.aspect < 1 ? 68 : 55) + (throughEyes() ? 11 : 0);
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  film.setSize(canvas.width, canvas.height);
}
function draw() { if (!road) world.prepare(renderer, camera); if (glow || !canvasSmooths) film.render(scene, camera, !glow); else renderer.render(scene, camera); }
addEventListener('resize', resize);
/** Full: glow, sharp picture, long grass. Light: none of the glow, fewer pixels, short grass range. */
function setDetail(on: boolean) {
  light = on;
  glow = !on;
  ratio = Math.min(devicePixelRatio, on ? 1.25 : 1.5);
  if (road) road.setLight(on); else world.setLight(on);
  castsShadow(player, !on);
  castsShadow(dog.rig.group, !on);
  setText($('detail'), on ? 'Graphics: light' : 'Graphics: full');
  resize();
}
setDetail(light);
let slowTime = 0, slowFrames = 0, slowRuns = 0;
const timer = new THREE.Timer();
timer.connect(document);
let drawn = 0;
renderer.setAnimationLoop((now) => {
  // A 120 Hz phone would draw everything twice as often, for heat and an empty battery. At 90 Hz every frame still counts.
  if (touch && now - drawn < 10) return;
  drawn = now;
  timer.update();
  const raw = Math.max(timer.getDelta(), 0);
  step(Math.min(raw, 0.1));
  draw();
  // Slow machine: first give up the extra sharpness, then switch to light graphics, then lower the resolution a notch at a time, never below 0.6.
  slowTime += raw;
  if (++slowFrames === 45) {
    // Two slow stretches in a row, because the first seconds in a new place are always busy.
    slowRuns = slowTime / 45 > 1 / 24 && slowTime < 15 ? slowRuns + 1 : 0;
    if (slowRuns > 1) {
      slowRuns = 0;
      if (ratio > 1) { ratio = Math.max(1, ratio * 0.8); resize(); }
      else if (!light && chosen === null) setDetail(true);
      else if (ratio > 0.6) { ratio = Math.max(0.6, ratio * 0.8); resize(); }
    }
    slowTime = slowFrames = 0;
  }
});

$<HTMLButtonElement>('start').disabled = false;
setText($('start'), 'Step outside');

if (import.meta.env.DEV) {
  Object.assign(window, { game: {
    renderer, scene, camera, player, dog, fishing, nearest, board, leaveBoat, water: () => ({ low, rowing, deep: deep(), glide, lean }), basket, settle, found, places, friends, sticks, fires, step, draw, toggleView, keys, travel, act, cook, serve, toggleStudio, setDetail, world: () => world, road: () => road, forecast, dial, records, weather, weatherTurned, air, trophies, doused: () => doused, arriveAt, sound: () => sound, 
    state: () => ({ inside, yaw, pitch, pace, at: place.id, phase: fishing.phase, bridgeOpen, light, cooking: cooking.fish?.id ?? null, heat: cooking.heat, studio, basket: Object.fromEntries(basket), cooked: [...cooked], seated: seated(), sat: you.sat, ratio, glow, goal: goal(), prompt: $('prompt').textContent, sticks: sticksHere() }),
    face: (y: number, p = pitch, d = dist) => { yaw = y; pitch = p; dist = d; },
    freeze: () => renderer.setAnimationLoop(null),
  } });
}
