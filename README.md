# Rides by the River

A browser 3D luxury-car exhibition on a real-geography Rheinuferpromenade, Düsseldorf (Land NRW LoD2 + OpenStreetMap). Vite + React 18 + TypeScript, Three.js / React Three Fiber / Drei / Postprocessing, Zustand, Web Audio.

```
npm install
npm run dev        # then open the printed URL
```

Developer QA page for all vehicles: `/#/dev/vehicles`.

## Controls
WASD move · Shift sprint · C walk slowly · mouse look (click to capture, Esc to release) · scroll zoom · V first/third person · E inspect · M map · P photography · H hide interface. All of these are also in Settings > Controls.

## What is implemented
- 60 registered vehicles in 12 manufacturer zones; 59 are optimised (Meshopt, 3 LODs, WebP textures) and streamed by distance. Cars that failed QA show an honest "under review / unavailable" placard instead of a broken model.
- Third-person and first-person controller with camera collision, adjustable FOV / sensitivity / invert-Y, separate input modes (explore, inspect, menu, photo).
- Inspection mode (camera glides to the car, player hidden, orbit and zoom, position restored on exit).
- Real-geography map from OpenStreetMap (minimap + full-screen map with search, manufacturer filters, favourites, fast travel, walking and driving routes on the street network).
- Settings screen with Apply / Cancel / Restore Defaults, persisted in localStorage.
- Eight named visitors with recolourable clothing and display name, saved locally.

## What is NOT implemented (see docs/STATUS.md for the full list)
Drivable cars and cockpit cameras, researched vehicle specifications, real recorded audio, photoreal human characters, Google 3D Tiles / Cesium integration, KTX2 textures.

Docs: `docs/STATUS.md`, `docs/ASSETS_AND_LICENSES.md`, `docs/GEOGRAPHY.md`, `docs/CHARACTERS.md`, `docs/MISSING_ASSETS.md`.
