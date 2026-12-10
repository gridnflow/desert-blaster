# Desert Blaster

A browser-based 2D wave-survival run-and-gun shooter, built in pure JavaScript and Canvas 2D with zero external libraries.

## Why this idea

I had Kenney's **Desert Shooter Pack** (CC0) sitting around and wanted a project that would put every piece of it to use: the character sprites, weapon icons, tile sheet, and sound effects. A single-screen arena shooter felt like the natural fit for that art style, and "endless waves of enemies" is a genre that's small enough to build solo but still has room for depth — weapon variety, buffs, combo scoring, rotating stage layouts — so it doubled as a sandbox for practicing game-loop and sprite-sheet fundamentals without reaching for a game engine.

This was built in collaboration with Claude Code as a pairing partner. The repo's `DEVELOPMENT.md` is a handoff document I wrote specifically so a future developer — human or AI agent — could pick the project back up: it maps out the code, documents the asset-sheet coordinates I'd already reverse-engineered (so no one has to re-derive them), lists hard design rules to keep the single-file architecture from sprawling, and lays out a phased roadmap for what to build next.

## How it works

**Stack**: pure JavaScript + HTML5 Canvas 2D, no build step, no frameworks, no dependencies. Everything lives in two files: `index.html` (canvas + styling) and `game.js` (~1000 lines — asset loading, physics, AI, waves, rendering, HUD, all of it).

**Rendering**: the game simulates at a fixed logical resolution of 480×270, then scales that up 2x to a 960×540 canvas via a single `ctx.setTransform`, with `image-rendering: pixelated` to keep the pixel-art crisp. Sprites are drawn at rounded integer coordinates to avoid sub-pixel blur.

**Game loop**: a classic `requestAnimationFrame` loop drives a state machine (`title → play ⇄ pause → gameover → title`). Entities are plain objects in arrays — no classes — kept intentionally simple since the game's scope doesn't need inheritance.

**Core systems**:
- **Physics** — gravity plus one-way platforms (press down + jump to drop through).
- **Weapons** — pistol (infinite ammo) plus SMG, shotgun, piercing rifle, and ray gun picked up from crates; weapons revert to the pistol when ammo runs out.
- **Enemies** — four types (ground crawler, jumping hopper, flying moth, tanky brute that always drops a weapon crate) with difficulty scaling across endless waves.
- **Power-ups** — from wave 3 onward, kills can drop temporary (12s) buffs: POWER (2x damage, +1 pierce) and RAPID (roughly 2x fire rate, auto-fire on every weapon).
- **Combo scoring** — chaining kills within a 2-second window multiplies score up to 8x.
- **Stage variety** — every 3 waves rotates through 6 arena layouts crossed with 3 visual themes (sunset/night/dawn), so the game doesn't visually repeat for a while.
- **Persistence** — high score and selected character are saved to `localStorage`.
- **Audio** — a small rotating pool of `<audio>` elements per sound effect, using AAC/m4a (not ogg) for Safari compatibility.

Debug URL params exist for testing: `?demo` runs a bot that auto-plays, `?autostart` skips the title screen, and `&sim=N` fast-forwards N simulation frames right after load (handy for automated screenshot tests).

## Running it

```bash
cd desert-blaster
python3 -m http.server 8000
```

Then open `http://localhost:8000` (double-clicking `index.html` directly also works).

**Controls**: A/D or arrow keys to move, Space/W/Up to jump, mouse to aim, click-and-hold to fire, P/Esc to pause, M to mute.
