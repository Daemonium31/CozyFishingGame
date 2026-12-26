import type { Station } from './stations';

/** `none`: this station has no stream we know of. `blocked`: the page is not allowed out, as on a shared claude.ai page. */
export type Live = 'none' | 'joining' | 'on' | 'failed' | 'blocked';

/** The free community directory of radio streams. It knows when a station moves. Asking also counts as a listen there, which keeps its lists honest. */
const HOSTS = ['de1', 'fi1'].map((h) => `https://${h}.api.radio-browser.info/json/url/`);
/** Seconds: to wait for one address, to try a failed station again, and without sound before giving up on a stream. */
const PATIENCE = 12, RETRY = 60, STUCK = 8, SILENT = 3;
const HUSH = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';

/** Only secure addresses: anyone can edit the directory, and a secure page may not load anything else. */
export function safeStream(answer: unknown) {
  const url = (answer as { url?: unknown } | null)?.url;
  try { const u = new URL(String(url)); if (u.protocol === 'http:') u.protocol = 'https:'; return u.protocol === 'https:' && !u.username ? u.href : null; } catch { return null; }
}

/** The addresses to try, in order: the directory's, then the one the game knows. Each first through the game's mixer, then as plain sound. */
export function addresses(directory: string | null, known: string | undefined) {
  return [...new Set([directory, known])].flatMap((url) => (url ? [{ url, mixed: true }, { url, mixed: false }] : []));
}

/** Plays the real broadcast of one station at a time. Nothing is contacted until a radio with live sound turned on settles on a station. */
export function createLive(ctx: AudioContext, out: AudioNode) {
  // Phones ignore the volume a page sets on plain sound, so streams go through the mixer when the station allows it.
  // Phones also only let a page start sound later on if it played once during a tap: both players hum silence now.
  const mixed = new Audio(), plain = new Audio(), gain = ctx.createGain(), ear = ctx.createAnalyser(), heard = new Float32Array(ear.fftSize);
  mixed.crossOrigin = 'anonymous';
  gain.gain.value = 0;
  ctx.createMediaElementSource(mixed).connect(ear).connect(gain).connect(out);
  for (const a of [mixed, plain]) { a.src = HUSH; a.play().catch(() => {}); }

  let now: Station | null = null, el: HTMLAudioElement | null = null, state: Live = 'none', blocked = false, hidden = false;
  let queue: ReturnType<typeof addresses> = [], url = '', turn = 0, waited = 0, settled = 0, unheard = 0, stuck = 0, silent = 0, played = 0, at = 0;
  const failed = new Map<Station, number>();
  document.addEventListener('securitypolicyviolation', (e) => { if (/connect|media/.test(e.effectiveDirective)) { blocked = true; stop(); } });

  function hangUp() {
    turn++;
    if (el) { el.pause(); el.removeAttribute('src'); el.load(); el = null; }
  }
  function stop() { hangUp(); now = null; state = 'none'; queue = []; }
  function next() {
    hangUp();
    const to = queue.shift(), station = now;
    if (!to) { stop(); if (station) failed.set(station, Date.now()); return; }
    const mine = turn, a = (el = to.mixed ? mixed : plain);
    url = to.url; state = 'joining';
    waited = stuck = silent = played = at = 0;
    a.volume = to.mixed ? 1 : 0;
    a.onplaying = () => { if (turn === mine) state = 'on'; };
    a.onerror = a.onended = () => { if (turn === mine) lost(); };
    a.src = to.url;
    a.play().catch(() => { if (turn === mine) lost(); });
  }
  /** A broadcast that ran for a while and dropped is called again. One that never worked makes way for the next address. */
  function lost() { if (now && played > 20) void join(now); else next(); }
  async function join(station: Station) {
    stop();
    now = station; state = 'joining'; waited = 0;
    const mine = turn;
    let found: string | null = null;
    if (station.live) for (const host of HOSTS) {
      try { found = safeStream(await (await fetch(host + station.live, { signal: AbortSignal.timeout(4000), referrerPolicy: 'no-referrer' })).json()); } catch { /* try the next one */ }
      if (found || turn !== mine) break;
    }
    if (turn !== mine) return;
    queue = addresses(found, station.url);
    next();
  }

  return {
    /** `loud`: how loud it should be right now, 0 to 1. Pass no station to stop. */
    update(dt: number, station: Station | null, loud: number): Live {
      // Out of earshot for a while: hang up, so it does not use up data.
      unheard = loud > 0.005 ? 0 : unheard + dt;
      if (!station || !(station.live || station.url) || unheard > 8) { if (now) stop(); settled = 0; return 'none'; }
      if (blocked) return 'blocked';
      if (Date.now() - (failed.get(station) ?? -Infinity) < RETRY * 1000) { if (now) stop(); return 'failed'; }
      if (now !== station) {
        if (now) stop();
        // Wait until the dial rests, so turning past a station does not call it.
        if ((settled += dt) > 0.5 && !hidden) { settled = 0; void join(station); }
        return 'joining';
      }
      settled = 0;
      gain.gain.setTargetAtTime(el === mixed ? Math.min(1, loud) * 1.4 : 0, ctx.currentTime, 0.05);
      if (el === plain) plain.volume = Math.min(1, Math.max(0, loud));
      if (el && state === 'joining' && (waited += dt) > PATIENCE) { queue = queue.filter((q) => q.url !== url); next(); }
      else if (el && state === 'on') {
        played += dt;
        stuck = el.currentTime === at ? stuck + dt : 0;
        at = el.currentTime;
        if (stuck > STUCK) lost();
        // Some browsers play a stream but hand the mixer nothing: use plain sound instead.
        else if (el === mixed && ctx.state === 'running' && silent <= SILENT) {
          ear.getFloatTimeDomainData(heard);
          silent = heard.some(Boolean) ? 0 : silent + dt;
          if (silent > SILENT) next();
        }
      }
      return state;
    },
    /** Forget what went wrong, for when the player asks again. */
    retry: () => failed.clear(),
    /** Hangs up while the page is hidden. Coming back calls the station again, so you never hear old news. */
    pause(on: boolean) { hidden = on; if (on) stop(); },
  };
}
