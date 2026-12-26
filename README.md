# Cozy Camping and Fishing

A gentle 3D camping and fishing game for the browser.

```
npm install
npm run dev      play while working on it (http://localhost:5173)
npm test         check the rules, places and saves
npm run build    make dist/index.html: the whole game in one file, ready to share
npm run pack     rebuild src/assets/models.glb after changing the model list in tools/
```

- `src/places.ts`: the five campsites. Add a place here.
- `src/rules.ts`: fish, dishes, and how fishing and cooking work.
- `src/art.ts`: surface textures, breeze, cloud shadows, light beams and mist.
- `src/world.ts`: turns a place into scenery.
- `src/characters.ts`: people, Biscuit and wildlife.
- `src/main.ts`: player, camera, controls and screens.

Controls: WASD to walk, drag to look, Space to fish, E to talk, pick up, cook or sit, P for photos.
The Graphics button switches between full and light. Phones start in light.

## Putting it on Vercel

Run these from this folder. The first one asks you to log in and name the project.

```
npx vercel          first time: this already goes live
npx vercel --prod   later updates
```

If it asks: framework Vite, build command `npm run build`, output folder `dist`.
Saves stay in each player's browser and do not move between web addresses.

See also `docs/what-i-learned.md`.
