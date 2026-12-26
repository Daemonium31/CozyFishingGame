export type Water = 'pond' | 'stream' | 'lake' | 'fjord' | 'lagoon' | 'loch';
export type Phase = 'idle' | 'casting' | 'waiting' | 'bite' | 'reeling';
export type FishEvent = 'splash' | 'bite' | 'missed' | 'slipped' | 'caught' | null;

export interface Fish {
  id: string;
  name: string;
  water: Water;
  /** Relative chance of biting. */
  weight: number;
  /** Line tension gained per second while reeling. */
  pull: number;
  note: string;
  /** Which 3D model to use, and how to repaint it. */
  model: string;
  paint?: Record<string, string>;
}

export const FISH: Fish[] = [
  { id: 'perch', name: 'Sunny Perch', water: 'pond', weight: 5, pull: 0.36, note: 'Always first to say hello.', model: 'YellowTang' },
  { id: 'carp', name: 'Moss Carp', water: 'pond', weight: 3, pull: 0.44, note: 'Older than the campsite, and in no hurry.', model: 'Turbot', paint: { Turbot_Main: '#8a9c55', Turbot_Fins: '#66763f' } },
  { id: 'koi', name: 'Lantern Koi', water: 'pond', weight: 1.5, pull: 0.52, note: 'Glows a little when the sun is low.', model: 'Koi', paint: { Koi_Main: '#ee6a43', Koi_Light: '#fff1dc' } },
  { id: 'trout', name: 'Pebble Trout', water: 'stream', weight: 5, pull: 0.4, note: 'Its spots match the stream bed exactly.', model: 'Tetra', paint: { Tetra_Main: '#94826a', Tetra_Light: '#ecd9ba', Tetra_Fins: '#7a6a55' } },
  { id: 'char', name: 'Ember Char', water: 'stream', weight: 3, pull: 0.48, note: 'Warm as the last coal in the fire.', model: 'CoralGrouper' },
  { id: 'grayling', name: 'Silver Grayling', water: 'stream', weight: 1.5, pull: 0.55, note: 'All fin. It waves at everyone.', model: 'BlueGoldfish', paint: { BlueGoldfish_Main: '#8fb0c2', Goldfish_Fins: '#c4d8e0', Goldfish_Light: '#eef4f2' } },
  { id: 'dace', name: 'Blossom Dace', water: 'lake', weight: 5, pull: 0.38, note: 'Collects fallen petals. Has quite a few.', model: 'CardinalFish', paint: { CardinalFish_Main: '#ef9db4', CardinalFish_Fins: '#e07a98', CardinalFish_Light: '#fff0f0' } },
  { id: 'mirror', name: 'Mirror Bream', water: 'lake', weight: 3, pull: 0.46, note: 'You can see the mountain in its side.', model: 'Tuna', paint: { Tuna_Main: '#dfe8ef', Tuna_Top: '#8d9db0', Tuna_Dark: '#6f8096', Tuna_Fins: '#a9b8c8' } },
  { id: 'kimono', name: 'Kimono Carp', water: 'lake', weight: 1.5, pull: 0.53, note: 'No two patterns alike, and it knows.', model: 'Goldfish', paint: { Goldfish_Main: '#ee5b33', Goldfish_Fins: '#fff6ec', Goldfish_Light: '#ffffff' } },
  { id: 'herring', name: 'Frost Herring', water: 'fjord', weight: 5, pull: 0.38, note: 'Jingles faintly in very cold weather.', model: 'FlowerHorn', paint: { FlowerHorn_Main: '#9cc6dd', FlowerHorn_Fins: '#d9eef8', FlowerHorn_Dark: '#6d9dbb' } },
  { id: 'cod', name: 'Lamplight Cod', water: 'fjord', weight: 3, pull: 0.47, note: 'Swims toward cabin windows at night.', model: 'ArmoredCatfish', paint: { ArmoredCatfish_Main: '#c9a55c', ArmoredCatfish_Light: '#f5e8c4' } },
  { id: 'salmon', name: 'Aurora Salmon', water: 'fjord', weight: 1.5, pull: 0.54, note: 'Swallowed a piece of the sky, they say.', model: 'ParrotFish', paint: { ParrotFish_Main: '#4cc4a2', ParrotFish_Fins: '#9a7be0', ParrotFish_Light: '#d6c6f2' } },
  { id: 'snapper', name: 'Mango Snapper', water: 'lagoon', weight: 5, pull: 0.4, note: 'Always hungry. Smells faintly of fruit.', model: 'RedSnapper', paint: { RedSnapper_Main: '#f7a531', RedSnapper_Fins: '#f07c2e', RedSnapper_Light: '#ffe9a8' } },
  { id: 'wrasse', name: 'Paintbrush Wrasse', water: 'lagoon', weight: 3, pull: 0.46, note: 'Left some of its colours on the reef.', model: 'ButterflyFish', paint: { Butterfly_Main: '#2cb3c4', Butterfly_Light: '#ffb48f', Butterfly_Dark: '#e8604c' } },
  { id: 'moonfish', name: 'Little Moonfish', water: 'lagoon', weight: 1.5, pull: 0.54, note: 'Round, bright, and up far too late.', model: 'Sunfish', paint: { SunFish_Main: '#d5daf0', SunFish_Dark: '#a5add2' } },
  { id: 'thistle', name: 'Thistle Charr', water: 'loch', weight: 5, pull: 0.39, note: 'Prickly fins, soft heart.', model: 'Betta', paint: { Betta_Main: '#7d5fa8', Betta_Fins: '#c79be0' } },
  { id: 'flounder', name: 'Peat Flounder', water: 'loch', weight: 3, pull: 0.46, note: 'Lies flat and thinks about peat.', model: 'Flatfish', paint: { Flatfish_Main: '#a5764a', Flatfish_Fins: '#7a5233', Flatfish_Light: '#ecd9ba' } },
  { id: 'tartan', name: 'Tartan Pike', water: 'loch', weight: 1.5, pull: 0.54, note: 'Belongs to a very old clan of fish.', model: 'Humphead', paint: { Humphead_Main: '#2f7a5c', Humphead_Fins: '#c8453f', Humphead_Dark: '#1f3f5c' } },
];

/** What each fish turns into at the campfire. */
export const DISHES: Record<string, { name: string; note: string }> = {
  perch: { name: 'Butter perch', note: 'Tastes like the first day of a holiday.' },
  carp: { name: 'Mossy chowder', note: 'Thick enough to stand a spoon in.' },
  koi: { name: 'Lantern skewers', note: 'Best eaten while the light goes.' },
  trout: { name: 'Campfire trout', note: 'Lemon, thyme, a little smoke.' },
  char: { name: 'Ember char on toast', note: 'Crisp at the edges, like the fire.' },
  grayling: { name: 'Silver parcel', note: 'Baked in leaves, opened like a letter.' },
  dace: { name: 'Blossom rice bowl', note: 'With one petal on top. It fell there.' },
  mirror: { name: 'Mountain broth', note: 'Clear as a cold morning.' },
  kimono: { name: 'Miso grilled carp', note: 'Haru says it needs more tea.' },
  herring: { name: 'Herring and potatoes', note: 'What everyone here grew up on.' },
  cod: { name: 'Lamplight stew', note: 'It steams up the cabin windows.' },
  salmon: { name: 'Aurora salmon', note: 'It shimmers a bit. That is normal.' },
  snapper: { name: 'Mango snapper', note: 'Sweet, sour, gone in a minute.' },
  wrasse: { name: 'Coconut wrasse curry', note: 'Luz did not drink this coconut.' },
  moonfish: { name: 'Moonfish kinilaw', note: 'Bright with lime. Good at midnight.' },
  thistle: { name: 'Charr and oatcakes', note: 'Three oatcakes. All right, four.' },
  flounder: { name: 'Smoky flounder', note: 'The peat was thinking about you too.' },
  tartan: { name: 'Clan pie', note: 'The recipe is secret. It is mostly butter.' },
};
export type Doneness = 'soft' | 'golden' | 'toasty';
/** Cooking takes about nine seconds and cannot go wrong: left alone, the dish just comes off toasty. */
export class Cooking {
  fish: Fish | null = null;
  heat = 0;
  start(fish: Fish) { this.fish = fish; this.heat = 0; }
  stop() { this.fish = null; }
  get doneness(): Doneness { return this.heat < 0.5 ? 'soft' : this.heat < 0.8 ? 'golden' : 'toasty'; }
  /** True once the dish has had all the heat it needs. */
  update(dt: number) {
    if (!this.fish) return false;
    this.heat = Math.min(1, this.heat + dt * 0.115);
    return this.heat >= 1;
  }
}

export const KINDS_FOR_BRIDGE = 3;
export const STICKS_FOR_FIRE = 3;

const CAST_TIME = 0.7;
const BITE_WINDOW = 2;
const REEL_SPEED = 0.26;
const EASE_SPEED = 0.8;

/** Kinds not caught yet bite three times as often, so the logbook fills without grinding. */
export function pickFish(water: Water, found: ReadonlySet<string>, rng: () => number): Fish {
  const here = FISH.filter((f) => f.water === water);
  const weight = (f: Fish) => f.weight * (found.has(f.id) ? 1 : 3);
  let roll = rng() * here.reduce((sum, f) => sum + weight(f), 0);
  return here.find((f) => (roll -= weight(f)) < 0) ?? here[0];
}

export class Fishing {
  phase: Phase = 'idle';
  /** Seconds left in the current phase. */
  timer = 0;
  progress = 0;
  tension = 0;
  fish: Fish = FISH[0];

  constructor(private rng: () => number = Math.random) {}

  cast(water: Water, found: ReadonlySet<string>) {
    if (this.phase !== 'idle') return;
    this.fish = pickFish(water, found, this.rng);
    this.phase = 'casting';
    this.timer = CAST_TIME;
  }

  get castProgress() {
    return this.phase === 'casting' ? 1 - this.timer / CAST_TIME : 1;
  }

  /** Clicking before the bite does nothing, on purpose: no penalty for being eager. */
  hook() {
    if (this.phase !== 'bite') return;
    this.phase = 'reeling';
    this.progress = 0;
    this.tension = 0.15;
  }

  cancel() {
    this.phase = 'idle';
  }

  update(dt: number, holding: boolean): FishEvent {
    if (this.phase === 'idle') return null;
    if (this.phase === 'reeling') {
      if (holding) {
        this.tension += this.fish.pull * dt;
        this.progress += REEL_SPEED * dt;
      } else {
        this.tension = Math.max(0, this.tension - EASE_SPEED * dt);
      }
      if (this.progress >= 1) return this.end('caught');
      if (this.tension >= 1) return this.end('slipped');
      return null;
    }
    this.timer -= dt;
    if (this.timer > 0) return null;
    if (this.phase === 'casting') {
      this.phase = 'waiting';
      this.timer = 2 + this.rng() * 3;
      return 'splash';
    }
    if (this.phase === 'waiting') {
      this.phase = 'bite';
      this.timer = BITE_WINDOW;
      return 'bite';
    }
    return this.end('missed');
  }

  private end(event: FishEvent) {
    this.phase = 'idle';
    return event;
  }
}
