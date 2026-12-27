import type { Water } from './rules';

export type PlaceId = 'home' | 'japan' | 'norway' | 'philippines' | 'scotland';
type XZ = readonly [number, number];

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function hash(x: number, z: number) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
/** Smooth value noise, 0..1. */
export function noise(x: number, z: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const u = smooth(0, 1, x - ix), v = smooth(0, 1, z - iz);
  return mix(mix(hash(ix, iz), hash(ix + 1, iz), u), mix(hash(ix, iz + 1), hash(ix + 1, iz + 1), u), v);
}

export interface WaterBody {
  kind: Water;
  /** Which fish live here, where it is not simply everyone of its `kind`. */ fish?: string[];
  /** Moving water: it streams along the place's `flow` and can be heard. */ runs?: boolean;
  bed: number;
  /** 0 is open water, 1 is dry land. */
  land: (x: number, z: number) => number;
  /** Rough distance to the shore, for sound. */
  near: (x: number, z: number) => number;
}
export type SpotKind = 'bench' | 'mushrooms' | 'boat' | 'fox' | 'snowman' | 'castle' | 'stones' | 'lookout';
export interface Spot { name: string; kind: SpotKind; x: number; z: number; label: string; text: string }
export interface Look {
  model: string; paint: Record<string, string>; tall?: number;
  hat?: 'brim' | 'beanie' | 'cap' | 'bun' | 'flatCap'; hatColor?: string;
  glasses?: boolean; beard?: string; flower?: string; brow?: string;
  /** Names from the lists in characters.ts. */
  neck?: string; right?: string; left?: string; doing?: string;
}
/** `faces` is what they look at when left alone. The camp, unless given. */
export interface Local { name: string; x: number; z: number; look: Look; lines: string[]; faces?: XZ }
export type TreeKind = 'pine' | 'snowPine' | 'amber' | 'olive' | 'birch' | 'willow' | 'cherry' | 'cherryPale' | 'palm' | 'shrub' | 'bamboo' | 'heather';

export interface Place {
  id: PlaceId;
  name: string;
  country: string;
  blurb: string;
  waters: WaterBody[];
  /** Which way the rivers here run. */
  flow: XZ;
  /** Where the boat waits. */
  boat: XZ;
  /** How far from camp you can walk, and how tall the hills beyond are. */
  size: number;
  rim: number;
  hill: { x: number; z: number; h: number };
  bridge?: { x: number; z: number; half: number; arch: number; locked: boolean; wood: string; post: string };
  paths: XZ[][];
  sticks: XZ[];
  spots: Spot[];
  locals: Local[];
  /** Animals that wander on land, and ones that live in the water. */
  wild: { model: string; tall: number; x: number; z: number }[];
  swimmer?: { model: string; long: number; x: number; z: number };
  birds?: { kind: 'duck' | 'crane' | 'turtle'; at: XZ[] };
  fishHint: string;
  trees: { kind: TreeKind; count: number; size: [number, number] }[];
  flowers: string[];
  drift: { color: string; size: number; count: number; fall: number; sway: number };
  tent: [string, string];
  ground: { grassA: string; grassB: string; sand: string; bed: string; dirt: string; rock: string };
  sky: {
    haze: string; zenith: string; glow: string; sun: [number, number, number]; light: string; power: number;
    above: string; below: string; fill: number; cloud: string; night: boolean; fog: [number, number];
  };
  water: { shallow: string; deep: string; sheen: string };
  /** Sunbeams under the trees, banks of mist on the water, and how dark passing cloud shadows are. */
  air: { beams: number; mist: number; clouds: number };
  sound: { birds: number; waves: boolean; scale: number[] };
}

const pond = { x: -30, z: 6, r: 14 };
export const streamX = (z: number) => 24 + 7 * Math.sin(z * 0.045) + 3 * Math.sin(z * 0.11);
const wobble = (x: number, z: number, size: number) => (noise(x * 0.1 + 60, z * 0.1) - 0.5) * size;

/** A river through the given points, bending smoothly, `half` as wide to each side. */
function river(points: XZ[], half: number, fish: string[], bed = -1.4): WaterBody {
  const course: XZ[] = [], at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))];
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < 6; k++) {
    const t = k / 6, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const bend = (n: 0 | 1) => b[n] + 0.5 * t * (c[n] - a[n] + t * (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n] + t * (3 * (b[n] - c[n]) + d[n] - a[n])));
    course.push([bend(0), bend(1)]);
  }
  course.push(at(points.length));
  const xs = course.map((p) => p[0]), zs = course.map((p) => p[1]), [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const away = (x: number, z: number) => {
    // Far off, the distance to the box around it will do.
    const box = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
    if (box > 24) return box;
    let best = Infinity;
    for (let i = 1; i < course.length; i++) {
      const [ax, az] = course[i - 1], dx = course[i][0] - ax, dz = course[i][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2);
    }
    return Math.sqrt(best);
  };
  return { kind: 'stream', runs: true, fish, bed, land: (x, z) => smooth(half - 3, half + 3, away(x, z) + wobble(x * 2, z * 2, 1.6)), near: (x, z) => away(x, z) - half };
}
/** Still water with a ragged shore: a lake, a tarn or a garden pond. */
function pool(cx: number, cz: number, rx: number, rz: number, fish: string[], bed = -1.8): WaterBody {
  const r = Math.min(rx, rz), far = (x: number, z: number) => (Math.hypot((x - cx) / rx, (z - cz) / rz) - 1) * r;
  return { kind: 'pond', fish, bed, land: (x, z) => smooth(-3.5, 3.5, far(x, z) + wobble(x, z, 4)), near: far };
}

export const PLACES: Place[] = [
  {
    id: 'home', name: 'Home Valley', country: 'Where it starts', blurb: 'Golden evenings, a long lake, and streams to row along.',
    waters: [
      {
        kind: 'pond', bed: -1.8,
        land: (x, z) => smooth(0.68, 1.3, Math.hypot(x - pond.x, z - pond.z) / (pond.r * (1 + (noise(x * 0.12 + 40, z * 0.12) - 0.5) * 0.35))),
        near: (x, z) => Math.hypot(x - pond.x, z - pond.z) - pond.r,
      },
      {
        kind: 'stream', runs: true, bed: -1.3,
        land: (x, z) => smooth(1.5, 7.5, Math.abs(x - streamX(z))),
        near: (x, z) => Math.abs(x - streamX(z)) - 3,
      },
      // A creek from the pond to the long lake, which also takes in the stream: one way round by boat.
      river([[-31, 14], [-34, 26], [-26, 37], [-19, 50]], 4, ['trout', 'fern', 'char']),
      pool(-1, 59, 27, 15, ['perch', 'carp', 'reed', 'mist', 'drizzle'], -2.2),
    ],
    flow: [0, 1], boat: [-21, 11.5],
    size: 82, rim: 1, hill: { x: 60, z: -36, h: 10 },
    bridge: { x: streamX(-8), z: -8, half: 8, arch: 0.55, locked: true, wood: '#a87b52', post: '#7a5639' },
    paths: [[[0, 0], [-8, 1], [-14, 4]], [[0, 0], [6, -5], [12, -8], [28, -8], [42, -20], [60, -36]]],
    sticks: [[9, 7], [-9, -9], [10, -10], [-7, 14], [-13, 20]],
    spots: [
      { name: 'Hilltop bench', kind: 'bench', x: 60, z: -36, label: 'Sit and take in the view', text: 'The whole valley, all at once.' },
      { name: 'Mushroom ring', kind: 'mushrooms', x: -50, z: -46, label: 'Look at the mushroom ring', text: 'Eleven of them, still warm, as if someone just finished dancing.' },
      { name: 'Paper-sail boat', kind: 'boat', x: 34, z: 48, label: 'Look at the little boat', text: 'A toy boat. The name on the side has worn away to "Someday".' },
    ],
    locals: [
      {
        name: 'Nana Wren', x: -11.5, z: 11, faces: [-30, 6],
        look: { model: 'Woman', paint: { White: '#8d9cc9', Hair_Blond: '#ece8e0', Hair_Brown: '#dcd6cc', Orange: '#7a5c6e', Brown: '#6b4b3a' }, hat: 'bun', hatColor: '#ece8e0', tall: 1.6, glasses: true, neck: 'shawl', brow: '#cfc8bd', right: 'knitting', doing: 'knit' },
        lines: [
          'Oh, a visitor! I come for the pond. The fish pretend not to know me.',
          'Hold the line gently. When it goes red, breathe out and let go.',
          'The boat by the pond is for anyone. Follow the creek and you come out on the long lake.',
          'My van is by the fire. Take it anywhere you like, I have my knitting.',
          'There is a ring of mushrooms in the far north-west woods. I never step inside.',
        ],
      },
      {
        name: 'Tomas', x: 13.5, z: 3.5, faces: [14.8, 5.6],
        look: { model: 'Farmer', paint: { LightBlue: '#4f77a3', Red: '#c4553f', Brown: '#8a5a3a' }, beard: '#6b4a34', right: 'hammer', doing: 'mend' },
        lines: [
          'Afternoon. The stream trout are in a mood today. A good mood.',
          'I started on that bridge once. Catch a few kinds of fish and I might feel inspired.',
          'Three dry sticks make a fire. Four make you look keen.',
        ],
      },
    ],
    wild: [{ model: 'Deer', tall: 1.5, x: -14, z: -26 }, { model: 'Deer', tall: 1.25, x: -17, z: -23 }, { model: 'Fox', tall: 0.7, x: 6, z: 28 }],
    birds: { kind: 'duck', at: [[-28, 2], [-25.5, 9], [-31, 10]] },
    fishHint: 'The pond is just west of camp. Cast from the shore, or from the little boat.',
    trees: [{ kind: 'pine', count: 170, size: [0.9, 1.7] }, { kind: 'amber', count: 65, size: [0.8, 1.35] }, { kind: 'olive', count: 60, size: [0.8, 1.3] }, { kind: 'birch', count: 40, size: [0.85, 1.25] }, { kind: 'willow', count: 14, size: [1, 1.4] }],
    flowers: ['#f6e7c8', '#e59a7a', '#b7a0cf'],
    drift: { color: '#ffe2a6', size: 0.07, count: 160, fall: 0, sway: 0.25 },
    tent: ['#e8cfa4', '#dcbd8c'],
    ground: { grassA: '#86b25f', grassB: '#b4c06c', sand: '#e0c08a', bed: '#6f7a5a', dirt: '#c9a57a', rock: '#968a7a' },
    sky: { haze: '#f4c793', zenith: '#6f9fc0', glow: '#ff9a48', sun: [-0.72, 0.36, -0.6], light: '#ffc188', power: 2.7, above: '#ffe9cf', below: '#9a9468', fill: 2.1, cloud: '#ffdcc0', night: false, fog: [45, 190] },
    air: { beams: 16, mist: 5, clouds: 0.24 },
    water: { shallow: '#62b3a0', deep: '#1f6470', sheen: '#a8cdb8' },
    sound: { birds: 0.35, waves: false, scale: [196, 220, 247, 294, 330, 392] },
  },
  {
    id: 'japan', name: 'Blossom Lake', country: 'Japan', blurb: 'Cherry trees, a red bridge and a snow-capped mountain.',
    waters: [{
      kind: 'lake', bed: -2,
      land: (x, z) => Math.max(
        smooth(-4, 4, Math.hypot(x + 38, z + 6) - 24 + wobble(x, z, 5)),
        1 - smooth(5, 9, Math.hypot(x + 37, z + 6)),
      ),
      near: (x, z) => Math.hypot(x + 38, z + 6) - 24,
    },
    river([[-14, -125], [-24, -80], [-34, -58], [-25, -42], [-32, -26]], 4.5, ['paper', 'kimono', 'dace', 'char', 'rainbell']),
    river([[-33, 14], [-27, 32], [-37, 50], [-28, 78], [-36, 125]], 4.5, ['paper', 'kimono', 'dace', 'char', 'rainbell']),
    // The village koi pond
    pool(30, 25, 11, 9, ['koi', 'carp', 'mirror'])],
    flow: [0, 1], boat: [-19.5, 3.5],
    size: 64, rim: 0.55, hill: { x: 38, z: -34, h: 9 },
    bridge: { x: -21.5, z: -6, half: 10, arch: 1.5, locked: false, wood: '#c4482f', post: '#a83522' },
    paths: [[[0, 0], [-6, -4], [-12, -6]], [[0, 0], [10, -6], [22, -18], [38, -34]], [[-31, -6], [-37, -8]]],
    sticks: [[9, 9], [-7, -12], [13, -14], [-6, 17]],
    spots: [
      { name: 'Blossom bench', kind: 'bench', x: 38, z: -34, label: 'Sit and take in the view', text: 'Pink below, white above, and nothing you have to do.' },
      { name: 'Fox of the island', kind: 'fox', x: -37.5, z: -8.5, label: 'Greet the stone fox', text: 'Someone left it a rice cracker. You leave it a smile.' },
    ],
    locals: [
      {
        name: 'Haru', x: -7.5, z: 5.5,
        look: { model: 'Casual', paint: { Purple: '#3f7f8a', LightBlue: '#46506a', Hair: '#2d2624' }, hat: 'cap', hatColor: '#f0e4cc', right: 'tea', doing: 'sip' },
        lines: [
          'You made it for the blossoms! They only stay about a week.',
          'I brought too much tea. That is the correct amount of tea.',
          'Cross the red bridge and say hello to the fox. It is very old and very polite.',
          'Take the boat, if you like. You can row right under the red bridge, and up the river too.',
        ],
      },
      {
        name: 'Mei', x: 9, z: -1.5, faces: [7.8, -1.7],
        look: { model: 'Woman', paint: { White: '#f3a9bb', Hair_Blond: '#2a2422', Hair_Brown: '#2a2422', Orange: '#5b6b8f' }, hat: 'bun', hatColor: '#2a2422', tall: 1.66, flower: '#fbd3dc', right: 'brush', left: 'palette', doing: 'paint' },
        lines: [
          'I am painting the mountain. It keeps changing its mind about the light.',
          'There is a real fox around here too. It thinks the stone one is overrated.',
          'Stand still a moment and the petals will choose you.',
        ],
      },
    ],
    wild: [{ model: 'Fox', tall: 0.75, x: 6, z: 18 }, { model: 'Deer', tall: 1.4, x: 20, z: 4 }, { model: 'Deer', tall: 1.2, x: 23, z: 7 }],
    birds: { kind: 'crane', at: [[-14.2, 12], [-15.2, 15]] },
    fishHint: 'The lake begins a few steps west of camp. New kinds live here.',
    trees: [{ kind: 'cherry', count: 95, size: [0.9, 1.5] }, { kind: 'cherryPale', count: 75, size: [0.85, 1.4] }, { kind: 'pine', count: 60, size: [0.8, 1.4] }, { kind: 'bamboo', count: 60, size: [0.8, 1.3] }],
    flowers: ['#fbd3dc', '#ffffff', '#c9b3e6'],
    drift: { color: '#ffc4d4', size: 0.13, count: 300, fall: 0.5, sway: 0.7 },
    tent: ['#d8e3df', '#b9cdc8'],
    ground: { grassA: '#8fbe72', grassB: '#b5cf82', sand: '#dccbab', bed: '#6a8078', dirt: '#cbb193', rock: '#8d9290' },
    sky: { haze: '#fbdcd8', zenith: '#86b4dc', glow: '#ffc9b0', sun: [-0.35, 0.6, 0.7], light: '#fff0dc', power: 2.15, above: '#fdf0f4', below: '#a3a78a', fill: 1.65, cloud: '#ffffff', night: false, fog: [55, 230] },
    air: { beams: 14, mist: 4, clouds: 0.16 },
    water: { shallow: '#74b9bd', deep: '#2b6d8a', sheen: '#fbe0e2' },
    sound: { birds: 0.5, waves: false, scale: [220, 247, 262, 330, 349, 440] },
  },
  {
    id: 'norway', name: 'Aurora Fjord', country: 'Norway', blurb: 'Snow, a red cabin and northern lights.',
    waters: [{
      kind: 'fjord', bed: -2.4,
      // The far bank climbs slowly, to leave room for the sky.
      land: (x, z) => smooth(-4, x > -50 ? 4 : 48, Math.abs(x + 50) - 32 + wobble(x, z, 6)),
      near: (x) => Math.abs(x + 50) - 32,
    },
    // A mountain tarn, and the river that carries it down to the fjord
    pool(35, 25, 12, 10, ['snowlight', 'trout', 'grayling'], -2),
    river([[30, 27], [16, 32], [4, 27], [-10, 31], [-24, 30]], 4, ['salmon', 'trout', 'grayling', 'snowlight'])],
    flow: [-1, 0], boat: [-20.5, 8],
    size: 62, rim: 0.85, hill: { x: 32, z: -38, h: 9 },
    paths: [[[0, 0], [-8, 2], [-15, 3]], [[0, 0], [8, -8], [20, -24], [32, -38]], [[0, 0], [8, 8], [13, 12]]],
    sticks: [[11, 2], [-8, -9], [12, -12], [-7, 16]],
    spots: [
      { name: 'Northern bench', kind: 'bench', x: 32, z: -38, label: 'Sit and take in the view', text: 'The sky moves like a slow river.' },
      { name: 'Well-dressed snowman', kind: 'snowman', x: 24, z: 42, label: 'Look at the snowman', text: 'He has a better scarf than you, and he knows it.' },
    ],
    locals: [
      {
        name: 'Ingrid', x: 9.5, z: 11,
        look: { model: 'Woman', paint: { White: '#c2433f', Hair_Blond: '#e2bd74', Hair_Brown: '#d3a95e', Orange: '#34425c' }, hat: 'beanie', hatColor: '#f0bd52', neck: 'redScarf', brow: '#a9824a', right: 'cocoa', doing: 'sip' },
        lines: [
          'Welcome! Look up. Then keep looking up, that is the whole plan.',
          'The cabin stove is on. If your toes complain, bring them inside.',
          'The reindeer wander through every evening. Walk softly and they stay.',
          'My grandmother said the Aurora Salmon swallowed a piece of the sky.',
        ],
      },
      {
        name: 'Lars', x: -9, z: 8, faces: [-50, 8],
        look: { model: 'Casual2', paint: { White: '#3d6f8e', LightBlue: '#39445c', Red_Dark: '#6b4a34', Hair: '#c98b4b' }, hat: 'beanie', hatColor: '#d6dfe8', tall: 1.82, neck: 'blueScarf', beard: '#c98b4b', right: 'rod', doing: 'fish' },
        lines: [
          'Shh. Sometimes a whale comes up, just there, to look at us.',
          'I have been ice-cold since October. I love it. The water is fine, if you swim quickly.',
          'Borrow my boat. The river goes up to a tarn, and nobody is ever there.',
          'Someone built a snowman far down the shore. He is better dressed than I am.',
        ],
      },
    ],
    wild: [{ model: 'Stag', tall: 2.2, x: 22, z: -10 }, { model: 'Stag', tall: 1.9, x: 26, z: -6 }, { model: 'Deer', tall: 1.4, x: 19, z: -4 }],
    swimmer: { model: 'Whale', long: 9, x: -46, z: -4 },
    fishHint: 'The fjord lies west of camp. The water is cold and the fish are friendly.',
    trees: [{ kind: 'snowPine', count: 210, size: [0.9, 1.9] }, { kind: 'pine', count: 25, size: [0.7, 1.1] }],
    flowers: [],
    drift: { color: '#ffffff', size: 0.075, count: 420, fall: 0.8, sway: 0.3 },
    tent: ['#d98b4a', '#c47437'],
    ground: { grassA: '#e6eef6', grassB: '#d3e0ee', sand: '#8f97a3', bed: '#41505f', dirt: '#b9c4d2', rock: '#6f7b8c' },
    sky: { haze: '#40597f', zenith: '#0d1b3a', glow: '#8fb2dd', sun: [0.5, 0.62, 0.45], light: '#cfdcff', power: 1.75, above: '#93a9d6', below: '#4c5a7a', fill: 1.35, cloud: '#4a6188', night: true, fog: [45, 210] },
    air: { beams: 0, mist: 7, clouds: 0 },
    water: { shallow: '#2a5a72', deep: '#0b203a', sheen: '#3d7f8c' },
    sound: { birds: 0, waves: true, scale: [165, 196, 220, 247, 294, 330] },
  },
  {
    id: 'philippines', name: 'Turquoise Lagoon', country: 'Philippines', blurb: 'Palms, warm sand and limestone islands.',
    waters: [{
      kind: 'lagoon', bed: -2.2,
      land: (x, z) => smooth(-20, 13, x + 17 + wobble(x, z, 7)),
      near: (x) => x + 17,
    },
    // A jungle spring, and the river to the sea. Snappers and trevallies really do swim up rivers.
    pool(8, -37, 11, 9, ['carp', 'snapper']),
    river([[4, -37], [-6, -42], [-15, -36], [-30, -39]], 4.5, ['snapper', 'carp', 'thunder'])],
    flow: [-1, 0], boat: [-20, 15.5],
    size: 62, rim: 0.9, hill: { x: 34, z: -36, h: 9 },
    paths: [[[0, 0], [-7, 2], [-13, 4]], [[0, 0], [10, -8], [22, -22], [34, -36]]],
    sticks: [[10, 6], [-6, -11], [12, -12], [-5, 17]],
    spots: [
      { name: 'Palm bench', kind: 'bench', x: 34, z: -36, label: 'Sit and take in the view', text: 'Every blue there is, laid out in order.' },
      { name: 'Tiny sandcastle', kind: 'castle', x: -13, z: 43, label: 'Look at the sandcastle', text: 'Four towers, a shell for a door, and a very small moat.' },
    ],
    locals: [
      {
        name: 'Kiko', x: -8.5, z: 10, faces: [-40, 10],
        look: { model: 'Beach', paint: { Red_Dark: '#2f8f96', Skin: '#b97d53', White: '#fff4df', Hair: '#241c1a' }, hat: 'cap', hatColor: '#e2603f', neck: 'shells', right: 'rod', doing: 'fish' },
        lines: [
          'Hello hello! You brought the good weather, thank you.',
          'That is my boat out there. She is slow, so I see everything. Go on, take her out!',
          'North along the beach there is a river. Follow it into the trees, to the spring.',
          'The Mango Snapper bites first. It is always hungry, like me.',
          'Walk the beach north to south and you may find a very tiny castle.',
        ],
      },
      {
        name: 'Luz', x: 8, z: -3,
        look: { model: 'Woman', paint: { White: '#ffd75e', Skin: '#b97d53', Hair_Blond: '#2b1f1b', Hair_Brown: '#2b1f1b', Orange: '#e87f5f' }, hat: 'brim', hatColor: '#ecd59a', tall: 1.66, neck: 'shells', flower: '#ff8f70', right: 'coconut', doing: 'sip' },
        lines: [
          'The dolphins pass by when it is calm. So, always.',
          'I saved you a coconut. Then I drank it. I am sorry.',
          'The bench on the hill has the best breeze on the island.',
        ],
      },
    ],
    wild: [],
    swimmer: { model: 'Dolphin', long: 2.6, x: -34, z: 2 },
    birds: { kind: 'turtle', at: [[-14.5, 31], [-15, 24]] },
    fishHint: 'The lagoon is right there, west of camp. Cast from the sand.',
    trees: [{ kind: 'palm', count: 120, size: [0.85, 1.45] }, { kind: 'shrub', count: 130, size: [0.7, 1.5] }],
    flowers: ['#ff8f70', '#ffe07a', '#f7b7d2'],
    drift: { color: '#fff6d8', size: 0.05, count: 90, fall: 0, sway: 0.3 },
    tent: ['#f3e3c3', '#e2c79b'],
    ground: { grassA: '#6fb35c', grassB: '#97c464', sand: '#f6e6bd', bed: '#cfe0b8', dirt: '#ecd7a6', rock: '#9a9c90' },
    sky: { haze: '#cdeef0', zenith: '#3f9fdc', glow: '#fff0c0', sun: [-0.45, 0.8, 0.35], light: '#fff3da', power: 2.4, above: '#eafaff', below: '#c4bd8c', fill: 1.5, cloud: '#ffffff', night: false, fog: [70, 260] },
    air: { beams: 8, mist: 0, clouds: 0.14 },
    water: { shallow: '#6fe8d4', deep: '#0f9cba', sheen: '#a8ebe8' },
    sound: { birds: 0.25, waves: true, scale: [196, 247, 262, 294, 392, 494] },
  },
  {
    id: 'scotland', name: 'Heather Loch', country: 'Scotland', blurb: 'Purple hills, soft mist and an old tower.',
    waters: [{
      kind: 'loch', bed: -2.4,
      land: (x, z) => Math.max(smooth(0.86, 1.14, Math.hypot((x + 43) / 27, z / 50) + wobble(x, z, 0.16)), 1 - smooth(5, 10, Math.hypot(x + 40, z + 15))),
      near: (x, z) => (Math.hypot((x + 43) / 27, z / 50) - 1) * 27,
    },
    // A lochan in the heather, and the burn that runs out of it
    pool(4, -41, 12, 9, ['trout', 'perch', 'reed']),
    river([[0, -41], [-9, -36], [-17, -40], [-30, -34]], 4, ['trout', 'fern', 'salmon', 'drizzle'])],
    flow: [-1, 0], boat: [-19, 15.4],
    size: 62, rim: 1.05, hill: { x: 34, z: -35, h: 9 },
    paths: [[[0, 0], [-7, 2], [-13, 4]], [[0, 0], [9, -8], [21, -21], [34, -35]], [[0, 0], [8, 12], [16, 28], [20, 38]]],
    sticks: [[10, 5], [-7, -10], [12, -13], [-6, 18]],
    spots: [
      { name: 'Heather bench', kind: 'bench', x: 34, z: -35, label: 'Sit and take in the view', text: 'The mist lifts, thinks better of it, and settles again.' },
      { name: 'Listening stones', kind: 'stones', x: 21, z: 40, label: 'Stand among the old stones', text: 'Nine of them, or ten. It depends who is counting.' },
      { name: 'Somebody in the loch', kind: 'lookout', x: -11, z: 26, label: 'Look through the spyglass', text: 'Two humps and a long neck. It looks back, and nods.' },
    ],
    locals: [
      {
        name: 'Isla', x: 8.5, z: -3.5,
        look: { model: 'Hiker', paint: { Green: '#5a6f8f', LightGreen: '#8fa3bd', Hair_Brown: '#c4622f' }, tall: 1.68, neck: 'tartan', brow: '#9a4a22', right: 'book', doing: 'read' },
        lines: [
          'I came to write about the monster. So far I have written about the weather.',
          'The hairy cows are called Hamish and Morag. They answer to neither.',
          'Heather smells best just after rain, so nearly always.',
          'Take the path past the van. The old stones like company.',
        ],
      },
      {
        name: 'Fergus', x: -9, z: 8.5, faces: [-43, 6],
        look: { model: 'Casual2', paint: { White: '#5b6b4a', LightBlue: '#6b5a48', Red_Dark: '#8a5a3a', Hair: '#d9d4c8' }, tall: 1.78, hat: 'flatCap', hatColor: '#6d6a52', beard: '#e4dfd4', brow: '#cfc9bd', neck: 'tartan', right: 'rod', doing: 'fish' },
        lines: [
          'Aye. Grand day. That is me talked out until noon.',
          'She comes up when it is quiet. Do not point. She finds it rude.',
          'Pan off the fire while it is golden, that is all my grandfather ever taught me.',
          'The tower? Nobody has lived there since the bagpipes. Take my boat and see for yourself.',
        ],
      },
    ],
    wild: [{ model: 'Bull', tall: 1.75, x: 17, z: 14 }, { model: 'Bull', tall: 1.5, x: 21, z: 11 }, { model: 'Stag', tall: 2.1, x: 14, z: -27 }],
    swimmer: { model: 'Nessie', long: 8, x: -41, z: 17 },
    birds: { kind: 'duck', at: [[-22, 10], [-24, -6]] },
    fishHint: 'The loch is west of camp, under the mist. New kinds live here.',
    trees: [{ kind: 'heather', count: 2400, size: [0.8, 1.9] }, { kind: 'pine', count: 110, size: [0.9, 1.7] }, { kind: 'birch', count: 60, size: [0.8, 1.2] }],
    flowers: ['#b58ad6', '#f3e9f7', '#8f6fc4'],
    drift: { color: '#f3eefc', size: 0.05, count: 110, fall: 0, sway: 0.4 },
    tent: ['#7f9a86', '#64806e'],
    ground: { grassA: '#83a85f', grassB: '#9fae70', sand: '#b8aa98', bed: '#4c5450', dirt: '#a5907a', rock: '#8c8592' },
    sky: { haze: '#d3cfe2', zenith: '#7d92bb', glow: '#ffe2bd', sun: [-0.62, 0.42, 0.45], light: '#ffe6c4', power: 2.35, above: '#e4e2f5', below: '#8a8378', fill: 1.7, cloud: '#f1edf8', night: false, fog: [40, 200] },
    air: { beams: 18, mist: 16, clouds: 0.26 },
    water: { shallow: '#5f7f88', deep: '#26394c', sheen: '#cfc9e0' },
    sound: { birds: 0.2, waves: false, scale: [196, 220, 262, 294, 330, 392] },
  },
];
export const placeById = (id: unknown) => PLACES.find((p) => p.id === id);
export const VAN = { x: 1, z: 10.5 };

/** Half the angle a camera sees across the ground. Looking up or down makes it wider, because the corners of the picture swing out. */
export function halfView(fov: number, aspect: number, tilt: number) {
  const up = Math.tan((fov * Math.PI) / 360), ahead = Math.cos(tilt) - up * Math.abs(Math.sin(tilt));
  return ahead > 0.1 ? Math.atan((up * aspect) / ahead) : Math.PI;
}
