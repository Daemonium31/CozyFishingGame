# Cozy Fishing build plan

**Spec:** ../specs/2026-12-27-cozy-fishing-design.md. **Stack:** Three.js 0.187, Vite 6 (Node 22.1 is too old for Vite 8), TypeScript.

| File | Job |
|------|-----|
| `src/rules.ts` | Fish list and the gentle-reel state machine. No rendering. |
| `src/terrain.ts` | Ground height, water, walkable areas, places, cast targets. No rendering. |
| `src/rules.test.ts` | Tests both of the above. |
| `src/world.ts` | Meshes: ground, water, trees, camp, bridge, secrets. |
| `src/sound.ts` | Generated water, wind, fire and fishing sounds. |
| `src/main.ts` | Player, camera, input, on-screen text, game loop. |

**Must hold**
- A miss or slipped fish returns to idle and loses nothing.
- Three kinds of fish mend the bridge, the only way to the viewpoint side.
- Every stick, secret and seat can be reached on foot (flood-fill test).
- Under about 100 draw calls; resolution drops by itself on slow machines.
- Losing window focus releases held keys and the reel.
