export type Water = 'pond' | 'stream' | 'lake' | 'fjord' | 'lagoon' | 'loch';
export type Phase = 'idle' | 'casting' | 'waiting' | 'bite' | 'reeling';
export type FishEvent = 'splash' | 'bite' | 'missed' | 'slipped' | 'caught' | null;

export interface Fish {
  latin: string;
  id: string;
  name: string;
  water: Water;
  /** Relative chance of biting. */
  weight: number;
  /** Line tension gained per second while reeling. */
  pull: number;
  note: string;
  /** Shortest and longest, in centimetres. */
  size: [number, number];
  /** Only comes up in this weather. */
  when?: Sky[];
}

// ---------- Weather ----------
export const SKIES = ['clear', 'cloudy', 'rain', 'storm', 'fog', 'snow'] as const;
export type Sky = (typeof SKIES)[number];
/** What you asked the sky for. `strength` and `wind` run from 0 to 1. With `auto` it changes by itself. */
export interface Forecast { sky: Sky; strength: number; wind: number; auto: boolean }
export const FINE: Forecast = { sky: 'clear', strength: 0.5, wind: 0.3, auto: false };
export const SKY_NAMES: Record<Sky, string> = { clear: 'Sunny', cloudy: 'Cloudy', rain: 'Rain', storm: 'Storm', fog: 'Fog', snow: 'Snow' };

/** What the weather does to you. Everything is a multiplier, where 1 means "as on a fine day". */
export function effects({ sky, strength: s, wind }: Forecast) {
  return {
    /** Time until a bite. */ wait: { clear: 1, cloudy: 0.85, rain: 1 - s * 0.45, storm: 0.5, fog: 1, snow: 1 + s * 0.4 }[sky],
    /** How hard fish pull. */ pull: 1 + Math.max(0, wind - 0.3) * 0.35 + (sky === 'storm' ? 0.15 : 0),
    /** Chance of the rarer kinds. */ shy: sky === 'fog' ? 1 + s * 2 : 1,
    /** Speed of cooking. 0 means the fire is out. */ cook: { clear: 1, cloudy: 1, rain: 1 - s * 0.45, storm: 0, fog: 1, snow: 1 - s * 0.3 }[sky],
    /** Walking speed. */ pace: { clear: 1, cloudy: 1, rain: 1, storm: 0.9, fog: 1, snow: 1 - s * 0.28 }[sky],
    /** Tyres on the road. */ grip: { clear: 1, cloudy: 1, rain: 1 - s * 0.4, storm: 0.5, fog: 1, snow: 1 - s * 0.68 }[sky],
  };
}
/** The same, in words, for the weather panel. */
export function outlook(f: Forecast): string[] {
  const e = effects(f), out: string[] = [];
  if (e.wait < 1) out.push('Fish bite sooner.');
  if (e.wait > 1) out.push('Fish are sleepy and bite later.');
  if (e.shy > 1) out.push('Shy, rare fish come closer. You cannot see far.');
  if (e.pull > 1.04) out.push('The line pulls harder, so let go more often.');
  if (!e.cook) out.push('The campfire goes out. Light it again once the storm has passed.');
  else if (e.cook < 0.95) out.push('The fire burns low and cooking takes longer.');
  if (e.pace < 0.95) out.push('Walking is slower.');
  if (e.grip < 0.95) out.push('The road is slippery.');
  return out.length ? out : ['A calm day. Everything works as usual.'];
}

export const FISH: Fish[] = [
  { id: 'perch', name: 'European Perch', latin: 'Perca fluviatilis', water: 'pond', weight: 5, pull: 0.36, note: 'Hides its stripes among the reeds and hunts in small groups.', size: [15, 40] },
  { id: 'carp', name: 'Common Carp', latin: 'Cyprinus carpio', water: 'pond', weight: 3, pull: 0.46, note: 'Feels for food with its whiskers. Can live for decades.', size: [40, 80] },
  { id: 'koi', name: 'Kohaku Koi', latin: 'Cyprinus rubrofuscus', water: 'pond', weight: 1.5, pull: 0.50, note: 'A garden carp, first bred by rice farmers in Japan. No two are alike.', size: [35, 70] },
  { id: 'reed', name: 'Northern Pike', latin: 'Esox lucius', water: 'pond', weight: 4, pull: 0.50, note: 'Waits without moving among the plants, then strikes.', size: [40, 100] },
  { id: 'drizzle', name: 'European Eel', latin: 'Anguilla anguilla', water: 'pond', weight: 2, pull: 0.46, note: 'Sets off for the Sargasso Sea on dark, wet nights.', size: [45, 85], when: ['rain', 'storm'] },
  { id: 'trout', name: 'Brown Trout', latin: 'Salmo trutta', water: 'stream', weight: 5, pull: 0.42, note: 'Every one wears its own pattern of spots.', size: [20, 55] },
  { id: 'char', name: 'Brook Trout', latin: 'Salvelinus fontinalis', water: 'stream', weight: 3, pull: 0.44, note: 'Really a char. Look for the white edges on its fins.', size: [20, 45] },
  { id: 'grayling', name: 'Grayling', latin: 'Thymallus thymallus', water: 'stream', weight: 1.5, pull: 0.46, note: 'The great fin is for showing off. It is said to smell of thyme.', size: [25, 48] },
  { id: 'fern', name: 'Common Minnow', latin: 'Phoxinus phoxinus', water: 'stream', weight: 4, pull: 0.36, note: 'Small, and never alone. The shoal looks out for everyone.', size: [6, 12] },
  { id: 'mist', name: 'Zander', latin: 'Sander lucioperca', water: 'stream', weight: 2, pull: 0.50, note: 'Its eyes gather faint light, so it hunts when others cannot see.', size: [40, 80], when: ['fog'] },
  { id: 'dace', name: 'Japanese Dace', latin: 'Pseudaspius hakonensis', water: 'lake', weight: 5, pull: 0.38, note: 'Ugui in Japanese. Puts on red stripes in spring.', size: [20, 42] },
  { id: 'mirror', name: 'White Crucian Carp', latin: 'Carassius cuvieri', water: 'lake', weight: 3, pull: 0.45, note: 'Comes from Lake Biwa and sieves tiny algae from the water.', size: [20, 42] },
  { id: 'kimono', name: 'Cherry Salmon', latin: 'Oncorhynchus masou', water: 'lake', weight: 1.5, pull: 0.52, note: 'Sakura-masu in Japanese, named after the cherry blossom.', size: [35, 62] },
  { id: 'paper', name: 'Ayu Sweetfish', latin: 'Plecoglossus altivelis', water: 'lake', weight: 4, pull: 0.38, note: 'Grazes on stones and smells of melon or cucumber.', size: [14, 28] },
  { id: 'rainbell', name: 'Amur Catfish', latin: 'Silurus asotus', water: 'lake', weight: 2, pull: 0.48, note: 'Namazu in Japanese. In old stories its tail shakes the earth.', size: [30, 60], when: ['rain', 'storm'] },
  { id: 'herring', name: 'Atlantic Herring', latin: 'Clupea harengus', water: 'fjord', weight: 5, pull: 0.38, note: 'Travels in enormous shoals that turn as one.', size: [20, 36] },
  { id: 'cod', name: 'Atlantic Cod', latin: 'Gadus morhua', water: 'fjord', weight: 3, pull: 0.50, note: 'Tastes the sea bed with the single whisker on its chin.', size: [40, 110] },
  { id: 'salmon', name: 'Atlantic Salmon', latin: 'Salmo salar', water: 'fjord', weight: 1.5, pull: 0.55, note: 'Finds the river where it was born by its smell.', size: [60, 105] },
  { id: 'harbour', name: 'Haddock', latin: 'Melanogrammus aeglefinus', water: 'fjord', weight: 4, pull: 0.44, note: 'People call the dark mark on its shoulder a thumbprint.', size: [30, 70] },
  { id: 'snowlight', name: 'Arctic Char', latin: 'Salvelinus alpinus', water: 'fjord', weight: 2, pull: 0.48, note: 'Lives farther north than any other freshwater fish.', size: [25, 60], when: ['snow'] },
  { id: 'snapper', name: 'Mangrove Red Snapper', latin: 'Lutjanus argentimaculatus', water: 'lagoon', weight: 5, pull: 0.46, note: 'Grows up among mangrove roots, then moves out to the reef.', size: [35, 80] },
  { id: 'wrasse', name: 'Moon Wrasse', latin: 'Thalassoma lunare', water: 'lagoon', weight: 3, pull: 0.42, note: 'Named after the yellow crescent in its tail.', size: [12, 30] },
  { id: 'moonfish', name: 'Moonfish', latin: 'Mene maculata', water: 'lagoon', weight: 1.5, pull: 0.44, note: 'Thin as a plate. Bilong-bilong, as people here call it.', size: [15, 28] },
  { id: 'banner', name: 'Moorish Idol', latin: 'Zanclus cornutus', water: 'lagoon', weight: 4, pull: 0.40, note: 'The only living member of its whole family.', size: [13, 21] },
  { id: 'thunder', name: 'Giant Trevally', latin: 'Caranx ignobilis', water: 'lagoon', weight: 2, pull: 0.55, note: 'Talakitok in Filipino. Hunts where the waves break hardest.', size: [50, 130], when: ['storm'] },
  { id: 'thistle', name: 'Grey Gurnard', latin: 'Eutrigla gurnardus', water: 'loch', weight: 5, pull: 0.40, note: 'Walks along the bottom on finger-like fin rays, and grunts.', size: [20, 40] },
  { id: 'flounder', name: 'European Flounder', latin: 'Platichthys flesus', water: 'loch', weight: 3, pull: 0.44, note: 'Starts life upright. Then one eye moves over to join the other.', size: [20, 45] },
  { id: 'tartan', name: 'Atlantic Mackerel', latin: 'Scomber scombrus', water: 'loch', weight: 1.5, pull: 0.52, note: 'Has no swim bladder, so it never stops swimming.', size: [25, 42] },
  { id: 'bramble', name: 'Ballan Wrasse', latin: 'Labrus bergylta', water: 'loch', weight: 4, pull: 0.44, note: 'All are born female. A few of the oldest turn male.', size: [25, 50] },
  { id: 'haar', name: 'Pollack', latin: 'Pollachius pollachius', water: 'loch', weight: 2, pull: 0.50, note: 'Big eyes for dim water. The line on its side bends over the fin.', size: [35, 75], when: ['fog'] },
];

/** What each fish turns into at the campfire. */
export const DISHES: Record<string, { name: string; note: string }> = {
  perch: { name: 'Butter perch', note: 'Tastes like the first day of a holiday.' },
  carp: { name: 'Mossy chowder', note: 'Thick enough to stand a spoon in.' },
  koi: { name: 'Garden pond pie', note: 'Mostly peas. The koi went back in the water.' },
  trout: { name: 'Campfire trout', note: 'Lemon, thyme, a little smoke.' },
  char: { name: 'Ember char on toast', note: 'Crisp at the edges, like the fire.' },
  grayling: { name: 'Silver parcel', note: 'Baked in leaves, opened like a letter.' },
  dace: { name: 'Blossom rice bowl', note: 'With one petal on top. It fell there.' },
  mirror: { name: 'Mountain broth', note: 'Clear as a cold morning.' },
  kimono: { name: 'Miso grilled salmon', note: 'Haru says it needs more tea.' },
  herring: { name: 'Herring and potatoes', note: 'What everyone here grew up on.' },
  cod: { name: 'Lamplight stew', note: 'It steams up the cabin windows.' },
  salmon: { name: 'Aurora salmon', note: 'It shimmers a bit. That is normal.' },
  snapper: { name: 'Mango snapper', note: 'Sweet, sour, gone in a minute.' },
  wrasse: { name: 'Coconut wrasse curry', note: 'Luz did not drink this coconut.' },
  moonfish: { name: 'Moonfish kinilaw', note: 'Bright with lime. Good at midnight.' },
  thistle: { name: 'Gurnard and oatcakes', note: 'Three oatcakes. All right, four.' },
  flounder: { name: 'Smoky flounder', note: 'The peat was thinking about you too.' },
  tartan: { name: 'Clan pie', note: 'The recipe is secret. It is mostly butter.' },
  reed: { name: 'Pike dumplings', note: 'A river classic. Mind the bones.' },
  drizzle: { name: 'Eel on a rainy evening', note: 'Sticky, smoky, and worth the wait.' },
  fern: { name: 'Crispy minnows', note: 'One bite each. Nobody counts.' },
  mist: { name: 'Zander in white sauce', note: 'Pale as the morning it came from.' },
  paper: { name: 'Salt-grilled ayu', note: 'On a stick, as if it were still swimming.' },
  rainbell: { name: 'Catfish hot pot', note: 'The table only shakes a little.' },
  harbour: { name: 'Harbour fish cakes', note: 'Ingrid wants the recipe back.' },
  snowlight: { name: 'Arctic char gratin', note: 'Golden outside, winter inside.' },
  banner: { name: 'Banana-leaf parcel', note: 'Mostly rice. The idol swam home.' },
  thunder: { name: 'Trevally in tamarind soup', note: 'Sinigang, for stormy days.' },
  bramble: { name: 'Wrasse with brambles', note: 'Sticky fingers all round.' },
  haar: { name: 'Pollack and leek pot', note: 'Fogs up your glasses.' },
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
  update(dt: number, fire = 1) {
    if (!this.fish) return false;
    this.heat = Math.min(1, this.heat + dt * 0.115 * fire);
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
export function pickFish(water: Water | readonly string[], found: ReadonlySet<string>, rng: () => number, weather: Forecast = FINE): Fish {
  const here = FISH.filter((f) => (typeof water === 'string' ? f.water === water : water.includes(f.id)) && (!f.when || f.when.includes(weather.sky))), { shy } = effects(weather);
  // In its own weather a fish is easy to meet, since that weather may not last.
  const weight = (f: Fish) => (f.when ? 6 : f.weight < 2 ? f.weight * shy : f.weight) * (found.has(f.id) ? 1 : 3);
  let roll = rng() * here.reduce((sum, f) => sum + weight(f), 0);
  return here.find((f) => (roll -= weight(f)) < 0) ?? here[0];
}

/** Most are middling. Now and then there is a big one. */
export const lengthOf = ({ size: [a, b] }: Fish, roll: number, luck: number) => Math.round((a + (b - a) * (0.2 + roll * 0.35 + luck ** 5 * 0.45)) * 10) / 10;

export class Fishing {
  phase: Phase = 'idle';
  /** Seconds left in the current phase. */
  timer = 0;
  progress = 0;
  tension = 0;
  fish: Fish = FISH[0];
  /** Centimetres. */
  length = 0;
  weather: Forecast = FINE;

  constructor(private rng: () => number = Math.random) {}

  cast(water: Water | readonly string[], found: ReadonlySet<string>) {
    if (this.phase !== 'idle') return;
    this.fish = pickFish(water, found, this.rng, this.weather);
    this.length = lengthOf(this.fish, this.rng(), this.rng());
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
        this.tension += this.fish.pull * effects(this.weather).pull * dt;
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
      this.timer = (2 + this.rng() * 3) * effects(this.weather).wait;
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
