# Status (honest, Dec 2026)

## Done
- **Düsseldorf Rheinuferpromenade** replaces Tampa. Buildings: Land NRW LoD2 CityGML (dl-de/zero-2.0), 2,021 buildings in 36 streamed glTF chunks built in Blender (`blender/environment/rhine_waterfront.blend`, `blender/scripts/import_geography.py`). Real Rhine bank and building line drive layout and collision (`src/data/dusWorld.json`). Ground/roads/parks from OSM (ODbL). Poly Haven CC0 textures and the `dusseldorf_bridge` HDRI.
- **Props**: Poly Haven CC0 lamp, bench, bin, planter, café set (decimated and assembled in Blender), plus railing, bollard and bike rack modelled in Blender; four procedural broadleaf tree variants with alpha-cut leaf cards (`build_props.py`, `build_trees.py`, `.blend` files in `blender/environment/`). Instanced at real OSM positions with distance culling and leaf sway.
- **Crowd**: 12–36 pedestrians (quality-dependent) with A* pathfinding over a collision-derived walkable grid, separation, couples, photographers/enthusiasts that face the cars, runners, employees, café standers.
- **Physics**: Rapier kinematic character controller (capsule r 0.32 / h 1.78, 1.7/3.5/6.2 m/s, autostep 0.25 m, slope 42 deg, ground snap, 60 Hz fixed step with interpolation) and a Rapier raycast vehicle (suspension, gears, torque curve, drag, brakes, reverse, handbrake) for a driving demo on the closed promenade lane (40 km/h limit; pedestrians steer away from the car).
- **Map / minimap**: Düsseldorf OSM data, 60 markers, routing (custom canvas map, not MapLibre).
- **Blender vehicle audit**: see docs/VEHICLE_QA.md.
- UI, settings, collection drawer, photo mode, audio (synthesised).

## Not done / known issues
- **Characters are not realistic**: one stylised Mixamo-rigged body (Michelle) plus the donor soldier mesh for male NPCs, recoloured. No MakeHuman/MPFB characters, no eight distinct faces, hair or clothing sets. NPCs stand rather than sit; no camera-raising animation.
- Facades have no storefronts, balconies or German signage; bridges, Rheinturm and Neuer Zollhof are not modelled individually (only LoD2 boxes with generated facade tiles). Pavement has no cracks or leaves. Water is the old shader; no boats, birds or flags.
- No Recast/Detour navmesh (own grid A*), no Cesium/Google 3D tiles (no key), no MapLibre.
- No Blender-baked AO or KTX2; no measured FPS (all testing in software-rendered headless Chrome, so frame rates, pointer-lock feel and driving feel are unverified).
- Driven car has no wheel spin or steering-wheel animation; the 60-car standard hierarchy and per-material rebuild were not done; several models are broken (VEHICLE_QA.md).
- The 17-step manual test list was not run end to end.
- Mac Blender (/Applications) was not usable; everything ran through the `bpy` module in the cloud.
