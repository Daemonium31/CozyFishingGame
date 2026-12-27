# What D-001 taught us about making games

Written 2026-12-27, for you as the game maker. The numbers were measured on your computer (RTX 4060).
The two sources are the [gamedev skills list](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) and the [Snyk article](https://snyk.io/articles/top-claude-skills-3d-modeling-game-dev-shader-programming/).

## What got built

A gentle fishing game grew from one valley with 6 fish into five campsites, 30 real species of fish, 30 dishes, 10 locals, 12 hidden spots, weather, road trips, a radio, photo mode, saving and touch controls. It is about 5,000 lines of code, and it builds into one 2.9 MB file.

## The lesson with numbers: detail costs, so measure it

A frame is one picture. At 60 pictures a second you have 16.7 ms to draw each one. Two things to count are **triangles** (how much shape is drawn) and **draw calls** (how many separate orders the graphics card gets).

| Campsite | Triangles before | Full graphics now | Light graphics now | Draw calls before / full / light |
|---|---|---|---|---|
| Home Valley | 1,046k | 794k | 324k | 157 / 227 / 103 |
| Japan | 964k | 745k | 309k | 241 / 259 / 108 |
| Norway | 489k | 410k | 194k | 107 / 139 / 68 |
| Philippines | 724k | 572k | 257k | 126 / 165 / 84 |
| Scotland | new | 995k | 367k | new / 203 / 98 |

- Full graphics now draws fewer triangles while showing more detail. The saving came from not drawing grass that is far away and skipping scenery behind the camera.
- It was not free: full graphics makes more draw calls than before. Light graphics makes fewer.
- Surface texture and cloud shadows are painted by small programs on the graphics card (shaders), so they add no triangles.
- **The next round spent it again.** Mirrored water, loose leaves, close-up grass and flower drifts:

| Campsite | Full, triangles / draw calls | Light, triangles / draw calls |
|---|---|---|
| Home Valley | 1,444k / 366 | 286k / 106 |
| Japan | 1,316k / 390 | 274k / 107 |
| Norway | 739k / 221 | 194k / 68 |
| Philippines | 941k / 262 | 220k / 84 |
| Scotland | 1,227k / 301 | 276k / 94 |

- This time there was a target first: 1.2 million. The first version drew 2.2 million. Counting per object showed why: tiny pebbles with 400 triangles a clump, and grass behind your back. Fixing those two got most of it back, but three places still go over 1.2 million. Light graphics came out lighter than before.
- **The same game can be ten times slower on the same laptop.** Your laptop has two graphics chips. Last round was measured on the strong one (RTX 4060): 5.5 ms a frame. This round the browser used the small Intel one, and full graphics took 55 to 80 ms, about 12 to 18 pictures a second. Last round's version was just as slow there, so the new features were not the cause. Light graphics took 6 to 11 ms, which is smooth. When it is slow, the game adjusts by itself.
- **Then we measured which step was slow, again and again.** On the same Intel chip, in full graphics at 1920 x 1080, milliseconds a frame:

| Campsite | Before | First pass | Second pass | Third pass |
|---|---|---|---|---|
| Home Valley | 65.9 | 31.6 | 20.4 | 20.1 |
| Japan | 64.4 | 29.5 | 19.5 | 19.1 |
| Norway | 59.8 | 25.0 | 18.7 | 16.3 |
| Philippines | 61.0 | 26.1 | 19.8 | 16.1 |
| Scotland | 64.7 | 29.0 | 19.9 | 18.1 |

- The world was not the slow part. The glow and colour steps were: each one worked on four samples for every pixel, when only the scene itself needs that. Guessing would have sent us off to cut trees. Comparing the old and new pictures pixel by pixel also caught a mistake, a glow that came out too weak, that was easy to miss by eye.
- The second pass stored colours in half the memory, and let shadows and the water mirror take turns while you stand still. One idea, smaller groups of trees, sounded sensible and saved nothing, so it was thrown out. The compact colours also switched off the pink lanterns in Japan, which only the picture comparison showed.
- **Each pass found less.** The first saved over 30 ms, the second about 9, the third about 2. Then I called it finished too early: a fourth look, at corners instead of pixels, saved another 2 to 3. Grass blades share corners that were worked out twice, and thousands of plants outside the picture were still being prepared.
- **Let one rule answer many questions.** The land has one height for every spot. Water is simply where that is below zero, so new rivers got waves, reeds, reflections, fish and sound almost for free, and walking, swimming and rowing are three limits on the same number.
- **Let a test explore for you.** A test rows to every corner of every place. It caught two boats that sat too close to the shore to float, before anyone played.
- **Animate the cause, not just the pose.** Sitting looked stiff because every joint jumped to its end angle. Now one number goes from 0 to 1, and knees, hips and back all follow it while the feet stay planted.
- **Show less, all the time.** Eight buttons became three. What is always there is dark and quiet, and only what you can do right now is bright.
- **Give the screen one loud thing.** The buttons used to be brown pills that could belong to any game. Now everything is quiet blue and white except a red fishing float, which only appears on something you can do right now. Because red is used for nothing else but a tight line, your eye finds the next step without reading.
- **Check numbers in a decorative font.** The title font is lovely, but its 3 looks like a 5, so "1/30" read as "1/50". Titles keep it; every number uses the plain font.
- **Bend the water, do not draw on it.** Ripples used to be white hoops lying on the lake. Now the water's own surface tilts in rings, so reflections and sunlight bend with it. It costs about the same, because only the water inside a box around the ripples does the extra sums (`spread` in `src/world.ts`).
- **Do not build what nobody will see.** Light graphics hid the close-up grass, loose leaves and pebbles, but the game still planted all of them first. Leaving them out cut building a campsite from about 650 to 250 ms on the laptop. A phone is slower, so it should save more. Switching to full graphics now replants the place, with a short curtain.
- **Phones can draw too often.** Many phone screens refresh 120 times a second. This game does not need that, so on phones it stops at 60 (90 on a 90 Hz screen) to save heat and battery.
- **Full screen has rules.** The browser only allows it right after a tap, so it starts with "Step outside". iPhones do not offer it to web pages, so the game explains Add to Home Screen there.
- **A warm laptop is a slower laptop.** The same scene took 16 ms cold and 27 ms hot. So compare old and new by taking turns, never one after the other.
- **Try an outside service before you count on it.** Of 39 live radio streams tried, 33 played in the browser. Some were gone, and some use a format browsers cannot play. So each live station has a backup address, and the game always has its own music ready.
- **Fewer things that all work beat many that half work.** The radio went from seven cities to four, and the time went into making every live station play.
- **Drawing fish from numbers made the file smaller.** Thirty species built by code replaced the downloaded fish models, and the file went from 3.3 to 2.9 MB.
- Phones start in light graphics. **That it runs well on a phone is still a guess.** Only a real phone can show it.

## What went well

- **The core came first.** The catch-a-fish loop worked before the pretty part.
- **Rules live apart from pictures.** Fish, cooking and saves are plain code with 30 tests, so big visual changes did not break them.
- **Places are data.** Scotland was mostly a new entry in `src/places.ts` plus its landmarks.
- **Checks caught real problems:** stretched eyes, a fish standing on end in the pan, a photo tint that hid the picture, a title cut off on small screens, a first click that got lost in first person.

## What you could do better next time

Each point says what the source advises, then what happened here. The link between them is my reading.

1. **Let someone else play early.** The skills list says to play "cold" and note the first moment of confusion. Your own success criteria ask for 3 to 5 playtesters. So far there have been none, across five rounds of growth. A script can prove the game *can* be finished, not that it is *fun*.
2. **Test on the weakest device you care about.** The list says to measure the release version on the target device and leave 20 to 30% spare on phones, because they slow down when hot. Everything here was measured on a strong graphics card.
3. **Set a budget before adding detail.** The list says to choose a frame budget first, then change one thing at a time. We added detail first and measured second. Next time write it down first, for example "under 400k triangles and 100 draw calls on a phone".
4. **Finish a small version, then freeze it.** Your notes list feature sprawl as a failure, and the baseline was never frozen. Scope grew five times in one day. It worked because each piece was small, but there was no moment to ask "is the small game good?"
5. **Block out places in plain shapes first.** The level design skill says to build with grey boxes at true size and walk it before decorating. We decorated straight away, so nobody has judged whether the walks feel too long or too empty.
6. **Fill in the one-page design.** The list suggests a short design page with starting numbers and a status for each feature. Your `gdd.md` is still a draft, "what happens in a 10-minute session" is unanswered, and `references.md` has only one entry. Those answers should decide what to add next.
7. **Save versions.** For the first rounds there was no way back to yesterday's version. The project has its own git history now; the habit to keep is one commit per working step.
8. **Go easy on effects.** The game feel skill warns that too many small effects hurt. We now have petals, mist, glow, hearts and steam. Ask a playtester whether it feels calm or busy.
9. **Read skills before installing them.** The Snyk article says to read the instructions and scripts of any skill first and to prefer known authors. We used both links as reading only and installed nothing. The article's own risk percentages do not agree with each other, so treat them as unverified.

## Your next five exercises

1. **Watch one friend play for 10 minutes without helping.** Write down where they first stop or ask something. Fix only that.
2. **Play it on your phone for 10 minutes.** Note whether it stutters, gets hot, or a button is hard to press.
3. **Change one number and feel it.** In `src/rules.ts`, change `EASE_SPEED` (how fast the line relaxes when you let go), play, then change it back. This is how game feel is learned.
4. **Add one radio station yourself.** Copy a line in `STATIONS` in `src/stations.ts`, change the name, frequency and songs, run `npm test`, and tune in. A fish is the next step up: it needs an entry in `FISH`, `DISHES` and `LOOKS`.
5. **Write the 10-minute session** in `gdd.md`: what a new player does in minutes 1, 3, 5 and 10, and why they smile.

## Not tested yet

A real phone, another laptop, other people, sound by ear, and saving a photo on the shared page.
