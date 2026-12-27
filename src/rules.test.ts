import { seatOn } from './seats';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Cooking, DISHES, effects, FINE, FISH, Fishing, lengthOf, outlook, pickFish, SKIES, type FishEvent } from './rules';
import { parseSave } from './save';
import { addresses, safeStream } from './live';
import { band, REGIONS, seek, STATIONS, tuned } from './stations';
import { Drive, TRIP } from './drive';
import { halfView, PLACES, VAN } from './places';
import { findCast, landing, sailable, setPlace, walkable, wet } from './terrain';

const none = new Set<string>();
const DT = 1 / 60;

function run(f: Fishing, hold: (f: Fishing) => boolean, seconds = 60): FishEvent {
  for (let t = 0; t < seconds; t += DT) {
    const e = f.update(DT, hold(f));
    if (e) return e;
  }
  return null;
}

function hooked(fishId?: string) {
  const f = new Fishing(() => 0.5);
  f.cast('pond', none);
  assert.equal(run(f, () => false), 'splash');
  assert.equal(run(f, () => false), 'bite');
  if (fishId) f.fish = FISH.find((x) => x.id === fishId)!;
  f.hook();
  assert.equal(f.phase, 'reeling');
  return f;
}

test('every fish can be landed by holding and releasing', () => {
  for (const fish of FISH) {
    let resting = false;
    const f = hooked(fish.id);
    const e = run(f, (s) => {
      if (s.tension > 0.8) resting = true;
      if (s.tension < 0.3) resting = false;
      return !resting;
    }, 20);
    assert.equal(e, 'caught', fish.name);
  }
});

test('holding without a break lets every fish slip, and you can cast again', () => {
  for (const fish of FISH) {
    const f = hooked(fish.id);
    assert.equal(run(f, () => true), 'slipped', fish.name);
    f.cast('pond', none);
    assert.equal(f.phase, 'casting');
  }
});

test('a missed bite goes back to idle', () => {
  const f = new Fishing(() => 0.5);
  f.cast('stream', none);
  run(f, () => false);
  run(f, () => false);
  assert.equal(run(f, () => false), 'missed');
  assert.equal(f.phase, 'idle');
});

test('letting go never loses the fish', () => {
  assert.equal(run(hooked(), () => false, 60), null);
});

test('clicking early changes nothing', () => {
  const f = new Fishing(() => 0.5);
  f.cast('pond', none);
  run(f, () => false);
  f.hook();
  assert.equal(f.phase, 'waiting');
});

test('every fish has a dish, and nothing can be burnt or lost', () => {
  assert.deepEqual(Object.keys(DISHES).sort(), FISH.map((f) => f.id).sort());
  const pan = new Cooking(), seen = new Set<string>();
  assert.equal(pan.update(1), false);
  pan.start(FISH[0]);
  let t = 0;
  for (; !pan.update(DT) && t < 30; t += DT) seen.add(pan.doneness);
  assert.ok(t > 7 && t < 11, `${t} seconds`);
  assert.deepEqual([...seen], ['soft', 'golden', 'toasty']);
  pan.start(FISH[1]);
  assert.equal(pan.doneness, 'soft');
});

test('fish come from the right water, at every roll', () => {
  for (const { kind } of PLACES.flatMap((p) => p.waters)) {
    assert.equal(FISH.filter((f) => f.water === kind).length, 5, kind);
    for (const sky of SKIES) for (const roll of [0, 0.5, 0.999999]) {
      const f = pickFish(kind, none, () => roll, { ...FINE, sky });
      assert.equal(f.water, kind);
      assert.ok(!f.when || f.when.includes(sky), `${f.id} in ${sky}`);
    }
  }
});

function reachable(bridgeOpen: boolean) {
  const seen = new Set<string>(['0,0']);
  const queue: [number, number][] = [[0, 0]];
  for (let cell = queue.pop(); cell; cell = queue.pop()) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next: [number, number] = [cell[0] + dx, cell[1] + dz];
      const key = next.join();
      if (seen.has(key) || !walkable(next[0] / 2, next[1] / 2, bridgeOpen)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return (x: number, z: number) => seen.has([Math.round(x * 2), Math.round(z * 2)].join());
}

for (const p of PLACES) {
  test(`${p.id}: everything can be reached on foot`, () => {
    setPlace(p);
    const open = reachable(true);
    const all = [[VAN.x, VAN.z], ...p.locals.map((l) => [l.x, l.z]), ...p.wild.map((w) => [w.x, w.z]), ...p.sticks, ...p.spots.map((s) => [s.x, s.z])];
    for (const [x, z] of all) assert.ok(open(x, z), `${x},${z}`);
  });
  test(`${p.id}: every water can be fished, and camp is too far away`, () => {
    setPlace(p);
    assert.equal(findCast(0, 0, 0), null);
    const seen = new Set<unknown>();
    for (let x = -60; x <= 60; x += 2) for (let z = -60; z <= 60; z += 2)
      if (walkable(x, z, true)) seen.add(findCast(x, z, 0)?.water ?? '');
    for (const w of p.waters) assert.ok(seen.has(w.fish ?? w.kind), String(w.fish ?? w.kind));
  });
}

for (const p of PLACES) test(`${p.id}: the boat gets everywhere, and always back to land`, () => {
  setPlace(p);
  const free = () => true, start: [number, number] = [...p.boat], seen = new Set<string>(), queue = [start];
  assert.ok(sailable(...start, 0) && landing(...start, free), 'you can board from the shore');
  for (let cell = queue.pop(); cell; cell = queue.pop()) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const next: [number, number] = [cell[0] + dx, cell[1] + dz], key = next.map(Math.round).join();
    if (seen.has(key) || !sailable(...next, Math.atan2(dx, dz))) continue;
    seen.add(key);
    queue.push(next);
  }
  // Every water but a closed garden pond joins up with the boat's own.
  for (const w of p.waters) {
    const joined = [...seen].some((k) => { const [x, z] = k.split(',').map(Number); return w.near(x, z) < -1.5; });
    assert.equal(joined, !w.fish?.includes('koi'), String(w.fish ?? w.kind));
  }
  for (const w of p.waters) for (const id of w.fish ?? []) assert.ok(FISH.some((f) => f.id === id), id);
  // Whatever the weather, somebody bites.
  for (const w of p.waters) for (const sky of SKIES) assert.ok(pickFish(w.fish ?? w.kind, none, () => 0.99, { ...FINE, sky }));
  assert.ok(wet(...start) && !walkable(...start, false));
  assert.ok(!wet(0, 0));
});

test('home: the far side opens only when the bridge is mended', () => {
  setPlace(PLACES[0]);
  const shut = reachable(false);
  for (const s of PLACES[0].spots) assert.equal(shut(s.x, s.z), s.name === 'Mushroom ring', s.name);
  for (const [x, z] of PLACES[0].sticks) assert.ok(shut(x, z));
});

const fresh = { at: 'home', found: [], places: [], friends: [], sticks: [], fires: [], basket: {}, cooked: [], light: null, inside: false, records: {}, weather: FINE, radio: { on: false, region: 'Jakarta', fm: 99.1, volume: 0.6, live: true } };

test('a save comes back as it was', () => {
  const save = { at: 'norway', found: ['perch', 'salmon'], places: ['Mushroom ring'], friends: ['Haru'], sticks: ['home:0', 'japan:3'], fires: ['home', 'japan'], basket: { perch: 2 }, cooked: ['perch'], light: true, inside: true, records: { perch: 22.5 }, weather: { sky: 'storm', strength: 1, wind: 0.8, auto: true }, radio: { on: true, region: 'Tokyo', fm: 80.5, volume: 0.3, live: false } };
  assert.deepEqual(parseSave(JSON.stringify(save)), save);
});

test('saves from before the van still load', () => {
  const old = '{"found":["perch","carp"],"places":["Hilltop bench"],"fireLit":true,"sticks":[0,2,4]}';
  assert.deepEqual(parseSave(old), { ...fresh, found: ['perch', 'carp'], places: ['Hilltop bench'], sticks: ['home:0', 'home:2', 'home:4'], fires: ['home'] });
});

test('missing or damaged saves start fresh, and unknown entries are dropped', () => {
  for (const text of [null, '', '{oops', 'null', '5', '[]', '{"found":7,"sticks":"01","fireLit":"yes","at":"moon","fires":3}']) assert.deepEqual(parseSave(text), fresh, String(text));
  assert.deepEqual(parseSave('{"found":["perch","perch","shark"],"sticks":[1,99]}'), { ...fresh, found: ['perch'], sticks: ['home:1'] });
});

test('a damaged basket cannot give nonsense fish', () => {
  assert.deepEqual(parseSave('{"basket":{"perch":3.7,"carp":-2,"koi":"x","trout":500,"shark":4,"char":null}}').basket, { perch: 3, trout: 9 });
  for (const b of ['[]', '7', 'null', '"perch"']) assert.deepEqual(parseSave(`{"basket":${b}}`).basket, {});
});

test('no weather is so rough that a patient player loses the fish', () => {
  for (const sky of SKIES) for (const fish of FISH) {
    const f = new Fishing(() => 0.5);
    f.weather = { sky, strength: 1, wind: 1, auto: false };
    f.cast(fish.water, none);
    run(f, () => false);
    f.fish = fish;
    while (f.phase === 'waiting') f.update(DT, false);
    f.hook();
    let holding = true;
    assert.equal(run(f, () => (holding = f.tension < (holding ? 0.7 : 0.25)), 60), 'caught', `${fish.id} in ${sky}`);
  }
});

test('every kind of weather says what it does', () => {
  for (const sky of SKIES) assert.ok(outlook({ sky, strength: 1, wind: 0.2, auto: false }).length);
  assert.equal(effects({ ...FINE, sky: 'storm' }).cook, 0);
});

test('fish lengths stay within their kind', () => {
  for (const f of FISH) for (const a of [0, 1]) for (const b of [0, 1]) { const n = lengthOf(f, a, b); assert.ok(n >= f.size[0] && n <= f.size[1], f.id); }
});

test('damaged weather, radio and records fall back to sensible ones', () => {
  const s = parseSave('{"weather":{"sky":"lava","strength":9,"wind":"x"},"radio":{"region":"Moon","fm":3,"volume":-4},"records":{"perch":9999,"carp":"big","shark":4}}');
  assert.deepEqual(s.weather, { ...FINE, strength: 1 });
  assert.deepEqual(s.radio, { on: false, region: 'Jakarta', fm: 87.5, volume: 0, live: true });
  assert.deepEqual(s.records, { perch: FISH[0].size[1] });
});

test('the dial finds stations, and hisses between them', () => {
  for (const fm of [88, 99.1, 101, 102.2]) assert.equal(tuned({ ...fresh.radio, region: 'Jakarta', fm }).clear, 1, String(fm));
  assert.equal(tuned({ ...fresh.radio, region: 'Jakarta', fm: 92 }).clear, 0);
  const near = tuned({ ...fresh.radio, region: 'Jakarta', fm: 99.3 }).clear;
  assert.ok(near > 0 && near < 1);
  for (const region of REGIONS) {
    const all = STATIONS.filter((s) => s.region === region).map((s) => s.fm).sort((a, b) => a - b);
    assert.ok(all.length >= 3, region);
    all.forEach((fm, i) => { assert.ok(fm >= band(region)[0] && fm <= band(region)[1]); if (i) assert.ok(fm - all[i - 1] > 0.39, `${region} ${fm}`); });
    // Going round once with the seek button visits each of them.
    let at = band(region)[0]; const seen = new Set<number>();
    for (let i = 0; i < all.length; i++) seen.add((at = seek(region, at, 1)));
    assert.equal(seen.size, all.length, region);
  }
});

test('the van arrives in any weather, however badly it is steered, and never leaves the verge', () => {
  const styles: ((t: number) => number)[] = [() => 0, () => 1, () => -1, (t) => Math.sign(Math.sin(t * 1.3)), (t) => Math.sin(t * 0.4)];
  for (const sky of SKIES) for (const lane of [-1.7, 1.7]) for (const steer of styles) {
    const d = new Drive(lane), { grip } = effects({ sky, strength: 1, wind: 1, auto: false });
    let t = 0;
    for (; d.z < TRIP && t < 400; t += DT) { d.update(DT, 1, steer(t), grip); assert.ok(Math.abs(d.off) < 7.6, `${sky} ${t}`); }
    assert.ok(d.z >= TRIP, `${sky}: stuck at ${d.z.toFixed(0)} after ${t.toFixed(0)} s`);
    if (steer === styles[0]) assert.ok(t < 90 && Math.abs(d.off) < 3.5, `${sky}: ${t} s, ${d.off}`);
  }
});

test('each city has its own dial, and a radio saved before there were cities still works', () => {
  const at = (region: 'Jakarta' | 'Yogyakarta', fm: number) => { const { station, clear } = tuned({ ...fresh.radio, region, fm }); return clear > 0.55 ? station.name : null; };
  assert.equal(at('Jakarta', 88), 'Mustang FM');
  assert.equal(at('Yogyakarta', 88), null);
  assert.equal(at('Jakarta', 102.2), 'Prambors FM');
  assert.equal(at('Yogyakarta', 95.8), 'Prambors FM Yogyakarta');
  assert.equal(at('Jakarta', 99.9), 'Z Radio');
  assert.equal(at('Yogyakarta', 99.9), 'Swadesi Adhiloka FM');
  assert.deepEqual(parseSave('{"radio":{"on":true,"region":"Indonesia","fm":102.2,"volume":0.5}}').radio, { on: true, region: 'Jakarta', fm: 102.2, volume: 0.5, live: true });
  assert.equal(parseSave('{"radio":{"region":"Japan"}}').radio.region, 'Tokyo');
  assert.equal(parseSave('{"radio":{"region":"Oslo","fm":99.3}}').radio.region, 'Jakarta');
});

test('only secure addresses from the radio directory are played', () => {
  assert.equal(safeStream({ url: 'https://radio.example/live' }), 'https://radio.example/live');
  assert.equal(safeStream({ url: 'http://radio.example/live' }), 'https://radio.example/live');
  for (const bad of [null, {}, { url: 7 }, { url: '' }, { url: 'javascript:alert(1)' }, { url: 'data:audio/mp3,x' }, { url: 'https://a:b@radio.example/' }]) assert.equal(safeStream(bad), null);
  const ids = STATIONS.flatMap((s) => s.live ?? []);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => /^[0-9a-f-]{36}$/.test(id)));
  for (const region of REGIONS) assert.ok(STATIONS.some((s) => s.region === region && s.url), region);
  for (const s of STATIONS) { if (s.live) assert.ok(s.url, s.name); if (s.url) assert.equal(safeStream(s), s.url); }
  assert.deepEqual(addresses('https://a/', 'https://b/').map((q) => q.url + q.mixed), ['https://a/true', 'https://a/false', 'https://b/true', 'https://b/false']);
  assert.equal(addresses('https://a/', 'https://a/').length, 2);
  assert.equal(addresses(null, undefined).length, 0);
});

test('plants are kept as far to the side as the camera can see', () => {
  const level = halfView(90, 1, 0);
  assert.ok(Math.abs(level - Math.PI / 4) < 1e-9);
  assert.ok(halfView(90, 2, 0) > level, 'a wider window sees more');
  assert.ok(halfView(90, 1, 0.5) > level && halfView(90, 1, 0.5) === halfView(90, 1, -0.5), 'looking up or down sees more');
  assert.equal(halfView(90, 1, 1.5), Math.PI, 'straight down sees every way');
});

test('you sit on the near side of a rock and across a log, facing out', () => {
  // A box, as two triangles for its top
  const slab = (w: number, h: number, d: number) => [-w, h, -d, w, h, -d, w, h, d, -w, h, -d, w, h, d, -w, h, d];
  const at = (wide: number, high: number, deep: number, turn: number, fx: number, fz: number) => seatOn({ x: 5, y: 1, z: 5, turn, size: 1, name: '', pos: slab(wide, high, deep), wide, deep }, fx, fz);
  const rock = at(0.5, 0.5, 0.5, 0, 5, 9)!;
  assert.ok(Math.abs(rock.y - 1.5) < 1e-6 && rock.z > 5.1 && rock.z < 5.5 && Math.abs(rock.heading) < 1e-6);
  // A log turned a quarter runs along z, so from the east you face east, level with where you stand.
  const log = at(1.5, 0.4, 0.3, Math.PI / 2, 8, 5.5)!;
  assert.ok(Math.abs(log.heading - Math.PI / 2) < 1e-6 && Math.abs(log.z - 5.5) < 1e-6 && log.x > 5);
  assert.equal(at(0.5, 1.6, 0.5, 0, 5, 9), null, 'too high to sit on');
  assert.equal(at(0.5, 0.1, 0.5, 0, 5, 9), null, 'too low to sit on');
});
