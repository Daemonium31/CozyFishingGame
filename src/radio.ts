import type { Live } from './live';
import { STATIONS, tuned, type Dial, type Station, type Voice } from './stations';

/** How each instrument is built from plain waves: partials [pitch, loudness], attack, how long it rings, filter, wobble. */
const VOICES: Record<Voice, { wave: OscillatorType; parts: [number, number][]; attack: number; ring: number; cut: number; held?: boolean; wobble?: number }> = {
  pluck: { wave: 'triangle', parts: [[1, 1], [2, 0.3], [3, 0.12]], attack: 0.004, ring: 0.55, cut: 3200 },
  bell: { wave: 'sine', parts: [[1, 1], [2.76, 0.35], [5.4, 0.12]], attack: 0.003, ring: 1.5, cut: 6000 },
  gong: { wave: 'sine', parts: [[1, 1], [1.52, 0.5], [2.31, 0.3], [3.9, 0.1]], attack: 0.006, ring: 0.9, cut: 4200 },
  keys: { wave: 'sine', parts: [[1, 1], [2, 0.32], [4, 0.1]], attack: 0.008, ring: 1.1, cut: 3800 },
  flute: { wave: 'sine', parts: [[1, 1], [2, 0.18]], attack: 0.06, ring: 1, cut: 4000, held: true, wobble: 5 },
  pipes: { wave: 'sawtooth', parts: [[1, 0.5], [1.004, 0.4]], attack: 0.03, ring: 1, cut: 2100, held: true },
  synth: { wave: 'square', parts: [[1, 0.42], [1.005, 0.3]], attack: 0.012, ring: 0.8, cut: 1900, held: true },
  guitar: { wave: 'triangle', parts: [[1, 1], [2, 0.4], [3, 0.2]], attack: 0.005, ring: 0.75, cut: 2400 },
  twang: { wave: 'sawtooth', parts: [[1, 0.6], [2, 0.15]], attack: 0.004, ring: 0.7, cut: 2600, wobble: 7 },
};
const SONG = 78;

/** Plays the station you tune in to. Stations keep time whether you listen or not, so coming back lands you further into the song. */
export function createRadio(ctx: AudioContext, out: AudioNode, noise: AudioBuffer) {
  // A small wooden speaker: no deep bass, no sharp highs
  const music = ctx.createGain(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), hiss = ctx.createGain(), all = ctx.createGain();
  low.type = 'highpass'; low.frequency.value = 90;
  high.type = 'lowpass'; high.frequency.value = 5200;
  music.gain.value = hiss.gain.value = all.gain.value = 0;
  music.connect(low);
  hiss.connect(low);
  low.connect(high).connect(all).connect(out);
  const air = ctx.createBufferSource(), whistle = ctx.createOscillator(), whine = ctx.createGain(), crackle = ctx.createBiquadFilter();
  air.buffer = noise; air.loop = true;
  crackle.type = 'bandpass'; crackle.frequency.value = 2300; crackle.Q.value = 0.4;
  air.connect(crackle).connect(hiss);
  whine.gain.value = 0.012;
  whistle.connect(whine).connect(hiss);
  air.start(); whistle.start();

  function voice(kind: Voice, f: number, t: number, len: number, vol: number) {
    const v = VOICES[kind], gain = ctx.createGain(), filter = ctx.createBiquadFilter(), end = t + (v.held ? len : Math.max(len, v.ring));
    filter.type = 'lowpass'; filter.frequency.value = v.cut;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + v.attack);
    if (v.held) gain.gain.setValueAtTime(vol * 0.8, Math.max(t + v.attack, end - 0.08));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    for (const [ratio, amp] of v.parts) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = v.wave; o.frequency.value = f * ratio; g.gain.value = amp;
      if (v.wobble && len > 0.25) for (let k = 0; k < 6; k++) o.detune.linearRampToValueAtTime(k % 2 ? 14 : -14, t + 0.12 + k / v.wobble / 2);
      o.connect(g).connect(filter);
      o.start(t); o.stop(end + 0.02);
    }
    filter.connect(gain).connect(music);
  }
  function hit(freq: number, type: BiquadFilterType, t: number, len: number, vol: number) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(music);
    s.start(t, (t * 7) % 3, len);
  }
  function thump(t: number, soft: boolean) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(soft ? 190 : 150, t); o.frequency.exponentialRampToValueAtTime(soft ? 95 : 52, t + 0.14);
    g.gain.setValueAtTime(soft ? 0.22 : 0.4, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(music); o.start(t); o.stop(t + 0.24);
  }

  /** The tune of a song: 8 bars in the order A A B A, always the same for the same song. */
  const written = new Map<string, { at: number; degree: number; len: number }[][]>();
  function tune(s: Station, song: number) {
    const id = s.name + song, had = written.get(id);
    if (had) return had;
    let seed = [...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 2147483646, 7) + 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const phrase = () => { let d = 4 + Math.floor(rand() * 3); return s.style.chords.map((chord, bar) => {
      const notes: { at: number; degree: number; len: number }[] = [];
      for (let at = 0; at < 16;) {
        const strong = at % 8 === 0, len = strong && rand() > s.style.busy * 0.8 ? 4 : rand() < s.style.busy * 0.75 ? 2 : 4;
        if (strong || rand() < 0.35 + s.style.busy * 0.6) {
          // On the beat it lands on the chord, in between it wanders by a step or two.
          d = strong ? [0, 2, 4, 7].map((k) => chord + k).reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a)) : Math.max(1, Math.min(11, d + [-2, -1, -1, 1, 1, 2][Math.floor(rand() * 6)]));
          notes.push({ at, degree: bar === 3 && at === 8 ? chord : d, len });
        }
        at += len;
      }
      return notes;
    }); };
    const a = phrase(), b = phrase(), bars = [...a, ...a, ...b, ...a];
    written.set(id, bars);
    return bars;
  }
  const songAt = (s: Station, t: number) => Math.floor(t / SONG + STATIONS.indexOf(s) * 0.37) % s.songs.length;

  let upTo = 0, playing = '';
  return {
    title: (s: Station) => s.songs[songAt(s, ctx.currentTime)],
    /** `level`: how near you are to the speaker, 0 to 1. */
    /** `live`: the real broadcast is playing, or about to, so the game's own band stops. */
    update(dial: Dial, level: number, live: Live) {
      const now = ctx.currentTime, { station: s, clear } = tuned(dial), own = live !== 'on' && live !== 'joining';
      all.gain.setTargetAtTime(dial.on ? dial.volume * level * 0.85 : 0, now, 0.08);
      music.gain.setTargetAtTime(own ? clear ** 1.4 : 0, now, 0.05);
      hiss.gain.setTargetAtTime(Math.max(1 - clear, live === 'joining' ? 0.55 : 0) * 0.16, now, 0.05);
      whistle.frequency.setTargetAtTime(400 + Math.abs(dial.fm - s.fm) * 1900, now, 0.03);
      if (!dial.on || !clear || !own) { upTo = 0; return; }
      const { style } = s, tick = 60 / style.bpm / 4, first = Math.ceil((now + 0.03) / tick);
      if (playing !== s.name || upTo < first) { playing = s.name; upTo = first; }
      const pitch = (d: number, octave = 1) => { const n = style.scale.length, k = ((d % n) + n) % n; return style.root * octave * 2 ** (style.scale[k] / 12 + Math.floor(d / n)); };
      for (; upTo * tick < now + 0.3; upTo++) {
        const i = upTo % 16, bar = Math.floor(upTo / 16), t = upTo * tick + (i % 4 === 2 ? (style.swing ?? 0) * tick : 0), chord = style.chords[bar % 4], song = songAt(s, t);
        // Songs end with a breath and begin with a few bars of rhythm.
        const into = (t / SONG + STATIONS.indexOf(s) * 0.37) % 1;
        if (into > 0.975) continue;
        const key = 1 + [0, 2, -1][song] * 0.0595;
        for (const n of tune(s, song)[bar % 16]) if (n.at === i && into > 0.07) voice(style.lead, pitch(n.degree, 2) * key, t, n.len * tick * 0.95, style.lead === 'pipes' || style.lead === 'synth' ? 0.085 : 0.15);
        if (style.strum.includes(i)) for (const k of [0, 2, 4]) voice(style.comp, pitch(chord + k) * key, t + k * 0.006, tick * 3, 0.05);
        if (style.bass.includes(i)) voice('keys', pitch(chord + (i % 8 === 0 || style.bass.length < 4 ? 0 : 4), 0.5) * key, t, tick * 3, 0.17);
        if (i === 0 && style.pad) for (const k of [0, 2, 4]) voice('flute', pitch(chord + k) * key, t, tick * 15.5, 0.022);
        if (i === 0 && style.drone) for (const k of [0, 4]) voice('pipes', pitch(k, 0.5) * key, t, tick * 16, 0.035);
        const wood = !style.snare;
        if (style.kick?.includes(i)) thump(t, wood);
        if (style.snare?.includes(i)) hit(1700, 'bandpass', t, 0.13, 0.13);
        if (style.hat?.includes(i)) hit(6500, 'highpass', t, 0.04, 0.035);
      }
    },
  };
}
