# Cozy Camping and Fishing Webgame: design

Approved in chat on 2026-12-27. Source notes: Obsidian "Ideas Vault / Cozy Camping and Fishing Webgame".

**Why:** a cozy, low-pressure game that feels comforting. Easy, never hard, but rewarding.

**Anti-goals:** fail states, timers the player can lose to, punishment, grind, heavy loading, feature sprawl.

## What the player gets
- **Place:** one small valley at golden hour with a pond, a stream and a camp clearing; about a minute to cross.
- **Fishing (gentle reel):** walk to water, cast, watch the bobber, click on the bite, then hold and release to reel. A miss only means casting again.
- **Fish:** six kinds, three in the pond and three in the stream. New kinds go in the logbook.
- **Camp:** gather a few sticks, light the fire, sit beside it.
- **Exploring:** a viewpoint and two small secrets. New kinds of fish open the path to the viewpoint.
- **Sound:** water, wind, crackling fire, all generated in code.
- **Saving:** logbook, places, sticks, fire and bridge are kept in the browser (added 2026-12-27).
- **Controls:** keyboard and mouse.

## Approaches
- Fishing: **gentle reel (picked by the user)**; one-click catch was calmer but thin after ten catches.
- Engine: **Three.js + Vite + TypeScript**; Babylon.js and PlayCanvas bring more than this needs.
- Art: **made in code**; free CC0 packs can be mixed in later if trees and fish look too plain.
- Audience: user and friends first.

## Out of scope
Weather, multiplayer.

## Done when
- First catch within 2 minutes without help; something new within 10.
- 30+ fps on a laptop with integrated graphics; playable within 10 s.
- Fishing rules pass their tests, and the whole journey is played through in a browser.

## Update, 2026-12-27: places abroad, characters, sharing

This section wins where it differs from the text above.

- **Places:** Home Valley, Blossom Lake (Japan), Aurora Fjord (Norway), Turquoise Lagoon (Philippines). All open from the start, reached by the camper van or the Travel button. Each has its own fish, two locals, a bench with a view, and something hidden. Data lives in `src/places.ts`.
- **Art:** CC0 models by Quaternius for scenery and characters, code for terrain, water, sky and landmarks. See `CREDITS.md`.
- **Characters:** people are posed in code, because the models have skeletons but no movement. Biscuit follows you and can be petted.
- **Controls:** touch adds a thumb stick, and the prompt at the bottom can be tapped.
- **Sharing:** `npm run build` makes one self-contained HTML file.
- **Slow machines:** the glow switches off first, then the resolution drops.

## Update, 2026-12-27 (second): cooking, photos, Scotland, phones

- **Cooking:** a lit fire and a caught fish make one of 18 dishes. Soft, golden and toasty are all good results; nothing can burn.
- **Photo mode:** poses, colours and zoom; the picture can be saved.
- **Fifth place:** Heather Loch, Scotland, with three fish, two locals and three hidden spots.
- **Look:** surface textures, wave textures, cloud shadows, mist and light beams, and faces and held items for people.
- **Graphics:** full or light. Touch screens start in light.
