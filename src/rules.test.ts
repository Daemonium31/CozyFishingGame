import test from 'node:test';
import assert from 'node:assert/strict';
import { Cooking, DISHES, FISH, Fishing, pickFish, type FishEvent } from './rules';
import { parseSave } from './save';
import { PLACES, VAN } from './places';
import { findCast, setPlace, walkable } from './terrain';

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
    assert.equal(FISH.filter((f) => f.water === kind).length, 3, kind);
    for (const roll of [0, 0.5, 0.999999]) assert.equal(pickFish(kind, none, () => roll).water, kind);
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
    const seen = new Set<string>();
    for (let x = -60; x <= 60; x += 2) for (let z = -60; z <= 60; z += 2)
      if (walkable(x, z, true)) seen.add(findCast(x, z, 0)?.water ?? '');
    for (const w of p.waters) assert.ok(seen.has(w.kind), w.kind);
  });
}

test('home: the far side opens only when the bridge is mended', () => {
  setPlace(PLACES[0]);
  const shut = reachable(false);
  for (const s of PLACES[0].spots) assert.equal(shut(s.x, s.z), s.name === 'Mushroom ring', s.name);
  for (const [x, z] of PLACES[0].sticks) assert.ok(shut(x, z));
});

const fresh = { at: 'home', found: [], places: [], friends: [], sticks: [], fires: [], basket: {}, cooked: [], light: null };

test('a save comes back as it was', () => {
  const save = { at: 'norway', found: ['perch', 'salmon'], places: ['Mushroom ring'], friends: ['Haru'], sticks: ['home:0', 'japan:3'], fires: ['home', 'japan'], basket: { perch: 2 }, cooked: ['perch'], light: true };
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
