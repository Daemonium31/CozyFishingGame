# Cozy Camping and Fishing

A gentle 3D camping and fishing game for the browser.

**Play it: https://daemonium31.github.io/CozyFishingGame/**

```
npm install
npm run dev      play while working on it (http://localhost:5173)
npm test         check the rules, places and saves
npm run build    make dist/index.html: the whole game in one file, ready to share
npm run pack     rebuild src/assets/models.glb after changing the model list in tools/
```

- `src/places.ts`: the five campsites. Add a place here, or water with `river(...)` and `pool(...)`.
- `src/seats.ts`: finds a good spot to sit on any rock, trunk or stump.
- `src/terrain.ts`: the shape of the land, and where you can walk, swim, row and cast.
- `src/rules.ts`: fish, dishes, weather effects, and how fishing and cooking work.
- `src/fish.ts`: the shape, colours and markings of each real species.
- `src/weather.ts`, `src/flame.ts`: rain, snow, lightning and fog; the campfire.
- `src/stations.ts`: who is on the dial in each city. Add a city or station here.
- `src/live.ts`, `src/radio.ts`: the real broadcasts, and the game's own music for when there is none.
- `src/drive.ts`, `src/road.ts`: how the van drives, and the road between campsites.
- `src/art.ts`: surface textures and bumps, leaves, breeze, cloud shadows, light beams and mist.
- `src/world.ts`: turns a place into scenery.
- `src/characters.ts`: people, Biscuit and wildlife.
- `src/main.ts`: player, camera, controls and screens.

Controls: WASD to walk, Shift to jog, drag to look, Space to fish, E to talk, pick up, cook or sit, P for photos.
Walk into the water to swim. E by the boat gets you in, W A S D rows, Space casts from it, E takes you ashore.
E beside a rock, boulder, trunk or stump sits you down, and any step gets you up. Weather, radio, photos, first person, graphics and sound are under Menu.
C chooses the weather, R opens the radio. In the van: W and S for speed, A and D to steer, Space for the horn.
V switches to first person: the mouse looks around, A and D step sideways, Esc frees the mouse.
On a phone the game goes full screen and turns sideways when you step outside, where the browser allows it. Menu, then Full screen, switches it on or off on any device. On an iPhone, use Share, then Add to Home Screen, and open it from there.

The Graphics button switches between full and light. Phones start in light, which leaves out the mirrored water, loose leaves and close-up grass. On a slow computer the game first lowers the sharpness, then switches to light.

The radio uses real station names and plays their own live streams, found through the free [Radio Browser](https://www.radio-browser.info) directory.

- It works with `npm run dev` and on a normal website such as GitHub Pages. On a shared claude.ai page, live radio is blocked and the game plays its own music.
- Stations may limit who can use their stream. Ask them before a public or paid release.
- Each live station also has a `url`, a backup for when the directory cannot help. Update it if a station goes quiet.
- To find a station's `live` number, search for it on radio-browser.info; it is the long id in the page address. Not every stream works in a browser.

## Putting it online

Every push to `main` tests, builds and updates the game on GitHub Pages (`.github/workflows/pages.yml`). If a test fails, the old version stays up.

To use Vercel instead:

Run the lines below from this folder. The first one asks you to log in and name the project.

```
npx vercel          first time: this already goes live
npx vercel --prod   later updates
```

If it asks: framework Vite, build command `npm run build`, output folder `dist`.
Saves stay in each player's browser and do not move between web addresses.

See also `docs/what-i-learned.md`.

Fonts: Caprasimo and Atkinson Hyperlegible Next, both under the [SIL Open Font License](src/assets/FONT-LICENSES.txt).
