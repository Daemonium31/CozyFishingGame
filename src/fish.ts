import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dress } from './art';
import type { Fish } from './rules';

/** Markings: [kind, colour, how many along the body, from and to (belly 0, back 1), from and to (nose 0, tail 1), strength]. */
type Mark = [(typeof MARKS)[number], string, number, number, number, number, number, number];
const MARKS = ['none', 'spots', 'bars', 'lines', 'patches', 'marble', 'waves', 'rings', 'thumb'] as const;
/** A fin along the back or belly: from, to, height in front and behind, how far it leans back, colour, spiny. */
type Fin = [number, number, number, number, number, string?, boolean?];
interface Shape {
  /** Height above and below the middle line at nine even steps from nose to tail, as a part of the body length. */ top: number[]; under: number[];
  wide: number; back: string; side: string; belly: string; fin: string;
  dorsal: Fin[]; anal: Fin[];
  /** Length, half height, and fork: 1 is deeply forked, 0 straight, below 0 rounded. */ tail: [number, number, number, string?];
  eye: [number, string]; marks?: Mark[];
  /** Rows of scales you can see along the body, and how silvery the skin is. */ scales?: number; shine: number;
  /** Side fins: place, length, colour. Belly fins: place, length. */ pec?: [number, number, string?]; pelvic?: [number, number] | null;
  /** White front edges on the lower fins. */ edge?: string; whiskers?: number; adipose?: boolean; flat?: boolean;
}
const TROUT = { top: [.01, .075, .112, .128, .124, .106, .08, .055, .05], under: [.01, .062, .098, .114, .114, .096, .066, .046, .044], wide: .15, dorsal: [[.44, .58, .1, .055, .5]] as Fin[], anal: [[.72, .81, .09, .035, .5]] as Fin[], tail: [.17, .13, .22] as Shape['tail'], adipose: true };
const COD = { top: [.01, .085, .125, .13, .115, .088, .062, .04, .03], under: [.01, .075, .115, .128, .112, .08, .055, .038, .03], wide: .16, anal: [[.5, .66, .075, .03, .4], [.7, .86, .06, .025, .4]] as Fin[], tail: [.13, .1, .05] as Shape['tail'] };
const CARP = { top: [.015, .09, .165, .195, .185, .15, .11, .07, .06], under: [.015, .07, .11, .13, .13, .115, .085, .06, .055], wide: .18, dorsal: [[.38, .74, .12, .055, .3]] as Fin[], anal: [[.76, .86, .1, .04, .5]] as Fin[], tail: [.24, .17, .6] as Shape['tail'] };

/** Drawn from photographs of the real animals. */
const LOOKS: Record<string, Shape> = {
  perch: { top: [.01, .09, .155, .182, .165, .135, .095, .055, .045], under: [.01, .06, .1, .125, .125, .105, .065, .045, .04], wide: .15, back: '#4f5a2c', side: '#9aa150', belly: '#f0ead0', fin: '#d9532c', dorsal: [[.3, .58, .15, .05, .2, '#7d8258', true], [.6, .77, .1, .045, .3, '#8d8f58']], anal: [[.68, .8, .1, .04, .4]], tail: [.18, .13, .35], eye: [.021, '#e0a23a'], marks: [['bars', '#2b3318', 7, .25, 1, .22, .95, .85]], scales: 44, shine: .3 },
  carp: { ...CARP, back: '#5d4f28', side: '#b08f45', belly: '#f0dfae', fin: '#8a5a34', eye: [.018, '#c99a3a'], scales: 24, shine: .45, whiskers: .06 },
  koi: { ...CARP, top: CARP.top.map((v) => v * .82), under: CARP.under.map((v) => v * .92), back: '#fbf6ec', side: '#fdf9f2', belly: '#ffffff', fin: '#fbf3e6', eye: [.016, '#3a3230'], marks: [['patches', '#e2451f', 6, .3, 1, 0, 1, 1]], scales: 26, shine: .55, whiskers: .05 },
  reed: { top: [.012, .038, .062, .082, .086, .086, .084, .046, .034], under: [.012, .034, .06, .078, .082, .076, .062, .038, .034], wide: .11, back: '#3f4f2a', side: '#6f7f40', belly: '#efe9cf', fin: '#a9743a', dorsal: [[.73, .86, .09, .06, .5]], anal: [[.76, .87, .08, .05, .5]], tail: [.15, .12, .5], eye: [.016, '#e2b53a'], marks: [['spots', '#d9d58a', 19, .2, .86, .16, 1, .9]], shine: .25, pec: [.29, .08], pelvic: [.55, .08] },
  drizzle: { top: [.006, .026, .034, .036, .036, .034, .03, .02, .004], under: [.006, .026, .034, .036, .036, .034, .03, .02, .004], wide: .062, back: '#3b3d24', side: '#6f6a36', belly: '#e0d08a', fin: '#5d5a34', dorsal: [[.3, 1, .02, .03, 0]], anal: [[.44, 1, .02, .03, 0]], tail: [.02, .012, -.5], eye: [.008, '#c9a83a'], shine: .55, pec: [.14, .045], pelvic: null },
  trout: { ...TROUT, back: '#5a4a26', side: '#a9853f', belly: '#f3e3b0', fin: '#a88442', eye: [.018, '#c9a24a'], marks: [['spots', '#2c2116', 21, .42, 1, .1, .95, .9], ['rings', '#b8321e', 14, .3, .62, .25, .95, .95]], shine: .35 },
  char: { ...TROUT, back: '#33402a', side: '#6a5a34', belly: '#e2622c', fin: '#d9542c', edge: '#fbf6ec', eye: [.018, '#c9a24a'], marks: [['marble', '#c9b563', 13, .66, 1, .12, .95, .8], ['rings', '#d8402c', 13, .3, .66, .22, .95, 1]], shine: .3, tail: [.16, .13, .08] },
  grayling: { ...TROUT, top: [.01, .07, .115, .135, .128, .105, .078, .05, .042], back: '#5d6a6c', side: '#b4bdb4', belly: '#f5f0e2', fin: '#b56a4a', dorsal: [[.3, .56, .13, .19, .55, '#8a3a4c']], tail: [.19, .14, .65], eye: [.02, '#d9b65a'], marks: [['lines', '#77858a', 12, .2, .95, .24, .97, .35], ['spots', '#23282b', 17, .5, .85, .24, .5, .85]], scales: 40, shine: .85 },
  fern: { top: [.012, .062, .092, .1, .095, .08, .062, .045, .04], under: [.012, .055, .085, .098, .092, .072, .052, .04, .036], wide: .13, back: '#56562e', side: '#a99a5a', belly: '#f1e6c6', fin: '#c9a878', dorsal: [[.5, .6, .1, .04, .5]], anal: [[.66, .75, .09, .035, .5]], tail: [.18, .11, .5], eye: [.024, '#e2c25a'], marks: [['bars', '#34351f', 15, .42, .72, .2, 1, .7], ['lines', '#d9b04a', 3, .6, .78, .2, 1, .4]], shine: .4 },
  mist: { top: [.01, .06, .095, .112, .108, .09, .07, .05, .042], under: [.01, .055, .085, .1, .1, .082, .06, .044, .038], wide: .125, back: '#5a6048', side: '#a3a486', belly: '#f3f0e2', fin: '#9a9a78', dorsal: [[.3, .54, .12, .05, .2, '#8d8f70', true], [.58, .8, .1, .05, .35, '#8d8f70']], anal: [[.66, .77, .09, .04, .4]], tail: [.18, .14, .4], eye: [.024, '#d8dcd2'], marks: [['bars', '#4d5240', 9, .5, 1, .22, .95, .6]], scales: 52, shine: .55 },
  dace: { top: [.012, .065, .1, .115, .11, .092, .07, .05, .043], under: [.012, .058, .088, .1, .098, .08, .056, .042, .038], wide: .125, back: '#3f4a48', side: '#b9b89a', belly: '#f7f0dc', fin: '#c98a4a', dorsal: [[.48, .58, .11, .04, .5]], anal: [[.68, .78, .09, .035, .5]], tail: [.2, .13, .6], eye: [.02, '#dcbf62'], marks: [['lines', '#d8492c', 2.6, .1, .62, .1, 1, .85]], scales: 42, shine: .6 },
  mirror: { ...CARP, top: [.012, .1, .195, .235, .22, .175, .12, .07, .058], under: [.012, .075, .125, .15, .15, .128, .092, .06, .052], wide: .16, back: '#6d7466', side: '#ced2c6', belly: '#fbfaf2', fin: '#8d9488', eye: [.021, '#e6d9a0'], scales: 24, shine: 1 },
  kimono: { ...TROUT, top: TROUT.top.map((v) => v * 1.06), back: '#4c5f62', side: '#c9ccc4', belly: '#fbf6f2', fin: '#8d8f8c', eye: [.018, '#d9c27a'], marks: [['patches', '#d98a94', 4.2, .15, .72, .22, .95, .6], ['spots', '#2c3436', 26, .8, 1, .1, .95, .7]], shine: .85, tail: [.17, .14, .35] },
  paper: { ...TROUT, top: [.012, .06, .086, .096, .094, .082, .064, .045, .038], under: [.012, .055, .078, .09, .09, .078, .055, .038, .034], wide: .1, back: '#59623a', side: '#c2bf82', belly: '#fbf8ea', fin: '#d9c46a', dorsal: [[.44, .56, .13, .07, .5]], anal: [[.62, .82, .08, .04, .4]], tail: [.18, .13, .6], eye: [.019, '#e2cf72'], marks: [['thumb', '#f2c832', .05, .55, 0, .29, 0, .95]], shine: .75 },
  rainbell: { top: [.03, .062, .076, .08, .074, .062, .05, .034, .018], under: [.03, .07, .1, .098, .08, .064, .05, .034, .018], wide: .17, back: '#3d3f30', side: '#6d6b4c', belly: '#ece6cc', fin: '#55553c', dorsal: [[.27, .31, .08, .05, .3]], anal: [[.42, .98, .055, .03, .1]], tail: [.1, .06, -.3], eye: [.009, '#c9b65a'], marks: [['marble', '#2b2c22', 8, .35, 1, 0, 1, .7]], shine: .5, whiskers: .24, pec: [.2, .1], pelvic: [.38, .05] },
  herring: { top: [.012, .06, .09, .102, .1, .086, .064, .042, .034], under: [.012, .06, .095, .112, .112, .092, .062, .038, .034], wide: .085, back: '#2f5570', side: '#c3d2d6', belly: '#fbfdfb', fin: '#aab4b4', dorsal: [[.46, .58, .09, .035, .5]], anal: [[.72, .86, .035, .02, .4]], tail: [.2, .14, .9], eye: [.024, '#e8e2c0'], scales: 40, shine: 1 },
  cod: { ...COD, back: '#6a5a34', side: '#a08a55', belly: '#f7f1e2', fin: '#8d7848', dorsal: [[.27, .42, .1, .03, .4], [.45, .64, .085, .03, .4], [.68, .85, .07, .025, .4]], eye: [.022, '#c9b27a'], marks: [['marble', '#5a4826', 15, .4, 1, .08, .97, .75]], shine: .25, whiskers: -.05 },
  salmon: { ...TROUT, top: [.008, .062, .1, .118, .115, .098, .072, .048, .042], under: [.008, .056, .092, .112, .11, .09, .06, .04, .038], back: '#3a5262', side: '#c6cfd0', belly: '#fdfdf8', fin: '#5e6a70', dorsal: [[.45, .57, .1, .04, .5]], tail: [.17, .14, .42], eye: [.014, '#d6cfa0'], marks: [['spots', '#1f2a30', 17, .62, 1, .06, .8, .85]], scales: 58, shine: 1 },
  harbour: { ...COD, back: '#4f4a58', side: '#a7a6ae', belly: '#fbfaf6', fin: '#6a6672', dorsal: [[.27, .4, .19, .02, .55], [.44, .64, .085, .03, .4], [.68, .85, .07, .025, .4]], tail: [.15, .12, .4], eye: [.026, '#d6d0c4'], marks: [['thumb', '#1f1c26', .042, .66, 0, .34, 0, .95], ['thumb', '#1f1c26', -1, .7, 0, .5, 0, .8]], shine: .7, whiskers: -.02 },
  snowlight: { ...TROUT, back: '#2f4a4c', side: '#6d7c70', belly: '#e8552a', fin: '#d9502c', edge: '#fdfaf4', eye: [.017, '#cdb873'], marks: [['spots', '#f0c9b4', 17, .36, .88, .2, .95, .85]], shine: .5, tail: [.17, .13, .4] },
  snapper: { top: [.015, .11, .17, .185, .17, .14, .1, .062, .05], under: [.015, .07, .11, .13, .13, .115, .08, .052, .046], wide: .155, back: '#7a2f28', side: '#b8503c', belly: '#eab49a', fin: '#8f3a30', dorsal: [[.28, .62, .1, .055, .15, undefined, true], [.62, .83, .1, .07, .35]], anal: [[.68, .82, .11, .05, .4]], tail: [.19, .15, .15], eye: [.024, '#e0a24a'], scales: 27, shine: .4, pec: [.3, .2] },
  wrasse: { top: [.014, .075, .11, .122, .12, .108, .088, .066, .06], under: [.014, .068, .1, .115, .115, .104, .084, .062, .056], wide: .115, back: '#2f8a6a', side: '#3f9a62', belly: '#5ec0a0', fin: '#e06a8a', dorsal: [[.28, .9, .055, .05, .15]], anal: [[.52, .9, .055, .045, .15, '#e06a8a']], tail: [.2, .13, .75, '#f0cf3a'], eye: [.015, '#e8743a'], marks: [['marble', '#e0709a', 11, .1, 1, 0, .2, 1], ['bars', '#b8506a', 24, .2, .95, .24, .97, .4]], scales: 22, shine: .6, pec: [.28, .15, '#4a6ae0'] },
  moonfish: { top: [.02, .12, .165, .18, .17, .148, .115, .075, .045], under: [.02, .17, .37, .47, .455, .35, .2, .08, .045], wide: .06, back: '#2f5a80', side: '#ccd8de', belly: '#f8fcfc', fin: '#9ab0ba', dorsal: [[.34, .95, .035, .02, .2]], anal: [[.45, .95, .015, .012, 0]], tail: [.2, .16, .85], eye: [.032, '#e6e2d0'], marks: [['spots', '#2b4a63', 15, .66, .96, .2, .97, .9]], shine: 1, pec: [.3, .16], pelvic: [.34, .26] },
  banner: { top: [.012, .055, .24, .41, .43, .37, .24, .09, .055], under: [.012, .05, .2, .37, .41, .36, .22, .08, .05], wide: .075, back: '#fbf4dc', side: '#fdf8e6', belly: '#fbf4dc', fin: '#f4f0e0', dorsal: [[.4, .88, .62, .04, 1.05, '#fbf8ea']], anal: [[.5, .88, .16, .04, .5, '#23211f']], tail: [.13, .13, .25, '#1f1d1c'], eye: [.022, '#3a2a20'], marks: [['thumb', '#1b1917', -2, 0, 0, .27, .43, 1], ['thumb', '#1b1917', -2, 0, 0, .74, .9, 1], ['thumb', '#f7d433', -2, 0, 0, .53, .73, .9]], shine: .2, pec: [.38, .1] },
  thunder: { top: [.03, .175, .235, .24, .212, .155, .09, .035, .026], under: [.03, .1, .15, .172, .162, .125, .072, .032, .026], wide: .14, back: '#5a6a74', side: '#b4c0c4', belly: '#f4f7f5', fin: '#5a646c', dorsal: [[.3, .42, .07, .03, .3, undefined, true], [.46, .92, .16, .02, .7]], anal: [[.54, .92, .13, .02, .7]], tail: [.25, .21, 1], eye: [.022, '#c9b98a'], marks: [['spots', '#39464e', 30, .4, .9, .25, .9, .45]], shine: .9, pec: [.31, .27] },
  thistle: { top: [.01, .085, .122, .11, .092, .075, .058, .042, .03], under: [.01, .062, .082, .08, .072, .06, .046, .034, .028], wide: .16, back: '#6d4f48', side: '#a5786a', belly: '#f7ece2', fin: '#8a5e56', dorsal: [[.3, .43, .15, .03, .3, '#5d3f3c', true], [.46, .9, .07, .035, .3]], anal: [[.46, .9, .055, .03, .3, '#e9d2c6']], tail: [.13, .1, .15], eye: [.027, '#d3c7a4'], marks: [['spots', '#efe0d2', 27, .48, 1, .2, .95, .85]], shine: .2, pec: [.27, .23, '#4a5f86'], pelvic: [.24, .15] },
  flounder: { top: [.02, .12, .215, .27, .275, .235, .15, .062, .052], under: [.02, .11, .2, .26, .27, .23, .148, .06, .05], wide: .045, back: '#6d5f3c', side: '#7a6a44', belly: '#6d5f3c', fin: '#8a7850', dorsal: [[.1, .93, .05, .05, .1]], anal: [[.2, .93, .06, .05, .1]], tail: [.17, .1, -.12], eye: [.018, '#c9b06a'], marks: [['marble', '#4a3f28', 10, 0, 1, 0, 1, .8], ['rings', '#c87a35', 11, .1, .9, .15, .95, .7]], shine: .1, flat: true },
  tartan: { top: [.008, .062, .092, .102, .1, .086, .06, .03, .018], under: [.008, .056, .085, .1, .1, .084, .055, .028, .018], wide: .13, back: '#1f7a72', side: '#c4d6d6', belly: '#fdfefc', fin: '#6d7f80', dorsal: [[.3, .43, .1, .02, .3, undefined, true], [.62, .72, .05, .02, .5], [.76, .8, .022, .01, .5], [.83, .87, .02, .01, .5], [.9, .94, .017, .01, .5]], anal: [[.64, .73, .05, .02, .5], [.77, .81, .02, .01, .5], [.84, .88, .018, .01, .5], [.91, .95, .016, .01, .5]], tail: [.17, .14, 1], eye: [.02, '#dfe2cc'], marks: [['waves', '#10262e', 19, .56, 1, .13, .99, .95]], shine: 1, pec: [.27, .09] },
  bramble: { top: [.016, .09, .14, .158, .155, .138, .11, .08, .07], under: [.016, .08, .12, .138, .138, .125, .1, .075, .066], wide: .15, back: '#5f2f2a', side: '#95503a', belly: '#d08a5c', fin: '#8f4a3a', dorsal: [[.28, .68, .075, .06, .12, undefined, true], [.68, .87, .11, .07, .35]], anal: [[.62, .84, .1, .06, .35]], tail: [.16, .12, -.18], eye: [.018, '#d98a4a'], marks: [['spots', '#e8d2a8', 25, .05, .95, .05, 1, .85]], scales: 30, shine: .3, pec: [.28, .15] },
  haar: { ...COD, back: '#4a4a2a', side: '#a9974e', belly: '#f3eccf', fin: '#7a6c3c', dorsal: [[.28, .4, .1, .03, .4], [.44, .64, .085, .03, .4], [.68, .84, .065, .025, .4]], tail: [.15, .12, .3], eye: [.03, '#d9cf9a'], marks: [['thumb', '#3a3a20', -1, .72, 0, .5, 0, .8], ['lines', '#d9b84a', 4, .45, .8, .2, .95, .35]], shine: .6 },
};

const smooth3 = (list: number[], t: number) => {
  const x = Math.min(7.9999, Math.max(0, t * 8)), i = Math.floor(x), k = x - i, p = (j: number) => list[Math.min(8, Math.max(0, j))], [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  return b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a)));
};
/** Corners laid out in a grid of `rows` by `cols`. `at` fills in place, colour and what the shader needs to know. */
function grid(rows: number, cols: number, at: (r: number, c: number) => { p: number[]; color: THREE.Color; along: number[] }, twoSided = false) {
  const pos: number[] = [], col: number[] = [], along: number[] = [], index: number[] = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) { const v = at(r, c); pos.push(...v.p); col.push(v.color.r, v.color.g, v.color.b); along.push(...v.along); }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + cols + 1; index.push(a, a + 1, b, a + 1, b + 1, b); if (twoSided) index.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setAttribute('along', new THREE.Float32BufferAttribute(along, 4));
  g.setIndex(index);
  if (!twoSided) g.computeVertexNormals();
  return g;
}

/** The body lies along z with the nose in front. Its whole length, tail included, is 1. */
function shapeFish(l: Shape) {
  const C = (v: string) => new THREE.Color(v), back = C(l.back), side = C(l.side), belly = C(l.belly), fin = C(l.fin), parts: THREE.BufferGeometry[] = [];
  const nose = (t: number) => (t < 0.03 ? Math.sqrt(1 - (1 - t / 0.03) ** 2) : 1), top = (t: number) => smooth3(l.top, t) * nose(t), under = (t: number) => smooth3(l.under, t) * nose(t);
  const thick = (t: number) => (l.wide / 2) * nose(t) * (t < 0.3 ? 0.32 + 0.68 * Math.sin((t / 0.3) * (Math.PI / 2)) : 1 - 0.93 * ((t - 0.3) / 0.7) ** 1.5);
  const RINGS = 44, AROUND = 24;
  parts.push(grid(RINGS, AROUND, (r, c) => {
    const t = (r / RINGS) ** 1.25, a = (c / AROUND) * Math.PI * 2, up = Math.cos(a), h = up > 0 ? top(t) : under(t), y = up * h, v = (y + under(t)) / (top(t) + under(t) + 1e-6);
    const color = v > 0.62 ? side.clone().lerp(back, Math.min(1, (v - 0.62) / 0.26)) : belly.clone().lerp(side, Math.min(1, Math.max(0, v - 0.16) / 0.3));
    return { p: [Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.85 * thick(t), y, -t], color, along: [y, v, t, 1] };
  }));
  const blade = ([t0, t1, h0, h1, lean, color, spiny]: Fin, down: boolean) => {
    const tint = color ? C(color) : fin, n = 22, base = down ? (t: number) => -under(t) : top, way = down ? -1 : 1;
    parts.push(grid(n, 3, (r, c) => {
      const u = r / n, t = t0 + (t1 - t0) * u, k = c / 3, tall = (h0 * (1 - u) ** 1.35 + h1 * (1 - (1 - u) ** 1.35)) * Math.min(1, u * 9 + 0.25) * (spiny && r % 2 ? 0.8 : 1);
      return { p: [0, base(Math.min(1, t)) + way * (k * tall - 0.006), -(t + lean * k * tall)], color: (l.edge && down && r < 2 ? C(l.edge) : tint).clone().multiplyScalar(0.8 + 0.3 * k), along: [y0(u * n), k, t, 2] };
    }, true));
  };
  const y0 = (n: number) => n * 1.5;
  l.dorsal.forEach((f) => blade(f, false));
  l.anal.forEach((f) => blade(f, true));
  if (l.adipose) blade([.82, .865, .05, .03, .9], false);
  const [long, high, fork, tailColor] = l.tail, tip = tailColor ? C(tailColor) : fin, hub = (top(1) - under(1)) / 2, half = (top(1) + under(1)) / 2;
  parts.push(grid(24, 5, (r, c) => {
    const j = r / 12 - 1, k = c / 5, reach = fork >= 0 ? 1 - fork * 0.72 * (1 - Math.abs(j) ** 1.25) : 1 + fork * j * j * 1.6, y = hub + j * (half + (high - half) * k ** 0.8);
    return { p: [0, y, -(0.975 + long * reach * k)], color: tip.clone().multiplyScalar(0.82 + 0.25 * k), along: [r * 1.4, k, 1 + k, 2] };
  }, true));
  /** A fin on each flank, folded back a little. */
  const paddle = (t: number, y: number, len: number, width: number, out: number, drop: number, color: THREE.Color, edge?: THREE.Color) => {
    for (const s of [-1, 1]) parts.push(grid(10, 4, (r, c) => {
      const a = r / 10 - 0.5, k = c / 4, w = width * (0.25 + 0.75 * Math.sin(Math.min(1, k * 1.15) * 1.9)) * a * 2, d = len * k * (1 - a * a * 0.9);
      return { p: [s * (thick(t) * 0.86 + d * out), y - d * drop + w * 0.72, -(t + d * Math.sqrt(Math.max(0.1, 1 - out * out - drop * drop)) - w * 0.4)], color: (edge && r > 8 ? edge : color).clone().multiplyScalar(0.85 + 0.25 * k), along: [r * 1.6, k, t, 2] };
    }, true));
  };
  const [pt, pl, pc] = l.pec ?? [.27, .13];
  if (!l.flat) paddle(pt, -under(pt) * 0.32, pl, pl * 0.3, 0.42, 0.18, pc ? C(pc) : fin.clone().lerp(side, 0.3));
  const pelvic = l.pelvic === undefined ? [l === LOOKS.cod || l === LOOKS.harbour || l === LOOKS.haar ? .22 : .46, .095] : l.pelvic;
  if (pelvic && !l.flat) paddle(pelvic[0], -under(pelvic[0]) * 0.9, pelvic[1], pelvic[1] * 0.26, 0.22, 0.62, fin, l.edge ? C(l.edge) : undefined);
  const ball = (x: number, y: number, z: number, r: number, color: THREE.Color, squash: number) => {
    const g = new THREE.SphereGeometry(r, 14, 10).scale(squash, 1, 1).translate(x, y, z), n = g.attributes.position.count;
    g.deleteAttribute('uv');
    parts.push(g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [color.r, color.g, color.b]).flat(), 3)).setAttribute('along', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4)));
  };
  const [er, iris] = l.eye, black = C('#0c0b0c');
  // A flatfish carries both eyes on its upper side.
  const eyes = l.flat ? [[1, .085, .035], [1, .115, -.02]] : [-1, 1].map((s) => [s, Math.max(.085, er * 4.4), top(Math.max(.085, er * 4.4)) * 0.3]);
  for (const [s, t, y] of eyes) {
    const x = thick(t) * Math.sqrt(Math.max(0.1, 1 - (y / top(t)) ** 2)) ** 0.85;
    ball(s * (x - er * 0.12), y, -t, er, C(iris), 0.5);
    ball(s * (x + er * 0.16), y, -t + er * 0.06, er * 0.6, black, 0.5);
  }
  if (l.whiskers) {
    const w = Math.abs(l.whiskers), chin = l.whiskers < 0;
    for (const s of chin ? [0] : [-1, 1]) for (const [len, t] of chin || w > 0.1 ? [[w, .035]] : [[w, .03], [w * 0.6, .015]]) parts.push(grid(8, 2, (r, c) => {
      const k = r / 8, thin = 0.004 * (1 - k * 0.8) * (c - 1);
      return { p: [s * (thick(t) * 0.8 + len * k * 0.55), -under(t) * 0.6 - len * k * (chin ? 0.9 : 0.35) + thin, -(t + len * k * 0.6)], color: side.clone().multiplyScalar(0.8), along: [0, k, 0, 2.6] };
    }, true));
  }
  // Fins are thin sheets, so give them a normal that points sideways.
  for (const g of parts) if (!g.attributes.normal) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([0.8, 0.6, 0], i * 3); g.setAttribute('normal', new THREE.BufferAttribute(a, 3)); }
  const all = mergeGeometries(parts), k = 1 / (0.975 + long);
  return all.scale(k, k, k).translate(0, 0, 0.5);
}

/** A living fish: one mesh, bent by the graphics card as it swims. */
export class Swimmer {
  group = new THREE.Group();
  private beat = { value: 0 };
  constructor(fish: Fish) {
    const look = LOOKS[fish.id], beat = this.beat, m = dress(new THREE.MeshLambertMaterial({ vertexColors: true }), { rim: 0.35 }), before = m.onBeforeCompile;
    const marks = [0, 1, 2].map((i) => look.marks?.[i] ?? (['none', '#000000', 1, 0, 0, 0, 0, 0] as Mark));
    const own = {
      uBeat: beat, uScales: { value: look.scales ?? 0 }, uShine: { value: look.shine }, uOdd: { value: fish.id.length * 3.7 + fish.id.charCodeAt(1) }, uWave: { value: fish.id === 'drizzle' ? 2.6 : 1 },
      uKind: { value: marks.map((k) => MARKS.indexOf(k[0])) }, uInk: { value: marks.map((k) => new THREE.Color(k[1])) }, uMany: { value: marks.map((k) => k[2]) },
      uWhere: { value: marks.map((k) => new THREE.Vector4(k[3], k[4], k[5], k[6])) }, uMuch: { value: marks.map((k) => k[7]) },
    };
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r);
      Object.assign(s.uniforms, own);
      s.vertexShader = 'attribute vec4 along; uniform float uBeat, uWave; varying vec4 vAlong;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vAlong = along;
        // A wave runs from head to tail and grows on the way.
        float down = .5 - position.z;
        transformed.x += sin(uBeat - down * 5.2 * uWave) * .075 * (.12 + down * down) * mix(1., .8, uWave - 1.);`);
      s.fragmentShader = `uniform int uKind[3]; uniform vec3 uInk[3]; uniform float uMany[3], uMuch[3]; uniform vec4 uWhere[3]; uniform float uScales, uShine, uOdd; varying vec4 vAlong;\n` + s.fragmentShader
        .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
          float grainy(vec2 p) { return texture2D(uSurface, p + uOdd * .137).b; }
          /** Distance to the nearest of many scattered points, and a number of its own for each. */
          vec2 dots(vec2 p) { vec2 c = floor(p); vec2 best = vec2(9., 0.); for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = c + vec2(x, y), o = fract(sin(vec2(dot(g, vec2(127.1, 311.7)), dot(g, vec2(269.5, 183.3))) + uOdd) * 43758.5); float d = length(g + .28 + o * .44 - p); if (d < best.x) best = vec2(d, o.x); } return best; }
          float inside(float v, float a, float b) { return smoothstep(a - .05, a + .05, v) * (1. - smoothstep(b - .03, b + .03, v)); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float isBody = step(.5, vAlong.w) * step(vAlong.w, 1.5), isFin = step(1.5, vAlong.w), ridge = 0., gloss = 0.;
          float t = vAlong.z, v = vAlong.y; vec2 q = vec2(t, vAlong.x);
          if (isBody > .5) {
            float skin = 1.;
            for (int i = 0; i < 3; i++) {
              int kind = uKind[i]; if (kind == 0) continue;
              float n = uMany[i], a = 0.; vec4 w = uWhere[i]; vec3 ink = uInk[i];
              if (kind == 8) {
                if (n > 0.) a = smoothstep(n, n * .6, length((q - vec2(w.z, q.y - (v - w.x) * .24)) * vec2(1.1, .8)));
                else if (n > -1.5) a = smoothstep(.02, .008, abs(v - w.x + .13 * smoothstep(.4, .55, t))) * smoothstep(.2, .26, t);
                else a = smoothstep(w.z - .015, w.z + .015, t + (v - .5) * .1) * (1. - smoothstep(w.w - .015, w.w + .015, t + (v - .5) * .1));
              } else {
                float wob = grainy(q * .6) - .5;
                if (kind == 1) { vec2 d = dots(q * n); a = smoothstep(.34, .22, d.x + d.y * .1); }
                else if (kind == 2) a = smoothstep(-.1, .5, sin((t + wob * .06) * 6.283 * n) - .35 * (1. - v));
                else if (kind == 3) a = smoothstep(.25, .7, sin(v * 6.283 * n + wob * 1.5));
                else if (kind == 4) a = smoothstep(.5, .53, grainy(q * vec2(n * .1, n * .12)));
                else if (kind == 5) a = smoothstep(.47, .56, grainy(q * n * .11) * .55 + grainy(q.yx * n * .23) * .45);
                else if (kind == 6) a = smoothstep(.1, .5, sin(t * 6.283 * n + sin(v * 26.) * 1.1 + wob * 3.));
                else { vec2 d = dots(q * n); a = smoothstep(.27, .2, d.x); ink = mix(vec3(.92, .85, .72), ink, smoothstep(.2, .15, d.x)); a *= step(.35, d.y); }
                a *= inside(v, w.x, w.y) * smoothstep(w.z - .02, w.z + .03, t) * (1. - smoothstep(w.w - .02, w.w + .02, t));
              }
              diffuseColor.rgb = mix(diffuseColor.rgb, ink, a * uMuch[i]);
            }
            // Scales overlap like roof tiles, behind the gills only. Too small to see from afar, they fade out.
            float rows = smoothstep(.25, .3, t);
            if (uScales > .5) {
              vec2 g = q * vec2(uScales, uScales * 1.15); g.x += .5 * mod(floor(g.y), 2.);
              vec2 f = fract(g) - vec2(0., .5);
              float d = length(vec2(f.x * .9, f.y)), seen = rows * smoothstep(.5, .15, fwidth(g.x));
              ridge = seen * smoothstep(.85, .3, d); gloss = .55 + ridge * .45;
              diffuseColor.rgb *= 1. - seen * mix(.34, .2, uShine) * smoothstep(.45, .68, d);
            } else { gloss = .6; diffuseColor.rgb *= .94 + .12 * grainy(q * 3.1); }
            // Gill cover, mouth and the line of tiny pores along the side
            float gill = .235 - .05 * pow(abs(v - .45) * 2., 2.);
            diffuseColor.rgb *= 1. - .5 * smoothstep(.007, .002, abs(t - gill)) * inside(v, .1, .8);
            diffuseColor.rgb *= 1. - .65 * smoothstep(.0045, .0015, abs(q.y + .004 + t * .16)) * step(t, .075);
            diffuseColor.rgb *= 1. - .22 * rows * smoothstep(.005, .002, abs(q.y - .018 * (1. - t))) ;
          } else if (isFin > .5 && vAlong.w < 2.5) {
            // Rays spread through a thin skin
            float ray = .5 + .5 * sin(vAlong.x * 6.283), fine = smoothstep(.9, .3, fwidth(vAlong.x));
            diffuseColor.rgb *= 1.35 + (ray - .5) * .45 * fine; ridge = ray * fine; gloss = .15;
          }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = dent(normal, ridge * .0035);`)
        .replace('#include <opaque_fragment>', `vec3 look = normalize(vViewPosition), halfway = normalize(look + normalize(vec3(.35, .8, .5)));
          float graze = 1. - abs(dot(look, normal)), hot = max(dot(normal, halfway), 0.);
          // Wet skin. Silver kinds mirror the sky, with a breath of pink and green.
          outgoingLight += (pow(hot, 26.) * (.1 + uShine * .42) * isBody + pow(hot, 120.) * step(vAlong.w, .5) * .9) * vec3(1., .98, .94);
          outgoingLight += isBody * uShine * gloss * (.1 + .16 * graze) * (.75 + .3 * cos(6.28 * (graze * .9 + t * .6 + vec3(0., .33, .67)))) * smoothstep(.0, .5, v);
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'fish';
    const mesh = new THREE.Mesh(shapeFish(look), m);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }
  update(dt: number) { this.beat.value += dt * 7; }
}
