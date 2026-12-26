/** Every sound is generated, so there is nothing to download. Created on the first click, as browsers require. */
export function createSound() {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  function loop(type: BiquadFilterType, freq: number, q: number, rate = 1) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = noise;
    src.loop = true;
    src.playbackRate.value = rate;
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(master);
    src.start();
    return { filter, gain };
  }
  const wind = loop('lowpass', 320, 0.4, 0.6);
  const stream = loop('bandpass', 900, 0.5);
  const embers = loop('lowpass', 180, 0.6, 0.7);

  function burst(freq: number, length: number, volume: number, type: BiquadFilterType = 'bandpass') {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), t = ctx.currentTime;
    src.buffer = noise;
    filter.type = type;
    filter.frequency.value = freq;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(filter).connect(gain).connect(master);
    src.start(t, Math.random() * 3, length);
  }
  function note(freq: number, delay: number, length: number, volume: number, slideTo = freq) {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + delay;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(slideTo, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + length);
  }

  let muted = false, nextNote = 6, nextBird = 3;
  return {
    /** Nearness values run from 0 (far) to 1 (beside it). */
    update(dt: number, time: number, water: number, flowing: number, fire: number, place: { birds: number; waves: boolean; scale: number[] }) {
      const now = ctx.currentTime;
      wind.gain.gain.setTargetAtTime(0.09 + 0.05 * Math.sin(time * 0.31) + 0.03 * Math.sin(time * 0.83), now, 0.4);
      stream.gain.gain.setTargetAtTime(water * (place.waves ? 0.06 + 0.06 * Math.sin(time * 0.7) : 0.02) + flowing * 0.1, now, 0.3);
      stream.filter.frequency.setTargetAtTime(850 + 200 * Math.sin(time * 1.7), now, 0.2);
      embers.gain.gain.setTargetAtTime(fire * 0.25, now, 0.3);
      // Sparse, soft plucks in the place's own scale. Quiet enough to forget about.
      if ((nextNote -= dt) < 0) {
        const pick = () => place.scale[Math.floor(Math.random() * place.scale.length)];
        const f = pick();
        note(f, 0, 2.6, 0.035);
        note(f * 2, 0.01, 1.6, 0.01);
        if (Math.random() < 0.55) note(pick(), 0.45, 2.4, 0.028);
        if (Math.random() < 0.3) note(pick() / 2, 0.9, 3.4, 0.04);
        nextNote = 1.6 + Math.random() * 3.2;
      }
      if (place.birds && (nextBird -= dt) < 0) {
        const f = 2100 + Math.random() * 1500;
        for (let i = 0; i < 2 + Math.random() * 3; i++) note(f * (1 + Math.random() * 0.15), i * 0.12, 0.09, 0.012, f * 1.3);
        nextBird = (1 + Math.random() * 4) / place.birds;
      }
      if (fire > 0.05 && Math.random() < dt * 9) burst(1200 + Math.random() * 2600, 0.02 + Math.random() * 0.04, fire * (0.08 + Math.random() * 0.22));
    },
    cast: () => burst(1500, 0.3, 0.09),
    splash: () => { burst(700, 0.25, 0.22); note(420, 0, 0.16, 0.14, 160); },
    bite: () => { note(300, 0, 0.14, 0.3, 620); note(300, 0.17, 0.16, 0.3, 700); burst(800, 0.2, 0.2); },
    slip: () => note(330, 0, 0.45, 0.12, 200),
    caught: () => [392, 494, 587, 784].forEach((f, i) => note(f, i * 0.1, 0.7, 0.13)),
    pick: () => { note(520, 0, 0.14, 0.12); burst(500, 0.07, 0.2); },
    discover: () => [330, 392, 494, 659, 784].forEach((f, i) => note(f, i * 0.16, 1.4, 0.1)),
    talk: () => [0, 0.09, 0.18, 0.27].forEach((d) => note(300 + Math.random() * 160, d, 0.08, 0.05)),
    bark: () => { note(520, 0, 0.09, 0.12, 330); note(560, 0.16, 0.1, 0.12, 340); },
    engine: () => { burst(120, 1.6, 0.35, 'lowpass'); note(62, 0, 1.7, 0.16, 96); },
    sizzle: () => burst(4200, 0.5, 0.05, 'highpass'),
    shutter: () => { burst(2600, 0.05, 0.2); burst(1500, 0.07, 0.14); },
    step: () => burst(260, 0.07, 0.07, 'lowpass'),
    toggleMute() {
      muted = !muted;
      master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.05);
      return muted;
    },
    pause: (hidden: boolean) => void (hidden ? ctx.suspend() : ctx.resume()),
  };
}
