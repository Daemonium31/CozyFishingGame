import { FINE, FISH, SKIES, type Forecast } from './rules';
import { band, REGIONS, RENAMED, type Dial } from './stations';
import { placeById, PLACES, type PlaceId } from './places';

const KEY = 'cozy-fishing';
export const SPOTS = PLACES.flatMap((p) => p.spots.map((s) => s.name));
export const FRIENDS = [...PLACES.flatMap((p) => p.locals.map((l) => l.name)), 'Biscuit'];
export const stickId = (place: PlaceId, i: number) => `${place}:${i}`;
const STICK_IDS = PLACES.flatMap((p) => p.sticks.map((_, i) => stickId(p.id, i)));

/** The bridge is not stored: it follows from how many kinds of fish are found. */
export interface Save { at: PlaceId; found: string[]; places: string[]; friends: string[]; sticks: string[]; fires: PlaceId[];
  /** Fish kept for the pan, by kind. */ basket: Record<string, number>; cooked: string[];
  /** Light graphics, if the player chose. Otherwise the game decides. */ light: boolean | null;
  /** Seeing through your own eyes. */ inside: boolean;
  /** Longest of each kind, in centimetres. */ records: Record<string, number>;
  weather: Forecast; radio: Dial }
export const BASKET_ROOM = 9;

/** Keeps only what the game knows, so an old or damaged save can never break it. */
export function parseSave(text: string | null): Save {
  let raw: Record<string, unknown> = {};
  try { raw = JSON.parse(text ?? '') ?? {}; } catch { /* no save yet, or unreadable: start fresh */ }
  const known = <T>(all: T[], value: unknown) => all.filter((x) => Array.isArray(value) && value.includes(x));
  // The first version only had the home valley: numbered sticks and one fire.
  const sticks = Array.isArray(raw.sticks) ? raw.sticks.map((s) => (typeof s === 'number' ? stickId('home', s) : s)) : [];
  const fires = raw.fires ?? (raw.fireLit === true ? ['home'] : []);
  const between = (v: unknown, low: number, high: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : or);
  const part = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const w = part(raw.weather), d = part(raw.radio), long = part(raw.records);
  const region = REGIONS.find((k) => k === d.region) ?? RENAMED[String(d.region)] ?? 'Jakarta';
  const kept = (raw.basket && typeof raw.basket === 'object' ? raw.basket : {}) as Record<string, unknown>;
  return {
    basket: Object.fromEntries(FISH.flatMap((f) => { const n = Math.min(BASKET_ROOM, Math.floor(Number(kept[f.id]))); return n > 0 ? [[f.id, n]] : []; })),
    cooked: known(FISH.map((f) => f.id), raw.cooked),
    light: typeof raw.light === 'boolean' ? raw.light : null,
    inside: raw.inside === true,
    records: Object.fromEntries(FISH.flatMap((f) => (typeof long[f.id] === 'number' && (long[f.id] as number) > 0 ? [[f.id, Math.min(f.size[1], long[f.id] as number)]] : []))),
    weather: { sky: SKIES.find((k) => k === w.sky) ?? FINE.sky, strength: between(w.strength, 0, 1, FINE.strength), wind: between(w.wind, 0, 1, FINE.wind), auto: w.auto === true },
    radio: { on: d.on === true, region, fm: between(d.fm, ...band(region), 99.1), volume: between(d.volume, 0, 1, 0.6), live: d.live !== false },
    at: placeById(raw.at)?.id ?? 'home',
    found: known(FISH.map((f) => f.id), raw.found),
    places: known(SPOTS, raw.places),
    friends: known(FRIENDS, raw.friends),
    sticks: known(STICK_IDS, sticks),
    fires: known(PLACES.map((p) => p.id), fires),
  };
}

// Browsers can block storage (private windows, full disk). The game then plays on without saving.
export function load(): Save {
  try { return parseSave(localStorage.getItem(KEY)); } catch { return parseSave(null); }
}
export function store(save: Save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* see above */ }
}
