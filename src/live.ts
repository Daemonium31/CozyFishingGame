import type { Station } from './stations';

/** `none`: this station has no stream we know of. `blocked`: the page is not allowed out, as on a shared claude.ai page. */
export type Live = 'none' | 'joining' | 'on' | 'failed' | 'blocked';

/** The free community directory of radio streams. Asking for a station also counts as a listen there, which keeps its lists honest. */
const HOSTS = ['de1', 'fi1'].map((h) => `https://${h}.api.radio-browser.info/json/url/`);
const PATIENCE = 20000, RETRY = 60000;

/** Only secure addresses: anyone can edit the directory, and a secure page may not load anything else. */
export function safeStream(answer: unknown) {
  const url = (answer as { url?: unknown } | null)?.url;
  try { const u = new URL(String(url)); if (u.protocol === 'http:') u.protocol = 'https:'; return u.protocol === 'https:' && !u.username ? u.href : null; } catch { return null; }
}

/** Plays the real broadcast of one station at a time. Nothing is contacted until a radio with live sound turned on settles on a station. */
export function createLive() {
  let el: HTMLAudioElement | null = null, id = '', state: Live = 'none', blocked = false, settled = 0, quiet = 0, hidden = false, timer = 0;
  const failed = new Map<string, number>();
  document.addEventListener('securitypolicyviolation', (e) => { if (/connect|media/.test(e.effectiveDirective)) { blocked = true; stop(); } });

  function stop() {
    clearTimeout(timer);
    if (el) { el.onplaying = el.onerror = null; el.pause(); el.removeAttribute('src'); el.load(); el = null; }
    id = ''; state = 'none';
  }
  async function join(uuid: string) {
    stop();
    id = uuid; state = 'joining';
    const mine = () => id === uuid, fail = () => { if (mine()) { stop(); failed.set(uuid, Date.now()); } };
    timer = window.setTimeout(fail, PATIENCE);
    let url: string | null = null;
    for (const host of HOSTS) {
      try { url = safeStream(await (await fetch(host + uuid, { signal: AbortSignal.timeout(6000), referrerPolicy: 'no-referrer' })).json()); } catch { /* try the next one */ }
      if (url || !mine()) break;
    }
    if (!mine()) return;
    if (!url) return fail();
    const a = (el = new Audio());
    a.volume = 0;
    a.onplaying = () => { if (el === a) { clearTimeout(timer); state = 'on'; } };
    a.onerror = () => { if (el === a) fail(); };
    a.src = url;
    a.play().catch(() => { if (el === a && !hidden) fail(); });
  }

  return {
    /** `loud`: how loud it should be right now, 0 to 1. Pass no station to stop. */
    update(dt: number, station: Station | null, loud: number): Live {
      const uuid = station?.live;
      // Out of earshot for a while: hang up, so it does not use up data.
      quiet = loud > 0.005 ? 0 : quiet + dt;
      if (!uuid || quiet > 8) { if (id) stop(); settled = 0; return 'none'; }
      if (blocked) return 'blocked';
      if (Date.now() - (failed.get(uuid) ?? -RETRY) < RETRY) { if (id) stop(); return 'failed'; }
      if (id !== uuid) {
        if (id) stop();
        // Wait until the dial rests, so turning past a station does not call it.
        if ((settled += dt) > 0.5 && !hidden) { settled = 0; void join(uuid); }
        return 'joining';
      }
      settled = 0;
      // shortcut: iPhones ignore volume set by a page, so distance does not soften live radio there. Fix needs streams that allow Web Audio.
      if (el) el.volume = Math.min(1, Math.max(0, loud));
      return state;
    },
    /** Forget what went wrong, for when the player asks again. */
    retry: () => failed.clear(),
    pause(on: boolean) { hidden = on; if (!el) return; if (on) el.pause(); else void el.play().catch(() => stop()); },
  };
}
