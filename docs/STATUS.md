# Status (honest)

## Done
- Vehicle import: 60 GLBs organised by maker, originals untouched in `vehicles-src/`, manifest auto-generated (`src/data/vehicleManifest.json`, `src/data/fleet.json`). Pipeline in `scripts/pipeline/` (orientation, scale, grounding, junk removal, glass / tyre / paint material fixes, clearcoat, LOD0/1/2, Meshopt).
- LOD streaming: <15 m LOD0, to 60 m LOD1, beyond LOD2, culled past 150 m.
- PBR waterfront ground (Poly Haven CC0), real OSM map data, routing, minimap, full-screen map.
- New UI (palette #102923 / #18483B / #F7F4EC / #C6AD7B, self-hosted Bodoni Moda / Manrope / IBM Plex Mono, SVG icons), HUD, collection drawer, settings, photo mode.
- Settings that are wired: quality preset, resolution scale, shadow size, AO, bloom, grain, vignette, FPS counter, sensitivity, invert-Y, both FOVs, three volume sliders, time of day, weather, reduce motion, UI size, high contrast, hide UI, minimap orientation.

## Not done / known issues
- **Driving**: pressing F reports that driving is not built. No vehicle physics, cockpit cameras or engine audio.
- **Vehicle specifications**: none are shown. They are only to be entered with a cited source (`Vehicle.specs`), so no figures were invented.
- **Vehicles needing manual repair** (status `review`, shown as "under review"): Bugatti Chiron (body clipped), Aston Martin DB5, Bentley Continental, Lamborghini Diablo, Divo. **Lamborghini Revuelto**: file does not decode and is CC BY-NC; quarantined.
- Wheel detection found all four wheels on only about half the cars (needed for future driving). Nominal vehicle lengths in `scripts/pipeline/nominal.json` are approximations, not manufacturer specs.
- About a dozen cars arrive with plain white materials and are tinted at runtime; a few may still look white.
- **Characters**: one shared body (a stylised Mixamo-rigged model, see docs/CHARACTERS.md), not eight distinct realistic people. No hairstyle or accessory options. Arms use a fixed relaxed pose (no swing).
- **Environment**: the procedural foreground is an interpretation of Curtis Hixon, not a survey. The far backdrop is still generic hills; the downloaded HDRI is not used yet; the extruded real-footprint far city is not built; water is the original shader.
- **Audio**: synthesised in the browser. No licensed recordings, no surface-dependent footsteps beyond wood versus stone.
- **Performance**: WebP + Meshopt, not KTX2. Adaptive resolution is not implemented.
- **Not verified in a real GPU browser.** All testing was in a software-rendered headless Chrome, so frame rates and pointer-lock feel are untested.
