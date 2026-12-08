# ASAS Pulse

An endless rhythm tap game in the ASAS brand. Tap the falling ASAS tiles in time with the music and hold the long ones. Collect three stars and three crowns, then keep climbing levels with no end. Every tile plays its own note, so your taps perform the melody.

**Play now: https://asas-pulse.pages.dev**

Works in any modern browser on phones, tablets and desktops. It is installable as a web app and available in Arabic and English.

## How to play

1. Press **Play** and choose a music style.
2. Tap the glowing **START** tile to begin.
3. Tap every ASAS tile before it leaves the bottom of the screen. Taps close to the glowing hit zone score **PERFECT**.
4. **Long tiles:** press and hold until the light fills them.
5. **Two tiles in one row:** tap both. They play a chord.
6. A tap on empty space, or a tile that slips past, ends the run. A **shield tile** stores one save, and you get one **second chance** per run.

| Input | Action |
|---|---|
| Touch / mouse | Tap and hold tiles |
| Keyboard | `D` `F` `J` `K` (or `1` `2` `3` `4`) for the four lanes |
| `Esc` / `P` | Pause and resume |

### Scoring and progression

- **Tap points:** PERFECT +3, GREAT +2, GOOD +1.
- **Long tiles:** +1 for every half row held, plus +2 when completed.
- **Combos:** every 50-tile combo adds +10.
- **Milestones:** 3 stars at 40, 95 and 160 tiles, then 3 crowns at 235, 320 and 420.
- **After the third crown:** a new level every 100 tiles, forever.
- **Difficulty:** each level raises the tempo and adds rhythmic variety (long notes, chords, quick runs, staircase, split and trill patterns). The tempo approaches a fixed ceiling and never becomes unfair. A short calm stretch follows every level-up.
- **Best score:** saved on your device.

## Music styles

All music is original and generated live in the browser with the Web Audio API. It uses no audio files or samples.

| Style | Melody instrument | Accompaniment | Harmony |
|---|---|---|---|
| Classical Piano | Piano | Broken-chord left hand, bass | Major and minor progressions with cadences |
| Electronic / EDM | Detuned synth pluck with tempo echo | Synth pads, off-beat saw bass | Minor and major pop progressions |
| Cinematic Orchestral | Bowed strings | String pads, low string ostinato, contrabass | Epic minor and major progressions |
| Arabic Oriental | Oud (plucked string), ney on long tiles | Drone and low oud | Maqamat Bayati, Rast, Hijaz, Nahawand and Kurd, with real quarter tones |
| Lo-Fi Jazz | Electric piano | Swung seventh chords, upright bass | ii–V–I and Dorian progressions |

How the music works:

- **Endless composition:** new chord progressions, phrase forms (A B A′ C) and gentle key changes are composed as you play, so the music never loops.
- **Harmony rules:** melodies stay in the scale, notes on the beat always belong to the current chord, and chords pair consonant intervals.
- **Tiles are the score:** each tile is created with its note, and the tile's length is the note's length. Quick runs are faster notes, long tiles are sustained notes, and two-tile rows are chords.
- **Timing:** your tap plays the melody note at once. The accompaniment follows the on-screen scroll clock, so it stays steady even when a tap is slightly early or late.
- **Rewards are silent:** they use visual effects only, and gameplay has no clicks, percussion or noise.

## Languages

Use the language button to switch between English and Arabic. Arabic uses the Cairo typeface, a full right-to-left layout, mirrored HUD and progress bar, and Arabic in-game text. Your choice is remembered.

## Run locally

The game is plain HTML, CSS and JavaScript with no dependencies. Serve the folder with any static server:

```bash
python -m http.server 5178
```

Then open <http://localhost:5178/>.

## Production build and deploy

```bash
node tools/build.mjs
```

This copies the public files to `dist/` and strips the development-only test code (the autoplay bot and test API marked `/*@dev*/ … /*@enddev*/`). The build fails if any of that code survives. The live site is `dist/` deployed to Cloudflare Pages:

```bash
npx wrangler pages deploy dist --project-name asas-pulse --branch main
```

`_headers` sets the security headers (Content Security Policy, `nosniff`, referrer and permissions policies) and cache rules.

## Project structure

```
index.html              screens, HUD and style picker
css/style.css           UI styles (logical properties for RTL)
js/i18n.js              English / Arabic strings and language switching
js/music.js             endless composer: styles, scales, maqamat, progressions, melody rules
js/audio.js             Web Audio instruments, arrangements, scroll-clock scheduling
js/background.js        animated gradient-wave background
js/game.js              game loop, chart generator, input, scoring, rendering
assets/                 ASAS logo, app icons
manifest.webmanifest    installable web app manifest
_headers                Cloudflare Pages headers
tools/build.mjs         production build
tools/make-icons.py     icon generator (Pillow)
```

## Development helpers

These work only in the development copy and are removed from production:

- `?bot` lets the game play itself.
- `?bot&autostart` also starts a run.
- `window.__pulse` exposes a test API (`simulate`, `freeze`, `setHits` and more).

## Branding

The ASAS logo and brand belong to ASAS Training & Human Resource Development. The logo appears unaltered on the tiles, keeping its proportions.
